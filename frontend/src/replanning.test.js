import test from "node:test";
import assert from "node:assert/strict";
import { createSimulation, step } from "./simulation.js";
import { tracesConflict } from "./separation.js";
import { applyReplan, disruptionReasons, requestReplan, routeRequest } from "./replanning.js";

const base = { x: 100, y: 500 };
const point = (x, y = 500) => ({ x, y });
const drone = (id, pos = base, battery = 100) =>
  ({ id, ...pos, speed: 10, range: 4000, battery, sensor: "RGB", status: "Available" });
const task = (id, pos, priority = "Normal", duration_s = 0) =>
  ({ id, ...pos, duration_s, priority, sensor: "RGB" });
const route = (drone_id, task_ids, waypoints) => ({ drone_id, task_ids, waypoints });
const plan = (...drones) => ({
  drones, runtime_ms: 1,
  decisions: drones.flatMap((d) => d.task_ids.map((task_id) => ({ task_id, drone_id: d.drone_id }))),
});
const fly = (sim, ticks) => {
  for (let i = 0; i < ticks && sim.status === "running"; i++) sim = step(sim);
  return sim;
};

test("compares only simultaneous positions, including head-on, passing and minimum separation", () => {
  const movement = (from, to, start = 0, end = 10) => [{ from, to, start, end }];
  const horizontal = movement(point(0, 50), point(100, 50));
  assert.ok(tracesConflict(horizontal, movement(point(100, 50), point(0, 50))));
  assert.ok(tracesConflict(horizontal, movement(point(50, 0), point(50, 100))));
  assert.equal(tracesConflict(horizontal, movement(point(50, 0), point(50, 100), 8, 18)), false);
  assert.equal(tracesConflict(horizontal, movement(point(0, 80), point(100, 80))), false);
  assert.ok(tracesConflict(horizontal, movement(point(0, 79), point(100, 79))));
});

test("overlapping return routes schedule separation and both drones complete", () => {
  const tasks = [task("a", point(200)), task("b", point(200))];
  const drones = [drone("A"), drone("B")];
  const routes = plan(...drones.map((d, i) => route(d.id, [tasks[i].id], [base, point(200), base])));
  const sim = createSimulation(routes, drones, tasks, [], 0, "initial");
  assert.ok(sim.drones[1].launchAt > 0);
  assert.equal(sim.conflicts, 1);
  assert.equal(sim.resolvedConflicts, 1);
  const finished = fly(sim, 600);
  assert.equal(finished.status, "completed");
  assert.deepEqual(finished.completed, ["a", "b"]);
  assert.deepEqual(finished.completedBy, { a: "A", b: "B" });
  assert.ok(finished.drones.every((drone) => Math.abs(drone.energy - 5) < 1e-7));
});

test("simultaneous disruptions preserve airborne progress and send only unfinished work", () => {
  const original = {
    drones: [drone("A"), drone("B", point(100, 400))],
    tasks: [task("done", point(120)), task("partial", point(150), "Normal", 6)],
    zones: [], obstacles: [], margin: 0,
  };
  const first = plan(route("A", ["done", "partial"], [base, point(120), point(150), base]));
  const flown = fly(createSimulation(first, original.drones, original.tasks, [], 0, "first"), 70);
  const changed = {
    ...original,
    drones: [{ ...original.drones[0], status: "Failed", battery: 80 }, original.drones[1]],
    tasks: [original.tasks[0], { ...original.tasks[1], priority: "High" },
      task("emergency", point(140, 400), "Urgent")],
    zones: [{ id: "Z", x: 120, y: 465, width: 15, height: 20 }],
  };
  const reasons = disruptionReasons(original, changed);
  assert.equal(reasons.length, 5);
  const frozen = requestReplan(flown, reasons);
  assert.strictEqual(step(frozen), frozen);
  const payload = routeRequest(changed, "weighted", frozen);
  assert.deepEqual(payload.tasks.map(({ id }) => id), ["partial", "emergency"]);
  assert.ok(Math.abs(payload.tasks[0].duration_s - 4) < 1e-7);
  assert.equal(payload.drones[0].x, 150);
  assert.equal(payload.drones[0].status, "Failed");
  assert.equal(payload.drones[0].battery, 80 - flown.drones[0].energy);
  const rerouted = plan(route("B", ["emergency", "partial"],
    [point(100, 400), point(140, 400), point(150), base]));
  const next = applyReplan(frozen, rerouted, changed, payload, "second", performance.now());
  assert.equal(next.time, flown.time);
  assert.deepEqual(next.completed, ["done"]);
  assert.equal(next.drones[0].status, "Failed");
  assert.equal(next.drones[0].energy, flown.drones[0].energy);
  assert.equal(next.drones[0].travel, flown.drones[0].travel);
  assert.equal(next.replanCount, 1);
  assert.ok(next.replanMs >= 0);
  const finished = fly(next, 600);
  assert.equal(finished.status, "completed");
  assert.deepEqual(finished.completed, ["done", "emergency", "partial"]);
});

test("airborne delays debit hover energy and insufficient reserve blocks a conflicting plan", () => {
  const tasks = [task("a", point(200)), task("b", point(100, 450), "Normal", 10)];
  const atB = point(100, 400);
  const drones = [drone("A", base, 21), drone("B", atB, 100)];
  const routes = plan(route("A", ["a"], [base, point(200), base]),
    route("B", ["b"], [atB, point(100, 450), base]));
  const frozen = requestReplan({
    time: 10, status: "running", events: [], conflicts: 0, resolvedConflicts: 0,
    completed: [], completedBy: {}, work: {},
    drones: drones.map((d) => ({ ...d, pos: point(d.x, d.y), airborne: true, energy: 0, travel: 0 })),
  }, ["zone added"]);
  const config = { drones, tasks, zones: [], obstacles: [], margin: 0 };
  const apply = (current) => applyReplan(frozen, routes, current, routeRequest(current, "weighted", frozen),
    "new", performance.now());
  const next = apply(config);
  const delay = next.drones[1].launchAt - next.time;
  assert.ok(delay > 0);
  const finished = fly(next, 600);
  assert.equal(finished.status, "completed");
  assert.ok(Math.abs(finished.drones[1].energy - (5 + delay * 0.25)) < 1e-7);
  const blocked = apply({ ...config, drones: drones.map((d) => ({ ...d, battery: 20 })) });
  assert.equal(blocked.status, "blocked");
  assert.match(blocked.alert, /No safe separation schedule/);
  assert.strictEqual(step(blocked), blocked);
});

test("airborne drone with no safe return is stranded without losing the rest of the mission", () => {
  const drones = [drone("A")];
  const tasks = [task("a", point(200))];
  const original = plan(route("A", ["a"], [base, point(200), base]));
  const flown = fly(createSimulation(original, drones, tasks, [], 0, "first"), 50);
  const frozen = requestReplan({ ...flown, status: "paused" }, ["zone appeared"]);
  const config = { drones, tasks, zones: [{ x: 140, y: 490, width: 20, height: 20 }], obstacles: [], margin: 0 };
  const replacement = { ...plan(route("A", [], [])), decisions: [{ task_id: "a", drone_id: null }] };
  const next = applyReplan(frozen, replacement, config, routeRequest(config, "weighted", frozen),
    "new", performance.now());
  assert.equal(next.status, "paused");
  assert.equal(next.drones[0].status, "Stranded");
  assert.deepEqual(next.drones[0].pos, flown.drones[0].pos);
  assert.equal(fly({ ...next, status: "running" }, 1).status, "incomplete");
});
