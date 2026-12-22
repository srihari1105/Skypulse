import { reserveRoutes, tracesConflict } from "./separation.js";

// Deterministic in-memory simulator; metres, seconds and battery percent.
export const INSPECTION_SECONDS = 30,
  RESERVE = 15;
export { SEPARATION } from "./separation.js";
const EPS = 1e-7,
  BASE = { x: 100, y: 500 };
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const same = (a, b) => distance(a, b) < EPS;
export const pathLength = (p) =>
  p.slice(1).reduce((n, q, i) => n + distance(p[i], q), 0);
export function intersects(a, b, r, m = 0) {
  let lo = 0,
    hi = 1,
    dx = b.x - a.x,
    dy = b.y - a.y;
  for (const [p, q] of [
    [-dx, a.x - r.x + m],
    [dx, r.x + r.width + m - a.x],
    [-dy, a.y - r.y + m],
    [dy, r.y + r.height + m - a.y],
  ]) {
    if (Math.abs(p) < EPS) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) lo = Math.max(lo, t);
      else hi = Math.min(hi, t);
      if (lo > hi) return false;
    }
  }
  return true;
}
const service = (t) => t.duration_s ?? INSPECTION_SECONDS;
export function remainingDistance(d) {
  if (d.index >= d.points.length - 1) return 0;
  return (
    distance(d.pos, d.points[d.index + 1]) +
    pathLength(d.points.slice(d.index + 1))
  );
}
export function remainingBattery(drone) {
  return Math.max(0, drone.battery - (drone.energy ?? 0));
}

function makeDrone(drone, route, tasks, rects, margin, previous) {
  const ids = route?.task_ids ?? [],
    points = route?.waypoints ?? [],
    queue = ids.map((id) => tasks.find((t) => t.id === id));
  const pos = previous?.pos ?? { x: drone.x, y: drone.y };
  const airborne = previous?.airborne ?? false;
  const state = {
    ...drone, pos, airborne, points: [], queue: [], marks: [], index: 0,
    next: 0, inspectLeft: 0, energy: previous?.energy ?? 0,
    travel: previous?.travel ?? 0,
    status: ["Completed", "Stranded"].includes(previous?.status) ? previous.status : "Idle",
  };
  if (drone.status === "Failed") return { ...state, airborne: false, status: "Failed" };
  if (!ids.length && !airborne) return state;
  if (!points.length && airborne && !ids.length) {
    return { ...state, airborne: false, status: "Stranded" };
  }
  if (
    queue.some((t) => !t) ||
    !points.length ||
    !same(points[0], pos) ||
    !same(points.at(-1), BASE) ||
    !(drone.speed > 0 && drone.range > 0)
  )
    throw Error(drone.id + ": invalid route or drone");
  let start = 0;
  const marks = queue.map((t) => {
    const i = points.findIndex((p, j) => j >= start && same(p, t));
    if (i < 0) throw Error(drone.id + ": task missing from route");
    start = i;
    return i;
  });
  if (
    points.some(
      (p) =>
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.y) ||
        p.x < 0 ||
        p.x > 1000 ||
        p.y < 0 ||
        p.y > 600,
    ) ||
    (points.length === 1 && rects.some((r) => intersects(pos, pos, r, margin))) ||
    points
      .slice(1)
      .some((p, i) => rects.some((r) => intersects(points[i], p, r, margin)))
  )
    throw Error(drone.id + ": unsafe route");
  const equivalent =
    pathLength(points) +
    drone.speed * queue.reduce((n, t) => n + service(t), 0);
  const energyPerSecond = (100 * drone.speed) / drone.range;
  const spare = remainingBattery(state) - (100 * equivalent) / drone.range - RESERVE;
  if (spare < -EPS)
    throw Error(drone.id + ": insufficient reserve");
  return {
    ...state, points, queue, marks,
    status: airborne ? "Holding" : "Assigned",
    maxDelay: airborne ? Math.max(0, spare / energyPerSecond) : Infinity,
  };
}

function routeTrace(drone) {
  const trace = [];
  let time = 0;
  let task = 0;
  function add(from, to, duration) {
    trace.push({ from, to, start: time, end: time + duration });
    time += duration;
  }
  for (const [index, point] of drone.points.entries()) {
    while (drone.marks[task] === index) add(point, point, service(drone.queue[task++]));
    const next = drone.points[index + 1];
    if (next) add(point, next, distance(point, next) / drone.speed);
  }
  if (!trace.length) add(drone.pos, drone.pos, 0);
  return trace;
}

export function applyPlan(sim, plan, drones, tasks, rects, margin, signature) {
  const fleet = drones.map((drone) => makeDrone(
    drone, plan.drones.find((route) => route.drone_id === drone.id), tasks, rects, margin,
    sim.drones.find((current) => current.id === drone.id),
  ));
  const schedule = reserveRoutes(fleet.filter((drone) => drone.points.length).map((drone) => ({
    id: drone.id, airborne: drone.airborne, maxDelay: drone.maxDelay, trace: routeTrace(drone),
  })));
  const events = [...sim.events];
  const log = (message) => events.push(`${sim.time.toFixed(1)}s ${message}`);
  if (!schedule.slots) log(`Separation unresolved: no safe slot for ${schedule.blockedDrone}`);
  for (const pair of schedule.conflicts) {
    if (schedule.slots) log(`Separation resolved by scheduling: ${pair}`);
  }
  for (const drone of fleet) {
    const slot = schedule.slots?.find(({ id }) => id === drone.id);
    if (slot) {
      drone.launchAt = sim.time + slot.delay;
      if (slot.delay) log(`${drone.id}: ${drone.airborne ? "holding" : "departure delayed"} ${slot.delay}s`);
    }
    if (drone.status === "Failed" || drone.status === "Stranded") {
      const reasons = plan.drones.find((route) => route.drone_id === drone.id)?.failure_reasons;
      log(`${drone.id}: ${drone.status}${reasons?.length ? ` (${reasons.join("; ")})` : ""}`);
    }
  }
  const unresolved = !schedule.slots;
  return {
    ...sim, signature, plan, rects, margin, drones: fleet, events,
    request: null,
    safetyStop: false,
    resumeAfterReplan: unresolved ? sim.request?.resume : undefined,
    status: unresolved ? "blocked" : sim.request?.resume === false ? "paused" : "running",
    alert: unresolved ? `No safe separation schedule for ${schedule.blockedDrone}. Change the scenario or retry replanning.` : null,
    conflicts: sim.conflicts + schedule.conflicts.length,
    resolvedConflicts: sim.resolvedConflicts + (unresolved ? 0 : schedule.conflicts.length),
  };
}

export function createSimulation(
  plan,
  drones,
  tasks,
  rects,
  margin,
  signature,
) {
  if (!plan?.drones) throw Error("Generate routes first");
  return applyPlan({
    drones: [],
    completed: [], completedBy: {}, work: {},
    time: 0,
    events: ["Mission started"],
    conflicts: 0, resolvedConflicts: 0, violations: { separation: 0, route: 0, energy: 0 },
  }, plan, drones, tasks, rects, margin, signature);
}

class ConstraintViolation extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}
const active = (d) =>
  ["In Flight", "Inspecting", "Returning to Base"].includes(d.status);
function advanceDrone(d, dt, simulation, updates) {
  const { rects, margin, time } = simulation;
  const { events, completed, completedBy, work } = updates;
  const trace = [];
  let elapsed = 0;
  const log = (message) => events.push(`${(time + elapsed).toFixed(1)}s ${d.id}: ${message}`);
  const add = (to, duration) => {
    trace.push({ from: d.pos, to, start: elapsed, end: elapsed + duration });
    elapsed += duration;
    d.pos = to;
  };
  if (["Assigned", "Holding"].includes(d.status)) {
    const wait = Math.max(0, Math.min(dt, d.launchAt - time));
    if (d.airborne && wait) {
      add(d.pos, wait);
      d.energy += (100 * d.speed * wait) / d.range;
    }
    elapsed = wait;
    if (d.launchAt <= time + dt + EPS) {
      log(d.airborne ? "resumed route" : "departed");
      d.airborne = true;
      d.status = d.queue.length ? "In Flight" : "Returning to Base";
    }
  }
  let guard = 0;
  while (active(d) && guard++ < 1000) {
    if (d.status === "Inspecting") {
      const task = d.queue[d.next];
      const used = Math.min(Math.max(0, dt - elapsed), d.inspectLeft);
      if (used) add(d.pos, used);
      work[task.id] = (work[task.id] ?? 0) + used;
      d.inspectLeft -= used;
      d.energy += (100 * d.speed * used) / d.range;
      if (d.inspectLeft > EPS) break;
      d.next++;
      completed.push(task.id);
      completedBy[task.id] = d.id;
      log(`completed ${task.id}`);
      d.status = d.next < d.queue.length ? "In Flight" : "Returning to Base";
      continue;
    }
    if (d.next < d.queue.length && d.index === d.marks[d.next]) {
      d.status = "Inspecting";
      d.inspectLeft = service(d.queue[d.next]);
      log(`inspecting ${d.queue[d.next].id}`);
      continue;
    }
    if (d.index >= d.points.length - 1) {
      d.status = "Completed";
      d.airborne = false;
      log("returned to base");
      break;
    }
    if (dt - elapsed <= EPS) break;
    const to = d.points[d.index + 1],
      len = distance(d.pos, to);
    if (len < EPS) {
      d.index++;
      continue;
    }
    const moved = Math.min(len, d.speed * (dt - elapsed)),
      p = moved >= len - EPS ? to : {
        x: d.pos.x + ((to.x - d.pos.x) * moved) / len,
        y: d.pos.y + ((to.y - d.pos.y) * moved) / len,
      };
    if (rects.some((r) => intersects(d.pos, p, r, margin)))
      throw new ConstraintViolation("route", d.id + ": route safety violation");
    add(p, moved / d.speed);
    d.travel += moved;
    d.energy += (100 * moved) / d.range;
    if (moved >= len - EPS) d.index++;
  }
  if (guard >= 1000) throw new ConstraintViolation("route", d.id + ": route advance limit");
  if ((trace.length || active(d)) && d.battery - d.energy < RESERVE - EPS)
    throw new ConstraintViolation("energy", d.id + ": reserve violation");
  if (!trace.length && (active(d) || d.airborne)) add(d.pos, 0);
  return trace;
}
export function step(s, dt = 0.1) {
  if (s.status !== "running") return s;
  if (!(dt > 0 && dt <= 0.1)) throw Error("Invalid time step");
  const drones = s.drones.map((d) => ({ ...d }));
  const updates = {
    completed: [...s.completed], completedBy: { ...s.completedBy },
    events: [...s.events], work: { ...s.work },
  };
  try {
    const traces = drones.map((drone) => ({
      id: drone.id, path: advanceDrone(drone, dt, s, updates),
    }));
    for (let i = 0; i < traces.length; i++)
      for (let j = i + 1; j < traces.length; j++) {
        if (tracesConflict(traces[i].path, traces[j].path)) {
          throw new ConstraintViolation("separation", `Separation conflict: ${traces[i].id} / ${traces[j].id}`);
        }
      }
  } catch (e) {
    if (!(e instanceof ConstraintViolation)) throw e;
    const violations = { ...s.violations, [e.kind]: (s.violations?.[e.kind] ?? 0) + 1 };
    return {
      ...s,
      status: "paused",
      safetyStop: true,
      alert: e.message,
      conflicts: s.conflicts + Number(e.kind === "separation"),
      violations,
      events: [...s.events, `${s.time.toFixed(1)}s ALERT: ${e.message}`],
    };
  }
  const done = drones.every((d) =>
    ["Idle", "Failed", "Stranded", "Completed"].includes(d.status),
  );
  const incomplete = s.plan.decisions?.some((decision) => !decision.drone_id) ||
    drones.some((drone) => drone.status === "Stranded");
  const status = done ? (incomplete ? "incomplete" : "completed") : "running";
  if (done) updates.events.push(`${(s.time + dt).toFixed(1)}s Mission ${status}`);
  return {
    ...s,
    ...updates,
    drones,
    time: s.time + dt,
    status,
    alert: null,
  };
}
