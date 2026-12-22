# SkyPulse development handover

**Current checkpoint: Phase 8 — final testing, product polish and demo preparation.** SkyPulse is an in-memory, fictional drone mission simulator. The [development report](SkyPulse-Development-Documentation.docx) preserves earlier phases and includes final screenshots.

## Phase 8 — Final verification

Mission Control has four guided fixtures, a timed checkpoint, and a before/after panel for proposed routes and unfinished assignments. The guide and manual controls use the same FastAPI planner, A* router, mission state, and time-aware separation scheduler as ordinary runs. The original Phase 7 fixtures and their measured outcomes were checked for regressions.

The React frontend loads the map and analytics in separate chunks. The map fits the viewport, supports pointer/touch input, and distinguishes selected aircraft, completed inspections and simulated failures. Candidate decisions show sensors, remaining battery, route distances and weighted contributions; failure or restriction details also appear in the mission log.

| Guided fixture | Task outcome | Elapsed simulated | Energy used (fleet pp) | Distance | Conflicts resolved/detected |
| --- | --- | --- | --- | --- | --- |
| Normal flood | 6/6; four returns | 127.7 s | 65.57 | 3,102.50 m | 6/6 |
| Emergency | 7/7; four returns | 80.3 s | 70.21 | 3,193.09 m | 9/9 |
| Blocked corridor | 5/6; F-02 unassigned; four returns | 79.2 s | 65.82 | 3,315.93 m | 7/7 |
| Drone failure | 6/6; three returns; D-01 stopped | 116.0 s | 61.73 | 2,927.22 m | 7/7 |

All four had zero rolled-back safety ticks. The normal run returned every drone to `(100, 500)` with at least 68.01% battery. A local live run measured the three scripted replan requests at approximately **20.4, 24.0 and 22.2 ms end to end** (respectively **14.6, 18.1 and 15.6 ms** planner time); these are not public latency measurements. The emergency increased assignment from 6 to 7 at the same 8.0 s clock; estimated remaining distance went from **2,862.50 m** to **2,953.09 m**.

- **23 backend unit, 15 frontend unit, 6 live HTTP/simulator tests passed.** Oxlint passed with zero warnings. Production build passed without a chunk-size warning: main **268.97 kB**, map **335.37 kB**, analytics **480.37 kB**, before gzip.
- Headless Chrome verified all four guided outcomes, stable checkpoint clock, manual map emergency and zone placement, battery and priority replans, analytics downloads, and a 390 px responsive viewport. No console errors or warnings were reported in that run.
- [Final flood map](phase8-flood-demo.jpg) · [Guided replan](phase8-guided-replan.jpg) · [4-minute demo and viva](DEMO-GUIDE.md) · [IGNITE 2026 compliance](IGNITE-2026-COMPLIANCE.md).

### Public release

GitHub `origin/main` is linked to [the existing Vercel frontend](https://skypulse-frontend-theta.vercel.app). No deployment workflow or hosting files were changed. The previously deployed frontend called localhost; no existing public backend URL was discoverable from the repository or GitHub deployment metadata. The application now accepts `VITE_API_URL` (or `VITE_API_BASE_URL`) and otherwise uses same-origin `/api` on public hosts. If the existing backend runs separately, its real public URL and Vercel origin must be available to the existing deployment through its API URL and `CORS_ORIGINS` settings. Local browser results do not prove public connectivity.

Remaining limitations: in-memory sessions, simplified 2D energy and emergency stops, conservative route cells, bounded collision scheduling, and nondeterministic API timing. Public backend connectivity and submission are separate from the verified local release.

## Phase 7 record

## Phase 7 — Run the comparison

Start the backend and frontend as shown below, then open **Analytics**. Select a scenario, set the time, energy and priority weights, and choose **Run Comparison**. Reset clears the results and restores the default scenario and weights (35/40/25). CSV exports side-by-side metrics as two algorithm rows. JSON also includes inputs, weights, proposed routes, decision diagnostics, fleet telemetry, and the simulation event log.

| Scenario | Shared inputs and event schedule |
| --- | --- |
| Normal flood inspection | Original five drones, ten tasks, obstacles, no-fly zone, 10 m margin and 15% reserve. |
| Emergency insertion and blocked route | At 15.0 s: urgent RGB levee inspection E-01 at (210, 360); add a 42 × 42 m restriction at (389, 149), blocking T-02. |
| Battery reduction and drone failure | At 24.0 s: subtract 25 battery points from D-01 and fail D-02. |

`frontend/src/analytics/scenarios.js` defines the fixtures. `frontend/src/analytics/comparison.js` runs both algorithms independently through the same `/api/plan/routes` endpoint and 0.1 s simulation. Each algorithm retains its planning mode during disruptions. The interactive Mission Control workflow still uses the Phase 6 default weighted replanning policy.

### Methodology and scoring

The configurable weighted planner retains strict priority order and all feasibility checks. It normalizes the three weights and ranks candidates by shorter projected round trip (including inspections), greater remaining battery, and earlier service completion scaled by task urgency. The baseline selects the nearest feasible routed task and drone within each priority tier. It ignores the weight inputs. Without explicit weights, the API retains the original weighted policy.

Estimates describe the initial routes only. Measured metrics come from actual simulation ticks and include departure waits, inspections, airborne holds, and flown distance. Time to full mission completion is blank for incomplete or blocked runs; elapsed time remains available. Energy is the sum of per-drone battery percentage points consumed. Constraint violations are runtime guard rejections of tentative ticks that are rolled back; planner rejection reasons are reported separately. Conflict counts include scheduling encounters and their resolutions. Total planner runtime sums server timings; replanning runtime includes the request and local scheduling. Both machine timings vary.

The shared evaluation score uses the same normalized weights for both algorithms. Time credit is `100 × completion share / (1 + elapsed seconds / 300)`; energy credit is `100 × completion share × unspent share of starting battery`; priority credit is coverage weighted by Urgent 3, High 2, Normal 1. Dashboard deltas use the baseline as reference and display either algorithm's lead. No percentage is reported for a zero baseline when the values differ.

### Actual results with default weights

Values are **weighted / nearest baseline** from one live FastAPI-to-simulator run. All six evaluations ended incomplete, so the times are elapsed simulation times. Each completed all work in its final accepted routes. All recorded zero runtime constraint violations.

| Scenario | Completed | Priority coverage | Elapsed | Energy | Distance | Conflicts resolved/detected | Unassigned | Score /100 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Flood | 7/10 · 7/10 | 77.78% / 77.78% | 210.8 / 196.8 s | 239.04 / 244.35 pp | 4,935.73 / 5,109.46 m | 3/3 · 4/4 | 3 / 3 | 45.51 / 45.55 |
| Emergency + zone | 7/11 · 6/11 | 71.43% / 61.90% | 210.8 / 178.5 s | 236.37 / 169.60 pp | 4,853.48 / 3,099.66 m | 4/4 · 4/4 | 4 / 5 | 41.72 / 40.24 |
| Battery + failure | 5/10 · 5/10 | 61.11% / 61.11% | 149.4 / 149.4 s | 168.73 / 155.08 pp | 3,488.63 / 3,025.92 m | 3/3 · 4/4 | 5 / 5 | 38.73 / 39.40 |

Observed total planner / end-to-end replan times (ms): flood 211.9/258.8 planner, no replans; emergency 378.1/487.7 planner and 200.8/257.3 replan; battery + failure 350.4/432.0 planner and 164.3/179.4 replan. Changing only the weighted settings to **100/0/0** gave **185.4 s and six completions** on flood, compared with **210.8 s and seven completions** at default weights. The browser reproduced the elapsed-time change.

### Why the default mission leaves three tasks unassigned

- **T-03 Ridge survey** and **T-09 South village** require LiDAR. D-03 is the only compatible drone and would finish standalone trips at **7.62%** and **10.19%** battery respectively, below 15%. Other candidates have incompatible sensors.
- **T-04 East settlement** requires RGB. D-01 can reach it alone with **25.85%** remaining, but its accumulated queue projects **9.25% weighted** or **−5.92% baseline**. D-04 cannot do it alone (−8.37%). Enumerating assignments and within-priority orderings for the four default RGB tasks found no feasible allocation covering all four. The time-only weights can trade another RGB assignment for T-04, but do not improve overall coverage. No feasibility rule was weakened.

### Verification and limitations

- **23/23 backend tests** and **14/14 frontend tests** passed. Run `python -B -m unittest discover -v` from `backend/`, and `node --test src/*.test.js src/analytics/*.test.js` from `frontend/`.
- Vite production build passed. The lazy analytics chunk was **480.73 kB**; the existing main bundle warned at **594.76 kB**. Oxlint completed with the existing `react/only-export-components` warning in `MissionContext.jsx`.
- Headless Chrome verified all scenarios, both charts, baseline-leading outcomes, weight recalculation, rejection diagnostics, CSV and JSON download, and reset. [Flood comparison](phase7-flood-comparison.jpg) · [Emergency comparison](phase7-emergency-comparison.jpg).
- These are deterministic fixtures, not repeated performance benchmarks. Browser and server timings are not deterministic. The scorer is a transparent heuristic; neither planner guarantees a global optimum. The Phase 6 separation scheduler remains bounded.
- Phase 7 stops at this checkpoint. Further analytics work should start with `frontend/src/analytics/comparison.js` and its tests.

## Phase 6 record

**Phase 6 — Dynamic Replanning and Collision Resolution.** SkyPulse is an in-memory, fictional drone mission simulator. Phases 1–5 and the Phase 6 verification remain in the [development report](SkyPulse-Development-Documentation.docx).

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
