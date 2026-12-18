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

Start the two controlled e-commerce API versions:

```powershell
.venv\Scripts\python.exe -m uvicorn test_apis.ecommerce_v1.main:app --host 127.0.0.1 --port 8101
.venv\Scripts\python.exe -m uvicorn test_apis.ecommerce_v2.main:app --host 127.0.0.1 --port 8102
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

## Detection features

- Structural field/type and array drift
- Numerical value changes
- Discount and final-price logical invariants
- Latency drift
- Dependency impact analysis
- Risk, severity, confidence, evidence, and regression-test suggestions
