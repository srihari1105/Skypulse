import {useEffect, useRef, useState} from 'react';
import {useMission} from '../context/MissionContext';
const fmt = n => Number(n).toFixed(1);
export default function MissionPlan() {
  const {drones,tasks} = useMission();
  const [result,setResult] = useState(null), [error,setError] = useState(''), [busy,setBusy] = useState(false);
  const version = useRef(0);
  useEffect(() => { version.current += 1; setResult(null); setError(''); }, [drones,tasks]);
  async function generate(mode) {
    const current = version.current;
    setBusy(true); setError(''); setResult(null);
    const payload = {base_x:100,base_y:500,reserve:15, drones:drones.map(({id,x,y,battery,speed,range,sensor,status})=>({id,x,y,battery,speed,range,sensor,status})), tasks:tasks.map(({id,name,x,y,priority,sensor})=>({id,name,x,y,priority,sensor}))};
    try {
      const response = await fetch('http://127.0.0.1:8000/api/plan/'+mode,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      if (!response.ok) throw new Error('Planner returned HTTP '+response.status);
      const data = await response.json();
      if (current === version.current) setResult(data); else setError('Configuration changed while planning. Generate again.');
    } catch (e) { setError('Could not generate a plan: '+e.message); } finally { setBusy(false); }
  }
  return <section className="panel plan-panel">
    <div className="panel-head"><div><span className="eyebrow">PHASE 3 / SIMULATION</span><h2>Mission plan</h2></div></div>
    <p>Straight-line estimates only. Obstacles and restricted zones are not routed around; this is not flight clearance. Base: (100, 500) m; reserve: 15%.</p>
    <div className="plan-actions"><button className="accent-btn" disabled={busy} onClick={()=>generate('assign')}>{busy?'Planning...':'Generate Mission Plan'}</button><button disabled={busy} onClick={()=>generate('baseline')}>Generate nearest baseline</button></div>
    {error && <p role="alert">{error}</p>}
    {result && <div><p><b>{result.mode === 'weighted'?'Weighted planner':'Nearest feasible baseline'}</b> - {fmt(result.runtime_ms)} ms - {result.decisions.filter(d=>d.drone_id).length}/{result.decisions.length} assigned</p><p>{result.assumptions}</p>
      <h3>Drone estimates</h3><div className="plan-list">{result.drones.map(d=><div key={d.drone_id}><b>{d.drone_id}</b>: {d.tasks} task(s); route {fmt(d.route_m)} m + return {fmt(d.return_m)} m = {fmt(d.total_m)} m; energy {fmt(d.energy_pct)}%; remaining {fmt(d.remaining_pct)}%; flight {fmt(d.flight_seconds)} s</div>)}</div>
      <h3>Decisions</h3><div className="plan-list">{result.decisions.map(d=><details key={d.task_id}><summary><b>{d.task_name || d.task_id}</b> ({d.priority}) - {d.drone_id || 'Unassigned'}</summary><p>{d.explanation}</p>{d.candidates.map(c=><div key={c.drone_id}><b>{c.drone_id}</b>: {c.feasible ? 'Feasible; leg '+fmt(c.leg_m)+' m, projected remaining '+fmt(c.remaining_pct)+'%, score '+fmt(c.score) : c.reasons.join('; ')}</div>)}</details>)}</div>
    </div>}
  </section>;
}
