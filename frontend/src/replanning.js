import { INSPECTION_SECONDS, RESERVE, applyPlan, remainingBattery } from "./simulation.js";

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
  const summary = `${sim.time.toFixed(1)}s Replan #${count} (${sim.request.reasons.join("; ")}): ` +
    `${plan.decisions.filter((decision) => decision.drone_id).length}/${payload.tasks.length} unfinished tasks assigned; ` +
    `${elapsed.toFixed(1)} ms total (${plan.runtime_ms.toFixed(1)} ms planner)`;
  return {
    ...result, replanCount: count, replanMs: elapsed,
    events: [...sim.events, summary, ...result.events.slice(sim.events.length)],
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
  const response = await fetch("http://127.0.0.1:8000/api/plan/routes", {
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
