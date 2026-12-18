run # API Behaviour Drift Detector

## Start the full MVP

Run PostgreSQL:

```powershell
docker compose up -d postgres
```

Start the backend:

```powershell
cd backend
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Start the dashboard:

```powershell
cd frontend
npm install
npm run dev
```

Open:

- Dashboard: http://127.0.0.1:5173
- Backend docs: http://127.0.0.1:8000/docs

The sample comparison APIs are available from the backend at
`http://127.0.0.1:8000/api/sample-v1` and
`http://127.0.0.1:8000/api/sample-v2`.

## Deploy on Vercel

Import the repository as a single Vercel project and keep the project root set
to the repository root (`.`). The included `vercel.json` builds the Vite app
from `frontend/`, publishes `frontend/dist`, and routes `/api/*` to the FastAPI
function in `api/index.py`. The root `requirements.txt` installs the backend
dependencies for that function.

The dashboard defaults to the sample APIs on the same deployment.

## Detection features

- Structural field/type and array drift
- Numerical value changes
- Discount and final-price logical invariants
- Latency drift
- Dependency impact analysis
- Risk, severity, confidence, evidence, and regression-test suggestions
