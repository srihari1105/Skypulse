import test from "node:test";
import assert from "node:assert/strict";
import { createSimulation, step, intersects } from "./simulation.js";
const drone = (id = "D", speed = 10) => ({
  id,
  x: 100,
  y: 500,
  speed,
  range: 4000,
  battery: 100,
  status: "Available",
});
const task = { id: "T", x: 200, y: 500, duration_s: 2 };
const route = {
  drone_id: "D",
  task_ids: ["T"],
  waypoints: [
    { x: 100, y: 500 },
    { x: 200, y: 500 },
    { x: 100, y: 500 },
  ],
};
const make = () =>
  createSimulation({ drones: [route] }, [drone()], [task], [], 0, "snapshot");
test("ordered execution, inspection, energy and return", () => {
  let s = make();
  for (let i = 0; i < 110; i++) s = step(s);
  assert.equal(s.completed.length, 0);
  assert.equal(s.drones[0].status, "Inspecting");
  for (let i = 0; i < 130 && s.status === "running"; i++) s = step(s);
  assert.equal(s.status, "completed");
  assert.deepEqual(s.completed, ["T"]);
  assert.equal(s.drones[0].status, "Completed");
  assert.ok(Math.abs(s.drones[0].travel - 200) < 1e-5);
  assert.ok(Math.abs(s.drones[0].energy - 5.5) < 1e-5);
  assert.deepEqual(s.drones[0].pos, { x: 100, y: 500 });
});
test("pause, resume and speed", () => {
  let a = make(),
    b = createSimulation(
      { drones: [route] },
      [drone("D", 20)],
      [task],
      [],
      0,
      "s",
    );
  for (let i = 0; i < 20; i++) {
    a = step(a);
    b = step(b);
  }
  assert.ok(Math.abs(a.drones[0].pos.x - 120) < 1e-6);
  assert.ok(Math.abs(b.drones[0].pos.x - 140) < 1e-6);
  const paused = { ...a, status: "paused" };
  assert.strictEqual(step(paused), paused);
  assert.ok(step({ ...paused, status: "running" }).time > paused.time);
});
test("route and energy guards", () => {
  assert.ok(
    intersects(
      { x: 0, y: 5 },
      { x: 20, y: 5 },
      { x: 10, y: 0, width: 2, height: 10 },
    ),
  );
  assert.throws(
    () =>
      createSimulation(
        { drones: [route] },
        [drone()],
        [task],
        [{ x: 150, y: 490, width: 10, height: 20 }],
        0,
        "s",
      ),
    /unsafe route/,
  );
  assert.throws(
    () =>
      createSimulation(
        { drones: [route] },
        [{ ...drone(), battery: 16 }],
        [task],
        [],
        0,
        "s",
      ),
    /reserve/,
  );
});
test("staged departures and conflict pause", () => {
  const u = { id: "U", x: 100, y: 400, duration_s: 2 },
    r = {
      drone_id: "E",
      task_ids: ["U"],
      waypoints: [
        { x: 100, y: 500 },
        { x: 100, y: 400 },
        { x: 100, y: 500 },
      ],
    };
  let s = createSimulation(
    { drones: [route, r] },
    [drone(), drone("E")],
    [task, u],
    [],
    0,
    "s",
  );
  s = step(s);
  assert.equal(s.drones[0].status, "In Flight");
  assert.equal(s.drones[1].status, "Assigned");
  for (let i = 0; i < 20; i++) s = step(s);
  assert.equal(s.drones[1].status, "Assigned");
  for (let i = 0; i < 20; i++) s = step(s);
  assert.notEqual(s.drones[1].status, "Assigned");
  const bad = {
    ...s,
    drones: s.drones.map((d) => ({
      ...d,
      pos: { x: 150, y: 500 },
      status: "In Flight",
    })),
  };
  const halted = step(bad);
  assert.equal(halted.status, "paused");
  assert.match(halted.alert, /Separation/);
  assert.equal(halted.time, bad.time);
  assert.deepEqual(halted.violations, { separation: 1, route: 0, energy: 0 });
});
test("ordered queue follows a safe detour and returns", () => {
    const t1 = {id:"T1", x:200, y:500, duration_s:2}, t2 = {id:"T2", x:200, y:400, duration_s:3};
    const r = {drone_id:"D", task_ids:["T1","T2"], waypoints:[{x:100,y:500},{x:100,y:450},{x:200,y:450},{x:200,y:500},{x:200,y:400},{x:100,y:400},{x:100,y:500}]};
    let s = createSimulation({drones:[r]}, [drone()], [t1,t2], [{x:140,y:480,width:20,height:40}], 0, "snapshot");
    for (let i=0; i<210; i++) s=step(s);
    assert.equal(s.drones[0].status, "Inspecting");
    assert.deepEqual(s.completed, []);
    for (let i=0; i<30; i++) s=step(s);
    assert.deepEqual(s.completed, ["T1"]);
    for (let i=0; i<500 && s.status==="running"; i++) s=step(s);
    assert.equal(s.status, "completed");
    assert.deepEqual(s.completed, ["T1","T2"]);
    assert.ok(Math.abs(s.drones[0].travel - 500) < 1e-5);
    assert.ok(Math.abs(s.drones[0].energy - 13.75) < 1e-5);
    assert.deepEqual(s.drones[0].pos, {x:100,y:500});
});
