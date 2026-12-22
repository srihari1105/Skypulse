import {Group,Line,Circle,Arrow} from "react-konva";
export default function RouteOverlay({plan,drones,selectedDrone}) {
  if (!plan) return null;
  return <Group listening={false}>{plan.drones.map(route=>{
    const pts = route.waypoints || [];
    if (!pts.length) return null;
    const color = drones.find(d=>d.id===route.drone_id)?.color || "#ffffff";
    const selected = route.drone_id === selectedDrone;
    return <Group key={route.drone_id} opacity={selected ? 1 : 0.75}>
      <Line points={pts.flatMap(p=>[p.x,p.y])} stroke={color} strokeWidth={selected ? 5 : 3}/>
      {selected && pts.map((p,i)=><Circle key={"p"+i} x={p.x} y={p.y} radius={2.5} fill={color}/>)}
      {pts.map((p,i)=>i>0 && (i%5===0 || i===pts.length-1) ? <Arrow key={"a"+i} points={[pts[i-1].x,pts[i-1].y,p.x,p.y]} stroke={color} fill={color} strokeWidth={2} pointerLength={8} pointerWidth={8}/> : null)}
    </Group>;
  })}</Group>;
}
