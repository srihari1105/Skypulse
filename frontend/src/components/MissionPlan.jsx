import {useMission} from "../context/MissionContext";
const fmt = n => n == null ? "—" : Number(n).toFixed(1);
export default function MissionPlan() {
  const m = useMission();
  const result = m.plan;
  return <section className="panel plan-panel"><div className="panel-head"><div><span className="eyebrow">PHASE 6 / SIMULATION</span><h2>Mission routes</h2></div></div>
    <p>A* routes avoid obstacles and no-fly zones. Base (100, 500 m), 15% reserve. Active missions replan from the current fleet positions after configuration changes.</p>
    <label>Safety margin (m) <input type="number" min="0" max="100" value={m.margin} onChange={e=>m.setMargin(Math.max(0,Math.min(100,Number(e.target.value))))}/></label>
    {!m.sim && <div className="plan-actions"><button className="accent-btn" disabled={m.planning} onClick={()=>m.generatePlan("weighted")}>{m.planning?"Planning...":"Generate weighted routes"}</button><button disabled={m.planning} onClick={()=>m.generatePlan("baseline")}>Generate nearest baseline</button></div>}
    {m.planError && <p role="alert">{m.planError}</p>}
    {!result && !m.planning && !m.sim && <p>Generate routes after changing the environment or drone/task configuration.</p>}
    {result && <div><p><b>{result.mode==="weighted"?"Weighted planner":"Nearest feasible baseline"}</b> · {fmt(result.runtime_ms)} ms · {result.decisions.filter(d=>d.drone_id).length}/{result.decisions.length} assigned</p><p>{result.assumptions}</p>
      <h3>Drone routes</h3><div className="plan-list">{result.drones.map(d=>{
        const live = m.sim?.drones.find(({ id }) => id === d.drone_id);
        return <div key={d.drone_id}><b>{d.drone_id}</b>: {d.failure_reasons.length
          ? d.failure_reasons.join("; ")
          : <>{d.tasks} tasks · {fmt(d.total_m)} m total · {fmt(d.flight_seconds)} s flight · {fmt(d.energy_pct)}% route energy · {fmt(d.remaining_pct)}% projected before holding</>}
          {live?.launchAt > m.sim?.time && <> · {live.airborne ? "hold remaining" : "departure in"} {fmt(live.launchAt - m.sim.time)} s</>}</div>;
      })}</div>
      <h3>Decisions</h3><div className="plan-list">{result.decisions.map(d=><details key={d.task_id}><summary><b>{d.task_name || d.task_id}</b> ({d.priority}) → {d.drone_id || "Unassigned"}</summary><p>{d.explanation}</p>{d.candidates.map(c=><p key={c.drone_id}>{c.drone_id}: {c.feasible ? "feasible, leg "+fmt(c.leg_m)+" m; return "+fmt(c.return_m)+" m" : c.reasons.join("; ")}</p>)}</details>)}</div>
    </div>}
  </section>;
}
