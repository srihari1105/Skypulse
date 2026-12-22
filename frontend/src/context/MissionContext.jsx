import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createSimulation, step } from '../simulation';
import { applyReplan, disruptionReasons, fetchRoutes, requestReplan, routeRequest } from '../replanning';
import { drones as seedDrones, tasks as seedTasks, zones as seedZones, obstacles } from '../data/initial';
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
  const [sim, setSim] = useState(null);
  const [simError, setSimError] = useState('');
  const [simSpeed, setSimSpeed] = useState(1);
  const [proposal, setProposal] = useState(null);
  const [planError, setPlanError] = useState('');
  const previous = useRef({ signature, drones, tasks, zones });
  const request = sim?.request ?? proposal;
  const plan = sim
    ? (sim.signature === signature && !sim.request && sim.status !== 'blocked' ? sim.plan : null)
    : (planSnapshot?.signature === signature ? planSnapshot.data : null);

  useLayoutEffect(() => {
    if (previous.current.signature === signature) return;
    const current = { signature, drones, tasks, zones };
    const reasons = disruptionReasons(previous.current, current);
    previous.current = current;
    setPlanSnapshot(null);
    setProposal(null);
    setPlanError('');
    setSimError('');
    setSim((state) => state && requestReplan(state, reasons));
  }, [signature, drones, tasks, zones]);

  useEffect(() => {
    if (!request || (proposal === request && proposal.signature !== signature)) return;
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && previous.current.signature === signature;
    const replanning = sim?.request === request;
    const config = { drones, tasks, zones, obstacles, margin };
    const payload = routeRequest(config, replanning ? 'weighted' : proposal.mode, replanning ? sim : null);
    // Let related edits settle before sending a snapshot; advancing is already stopped.
    const timer = setTimeout(async () => {
      const started = performance.now();
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
        const result = await fetchRoutes(payload, signal);
        if (!current()) return;
        if (replanning) {
          const next = applyReplan(sim, result, config, payload, signature, started);
          setSim((state) => state?.request === request ? next : state);
        } else {
          setPlanSnapshot({ signature, data: result });
        }
      } catch (error) {
        if (!current()) return;
        const message = error.message;
        if (replanning) {
          setSim((state) => state?.request === request ? {
            ...state, request: null, status: 'blocked', alert: `Replanning failed: ${message}`,
            resumeAfterReplan: request.resume,
            events: [...state.events, `${state.time.toFixed(1)}s Replanning failed: ${message}`],
          } : state);
        } else {
          setPlanError(`Could not generate routes: ${message}`);
        }
      } finally {
        if (!replanning && current()) setProposal((state) => state === request ? null : state);
      }
    }, replanning ? 75 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // Each request captures the mission at a frozen tick. Later edits supersede it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, signature]);

  useEffect(() => {
    if (sim?.status !== 'running') return;
    const timer = setInterval(() => setSim((state) => {
      let next = state;
      for (let i = 0; i < simSpeed && next?.status === 'running'; i++) next = step(next);
      return next;
    }), 100);
    return () => clearInterval(timer);
  }, [sim?.status, simSpeed]);

  const generatePlan = (mode) => {
    setPlanSnapshot(null);
    setPlanError('');
    setSimError('');
    setProposal({ mode, signature });
  };
  const startMission = () => {
    try {
      if (plan && !plan.drones.some((drone) => drone.task_ids.length)) throw Error('No tasks assigned');
      setSim(createSimulation(plan, drones, tasks, [...obstacles, ...zones], margin, signature));
      setSimError('');
    } catch (error) {
      setSimError(error.message);
    }
  };
  const pauseMission = () => setSim((state) => state?.status === 'running' ? {
    ...state, status: 'paused', events: [...state.events, `${state.time.toFixed(1)}s Mission paused`],
  } : state);
  const resumeMission = () => setSim((state) => state?.status === 'paused' && !state.safetyStop ? {
    ...state, status: 'running', events: [...state.events, `${state.time.toFixed(1)}s Mission resumed`],
  } : state);
  const retryPlan = () => {
    setSim((state) => state && !state.request ? requestReplan(state, ['operator retry']) : state);
  };
  const resetMission = () => {
    setSim(null);
    setSimError('');
  };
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
    const reset = () => { resetMission(); setDrones(copy(seedDrones)); setTasks(copy(seedTasks)); setZones(copy(seedZones)); setSelectedTask(null); setSelectedZone(null); setSelectedDrone('D-01'); setMode('pan'); record('Mission configuration reset'); };
    return <MissionContext.Provider value={{sim,simError,simSpeed,setSimSpeed,startMission,pauseMission,resumeMission,resetMission,retryPlan,generatePlan,planning:!!request,planError,drones,tasks,zones,plan,margin,setMargin,selectedDrone,setSelectedDrone,selectedTask,setSelectedTask,selectedZone,setSelectedZone,mode,setMode,log,addTask,updateTask,deleteTask,updateDrone,addZone,deleteZone,reset}}>{children}</MissionContext.Provider>;
}
export const useMission = () => useContext(MissionContext);

