// Deterministic in-memory simulator; metres, seconds and battery percent.
export const INSPECTION_SECONDS = 30,
  RESERVE = 15,
  SEPARATION = 30;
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
function sweptDistance(a, b, c, d) {
  const x = a.x - c.x,
    y = a.y - c.y,
    vx = b.x - a.x - (d.x - c.x),
    vy = b.y - a.y - (d.y - c.y),
    v = vx * vx + vy * vy,
    t = v ? Math.max(0, Math.min(1, -(x * vx + y * vy) / v)) : 0;
  return Math.hypot(x + t * vx, y + t * vy);
}
function makeDrone(drone, route, tasks, rects, margin) {
  const ids = route?.task_ids ?? [],
    points = route?.waypoints ?? [],
    queue = ids.map((id) => tasks.find((t) => t.id === id));
  if (!ids.length)
    return {
      ...drone,
      pos: { x: drone.x, y: drone.y },
      points: [],
      index: 0,
      queue: [],
      marks: [],
      next: 0,
      status: "Idle",
      energy: 0,
      travel: 0,
      inspectLeft: 0,
    };
  if (
    queue.some((t) => !t) ||
    !points.length ||
    !same(points[0], drone) ||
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
    points
      .slice(1)
      .some((p, i) => rects.some((r) => intersects(points[i], p, r, margin)))
  )
    throw Error(drone.id + ": unsafe route");
  const equivalent =
    pathLength(points) +
    drone.speed * queue.reduce((n, t) => n + service(t), 0);
  if (drone.battery - (100 * equivalent) / drone.range < RESERVE - EPS)
    throw Error(drone.id + ": insufficient reserve");
  return {
    ...drone,
    pos: { ...points[0] },
    points,
    queue,
    marks,
    index: 0,
    next: 0,
    status: "Assigned",
    energy: 0,
    travel: 0,
    inspectLeft: 0,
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
  const fleet = drones.map((d) =>
    makeDrone(
      d,
      plan.drones.find((r) => r.drone_id === d.id),
      tasks,
      rects,
      margin,
    ),
  );
  if (!fleet.some((d) => d.status === "Assigned"))
    throw Error("No tasks assigned");
  return {
    signature,
    plan,
    rects,
    margin,
    drones: fleet,
    completed: [],
    time: 0,
    status: "running",
    events: ["Mission started"],
  };
}
const active = (d) =>
  ["In Flight", "Inspecting", "Returning to Base"].includes(d.status);
function pointSeg(p, a, b) {
  const x = b.x - a.x,
    y = b.y - a.y,
    v = x * x + y * y,
    t = v
      ? Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / v))
      : 0;
  return distance(p, { x: a.x + t * x, y: a.y + t * y });
}
const cross = (a, b, c) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function segDist(a, b, c, d) {
  const ab1 = cross(a, b, c),
    ab2 = cross(a, b, d),
    cd1 = cross(c, d, a),
    cd2 = cross(c, d, b);
  if (ab1 * ab2 < 0 && cd1 * cd2 < 0) return 0;
  return Math.min(
    pointSeg(a, c, d),
    pointSeg(b, c, d),
    pointSeg(c, a, b),
    pointSeg(d, a, b),
  );
}
function advanceDrone(d, dt, rects, margin, events, completed, time) {
  let left = dt,
    trace = [{ ...d.pos }],
    guard = 0;
  const log = (msg) =>
    events.push(`${(time + dt - left).toFixed(1)}s ${d.id}: ${msg}`);
  while (left > EPS && active(d) && guard++ < 1000) {
    if (d.status === "Inspecting") {
      const used = Math.min(left, d.inspectLeft);
      d.inspectLeft -= used;
      d.energy += (100 * d.speed * used) / d.range;
      left -= used;
      if (d.inspectLeft <= EPS) {
        const task = d.queue[d.next++];
        completed.push(task.id);
        log(`completed ${task.id}`);
        d.status = d.next < d.queue.length ? "In Flight" : "Returning to Base";
      }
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
      log("returned to base");
      break;
    }
    const to = d.points[d.index + 1],
      len = distance(d.pos, to);
    if (len < EPS) {
      d.index++;
      continue;
    }
    const moved = Math.min(len, d.speed * left),
      p = {
        x: d.pos.x + ((to.x - d.pos.x) * moved) / len,
        y: d.pos.y + ((to.y - d.pos.y) * moved) / len,
      };
    if (rects.some((r) => intersects(d.pos, p, r, margin)))
      throw Error(d.id + ": route safety violation");
    d.pos = p;
    d.travel += moved;
    d.energy += (100 * moved) / d.range;
    left -= moved / d.speed;
    trace.push(p);
    if (moved >= len - EPS) {
      d.pos = { ...to };
      d.index++;
    }
  }
  if (guard >= 1000 || d.battery - d.energy < RESERVE - EPS)
    throw Error(d.id + ": energy or route constraint");
  if (trace.length === 1) trace.push({ ...d.pos });
  return trace;
}
export function step(s, dt = 0.1) {
  if (s.status !== "running") return s;
  if (!(dt > 0 && dt <= 0.1)) throw Error("Invalid time step");
  const drones = s.drones.map((d) => ({ ...d, pos: { ...d.pos } })),
    completed = [...s.completed],
    events = [...s.events],
    traces = [];
  const launch = drones.find(
    (d) =>
      d.status === "Assigned" &&
      drones
        .filter(active)
        .every((a) => distance(a.pos, d.pos) >= SEPARATION + EPS),
  );
  if (launch) {
    launch.status = "In Flight";
    events.push(`${s.time.toFixed(1)}s ${launch.id}: departed`);
  }
  try {
    for (const d of drones.filter(active))
      traces.push({
        id: d.id,
        path: advanceDrone(d, dt, s.rects, s.margin, events, completed, s.time),
      });
    for (let i = 0; i < traces.length; i++)
      for (let j = i + 1; j < traces.length; j++) {
        const a = traces[i].path,
          b = traces[j].path;
        if (
          a
            .slice(1)
            .some((p, k) =>
              b
                .slice(1)
                .some((q, l) => segDist(a[k], p, b[l], q) < SEPARATION - EPS),
            )
        )
          throw Error(`Separation conflict: ${traces[i].id} / ${traces[j].id}`);
      }
  } catch (e) {
    return {
      ...s,
      status: "paused",
      alert: e.message,
      events: [...s.events, `${s.time.toFixed(1)}s ALERT: ${e.message}`],
    };
  }
  const done = drones.every((d) =>
    ["Idle", "Grounded", "Completed"].includes(d.status),
  );
  if (done) events.push(`${(s.time + dt).toFixed(1)}s Mission completed`);
  return {
    ...s,
    drones,
    completed,
    events,
    time: s.time + dt,
    status: done ? "completed" : "running",
    alert: null,
  };
}
