# SkyPulse

A virtual flood-response drone fleet simulator for **IGNITE 2026, Problem Statement 03**. Plan inspections on a 2D map, watch aircraft execute routes, introduce disruptions, and compare the weighted planner against a greedy nearest-task baseline.

[Public frontend](https://skypulse-frontend-theta.vercel.app) · [Live demo guide](docs/DEMO-GUIDE.md) · [Requirements checklist](docs/IGNITE-2026-COMPLIANCE.md) · [Development handover](docs/DEVELOPMENT-HANDOVER.md)

## Run locally

Use **Python 3.11** and **Node.js 24**. On Windows, open two PowerShell terminals from the repository:

```powershell
# Terminal 1
cd backend
py -3.11 -m venv .venv311
.\.venv311\Scripts\python.exe -m pip install -r requirements.txt
.\.venv311\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

```powershell
# Terminal 2
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open `http://127.0.0.1:5173` and confirm **Backend: Connected**. API docs are at `http://127.0.0.1:8000/docs`. On macOS/Linux, use `python3.11 -m venv .venv311`, `.venv311/bin/python` and `npm` in place of their Windows equivalents.

**Try it:** In Mission Control, choose **Normal flood inspection → Load scenario → Generate weighted routes → Start Mission**. The guided fixture defaults to 10× playback. Other guided scenarios stop at 8.0 simulated seconds so a judge can apply a timed emergency, no-fly zone, or drone failure. The operator can also add tasks and draw zones directly on the map, edit priority, or reduce battery. For benchmarks, open **Analytics** and run a comparison with the same starting conditions and events for each algorithm.

## Architecture and algorithms

| Layer | Implementation |
| --- | --- |
| `frontend/src/` | React/Vite. React Konva renders the map; Recharts shows analytics. The mission provider coordinates API requests and the 0.1 s fixed-step simulator. State is in memory. |
| `backend/planner.py` | Pydantic validation and priority-first weighted assignment. Feasibility checks availability, sensor compatibility, routed range, battery including inspection draw, and a 15% return reserve. The baseline chooses the shortest feasible routed leg within each priority tier. |
| `backend/routing.py` | A* on an eight-connected 20 m grid with an octile heuristic. Inflated obstacles and no-fly zones block intersecting cells; diagonals cannot cut corners. |
| `frontend/src/simulation.js`, `separation.js` | Interpolates movement and inspection time. Continuous closest approach over overlapping time intervals checks 30 m separation. The scheduler adds departure delays or energy-checked holds; unsafe tentative ticks are rolled back. |
| `frontend/src/replanning.js`, `analytics/` | Replans from live positions, remaining battery and unfinished tasks. Analytics independently executes both plans and distinguishes measured outcomes from initial route estimates. |

Changes to tasks, priorities, zones, battery or aircraft availability can trigger replanning. Completed work, partial inspection time and the simulation clock are retained. If a route or return is not feasible, the UI reports the constraint rather than overriding it.

### API

| Method and path | Purpose |
| --- | --- |
| `GET /api/health` | Connectivity check |
| `POST /api/plan/routes` | Plan with `mode: "weighted"` or `"baseline"`; weighted requests may include `weights: {time, energy, priority}` |
| `POST /api/plan/assign` | Weighted planning |
| `POST /api/plan/baseline` | Greedy nearest-feasible planning |
| `GET /docs`, `GET /openapi.json` | Request models and interactive API reference |

Planning requests contain drones, tasks, base coordinates, margin, reserve, obstacles and zones. Responses include waypoint sequences, per-candidate decisions, and planner runtime.

Production builds default `VITE_API_URL` to the [Render backend](https://skypulse-backend-g1fu.onrender.com) in `frontend/.env.production`. A Vercel environment variable of the same name overrides this at build time; remove or correct any stale override and redeploy if needed. Local `npm run dev` still defaults to `http://127.0.0.1:8000`. The backend allows the production Vercel origin and the two localhost development origins. Use `CORS_ORIGINS` only for additional, comma-separated origins.

## Measured results

The guided flood mission completed **6/6 inspections in 127.7 simulated seconds**. All four drones returned to `(100, 500)`, with a minimum remaining battery of **68.01%**. The scheduler resolved **6/6** detected conflicts with zero runtime guard rejections.

In the original flood benchmark, both planners completed **7/10** tasks. The baseline finished its assigned work in **196.8 s** versus **210.8 s** for weighted; weighted used **239.04** versus **244.35** fleet battery percentage points. In the emergency benchmark, weighted completed **7/11** and baseline **6/11**. See the [handover](docs/DEVELOPMENT-HANDOVER.md) for all outcomes and the three unassigned-task diagnoses.

## Verify

```powershell
# From backend/
.\.venv311\Scripts\python.exe -B -m unittest discover -v

# From frontend/
node --test src/*.test.js src/analytics/*.test.js
node --test tests/live.test.js   # Start FastAPI first
npm.cmd run lint
npm.cmd run build
```

The live suite defaults to the local API. `SKYPULSE_TEST_API_URL` and `SKYPULSE_TEST_FRONTEND_ORIGIN` can point it at existing deployed services.

**Limits:** The terrain, drones and energy model are synthetic. There is no hardware or weather model, persistent mission storage, or global optimizer. The separation scheduler uses bounded waits and stops when it cannot certify a schedule; failed or stranded drones stop at their last simulated position instead of modeling a physical landing.
