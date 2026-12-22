const fmt = n => n == null ? "n/a" : Number(n).toFixed(1);
export default function RouteDetails({plan,droneId}) {
  const r = plan?.drones.find(d=>d.drone_id===droneId);
  if (!r) return <p>No current route proposal.</p>;
  if (r.failure_reasons.length) return <p>No proposed route: {r.failure_reasons.join("; ")}</p>;
  return <div className="route-details"><b>Proposed route</b><p>Tasks: {r.task_ids.join(", ") || "None"}<br/>Distance: {fmt(r.total_m)} m (return {fmt(r.return_m)} m)<br/>Travel: {fmt(r.flight_seconds)} s; energy: {fmt(r.energy_pct)}%; remaining before holding: {fmt(r.remaining_pct)}%</p></div>;
}
