import {useMission} from "../context/mission";
import { RESERVE } from "../simulation";
const fmt = n => n == null ? "—" : Number(n).toFixed(1);

function Candidate({ candidate, decision, mode }) {
  const chosen = candidate.drone_id === decision.drone_id;
  return <li>
    <strong>{candidate.drone_id} · {chosen ? "Selected" : candidate.feasible ? "Feasible alternative" : "Rejected"}</strong>
    <p>{candidate.sensor} sensor · {candidate.workload_before} earlier tasks in queue.
      {candidate.remaining_pct != null && <> Projected battery after return: {fmt(candidate.remaining_pct)}% (minimum {RESERVE}%).</>}
      {candidate.leg_m != null && <> Next leg {fmt(candidate.leg_m)} m.</>}
      {candidate.return_m != null && <> Return {fmt(candidate.return_m)} m.</>}
    </p>
    {!candidate.feasible && <p>{candidate.reasons.join("; ")}{candidate.sensor !== decision.sensor && <> · Requires {decision.sensor}.</>}</p>}
    {candidate.feasible && mode === "weighted" && <p>Score {candidate.score?.toFixed(3)}.
      {candidate.score_components && <> {Object.entries(candidate.score_components)
        .map(([label, { contribution }]) => `${label} +${contribution.toFixed(3)}`).join(" · ")}</>}
    </p>}
  </li>;
}

function ReplanReview({ review }) {
  return <aside className="replan-review" aria-label="Before and after replanning">
    <h3>Before and after replanning</h3>
    <p>{review.reasons.join(" · ")}</p>
    <div className="replan-grid">
      <p><b>Unfinished tasks assigned</b><br />{review.assignedBefore} → {review.assignedAfter}</p>
      <p><b>Remaining route distance · estimate</b><br />{fmt(review.distanceBefore)} m → {review.distanceAfter == null ? "no safe schedule" : `${fmt(review.distanceAfter)} m`}</p>
    </div>
    {review.changes.length > 0 && <ul>{review.changes.map(({ task, from, to }) =>
      <li key={task}>{task}: {from} → {to}</li>)}</ul>}
    <p>These are route estimates at the same mission clock. Elapsed flight time and energy already used are preserved.</p>
  </aside>;
}

export default function MissionPlan() {
  const m = useMission();
  const result = m.plan;
  return <section className="panel plan-panel"><div className="panel-head"><div><span className="eyebrow">PLANNING / SIMULATION</span><h2>Mission routes</h2></div></div>
    <p>A* routes avoid obstacles and no-fly zones. Base (100, 500 m), 15% reserve. Active missions replan from the current fleet positions after configuration changes.</p>
    <label className="plan-margin" title="Expand all no-fly zones and obstacles by this distance">Safety margin (m) <input type="number" min="0" max="100" value={m.margin} onChange={e=>m.setMargin(Math.max(0,Math.min(100,Number(e.target.value))))}/></label>
    {!m.sim && <div className="plan-actions"><button className="accent-btn" disabled={m.planning} onClick={()=>m.generatePlan("weighted")}>{m.planning?"Planning...":"Generate weighted routes"}</button><button disabled={m.planning} onClick={()=>m.generatePlan("baseline")}>Generate nearest baseline</button></div>}
    {m.planError && <p role="alert">{m.planError}</p>}
    {m.planning && <p role="status">Calculating assignment and A* routes…</p>}
    {m.sim?.replanReview && !m.planning && <ReplanReview review={m.sim.replanReview} />}
    {!result && !m.planning && !m.sim && <p>Generate routes after changing the environment or drone/task configuration.</p>}
    {result && <div><p><b>{result.mode==="weighted"?"Weighted planner":"Nearest feasible baseline"}</b> · {fmt(result.runtime_ms)} ms · {result.decisions.filter(d=>d.drone_id).length}/{result.decisions.length} assigned</p><p>{result.assumptions}</p>
      <details className="mission-telemetry"><summary>Drone route estimates</summary><div className="plan-list">{result.drones.map(d=>{
        const live = m.sim?.drones.find(({ id }) => id === d.drone_id);
        return <div key={d.drone_id}><b>{d.drone_id}</b>: {d.failure_reasons.length
          ? d.failure_reasons.join("; ")
          : <>{d.tasks} tasks · {fmt(d.total_m)} m total · {fmt(d.flight_seconds)} s flight · {fmt(d.energy_pct)}% route energy · {fmt(d.remaining_pct)}% projected before holding</>}
          {live?.launchAt > m.sim?.time && <> · {live.airborne ? "hold remaining" : "departure in"} {fmt(live.launchAt - m.sim.time)} s</>}</div>;
      })}</div></details>
      <details className="mission-telemetry"><summary>Assignment decisions</summary><div className="plan-list">
        {result.decisions.map(d => <details key={d.task_id}>
          <summary><b>{d.task_id} · {d.task_name || "Inspection"}</b> ({d.priority}) → {d.drone_id || "Unassigned"}</summary>
          <p>{d.explanation}</p><ul>{d.candidates.map(c => <Candidate key={c.drone_id} candidate={c} decision={d} mode={result.mode} />)}</ul>
        </details>)}
      </div></details>
    </div>}
  </section>;
}
