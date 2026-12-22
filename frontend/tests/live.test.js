import assert from "node:assert/strict";
import test from "node:test";
import { runComparison } from "../src/analytics/comparison.js";
import { DEFAULT_WEIGHTS, scenarios } from "../src/analytics/scenarios.js";
import { demos, pauseAtDemoCheckpoint } from "../src/data/demos.js";
import { applyDisruption, applyReplan, disruptionReasons, requestReplan, routeRequest } from "../src/replanning.js";
import { createSimulation, RESERVE, step } from "../src/simulation.js";

const base = process.env.SKYPULSE_TEST_API_URL ?? "http://127.0.0.1:8000";
const basePoint = { x: 100, y: 500 };

async function call(path, body, signal = AbortSignal.timeout(10000)) {
  return fetch(`${base}/api/${path}`, {
    signal,
    ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
}

async function routes(payload, signal) {
  const response = await call("plan/routes", payload, signal);
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  return result;
}

test("live HTTP health, assignment, baseline, validation and CORS", async () => {
  assert.deepEqual(await (await call("health")).json(), { status: "ok" });
  const payload = routeRequest(demos[0].config, "weighted");
  for (const [path, mode] of [["assign", "weighted"], ["baseline", "baseline"]]) {
    const response = await call(`plan/${path}`, payload);
    assert.equal(response.status, 200);
    const plan = await response.json();
    assert.equal(plan.mode, mode);
    assert.equal(plan.decisions.filter(({ drone_id }) => drone_id).length, 6);
    assert.ok(plan.drones.every(({ waypoints }) => waypoints.length > 1));
  }
  assert.equal((await call("plan/routes", { ...payload, margin: -1 })).status, 422);
  const origin = process.env.SKYPULSE_TEST_FRONTEND_ORIGIN ?? "http://127.0.0.1:5173";
  const preflight = await fetch(`${base}/api/plan/routes`, {
    method: "OPTIONS",
    headers: { Origin: origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" },
  });
  assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
});

for (const demo of demos) {
  test(`${demo.name}: live routing, simulation and scripted checkpoint`, async () => {
    let config = demo.config;
    const initial = await routes(routeRequest(config, "weighted"));
    let sim = createSimulation(initial, config.drones, config.tasks, [...config.obstacles, ...config.zones],
      config.margin, "initial");
    const disruption = demo.disruptions[0];
    for (let ticks = 0; sim.status === "running" && ticks < 6000; ticks++) {
      sim = pauseAtDemoCheckpoint(step(sim), disruption);
      if (!sim.demoCheckpoint) continue;
      assert.equal(sim.time.toFixed(1), "8.0");
      const updated = applyDisruption(config, disruption);
      const frozen = requestReplan({ ...sim, demoCheckpoint: false }, disruptionReasons(config, updated));
      const payload = routeRequest(updated, "weighted", frozen);
      const start = performance.now();
      const replacement = await routes(payload);
      const next = applyReplan(frozen, replacement, updated, payload, "replacement", start);
      assert.equal(next.status, "paused");
      assert.equal(next.time, sim.time);
      assert.deepEqual(next.completed, sim.completed);
      assert.deepEqual(next.drones.map(({ energy }) => energy), sim.drones.map(({ energy }) => energy));
      if (disruption.task) assert.ok(replacement.decisions.some(({ task_id, drone_id }) => task_id === disruption.task.id && drone_id));
      if (disruption.zone) assert.ok(replacement.decisions.some(({ candidates }) => candidates.some(({ reasons }) =>
        reasons.some((reason) => /blocked/.test(reason)))));
      if (disruption.failure) assert.equal(next.drones.find(({ id }) => id === disruption.failure).status, "Failed");
      config = updated;
      sim = { ...next, status: "running" };
      break;
    }
    for (let ticks = 0; sim.status === "running" && ticks < 6000; ticks++) sim = step(sim);
    assert.equal(sim.status, disruption?.zone ? "incomplete" : "completed");
    assert.equal(sim.completed.length, config.tasks.length - Number(!!disruption?.zone));
    assert.equal(sim.replanCount ?? 0, Number(!!disruption));
    assert.ok(sim.conflicts > 0);
    assert.equal(sim.conflicts, sim.resolvedConflicts);
    assert.deepEqual(sim.violations, { separation: 0, route: 0, energy: 0 });
    for (const drone of sim.drones.filter(({ status }) => status !== "Failed")) {
      assert.equal(drone.status, "Completed");
      assert.deepEqual(drone.pos, basePoint);
      assert.ok(drone.battery - drone.energy >= RESERVE);
    }
  });
}

test("all Phase 7 comparisons preserve the benchmark outcomes", async () => {
  const outcomes = [];
  for (const scenario of scenarios) {
    const report = await runComparison(scenario, DEFAULT_WEIGHTS, undefined, routes);
    outcomes.push(report.runs.map(({ measured }) => [measured.completed, measured.elapsedSec, measured.violations]));
  }
  assert.deepEqual(outcomes, [[[7, 210.8, 0], [7, 196.8, 0]],
    [[7, 210.8, 0], [6, 178.5, 0]], [[5, 149.4, 0], [5, 149.4, 0]]]);
});
