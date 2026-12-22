import {useState} from "react";
import {useMission} from "../context/MissionContext";
import {obstacles} from "../data/initial";
const fmt = n => n == null ? "—" : Number(n).toFixed(1);
export default function MissionPlan() {
  const m = useMission();
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  async function generate(mode) {
    const signature = m.signature;
    m.setPlanSnapshot(null); setError(""); setBusy(true);
    const rect = ({x,y,width,height}) => ({x,y,width,height});
    const payload = {base_x:100,base_y:500,reserve:15,margin:m.margin,mode,obstacles:obstacles.map(rect),zones:m.zones.map(rect),drones:m.drones.map(({id,x,y,battery,speed,range,sensor,status})=>({id,x,y,battery,speed,range,sensor,status})),tasks:m.tasks.map(({id,name,x,y,priority,sensor})=>({id,name,x,y,priority,sensor}))};
    try {
      const response = await fetch("http://127.0.0.1:8000/api/plan/routes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      if (!response.ok) throw new Error("Planner returned HTTP "+response.status);
      const data = await response.json();
      m.setPlanSnapshot({signature,data});
    } catch(e) { setError("Could not generate routes: "+e.message); } finally { setBusy(false); }
  }
  const result = m.plan;
  return <section className="panel plan-panel"><div className="panel-head"><div><span className="eyebrow">PHASE 4 / SIMULATION</span><h2>Mission routes</h2></div></div>
    <p>A* routes avoid obstacles and no-fly zones. Base (100, 500 m), 15% reserve. Proposals only; not flight clearance. Configuration changes invalidate the displayed plan.</p>
    <label>Safety margin (m) <input type="number" min="0" max="100" value={m.margin} onChange={e=>m.setMargin(Math.max(0,Math.min(100,Number(e.target.value))))}/></label>
    <div className="plan-actions"><button className="accent-btn" disabled={busy} onClick={()=>generate("weighted")}>{busy?"Planning...":"Generate weighted routes"}</button><button disabled={busy} onClick={()=>generate("baseline")}>Generate nearest baseline</button></div>
    {error && <p role="alert">{error}</p>}
    {!result && !busy && <p>Generate routes after changing the environment or drone/task configuration.</p>}
    {result && <div><p><b>{result.mode==="weighted"?"Weighted planner":"Nearest feasible baseline"}</b> · {fmt(result.runtime_ms)} ms · {result.decisions.filter(d=>d.drone_id).length}/{result.decisions.length} assigned</p><p>{result.assumptions}</p>
      <h3>Drone routes</h3><div className="plan-list">{result.drones.map(d=><div key={d.drone_id}><b>{d.drone_id}</b>: {d.tasks} tasks · {fmt(d.total_m)} m total · {fmt(d.flight_seconds)} s · {fmt(d.energy_pct)}% energy · {fmt(d.remaining_pct)}% remaining {d.failure_reasons.join("; ")}</div>)}</div>
      <h3>Decisions</h3><div className="plan-list">{result.decisions.map(d=><details key={d.task_id}><summary><b>{d.task_name || d.task_id}</b> ({d.priority}) → {d.drone_id || "Unassigned"}</summary><p>{d.explanation}</p>{d.candidates.map(c=><p key={c.drone_id}>{c.drone_id}: {c.feasible ? "feasible, leg "+fmt(c.leg_m)+" m; return "+fmt(c.return_m)+" m" : c.reasons.join("; ")}</p>)}</details>)}</div>
    </div>}
  </section>;
}
