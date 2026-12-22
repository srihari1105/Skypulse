import { INSPECTION_SECONDS, RESERVE, applyPlan, remainingBattery, remainingDistance } from "./simulation.js";
import { apiUrl } from "./api.js";

export function routeRequest({ drones, tasks, zones, obstacles, margin }, mode, sim, weights) {
  const fleet = drones.map(({ id, x, y, speed, range, sensor, status, battery }) => {
    const current = sim?.drones.find((drone) => drone.id === id);
    return {
      id, speed, range, sensor, status,
      x: current?.pos.x ?? x,
      y: current?.pos.y ?? y,
      battery: remainingBattery({ battery, energy: current?.energy }),
    };
  });
  const unfinished = tasks.filter((task) => !sim?.completed.includes(task.id)).map(
    ({ id, name, x, y, priority, sensor, duration_s = INSPECTION_SECONDS }) => ({
      id, name, x, y, priority, sensor,
      duration_s: Math.max(0, duration_s - (sim?.work[id] ?? 0)),
    }),
  );
  return { base_x: 100, base_y: 500, reserve: RESERVE, margin, mode, obstacles, zones, drones: fleet, tasks: unfinished, weights };
}

export function requestReplan(sim, reasons) {
  const resume = sim.request?.resume ?? sim.resumeAfterReplan ??
    (sim.status !== "paused" || !!sim.safetyStop);
  return {
    ...sim, status: "replanning", alert: null,
    request: { resume, reasons: [...new Set([...(sim.request?.reasons ?? []), ...reasons])] },
  };
}

export function applyReplan(sim, plan, config, payload, signature, startedAt) {
  const { drones, obstacles, zones, margin } = config;
  const result = applyPlan(sim, plan, drones, payload.tasks, [...obstacles, ...zones], margin, signature);
  const elapsed = performance.now() - startedAt;
  const count = (sim.replanCount ?? 0) + 1;
  const before = new Map(sim.plan?.decisions?.map(({ task_id, drone_id }) => [task_id, drone_id]));
  const changes = plan.decisions.filter(({ task_id, drone_id }) => !before.has(task_id) || before.get(task_id) !== drone_id)
    .map(({ task_id, drone_id }) => ({
      task: task_id, from: before.has(task_id) ? before.get(task_id) ?? "Unassigned" : "New task",
      to: drone_id ?? "Unassigned",
    }));
  const totalDistance = (state) => state.drones.reduce((sum, drone) =>
    sum + (drone.points?.length ? remainingDistance(drone) : 0), 0);
  const summary = `${sim.time.toFixed(1)}s Replan #${count} (${sim.request.reasons.join("; ")}): ` +
    `${plan.decisions.filter((decision) => decision.drone_id).length}/${payload.tasks.length} unfinished tasks assigned; ` +
    `${elapsed.toFixed(1)} ms total (${plan.runtime_ms.toFixed(1)} ms planner)`;
  return {
    ...result, replanCount: count, replanMs: elapsed,
    replanReview: {
      reasons: sim.request.reasons, changes,
      assignedBefore: payload.tasks.filter(({ id }) => before.get(id)).length,
      assignedAfter: plan.decisions.filter(({ drone_id }) => drone_id).length,
      distanceBefore: totalDistance(sim),
      distanceAfter: result.status === "blocked" ? null : totalDistance(result),
    },
    events: [...sim.events, summary, ...result.events.slice(sim.events.length)],
  };
}

export function applyDisruption(config, { task, zone, batteryDrop, failure }) {
  return {
    ...config,
    tasks: task && !config.tasks.some(({ id }) => id === task.id) ? [...config.tasks, task] : config.tasks,
    zones: zone && !config.zones.some(({ id }) => id === zone.id) ? [...config.zones, zone] : config.zones,
    drones: config.drones.map((drone) => ({
      ...drone,
      battery: batteryDrop?.id === drone.id ? Math.max(0, drone.battery - batteryDrop.points) : drone.battery,
      status: failure === drone.id ? "Failed" : drone.status,
    })),
  };
}

export function disruptionReasons(previous, current) {
  const reasons = [];
  for (const task of current.tasks) {
    const before = previous.tasks.find(({ id }) => id === task.id);
    if (!before && task.priority === "Urgent") reasons.push(`emergency ${task.id} added`);
    if (before && before.priority !== task.priority) reasons.push(`${task.id} priority changed to ${task.priority}`);
  }
  for (const zone of current.zones) {
    if (!previous.zones.some(({ id }) => id === zone.id)) reasons.push(`no-fly zone ${zone.id} added`);
  }
  for (const drone of current.drones) {
    const before = previous.drones.find(({ id }) => id === drone.id);
    if (!before) continue;
    if (drone.battery < before.battery) reasons.push(`${drone.id} battery reduced`);
    if (drone.status === "Failed" && before.status !== "Failed") reasons.push(`${drone.id} failed`);
  }
  return reasons.length ? reasons : ["mission configuration changed"];
}

export async function fetchRoutes(payload, signal) {
  const response = await fetch(apiUrl("plan/routes"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const details = Array.isArray(body?.detail) ?
      body.detail.map(({ loc, msg }) => `${loc.slice(1).join(".")}: ${msg}`).join("; ") : body?.detail;
    throw Error(`Planner returned HTTP ${response.status}${details ? ` — ${details}` : ""}`);
  }
  return response.json();
}
