# SkyPulse development handover

**Checkpoint: Phase 6 — Dynamic Replanning and Collision Resolution.** SkyPulse is an in-memory, fictional drone mission simulator. Phases 1–5 remain in the [development report](SkyPulse-Development-Documentation.docx); the latest section of that report records Phase 6.

## Run and verify

Use Python 3.11 and Node.js 24. On Windows, run these in separate terminals:

```powershell
# backend/
.\.venv311\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000

# frontend/
npm.cmd run dev
```

Open `http://127.0.0.1:5173`, generate weighted or baseline routes, then start the mission. Add an emergency on the map, edit a task priority, drag a no-fly zone, reduce the selected drone’s battery, or simulate its failure to trigger replanning. Before starting a mission, edits clear the proposal; generate routes again. Sensor, position, and distance use the fictional world. The battery editor is a budget before simulated energy already used.

## Where the code lives

| File | Responsibility |
| --- | --- |
| `backend/main.py`, `backend/planner.py` | FastAPI `/api/plan/routes`, input validation, priority-first weighted assignment and nearest-feasible baseline. Both use cumulative routed distance, inspection energy, sensor compatibility and return reserve. |
| `backend/routing.py` | Cached eight-neighbour A* on a 20 m grid, with octile heuristic, inflated rectangles and no diagonal corner cutting. |
| `frontend/src/replanning.js` | Builds a weighted replan request from live positions, battery after consumption, drone capabilities and unfinished tasks. Carries forward partial inspection work and measures replanning runtime. |
| `frontend/src/context/MissionContext.jsx` | Freezes ticks for a replan, coalesces related edits, cancels superseded requests and rejects stale results. One timer drives the simulation; operator-paused missions stay paused. |
| `frontend/src/separation.js`, `frontend/src/simulation.js` | Builds timed flight and inspection traces. For each overlapping interval, minimizes relative distance continuously to detect crossings and head-on encounters below 30 m. Reserves safe departure slots or airborne holds, accounting for hover energy and the 15% reserve. An unexpected conflict during a tick rolls it back and pauses the mission. |
| `frontend/src/components/` | Live fleet and task status, route overlay, assignment decisions, conflict counts, simulation and replanning events. |

The planner can detour around new restrictions, give unfinished work to another sensor-compatible drone, and return healthy airborne drones with no assignments. Completed task IDs and ownership, partial inspection work, distance travelled, energy used and the mission clock survive a replan. Decisions distinguish unassigned tasks from completed work. Planner runtime is server-side; total replanning runtime includes the request and local scheduling and excludes the edit-coalescing delay.

## Verification

| Check | Actual result |
| --- | --- |
| `python -B -m unittest discover -v` in `backend/` | **20/20 passed**, including live-position routing, blocked starts and combined zone/depletion/failure assignment. |
| `node --test src/*.test.js` in `frontend/` | **10/10 passed**, including time-aware crossing and head-on checks, overlapping returns, state preservation, hover energy, and safe stops. |
| `npm.cmd run build` with an external output directory | **Passed**. Vite reported a 592.21 kB JS chunk, above its 500 kB warning threshold. |
| Live FastAPI route responses executed by the JS simulator | Weighted: **7/7 assigned tasks done**, five returns, **3/3 conflicts resolved**, **210.8 s** simulated. Baseline: **7/7**, five returns, **4/4 resolved**, **196.8 s**. Both runs ended `incomplete` because 3 of 10 tasks remained unassigned. |
| Headless Chrome on the production build, with live FastAPI | Emergency insertion, priority change, zone drawing, battery reduction, drone failure, stale-response rejection, paused-state preservation and automatic resumption passed. T-06 remained complete and the paused clock stayed at **54.0 s** across three accepted replans. The third took **61.2 ms total**, **55.4 ms** in the planner, in this run. |

Oxlint was blocked during the takeover audit by Windows Application Control rejecting its native binding. No lint pass is claimed.

## Screenshots

[Replanning telemetry and decision log](phase6-replanning.jpg) · [Live route overlay and fleet after resume](phase6-live-routes.jpg)

## Limits and resume point

- The slot search is bounded and tries two drone orderings. It resolves temporal conflicts through departure delays and stationary airborne holds; it does not search a space-time grid for joint alternate paths. An infeasible schedule blocks safely and can be retried after an edit. A*, reassignment and return feasibility are reused for environmental and fleet disruptions.
- Waiting at a ground launch point and parking after return are outside the airborne separation model. Failed aircraft stop at the last position. A drone unable to reach base safely is marked `Stranded` and stops in the simulator. There is no physical emergency-landing model.
- Hover and inspection use cruise-equivalent energy. Model geometry is 2D and static between edits; there is no persistence or real flight integration.
- Phase 6 is the stopping point. For work on remaining coordination limitations, start at `reserveRoutes()` in `frontend/src/separation.js` and the matching trajectory and reserve tests in `frontend/src/replanning.test.js`.
