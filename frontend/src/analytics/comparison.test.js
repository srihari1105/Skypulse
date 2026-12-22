import assert from "node:assert/strict";
import test from "node:test";
import { comparisonCsv, normalizeWeights, objectiveScore, runComparison } from "./comparison.js";
import { DEFAULT_WEIGHTS } from "./scenarios.js";

const base = { x: 100, y: 500 };
const fast = { id: "D", ...base, battery: 100, speed: 10, range: 1000, sensor: "RGB", status: "Available" };
const task = (id, x, priority) => ({ id, x, y: 500, priority, sensor: "RGB", duration_s: 0 });
const scenario = {
  id: "test",
  config: {
    drones: [fast], tasks: [task("T", 110, "Normal")], obstacles: [], zones: [], margin: 0,
  },
  disruptions: [{ tick: 5, task: task("E", 120, "Urgent"), batteryDrop: { id: "D", points: 10 } }],
};

function response(payload, reject = []) {
  const assigned = payload.tasks.filter(({ id }) => !reject.includes(id));
  const points = [{ x: payload.drones[0].x, y: payload.drones[0].y },
    ...assigned.map(({ x, y }) => ({ x, y })), base];
  const distance = points.slice(1).reduce((total, point, index) => total + Math.abs(point.x - points[index].x), 0);
  return {
    runtime_ms: 2,
    drones: [{ drone_id: "D", task_ids: assigned.map(({ id }) => id), waypoints: points,
      total_m: distance, flight_seconds: distance / fast.speed, energy_pct: distance / 10 }],
    decisions: payload.tasks.map(({ id }) => ({ task_id: id, drone_id: reject.includes(id) ? null : "D" })),
  };
}

test("runs a scripted event at the same tick, with each algorithm retained on replans", async () => {
  const requests = [];
  const result = await runComparison(scenario, DEFAULT_WEIGHTS, undefined, async (payload) => {
    requests.push(payload);
    return response(payload);
  });
  assert.deepEqual(requests.map(({ mode }) => mode), ["weighted", "weighted", "baseline", "baseline"]);
  for (const [first, second] of [[0, 2], [1, 3]]) {
    const { mode, weights, ...input } = requests[first];
    assert.deepEqual({ ...requests[second], mode, weights }, { ...input, mode, weights });
  }
  assert.deepEqual(requests[1].weights, DEFAULT_WEIGHTS);
  assert.equal(requests[3].weights, undefined);
  assert.equal(requests[1].drones[0].x, 105);
  assert.equal(requests[1].drones[0].battery, 89.5);
  for (const run of result.runs) {
    assert.equal(run.plans[1].seconds, 0.5);
    assert.equal(run.measured.completionSec, 4);
    assert.equal(run.measured.completionPct, 100);
    assert.equal(run.measured.coveragePct, 100);
    assert.equal(run.measured.plannerMs, 4);
    assert.equal(run.measured.replans, 1);
    assert.equal(run.estimate.distanceM, 20);
    assert.ok(Math.abs(run.measured.distanceM - 40) < 1e-7);
    assert.ok(Math.abs(run.measured.energyPoints - 4) < 1e-7);
  }
});

test("reports partial coverage and exports distinct estimated and measured fields", async () => {
  const result = await runComparison(scenario, DEFAULT_WEIGHTS, undefined,
    async (payload) => response(payload, ["E"]));
  const { measured, score } = result.runs[0];
  assert.equal(measured.status, "incomplete");
  assert.equal(measured.completionSec, null);
  assert.equal(measured.completionPct, 50);
  assert.equal(measured.coveragePct, 25);
  assert.deepEqual(measured.unassignedIds, ["E"]);
  assert.deepEqual(measured.assignedUnfinishedIds, []);
  assert.ok(score.total < 50);
  const csv = comparisonCsv(result);
  assert.equal(csv.split("\r\n").length, 3);
  assert.match(csv, /"completionSec"/);
  assert.match(csv, /"estimatedDistanceM"/);
  assert.match(csv, /"weighted","incomplete","2","","50","25"/);
  assert.deepEqual(JSON.parse(JSON.stringify(result)).runs[0].measured, measured);
});

test("does not start a second planner after cancellation", async () => {
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(runComparison(scenario, DEFAULT_WEIGHTS, controller.signal, async (payload) => {
    calls++;
    controller.abort();
    return response(payload);
  }), { name: "AbortError" });
  assert.equal(calls, 1);
});

test("weights normalize and scale outcomes without rewarding zero work", () => {
  assert.deepEqual(normalizeWeights({ time: 25, energy: 50, priority: 25 }),
    { time: 0.25, energy: 0.5, priority: 0.25 });
  assert.throws(() => normalizeWeights({ time: 0, energy: 0, priority: 0 }), /at least one/);
  assert.equal(objectiveScore({ completionPct: 0, elapsedSec: 0, energyPoints: 0, coveragePct: 0 },
    { time: 0.25, energy: 0.5, priority: 0.25 }, 100).total, 0);
});
