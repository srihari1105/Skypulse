from os import getenv

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from planner import PlanRequest, plan

frontend_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://skypulse-frontend-theta.vercel.app",
]
configured_origins = [
    origin for value in getenv("CORS_ORIGINS", "").split(",")
    if (origin := value.strip().rstrip("/")) and origin != "*"
]

app = FastAPI(title="SkyPulse", version="0.8.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=frontend_origins + configured_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/health")
def health():
    return {"status": "ok"}
@app.post("/api/plan/assign")
def assign(request: PlanRequest): return plan(request, "weighted")
@app.post("/api/plan/baseline")
def baseline(request: PlanRequest): return plan(request, "baseline")

@app.post("/api/plan/routes")
def routes(request: PlanRequest): return plan(request, request.mode)

