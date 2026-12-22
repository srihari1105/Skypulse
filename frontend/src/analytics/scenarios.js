import { drones, tasks, zones, obstacles, SENSORS } from "../data/initial.js";

export const DEFAULT_WEIGHTS = { time: 35, energy: 40, priority: 25 };
export const TICK_SECONDS = 0.1;
export const MAX_TICKS = 18000;

const flood = { drones, tasks, zones, obstacles, margin: 10 };

export const scenarios = [
  {
    id: "flood",
    name: "Normal flood inspection",
    description: "The original five-drone, ten-task flood response. The permanent obstacles and the initial no-fly zone remain in place.",
    config: flood,
    disruptions: [],
  },
  {
    id: "emergency",
    name: "Emergency insertion and blocked route",
    description: "At 15 s, an urgent RGB inspection appears and a new no-fly zone blocks the approach to River crossing (T-02).",
    config: flood,
    disruptions: [{
      tick: 150,
      task: { id: "E-01", name: "Urgent levee inspection", x: 210, y: 360, sensor: SENSORS[0], priority: "Urgent" },
      zone: { id: "Z-02", x: 389, y: 149, width: 42, height: 42 },
    }],
  },
  {
    id: "fleet",
    name: "Battery reduction and drone failure",
    description: "At 24 s, D-01 loses 25 battery points and D-02 fails. The surviving fleet must reassign unfinished inspections.",
    config: flood,
    disruptions: [{ tick: 240, batteryDrop: { id: "D-01", points: 25 }, failure: "D-02" }],
  },
];
