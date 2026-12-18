import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  AlertTriangle,
  Download,
  ExternalLink,
  GitCompareArrows,
  Network,
  Plus,
  Play,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Trash2,
} from 'lucide-react'

type Finding = {
  test: string
  path: string
  categories: string[]
  severity: string
  risk: number
  confidence: number
  evidence: Array<Record<string, unknown>>
  baseline: { status_code: number; body: unknown; latency_ms: number }
  candidate: { status_code: number; body: unknown; latency_ms: number }
  regression_test: string
}

type Report = {
  summary: Record<string, number>
  findings: Finding[]
}

type TestCaseInput = {
  id: number
  name: string
  method: 'GET' | 'POST'
  path: string
  payload: string
}

type DependencyInput = {
  id: number
  source: string
  target: string
}

type ApiHealth = {
  status: 'checking' | 'online' | 'offline'
  response: Record<string, unknown> | null
  message?: string
}

type Page = 'overview' | 'compare' | 'findings' | 'dependencies'

const presets = {
  ecommerce: {
    baseline: 'http://127.0.0.1:8101',
    candidate: 'http://127.0.0.1:8102',
  },
  banking: {
    baseline: 'http://127.0.0.1:8201',
    candidate: 'http://127.0.0.1:8202',
  },
}

export default function App() {
  const [page, setPage] = useState<Page>('overview')
  const [baseline, setBaseline] = useState(presets.ecommerce.baseline)
  const [candidate, setCandidate] = useState(presets.ecommerce.candidate)
  const [apiCheckRevision, setApiCheckRevision] = useState(0)
  const [apiHealth, setApiHealth] = useState<{ baseline: ApiHealth; candidate: ApiHealth }>({
    baseline: { status: 'checking', response: null },
    candidate: { status: 'checking', response: null },
  })
  const [report, setReport] = useState<Report | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [testCases, setTestCases] = useState<TestCaseInput[]>([
    { id: 1, name: 'Calculate final price', method: 'POST', path: '/products/calculate', payload: '{"price":1000,"discount":100}' },
    { id: 2, name: 'Fetch product', method: 'GET', path: '/products/101', payload: '' },
  ])
  const [dependencies, setDependencies] = useState<DependencyInput[]>([
    { id: 1, source: '/products/101', target: '/orders' },
    { id: 2, source: '/orders', target: '/payments' },
  ])

  useEffect(() => {
    let active = true
    const checkApi = async (url: string): Promise<ApiHealth> => {
      try {
        const response = await axios.get<Record<string, unknown>>(
          `${url.replace(/\/+$/, '')}/products/101`,
          { timeout: 4000 },
        )
        return { status: 'online', response: response.data }
      } catch (error) {
        const message = axios.isAxiosError(error)
          ? error.code === 'ECONNABORTED' ? 'Request timed out' : error.message
          : 'Unable to reach this API'
        return { status: 'offline', response: null, message }
      }
    }

    setApiHealth({
      baseline: { status: 'checking', response: null },
      candidate: { status: 'checking', response: null },
    })
    Promise.all([checkApi(baseline), checkApi(candidate)]).then(([baselineHealth, candidateHealth]) => {
      if (active) setApiHealth({ baseline: baselineHealth, candidate: candidateHealth })
    })

    return () => {
      active = false
    }
  }, [apiCheckRevision, baseline, candidate])

  const findings = report?.findings ?? []
  const summaryCards = useMemo(() => [
    { label: 'Tests', value: report?.summary.tests ?? 0, icon: GitCompareArrows },
    { label: 'Drift findings', value: report?.summary.findings ?? 0, icon: AlertTriangle },
    { label: 'Logical drift', value: report?.summary.logical ?? 0, icon: Activity },
    { label: 'API health', value: report ? 'Analyzed' : 'Ready', icon: ShieldCheck },
  ], [report])

  async function runComparison() {
    setRunning(true)
    setError('')
    try {
      const parsedTests = testCases.map(test => {
        let payload: unknown = undefined
        if (test.payload.trim()) {
          payload = JSON.parse(test.payload)
        }
        return {
          name: test.name,
          method: test.method,
          path: test.path,
          payload,
        }
      })
      const response = await axios.post<Report>('http://127.0.0.1:8000/api/compare', {
        baseline_url: baseline,
        candidate_url: candidate,
        test_cases: parsedTests,
        dependencies: dependencies.map(({ source, target }) => ({ source, target })),
      })
      setReport(response.data)
      setPage('findings')
    } catch (err) {
      setError(err instanceof SyntaxError ? 'Invalid JSON payload in a test case' : axios.isAxiosError(err) ? err.message : 'Comparison failed')
    } finally {
      setRunning(false)
    }
  }

  function addTestCase() {
    setTestCases(items => [
      ...items,
      { id: Date.now(), name: 'New test case', method: 'GET', path: '/products', payload: '' },
    ])
  }

  function addDependency() {
    setDependencies(items => [
      ...items,
      { id: Date.now(), source: '/source', target: '/target' },
    ])
  }

  function exportReport() {
    if (!report) return
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'api-drift-report.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  const filteredFindings = findings.filter(finding => {
    const matchesSeverity = severityFilter === 'all' || finding.severity === severityFilter
    const matchesSearch = `${finding.test} ${finding.path} ${finding.categories.join(' ')}`
      .toLowerCase()
      .includes(search.toLowerCase())
    return matchesSeverity && matchesSearch
  })

  return (
    <main>
      <aside>
        <div className="brand"><ShieldCheck size={22} /><span>Drift<span>Guard</span></span></div>
        <nav>
          <button className={page === 'overview' ? 'active' : ''} onClick={() => setPage('overview')}><Activity /> Overview</button>
          <button className={page === 'compare' ? 'active' : ''} onClick={() => setPage('compare')}><GitCompareArrows /> Comparisons</button>
          <button className={page === 'findings' ? 'active' : ''} onClick={() => setPage('findings')}><AlertTriangle /> Findings</button>
          <button className={page === 'dependencies' ? 'active' : ''} onClick={() => setPage('dependencies')}><Network /> Dependencies</button>
        </nav>
      </aside>

      <section className="content">
        <header>
          <div><p>WORKSPACE</p><h1>{page === 'overview' ? 'API Drift Overview' : page === 'compare' ? 'Version Comparison' : page === 'findings' ? 'Drift Findings' : 'Dependency Map'}</h1></div>
          <div className="header-actions">
            {report && <button className="secondary" onClick={exportReport}><Download size={16} /> Export report</button>}
            <button className="run" onClick={runComparison} disabled={running}><Play size={16} />{running ? 'Analyzing...' : 'Run comparison'}</button>
          </div>
        </header>

        <div className="cards">
          {summaryCards.map(({ label, value, icon: Icon }) => (
            <article className="card" key={label}><div className="card-icon"><Icon size={19} /></div><p>{label}</p><strong>{value}</strong></article>
          ))}
        </div>

        {(page === 'overview' || page === 'compare') && <section className="sample-apis">
          <div className="sample-apis-heading">
            <div><p>CONNECTED ENVIRONMENTS</p><h2>Sample API services</h2></div>
            <button
              className={`small-button api-refresh ${apiHealth.baseline.status === 'checking' || apiHealth.candidate.status === 'checking' ? 'is-checking' : ''}`}
              onClick={() => setApiCheckRevision(revision => revision + 1)}
              disabled={apiHealth.baseline.status === 'checking' || apiHealth.candidate.status === 'checking'}
            >
              <RefreshCw size={14} /> Refresh status
            </button>
          </div>
          <div className="api-pair">
            {[
              { key: 'baseline' as const, label: 'Baseline', version: 'VERSION 01', url: baseline, health: apiHealth.baseline },
              { key: 'candidate' as const, label: 'Candidate', version: 'VERSION 02', url: candidate, health: apiHealth.candidate },
            ].map(service => {
              const serviceUrl = service.url.replace(/\/+$/, '')
              return (
                <article className={`api-service-card ${service.key}`} key={service.key}>
                  <div className="api-service-top">
                    <div className="api-service-identity">
                      <div className="api-service-icon"><Server size={18} /></div>
                      <span>{service.version}</span>
                    </div>
                    <div className={`api-health ${service.health.status}`}>
                      <span className="api-health-dot" />
                      {service.health.status === 'checking' ? 'Checking' : service.health.status === 'online' ? 'Online' : 'Offline'}
                    </div>
                  </div>
                  <h3>{service.label} API</h3>
                  <a className="api-service-url" href={`${serviceUrl}/docs`} target="_blank" rel="noreferrer">
                    {service.url}<ExternalLink size={13} />
                  </a>
                  <div className="api-live-response">
                    <div className="api-response-heading"><span>LIVE SAMPLE RESPONSE</span><span className="api-method">GET</span></div>
                    <a className="api-endpoint" href={`${serviceUrl}/products/101`} target="_blank" rel="noreferrer">
                      <code>/products/101</code><ArrowUpRight size={14} />
                    </a>
                    <pre>{service.health.response
                      ? JSON.stringify(service.health.response, null, 2)
                      : service.health.status === 'checking'
                        ? 'Checking sample endpoint…'
                        : service.health.message}</pre>
                  </div>
                  <a className="api-docs-link" href={`${serviceUrl}/docs`} target="_blank" rel="noreferrer">
                    Explore API docs <ArrowRight size={14} />
                  </a>
                </article>
              )
            })}
            <div className="api-compare-mark" aria-hidden="true"><GitCompareArrows size={17} /></div>
          </div>
        </section>}

        {(page === 'overview' || page === 'compare') && <section className="configure">
          <div><label>Baseline version</label><input value={baseline} onChange={e => setBaseline(e.target.value)} /></div>
          <div className="compare-arrow">→</div>
          <div><label>Candidate version</label><input value={candidate} onChange={e => setCandidate(e.target.value)} /></div>
        </section>}

        {page === 'compare' && (
          <section className="compare-builder">
            <div className="section-title"><div><p>TEST ORCHESTRATION</p><h2>Comparison test cases</h2></div><button className="small-button" onClick={addTestCase}><Plus size={14} /> Add test</button></div>
            {testCases.map(test => (
              <div className="test-row" key={test.id}>
                <input aria-label="Test name" value={test.name} onChange={e => setTestCases(items => items.map(item => item.id === test.id ? { ...item, name: e.target.value } : item))} />
                <select aria-label="Method" value={test.method} onChange={e => setTestCases(items => items.map(item => item.id === test.id ? { ...item, method: e.target.value as 'GET' | 'POST' } : item))}>
                  <option>GET</option><option>POST</option>
                </select>
                <input aria-label="Endpoint path" value={test.path} onChange={e => setTestCases(items => items.map(item => item.id === test.id ? { ...item, path: e.target.value } : item))} />
                {test.method === 'POST' && <input aria-label="JSON payload" value={test.payload} onChange={e => setTestCases(items => items.map(item => item.id === test.id ? { ...item, payload: e.target.value } : item))} />}
                <button className="icon-button" aria-label="Remove test" onClick={() => setTestCases(items => items.filter(item => item.id !== test.id))}><Trash2 size={15} /></button>
              </div>
            ))}
          </section>
        )}

        {error && <div className="error">{error}</div>}

        {(page === 'overview' || page === 'findings') && <section className="findings">
          <div className="section-title">
            <div><p>DETECTION RESULTS</p><h2>Drift findings</h2></div>
            {page === 'findings' && <div className="filters">
              <div className="search-box"><Search size={15} /><input placeholder="Search findings" value={search} onChange={e => setSearch(e.target.value)} /></div>
              <select value={severityFilter} onChange={e => setSeverityFilter(e.target.value)}>
                <option value="all">All severity</option><option value="low">Low</option><option value="moderate">Moderate</option><option value="high">High</option><option value="critical">Critical</option>
              </select>
            </div>}
          </div>
          {(page === 'overview' ? findings : filteredFindings).length === 0 ? (
            <div className="empty"><ShieldCheck size={32} /><h3>{report ? 'No drift detected' : 'Ready for analysis'}</h3><p>{report ? 'The selected versions are behaviourally consistent.' : 'Configure both versions and run a comparison.'}</p></div>
          ) : (page === 'overview' ? findings : filteredFindings).map((finding, index) => (
            <article className="finding" key={index}>
              <div className="finding-head">
                <div><span className={`badge ${finding.severity}`}>{finding.severity}</span><h3>{finding.test}</h3><code>{finding.path}</code></div>
                <div className="risk"><strong>{finding.risk}</strong><span>risk score</span></div>
              </div>
              <div className="tags">{finding.categories.map(category => <span key={category}>{category}</span>)}</div>
              <p className="confidence">Confidence: {finding.confidence}%</p>
              <div className="responses">
                <pre><b>Baseline</b>{'\n'}{JSON.stringify(finding.baseline.body, null, 2)}</pre>
                <pre><b>Candidate</b>{'\n'}{JSON.stringify(finding.candidate.body, null, 2)}</pre>
              </div>
              <div className="regression"><span>REGRESSION TEST</span><code>{finding.regression_test}</code></div>
            </article>
          ))}
        </section>}

        {page === 'dependencies' && (
          <section className="dependencies">
            <div className="section-title"><div><p>IMPACT ANALYSIS</p><h2>Endpoint dependencies</h2></div><button className="small-button" onClick={addDependency}><Plus size={14} /> Add relation</button></div>
            {dependencies.map(dependency => (
              <div className="dependency-row" key={dependency.id}>
                <input value={dependency.source} onChange={e => setDependencies(items => items.map(item => item.id === dependency.id ? { ...item, source: e.target.value } : item))} />
                <span>depends on</span>
                <input value={dependency.target} onChange={e => setDependencies(items => items.map(item => item.id === dependency.id ? { ...item, target: e.target.value } : item))} />
                <button className="icon-button" onClick={() => setDependencies(items => items.filter(item => item.id !== dependency.id))}><Trash2 size={15} /></button>
              </div>
            ))}
            <div className="graph-placeholder">
              {dependencies.map(dependency => <div className="graph-edge" key={dependency.id}><span>{dependency.source}</span><b>→</b><span>{dependency.target}</span></div>)}
            </div>
          </section>
        )}
      </section>
    </main>
  )
}
