import RouteOverlay from "./RouteOverlay";
import {useEffect,useRef,useState} from 'react';
import {Stage,Layer,Group,Rect,Line,Circle,Text,RegularPolygon} from 'react-konva';
import {Plus,Minus,RotateCcw,Trash2} from 'lucide-react';
import {useMission} from '../context/mission';
import {obstacles} from '../data/initial';
const colors = {Urgent:'#EF4444',High:'#F59E0B',Normal:'#3B82F6'};
const clamp = p => ({x:Math.max(0,Math.min(1000,p.x)),y:Math.max(0,Math.min(600,p.y))});
export default function MissionMap() {
    const m = useMission(), wrap = useRef(null), group = useRef(null), start = useRef(null);
    const [width,setWidth] = useState(700), [zoom,setZoom] = useState(1), [pos,setPos] = useState({x:0,y:0}), [draft,setDraft] = useState(null);
    useEffect(() => {const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width)); observer.observe(wrap.current); return () => observer.disconnect();},[]);
    const height = Math.max(1, Math.min(540, Math.round(width * .6)));
    const fit = Math.min(width / 1000, height / 600);
    const scale = fit * zoom;
    const offset = { x: Math.max(0, (width - 1000 * fit) / 2), y: Math.max(0, (height - 600 * fit) / 2) };
    const point = () => group.current?.getRelativePointerPosition();
    const valid = p => p && p.x >= 0 && p.x <= 1000 && p.y >= 0 && p.y <= 600;
    const rect = (a,b) => ({x:Math.round(Math.min(a.x,b.x)),y:Math.round(Math.min(a.y,b.y)),width:Math.round(Math.abs(a.x-b.x)),height:Math.round(Math.abs(a.y-b.y))});
    const clearDraft = () => { start.current = null; setDraft(null); };
    const down = () => {const p=point(); if(m.mode==='zone' && valid(p)){start.current=p; setDraft(rect(p,p));}};
    const move = () => {const p=point(); if(start.current && p) setDraft(rect(start.current,clamp(p)));};
    const up = () => {const p=point(); if(start.current && p){const r=rect(start.current,clamp(p)); clearDraft(); if(r.width>=10 && r.height>=10) m.addZone(r);}};
    const place = () => {const p=point(); if(valid(p) && (m.mode==='task'||m.mode==='emergency')) m.addTask(p.x,p.y,m.mode==='emergency');};
    const select = (setter, id) => (event) => {
        if (m.mode === 'pan') { event.cancelBubble = true; setter(id); }
    };
    const terrain = <><Rect width={1000} height={600} fill="#102a36"/>{Array.from({length:21},(_,i)=><Line key={'v'+i} points={[i*50,0,i*50,600]} stroke="#244454" strokeWidth={1}/>)}{Array.from({length:13},(_,i)=><Line key={'h'+i} points={[0,i*50,1000,i*50]} stroke="#244454" strokeWidth={1}/>)}<Line points={[520,-40,470,90,500,180,440,280,470,390,400,640]} stroke="#205a78" strokeWidth={65} tension={0.5}/><Line points={[520,-40,470,90,500,180,440,280,470,390,400,640]} stroke="#3980a2" strokeWidth={2} tension={0.5} dash={[12,12]}/>{[[220,130,'NORTH VILLAGE'],[760,150,'EAST VILLAGE'],[780,470,'SOUTH VILLAGE'],[260,300,'WEST VILLAGE']].map(([x,y,name])=><Group key={name} x={x} y={y}><Rect x={-25} y={-18} width={100} height={70} fill="#2a4346" cornerRadius={10}/>{[[0,0],[35,2],[10,30],[48,29]].map(([a,b],i)=><Group key={i} x={a} y={b}><Rect width={20} height={14} fill="#82918a"/><Line points={[-3,0,10,-10,23,0]} closed fill="#536a68"/></Group>)}<Text x={-20} y={55} text={name} fill="#8aa8a9" fontSize={10}/></Group>)}<Rect x={65} y={465} width={135} height={70} cornerRadius={8} stroke="#00D4FF" dash={[7,4]} fill="#183845"/><Text x={82} y={474} text="BASE STATION" fill="#00D4FF" fontSize={11}/>{obstacles.map((o,i)=><Rect key={i} {...o} fill="#56626a" stroke="#819099" cornerRadius={4}/>)}</>;
    const selectedTask = m.tasks.find(({ id }) => id === m.selectedTask);
    const selectedDrone = (m.sim?.drones ?? m.drones).find(({ id }) => id === m.selectedDrone);
    const fleet = m.sim ? m.sim.drones.map(d => ({ ...d, ...d.pos })) : m.drones;
    return <section id="mission-map" className="panel map-panel" aria-labelledby="map-heading">
        <div className="panel-head">
            <div><span className="eyebrow">OPERATIONAL AREA / 01</span><h2 id="map-heading">Virtual environment</h2><p>Fictional terrain · coordinates in metres</p></div>
            <div className="map-tools">
                <button aria-label="Zoom out" title="Zoom out" onClick={() => setZoom(z => Math.max(.6,z/1.2))}><Minus size={15}/></button>
                <button aria-label="Zoom in" title="Zoom in" onClick={() => setZoom(z => Math.min(3,z*1.2))}><Plus size={15}/></button>
                <button aria-label="Fit map" title="Fit map" onClick={() => {setZoom(1);setPos({x:0,y:0});}}><RotateCcw size={15}/></button>
            </div>
        </div>
        <div className="map-hint">{m.mode==='pan'?'Drag to pan · select a marker or zone':m.mode==='zone'
            ?'Drag a rectangle at least 10 × 10 m to create a no-fly zone':'Click or tap the map to place the inspection'}
            {m.mode!=='pan' && <button onClick={() => {clearDraft();m.setMode('pan');}}>Cancel</button>}
        </div>
        <div ref={wrap} className="map-canvas">
            <Stage width={width} height={height} onPointerDown={down} onPointerMove={move} onPointerUp={up}
                onPointerCancel={clearDraft} onPointerLeave={clearDraft} onClick={place} onTap={place}>
                <Layer><Group ref={group} x={pos.x+offset.x} y={pos.y+offset.y} scaleX={scale} scaleY={scale}
                    draggable={m.mode==='pan'} onDragEnd={e=>{if(e.target===group.current)setPos({x:e.target.x()-offset.x,y:e.target.y()-offset.y});}}>
                    {terrain}
                    {m.zones.map(z => <Group key={z.id} onClick={select(m.setSelectedZone,z.id)} onTap={select(m.setSelectedZone,z.id)}>
                        <Rect {...z} fill="rgba(239,68,68,0.22)" stroke={m.selectedZone===z.id?'#fff':'#EF4444'} strokeWidth={2} dash={[8,5]}/>
                        <Text x={z.x+5} y={z.y+5} text="NO FLY" fill="#ffaaaa" fontSize={12}/>
                    </Group>)}
                    {draft && <Rect {...draft} fill="rgba(239,68,68,0.25)" stroke="#EF4444" dash={[8,5]} listening={false}/>}
                    <RouteOverlay plan={m.plan} drones={m.drones} selectedDrone={m.selectedDrone}/>
                    {m.tasks.map(task => {
                        const complete = m.sim?.completed.includes(task.id);
                        return <Group key={task.id} x={task.x} y={task.y} onClick={select(m.setSelectedTask,task.id)} onTap={select(m.setSelectedTask,task.id)}>
                            <Circle radius={m.selectedTask===task.id?15:11} fill={complete?'#15803d':colors[task.priority]} stroke="#e4f5ff" strokeWidth={2}/>
                            <Text x={-5} y={-7} text={complete?'✓':'!'} fill="white" fontStyle="bold" fontSize={15}/>
                            <Text x={15} y={-7} text={task.id} fill="#f1f5f9" fontSize={14} shadowColor="#081421" shadowBlur={3}/>
                        </Group>;
                    })}
                    {fleet.map(drone => <Group key={drone.id} x={drone.x} y={drone.y} onClick={select(m.setSelectedDrone,drone.id)} onTap={select(m.setSelectedDrone,drone.id)}>
                        <RegularPolygon sides={3} radius={drone.id===m.selectedDrone?14:11}
                            fill={['Failed','Stranded'].includes(drone.status)?'#64748b':drone.color} stroke="white" strokeWidth={1.5}/>
                        <Text x={-8} y={14} text={drone.id.slice(-2)} fill="#fff" fontSize={13}/>
                    </Group>)}
                </Group></Layer>
            </Stage>
        </div>
        <div className="legend">
            {Object.entries(colors).map(([priority,color])=><span key={priority}><i style={{background:color}}/>{priority}</span>)}
            <span><i style={{background:'#15803d'}}/>Complete</span><span><i className="zone-key"/>No-fly</span>
            <span><i style={{background:'#56626a'}}/>Obstacle</span><span><i style={{background:'#00D4FF'}}/>Drone / base</span>
            {m.selectedZone && <button className="danger-link" onClick={()=>m.deleteZone(m.selectedZone)}><Trash2 size={14}/> Remove selected zone</button>}
        </div>
        <p className="map-selection">{selectedTask && <>Task: {selectedTask.name} ({selectedTask.x}, {selectedTask.y} m) · </>}
            {selectedDrone && <>Selected drone: {selectedDrone.id} · {selectedDrone.status}</>}
        </p>
    </section>;
    }

