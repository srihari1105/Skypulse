import {createContext, useContext, useState,useLayoutEffect} from 'react';
import {drones as seedDrones, tasks as seedTasks, zones as seedZones} from '../data/initial';
const MissionContext = createContext(null);
const copy = value => structuredClone(value);
const id = prefix => `${prefix}-${crypto.randomUUID().slice(0,8)}`;
export function MissionProvider({children}) {
    const [drones,setDrones] = useState(() => copy(seedDrones));
    const [tasks,setTasks] = useState(() => copy(seedTasks));
    const [zones,setZones] = useState(() => copy(seedZones));
  const [planSnapshot,setPlanSnapshot] = useState(null);
  const [margin,setMargin] = useState(10);
  const signature = JSON.stringify([drones,tasks,zones,margin]);
  const plan = planSnapshot?.signature === signature ? planSnapshot.data : null;
  useLayoutEffect(() => { setPlanSnapshot(null); }, [drones,tasks,zones,margin]);
    const [selectedDrone,setSelectedDrone] = useState('D-01');
    const [selectedTask,setSelectedTask] = useState(null);
    const [selectedZone,setSelectedZone] = useState(null);
    const [mode,setMode] = useState('pan');
    const [log,setLog] = useState(() => [{id:id('L'), time:new Date().toLocaleTimeString(), message:'System initialized'}]);
    const record = message => setLog(items => [{id:id('L'),time:new Date().toLocaleTimeString(),message},...items]);
    const addTask = (x,y,emergency=false) => { const task={id:id('T'), name:emergency?'Emergency inspection':'New inspection', x:Math.round(x), y:Math.round(y), priority:emergency?'Urgent':'Normal', sensor:'RGB Camera', status:'Pending', assignedDroneId:null}; setTasks(items => [...items,task]); setSelectedTask(task.id); setMode('pan'); record(`${task.priority} inspection task added`); };
    const updateTask = (taskId,patch) => { setTasks(items => items.map(t => t.id===taskId?{...t,...patch}:t)); if(patch.priority) record(`Task ${taskId} priority changed to ${patch.priority}`); if(patch.sensor) record(`Task ${taskId} sensor changed to ${patch.sensor}`); };
    const deleteTask = taskId => { setTasks(items => items.filter(t => t.id!==taskId)); setDrones(items => items.map(d => ({...d,assignedTasks:d.assignedTasks.filter(t => t!==taskId)}))); setSelectedTask(null); record(`Task ${taskId} deleted`); };
    const updateDrone = (droneId,patch) => { setDrones(items => items.map(d => d.id===droneId?{...d,...patch}:d)); record(`Drone ${droneId} ${patch.battery!==undefined?'battery':'configuration'} updated`); };
    const addZone = geometry => { const zone={id:id('Z'),...geometry}; setZones(items => [...items,zone]); setSelectedZone(zone.id); setMode('pan'); record('Restricted zone created'); };
    const deleteZone = zoneId => { setZones(items => items.filter(z => z.id!==zoneId)); setSelectedZone(null); record(`Restricted zone ${zoneId} removed`); };
    const reset = () => { setDrones(copy(seedDrones)); setTasks(copy(seedTasks)); setZones(copy(seedZones)); setSelectedTask(null); setSelectedZone(null); setSelectedDrone('D-01'); setMode('pan'); record('Mission configuration reset'); };
    return <MissionContext.Provider value={{drones,tasks,zones,plan,setPlanSnapshot,signature,margin,setMargin,selectedDrone,setSelectedDrone,selectedTask,setSelectedTask,selectedZone,setSelectedZone,mode,setMode,log,addTask,updateTask,deleteTask,updateDrone,addZone,deleteZone,reset}}>{children}</MissionContext.Provider>;
}
export const useMission = () => useContext(MissionContext);

