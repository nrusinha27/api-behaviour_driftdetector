from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from engines.detector import compare_apis

app = FastAPI(title="API Behaviour Drift Detector", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TestCase(BaseModel):
    name: str = "Product comparison"
    method: str = "GET"
    path: str
    params: dict = Field(default_factory=dict)
    payload: dict | None = None
    headers: dict = Field(default_factory=dict)


class CompareRequest(BaseModel):
    baseline_url: str
    candidate_url: str
    test_cases: list[TestCase]
    dependencies: list[dict] = Field(default_factory=list)


@app.get("/")
def home():
    return {"project": "API Behaviour Drift Detector", "status": "running"}


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/api/compare")
async def compare(request: CompareRequest):
    return await compare_apis(
        baseline_url=request.baseline_url.rstrip("/"),
        candidate_url=request.candidate_url.rstrip("/"),
        test_cases=[test.model_dump() for test in request.test_cases],
        dependencies=request.dependencies,
    )
