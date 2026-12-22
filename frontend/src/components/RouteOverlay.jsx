import {Group,Line,Circle,Arrow} from "react-konva";
export default function RouteOverlay({plan,drones}) {
  if (!plan) return null;
  return <Group listening={false}>{plan.drones.map(route=>{
    const pts = route.waypoints || [];
    if (!pts.length) return null;
    const color = drones.find(d=>d.id===route.drone_id)?.color || "#ffffff";
    return <Group key={route.drone_id}><Line points={pts.flatMap(p=>[p.x,p.y])} stroke={color} strokeWidth={3} opacity={0.9}/>
      {pts.map((p,i)=><Circle key={"p"+i} x={p.x} y={p.y} radius={2.5} fill={color}/>)}
      {pts.map((p,i)=>i>0 && (i%5===0 || i===pts.length-1) ? <Arrow key={"a"+i} points={[pts[i-1].x,pts[i-1].y,p.x,p.y]} stroke={color} fill={color} strokeWidth={2} pointerLength={7} pointerWidth={7}/> : null)}
    </Group>;
  })}</Group>;
}
