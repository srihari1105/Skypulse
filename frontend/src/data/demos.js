import { obstacles, zones, SENSORS } from "./initial.js";

const drones = [
  ["D-01", 95, 96, 18, 6500, 0, "#22d3ee"],
  ["D-02", 120, 86, 16, 6200, 1, "#a78bfa"],
  ["D-03", 150, 90, 15, 6600, 2, "#34d399"],
  ["D-04", 175, 90, 17, 7000, 0, "#f472b6"],
].map(([id, x, battery, speed, range, sensor, color]) => ({
  id, name: `Drone ${id.slice(2)}`, x, y: 500, battery, speed, range, sensor: SENSORS[sensor],
  color, status: "Available",
}));

const tasks = [
  ["F-01", "Levee inspection", 220, 360, "Urgent", 0],
  ["F-02", "Shelter thermal sweep", 310, 410, "High", 1],
  ["F-03", "Ridge elevation survey", 320, 180, "High", 2],
  ["F-04", "Northern access road", 190, 230, "Normal", 0],
  ["F-05", "Riverside survey", 510, 390, "High", 0],
  ["F-06", "Supply station thermal scan", 420, 420, "Normal", 1],
].map(([id, name, x, y, priority, sensor]) => ({
  id, name, x, y, priority, sensor: SENSORS[sensor], duration_s: 12,
}));

const config = { drones, tasks, zones, obstacles, margin: 10 };

export const demos = [
  {
    id: "demo-flood", name: "Normal flood inspection",
    description: "Inspect six sites, then watch the fleet return to base. Check the reserve and separation events.",
    config, disruptions: [],
  },
  {
    id: "demo-emergency", name: "Emergency insertion",
    description: "At 8.0 s the mission pauses. Insert an urgent levee inspection and inspect the new assignment.",
    action: "Insert scripted emergency",
    config, disruptions: [{
      tick: 80, task: { id: "F-E1", name: "Emergency levee breach", x: 160, y: 320,
        priority: "Urgent", sensor: SENSORS[0], duration_s: 12 },
    }],
  },
  {
    id: "demo-blocked", name: "Blocked route",
    description: "At 8.0 s the mission pauses. Close a corridor near the supply station and inspect the replacement routes.",
    action: "Close scripted corridor",
    config, disruptions: [{ tick: 80, zone: { id: "F-Z1", x: 335, y: 380, width: 45, height: 65 } }],
  },
  {
    id: "demo-failure", name: "Drone failure",
    description: "At 8.0 s the mission pauses. Fail RGB drone D-01 and watch the surviving fleet take its unfinished work.",
    action: "Fail scripted drone",
    config, disruptions: [{ tick: 80, failure: "D-01" }],
  },
];

export function pauseAtDemoCheckpoint(sim, change) {
  if (!change || sim.status !== "running" || Math.round(sim.time * 10) < change.tick) return sim;
  return {
    ...sim, status: "paused", demoCheckpoint: true,
    events: [...sim.events, `${sim.time.toFixed(1)}s Guided checkpoint: apply the scripted disruption`],
  };
}
