from __future__ import annotations

import time
from typing import Any

import httpx
import networkx as nx


def path_join(base: str, path: str) -> str:
    return f"{base}/{path.lstrip('/')}"


async def execute_request(base_url: str, test_case: dict[str, Any]) -> dict[str, Any]:
    started = time.perf_counter()
    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
        response = await client.request(
            test_case["method"].upper(),
            path_join(base_url, test_case["path"]),
            params=test_case.get("params") or None,
            json=test_case.get("payload"),
            headers=test_case.get("headers") or None,
        )
    elapsed_ms = (time.perf_counter() - started) * 1000
    try:
        body = response.json()
    except ValueError:
        body = response.text
    return {"status_code": response.status_code, "body": body, "latency_ms": round(elapsed_ms, 2)}


def structural_drift(old: Any, new: Any, path: str = "root") -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    if type(old) is not type(new):
        findings.append({"path": path, "kind": "TYPE_CHANGE", "old": type(old).__name__, "new": type(new).__name__})
        return findings
    if isinstance(old, dict):
        for key in old.keys() - new.keys():
            findings.append({"path": f"{path}.{key}", "kind": "FIELD_REMOVED"})
        for key in new.keys() - old.keys():
            findings.append({"path": f"{path}.{key}", "kind": "FIELD_ADDED"})
        for key in old.keys() & new.keys():
            findings.extend(structural_drift(old[key], new[key], f"{path}.{key}"))
    elif isinstance(old, list) and len(old) != len(new):
        findings.append({"path": path, "kind": "ARRAY_LENGTH_CHANGE", "old": len(old), "new": len(new)})
    return findings


def numerical_drift(old: Any, new: Any, path: str = "root") -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    if isinstance(old, dict) and isinstance(new, dict):
        for key in old.keys() & new.keys():
            findings.extend(numerical_drift(old[key], new[key], f"{path}.{key}"))
    elif isinstance(old, list) and isinstance(new, list):
        for index, (left, right) in enumerate(zip(old, new)):
            findings.extend(numerical_drift(left, right, f"{path}[{index}]"))
    elif isinstance(old, (int, float)) and not isinstance(old, bool) and isinstance(new, (int, float)) and not isinstance(new, bool):
        if old != new:
            epsilon = 1e-9
            relative = abs(new - old) / max(abs(old), epsilon)
            findings.append({"path": path, "kind": "VALUE_CHANGE", "old": old, "new": new, "relative_change": round(relative, 4)})
    return findings


def logical_drift(old: Any, new: Any) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    if isinstance(old, dict) and isinstance(new, dict):
        if "price" in old and "discount" in old and "final_price" in old:
            if old["final_price"] != old["price"] - old["discount"]:
                findings.append({"path": "root.final_price", "kind": "INVARIANT_VIOLATION", "rule": "final_price = price - discount"})
        if "price" in new and "discount" in new and "final_price" in new:
            if new["final_price"] != new["price"] - new["discount"]:
                findings.append({"path": "root.final_price", "kind": "INVARIANT_VIOLATION", "rule": "final_price = price - discount"})
    return findings


def build_impact(base_path: str, dependencies: list[dict[str, str]]) -> dict[str, Any]:
    graph = nx.DiGraph()
    graph.add_node(base_path)
    for edge in dependencies:
        source = edge.get("source")
        target = edge.get("target")
        if source and target:
            graph.add_edge(source, target)
    downstream = list(nx.descendants(graph, base_path)) if base_path in graph else []
    return {"downstream": downstream, "score": min(100, len(downstream) * 20)}


def severity_and_risk(categories: list[str], impact_score: int) -> tuple[str, int]:
    weights = {"structural": 18, "numerical": 18, "logical": 30, "temporal": 12, "semantic": 18}
    risk = sum(weights.get(category, 10) for category in set(categories)) + min(impact_score, 40)
    risk = min(100, risk)
    severity = "low" if risk <= 25 else "moderate" if risk <= 50 else "high" if risk <= 75 else "critical"
    return severity, risk


async def compare_apis(
    baseline_url: str,
    candidate_url: str,
    test_cases: list[dict[str, Any]],
    dependencies: list[dict[str, str]],
) -> dict[str, Any]:
    findings: list[dict[str, Any]] = []
    executions: list[dict[str, Any]] = []

    for test_case in test_cases:
        baseline = await execute_request(baseline_url, test_case)
        candidate = await execute_request(candidate_url, test_case)
        structural = structural_drift(baseline["body"], candidate["body"])
        numerical = numerical_drift(baseline["body"], candidate["body"])
        logical = logical_drift(baseline["body"], candidate["body"])
        latency_change = candidate["latency_ms"] - baseline["latency_ms"]
        temporal = abs(latency_change) > max(baseline["latency_ms"] * 0.5, 100)

        categories: list[str] = []
        evidence: list[dict[str, Any]] = []
        if structural:
            categories.append("structural")
            evidence.extend(structural)
        if numerical:
            categories.append("numerical")
            evidence.extend(numerical)
        if logical:
            categories.append("logical")
            evidence.extend(logical)
        if temporal:
            categories.append("temporal")
            evidence.append({"kind": "LATENCY_CHANGE", "old_ms": baseline["latency_ms"], "new_ms": candidate["latency_ms"]})

        impact = build_impact(test_case["path"], dependencies)
        if categories:
            severity, risk = severity_and_risk(categories, impact["score"])
            findings.append({
                "test": test_case["name"],
                "path": test_case["path"],
                "categories": categories,
                "severity": severity,
                "risk": risk,
                "confidence": round(min(95, 55 + len(evidence) * 10), 1),
                "evidence": evidence,
                "baseline": baseline,
                "candidate": candidate,
                "impact": impact,
                "regression_test": (
                    f"{test_case['method'].upper()} {test_case['path']} should preserve "
                    f"{', '.join(categories)} behaviour across versions"
                ),
            })

        executions.append({"test": test_case["name"], "baseline": baseline, "candidate": candidate})

    return {
        "summary": {
            "tests": len(test_cases),
            "findings": len(findings),
            "structural": sum("structural" in item["categories"] for item in findings),
            "numerical": sum("numerical" in item["categories"] for item in findings),
            "logical": sum("logical" in item["categories"] for item in findings),
            "temporal": sum("temporal" in item["categories"] for item in findings),
        },
        "findings": findings,
        "executions": executions,
    }
