# SkyPulse live demo — 4 minutes

**Presenter setup:** Start and open the app using the [README](../README.md). Confirm **Backend: Connected**. Have a local run ready if the public API cannot be reached. Use a desktop-sized browser window. The guided fixtures are separate from the deliberately constrained analytics benchmarks.

| Time | What to do | What to show and say |
| --- | --- | --- |
| **0:00–0:45** | Open **Mission Control**. Keep **Normal flood inspection**, click **Load scenario**, **Generate weighted routes**, then **Start Mission**. | Show the map, coloured drone routes, and route markers. Open **Assignment decisions** and expand **F-01**. Explain that sensor match, range, battery, reserve and A* feasibility come before score. |
| **0:45–1:10** | Open **Live drone telemetry** and **Simulation events** after the run. | In the unedited fixture, expect **6/6 at 127.7 s** (about 13 real seconds at 10×), four drones at base `(100, 500)`, at least 68% battery remaining and **6 resolved conflicts**. Point out the recorded departure delays. |
| **1:10–1:55** | Select **Emergency insertion**, **Load scenario**, **Generate weighted routes**, **Start Mission**. At the 8.0 s checkpoint click **Insert scripted emergency**. Wait for **Before and after replanning**, then click **Resume Mission**. | The new F-E1 inspection gets assigned, the live clock stays at 8.0 s during replanning, and the proposal goes from **6 to 7** unfinished tasks assigned. In the unedited fixture, expect **7/7 at 80.3 s**. |
| **1:55–2:35** | Load **Blocked route**, generate and start. At 8.0 s click **Close scripted corridor**. Open F-02 under **Assignment decisions**, then resume. | Show the new red rectangle and redrawn routes. The conservative grid blocks F-02, so the planner leaves it unassigned and brings the other work home: **5/6 at 79.2 s**. It does not cross the closure. |
| **2:35–3:10** | Load **Drone failure**, generate and start. At 8.0 s click **Fail scripted drone**. Review the assignment changes and resume. | D-01 stops at its last position. D-04 takes F-01 and F-04. The surviving drones complete **6/6 at 116.0 s** and return; the failed aircraft does not fly home. |
| **3:10–4:00** | Open **Analytics**. Select **Emergency insertion and blocked route** and click **Run Comparison**. Point to the event line, coverage cards, and objective chart; click **Export CSV** if asked. | Both algorithms see the same event at 15.0 s. Weighted completes **7/11** versus **6/11**; baseline ends sooner and uses less energy. Explain how measured performance differs from initial route estimates. |

**Hand the controls to a judge:** While paused in a guided or ordinary run, click **Add Emergency** then click an open area of the map. Click **Add No-Fly Zone** and drag a rectangle across a route, away from the base and current aircraft. The UI reports new assignments, remaining route distance and actual replanning time. The exact outcomes of hand-drawn events depend on the clicked coordinates and mission time. **Restore benchmark configuration** exits a guided fixture.

## Technical viva

| Question | Short answer |
| --- | --- |
| How do you select a drone? | Reject infeasible candidates first. For the rest, rank with weighted battery, route, speed and workload terms, or the configurable time, energy and priority terms in Analytics. |
| Why A*? | It balances path length already travelled against an estimate to the goal. On our 20 m grid it follows safe cells around inflated restrictions. |
| What is the baseline? | Within each priority tier it chooses the nearest feasible task/drone pair based on routed distance, using the same constraints. |
| How is battery estimated? | Travel uses energy proportional to distance/range. Inspections and airborne holds use cruise-equivalent draw. Every proposed return must keep 15% reserve. |
| How do you distinguish a crossing from a collision? | Compute the closest approach only over shared time intervals. A spatial crossing at different times is allowed if the drones never come within 30 m. |
| What happens after a disruption? | Freeze the simulation; send live positions, remaining battery, and unfinished work to the planner; redraw the returned routes and recheck the schedule. |
| What if no safe solution exists? | A task can remain unassigned, or a drone can be marked stranded. An unresolved separation schedule stops execution rather than risking an invalid movement. |
| Why can the baseline win? | The objectives conflict. Taking a nearby task can be faster even if the weighted planner saves battery or completes more high-priority work. |
| How reproducible are the numbers? | Scenario inputs and event times are fixed. Simulation outcomes are deterministic for the same inputs; measured API runtime varies with machine and network. |
| Do you control real drones? | No. This is a 2D simulator with synthetic energy, motion, and failure models. |
