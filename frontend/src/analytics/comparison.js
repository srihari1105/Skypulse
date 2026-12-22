import { applyReplan, disruptionReasons, fetchRoutes, requestReplan, routeRequest } from "../replanning.js";
import { createSimulation, remainingBattery, step } from "../simulation.js";
import { MAX_TICKS, TICK_SECONDS } from "./scenarios.js";

const priorityPoints = { Urgent: 3, High: 2, Normal: 1 };
const modes = ["weighted", "baseline"];
const sum = (values) => values.reduce((total, value) => total + value, 0);
const ratio = (numerator, denominator) => denominator ? numerator / denominator : 0;
const seconds = (tick) => Number((tick * TICK_SECONDS).toFixed(1));
const landed = (status) => status === "completed" || status === "incomplete";

export function normalizeWeights(weights) {
  const values = [weights.time, weights.energy, weights.priority];
  const total = sum(values);
  if (!values.every((value) => Number.isFinite(value) && value >= 0 && value <= 100) || !total)
    throw Error("Enter weights from 0 to 100, with at least one above zero.");
  return { time: weights.time / total, energy: weights.energy / total, priority: weights.priority / total };
}

function disrupt(config, change) {
  const { task, zone, batteryDrop, failure } = change;
  return {
    ...config,
    tasks: task ? [...config.tasks, task] : config.tasks,
    zones: zone ? [...config.zones, zone] : config.zones,
    drones: config.drones.map((drone) => ({
      ...drone,
      battery: batteryDrop?.id === drone.id ? Math.max(0, drone.battery - batteryDrop.points) : drone.battery,
      status: failure === drone.id ? "Failed" : drone.status,
    })),
  };
}

function estimate(plan) {
  // Initial plans do not launch aircraft with no assignments.
  const launched = plan.drones.filter((drone) => drone.task_ids.length && drone.waypoints.length);
  return {
    assigned: plan.decisions.filter((decision) => decision.drone_id).length,
    tasks: plan.decisions.length,
    maxFlightSec: Math.max(0, ...launched.map((drone) => drone.flight_seconds)),
    energyPoints: sum(launched.map((drone) => drone.energy_pct)),
    distanceM: sum(launched.map((drone) => drone.total_m)),
  };
}

function metrics(sim, config, scenario, initial, attempts, applied, tick) {
  const tasks = [...scenario.config.tasks, ...scenario.disruptions.flatMap(({ task }) => task ? [task] : [])];
  const completed = tasks.filter((task) => sim.completed.includes(task.id));
  const unassigned = sim.plan.decisions.filter((decision) => !decision.drone_id && !sim.completed.includes(decision.task_id));
  const assignedUnfinished = config.tasks.filter((task) =>
    !sim.completed.includes(task.id) && !unassigned.some((decision) => decision.task_id === task.id));
  return {
    status: sim.status,
    elapsedSec: seconds(tick),
    completionSec: sim.status === "completed" ? seconds(tick) : null,
    completed: completed.length,
    tasks: tasks.length,
    completionPct: 100 * ratio(completed.length, tasks.length),
    coveragePct: 100 * ratio(sum(completed.map((task) => priorityPoints[task.priority])),
      sum(tasks.map((task) => priorityPoints[task.priority]))),
    energyPoints: sum(sim.drones.map((drone) => drone.energy)),
    distanceM: sum(sim.drones.map((drone) => drone.travel)),
    violations: sum(Object.values(sim.violations)),
    violationsByType: sim.violations,
    detected: sim.conflicts,
    resolved: sim.resolvedConflicts,
    initialPlannerMs: initial.runtime_ms,
    plannerMs: initial.runtime_ms + sum(attempts.map((stage) => stage.plan.runtime_ms)),
    replanMs: sum(attempts.map((stage) => stage.runtimeMs)),
    replans: attempts.length,
    disruptionsApplied: applied,
    unassigned: unassigned.length,
    unassignedIds: unassigned.map((decision) => decision.task_id),
    assignedUnfinishedIds: assignedUnfinished.map((task) => task.id),
    notIntroducedIds: tasks.filter((task) => !config.tasks.some(({ id }) => id === task.id)).map(({ id }) => id),
    alert: sim.alert ?? null,
  };
}

export function objectiveScore(result, weights, startingBattery) {
  const completion = result.completionPct / 100;
  const values = {
    time: 100 * completion / (1 + result.elapsedSec / 300),
    energy: 100 * completion * Math.max(0, 1 - ratio(result.energyPoints, startingBattery)),
    priority: result.coveragePct,
  };
  const components = Object.fromEntries(Object.entries(values).map(([key, value]) =>
    [key, { value, contribution: value * weights[key] }]));
  return { components, total: sum(Object.values(components).map(({ contribution }) => contribution)) };
}

async function evaluate(scenario, mode, settings, weights, signal, planner) {
  const modeWeights = mode === "weighted" ? settings : undefined;
  let config = scenario.config;
  let signature = "initial";
  signal.throwIfAborted();
  const initial = await planner(routeRequest(config, mode, null, modeWeights), signal);
  signal.throwIfAborted();
  let sim = createSimulation(initial, config.drones, config.tasks, [...config.obstacles, ...config.zones],
    config.margin, signature);
  let tick = 0;
  let applied = 0;
  const attempts = [];
  const progress = [{ seconds: 0, completed: 0 }];
  while (tick <= MAX_TICKS) {
    signal.throwIfAborted();
    const next = scenario.disruptions[applied];
    if (sim.status === "paused" || sim.status === "blocked") break;
    if (next?.tick === tick) {
      const updated = disrupt(config, next);
      const reasons = disruptionReasons(config, updated);
      const frozen = requestReplan(sim, reasons);
      const payload = routeRequest(updated, mode, frozen, modeWeights);
      const started = performance.now();
      const plan = await planner(payload, signal);
      signal.throwIfAborted();
      signature = `disruption-${++applied}`;
      sim = applyReplan(frozen, plan, updated, payload, signature, started);
      attempts.push({ seconds: seconds(tick), reasons, runtimeMs: sim.replanMs, plan });
      config = updated;
      if (sim.status !== "running") break;
    }
    if (landed(sim.status)) {
      if (!next || next.tick <= tick || next.tick > MAX_TICKS) break;
      // A landed fleet is idle until the next scripted incident.
      tick = next.tick;
      sim = { ...sim, time: seconds(tick) };
      continue;
    }
    if (tick === MAX_TICKS) {
      sim = { ...sim, status: "timed out", alert: "Simulation reached the 1,800 s evaluation horizon." };
      break;
    }
    const advanced = step(sim, TICK_SECONDS);
    if (advanced.status !== "paused") tick++;
    if (advanced.completed.length !== sim.completed.length) {
      progress.push({ seconds: seconds(tick), completed: advanced.completed.length });
    }
    sim = advanced;
    if (sim.status === "running" && tick % 500 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (progress.at(-1).seconds !== seconds(tick))
    progress.push({ seconds: seconds(tick), completed: sim.completed.length });
  const measured = metrics(sim, config, scenario, initial, attempts, applied, tick);
  return {
    mode, measured, score: objectiveScore(measured, weights, sum(scenario.config.drones.map((drone) => drone.battery))),
    estimate: estimate(initial), progress, plans: [{ seconds: 0, plan: initial }, ...attempts],
    events: sim.events, completedBy: sim.completedBy,
    fleet: sim.drones.map((drone) => ({
      id: drone.id, status: drone.status, position: drone.pos, energyPoints: drone.energy,
      distanceM: drone.travel, remainingBattery: remainingBattery(drone),
    })),
  };
}

export async function runComparison(scenario, settings, signal = new AbortController().signal, planner = fetchRoutes) {
  const weights = normalizeWeights(settings);
  const runs = [];
  for (const mode of modes) runs.push(await evaluate(scenario, mode, settings, weights, signal, planner));
  return { schemaVersion: 1, scenario, settings, weights, runs };
}

export const measuredFields = [
  { key: "elapsedSec", label: "Elapsed mission time", unit: "s", lower: true },
  { key: "completionSec", label: "Full mission completion time", unit: "s", lower: true },
  { key: "completionPct", label: "Task completion", unit: "%" },
  { key: "coveragePct", label: "Priority-weighted coverage", unit: "%" },
  { key: "energyPoints", label: "Fleet energy used", unit: "pp", lower: true },
  { key: "distanceM", label: "Distance travelled", unit: "m", lower: true },
  { key: "violations", label: "Constraint violations (stopped ticks)", lower: true },
  { key: "detected", label: "Conflicts detected" },
  { key: "resolved", label: "Conflicts resolved" },
  { key: "unassigned", label: "Unassigned at end", lower: true },
  { key: "initialPlannerMs", label: "Initial planner runtime", unit: "ms", lower: true },
  { key: "plannerMs", label: "Total planner runtime", unit: "ms", lower: true },
  { key: "replanMs", label: "Replanning runtime (end to end)", unit: "ms", lower: true },
];

function quote(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

export function comparisonCsv(report) {
  const keys = measuredFields.map(({ key }) => key);
  const columns = ["scenario", "algorithm", "status", ...keys, "completed", "tasks", "replans", "disruptionsApplied",
    "unassignedIds", "assignedUnfinishedIds", "notIntroducedIds", "timeWeight", "energyWeight", "priorityWeight", "objective",
    "timeContribution", "energyContribution", "priorityContribution", "estimatedAssigned", "estimatedMaxFlightSec",
    "estimatedEnergyPoints", "estimatedDistanceM"];
  const rows = report.runs.map(({ mode, measured, score, estimate }) => [
    report.scenario.id, mode, measured.status, ...keys.map((key) => measured[key]),
    measured.completed, measured.tasks, measured.replans, measured.disruptionsApplied,
    measured.unassignedIds.join("; "), measured.assignedUnfinishedIds.join("; "), measured.notIntroducedIds.join("; "),
    report.weights.time, report.weights.energy, report.weights.priority, score.total,
    score.components.time.contribution, score.components.energy.contribution, score.components.priority.contribution,
    estimate.assigned, estimate.maxFlightSec, estimate.energyPoints, estimate.distanceM,
  ]);
  return [columns, ...rows].map((row) => row.map(quote).join(",")).join("\r\n");
}
