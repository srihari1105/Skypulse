# IGNITE 2026 compliance — Problem Statement 03

Source: Raghu Artificial Intelligence Club, *IGNITE 2026 — Problem Statements for Hard*, p. 5 (“Multi-Objective Autonomous Drone Fleet Mission Planning Simulator”), p. 2 (common expectation), and p. 13 (participant guidelines). This checklist records implementation and verification separately from public deployment.

## Problem Statement 03

| # | Official requirement | SkyPulse evidence |
| --- | --- | --- |
| 01 | Fully virtual 2D or grid-based environment; hardware is not required. | **Implemented.** Interactive 1,000 × 600 m fictional map with a 20 m routing grid. No hardware backend. |
| 02 | Multiple drones, tasks, energy limits, no-fly zones and priorities. | **Implemented.** Drone fleet editor, three task priority levels, restrictive rectangles, inspection and flight energy, and return reserve. |
| 03 | Real assignment and route planning. | **Implemented.** FastAPI weighted feasibility-first planner with real grid A*; results drive map routes and the simulator. |
| 04 | Judges add tasks, change priorities, block a zone, or reduce battery and trigger replanning. | **Implemented.** Mission Control controls and task editor trigger live replanning. Guided cases also provide repeatable timed disruptions. |
| 05 | Routes, assignments, conflicts and objective scores; compare completion time, coverage, energy and constraint violations. | **Implemented.** Mission routes and event log plus Analytics estimates, measured metrics, shared score and candidate score breakdowns. Incomplete runs show elapsed time rather than a misleading completion time. |
| 06 | Different range, speed and sensors used in assignment. | **Implemented.** Fleet fields feed routed feasibility, compatibility, energy and candidate scoring; decision detail exposes the relevant values. |
| 07 | Comparison to a simple baseline. | **Implemented.** Weighted and greedy nearest-feasible planners run independently on identical benchmark fixtures and keep their policies after disruptions. |
| 08 | Detect/report overlapping routes or separation violations, and show their resolution. | **Implemented.** Overlapping timed intervals are checked against 30 m. The event log identifies pairs, hold/departure delays, and unresolved stops. |
| 09 | Report planner runtime and keep replanning interactive. | **Implemented and measured locally.** UI presents server planning time and end-to-end replanning time separately. Public latency is not inferred from local timings. |
| Demo | Judge adds an urgent inspection and blocks a route, sees reallocation, redrawn paths, and before/after performance. | **Implemented.** Manual map controls and scripted guided cases; the replan panel compares unfinished assignments and remaining route distance from the same simulated instant. Follow the [live demo guide](DEMO-GUIDE.md). |

## General participant guidelines

| # | Requirement | Status |
| --- | --- | --- |
| 01 | Responsive working application, functioning API, persistence if needed. | **Implemented locally.** Reproducible fixtures and exports support a session-based simulator; mission state is intentionally in memory. |
| 02 | Public judging URL with required services and local README setup. | **Partial.** Public Vercel frontend identified. Public backend routing and health require a confirmed working backend URL; see the [handover](DEVELOPMENT-HANDOVER.md). |
| 03 | Genuine execution, no hardcoded central outputs. | **Implemented.** Live planner, A* and simulator calculate every plan and result. Fixture values describe inputs and event times only. |
| 04 | Clear judge interaction and at least three meaningful scenarios. | **Implemented.** Four guided fixtures, three distinct analytics benchmarks, interactive task/zone and fleet controls, and sliders. |
| 05 | Evaluation, assumptions, limitations and data transparency. | **Implemented.** Synthetic fixture data is versioned, score formulas and safety assumptions are documented, and CSV/JSON export actual results. |
| 06 | Submit deployed URL, repository, setup, architecture, sample data and short approach explanation. | **Materials ready.** The [README](../README.md) links the public frontend and documents setup, data and approach. Verify public API access before submitting the judging link to organizers. |
