const fmt = n => n == null ? "n/a" : Number(n).toFixed(1);
export default function RouteDetails({plan,droneId}) {
  const r = plan?.drones.find(d=>d.drone_id===droneId);
  if (!r) return <p>No current route proposal.</p>;
  return <div className="route-details"><b>Proposed route</b><p>Tasks: {r.task_ids.join(", ") || "None"}<br/>Distance: {fmt(r.total_m)} m (return {fmt(r.return_m)} m)<br/>Travel: {fmt(r.flight_seconds)} s; energy: {fmt(r.energy_pct)}%; remaining: {fmt(r.remaining_pct)}%</p>{r.failure_reasons.length>0 && <p role="alert">{r.failure_reasons.join("; ")}</p>}</div>;
}
