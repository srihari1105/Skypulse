from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/health")
def health():
    return {"status": "ok"}
from planner import PlanRequest, plan
@app.post("/api/plan/assign")
def assign(request: PlanRequest): return plan(request, "weighted")
@app.post("/api/plan/baseline")
def baseline(request: PlanRequest): return plan(request, "baseline")

@app.post("/api/plan/routes")
def routes(request: PlanRequest): return plan(request, request.mode)

