import unittest

from main import routes
from planner import PlanRequest


def drone(id, x, y, battery=100, status="Available"):
    return dict(id=id, x=x, y=y, battery=battery, speed=10, range=4000,
                sensor="RGB", status=status)


def task(id, x, y, priority="Normal"):
    return dict(id=id, name=id, x=x, y=y, priority=priority, sensor="RGB", duration_s=2)


def replan(drones, tasks, zones=()):
    return routes(PlanRequest(drones=drones, tasks=tasks, zones=list(zones),
                              base_x=100, base_y=500, mode="weighted"))


class ReplanningTests(unittest.TestCase):
    def test_emergency_and_priority_use_live_position_and_remaining_battery(self):
        result = replan([drone("A", 114.6, 500, 70)],
                        [task("normal", 400, 440), task("raised", 320, 440, "High"),
                         task("emergency", 200, 440, "Urgent")])
        self.assertEqual([d["task_id"] for d in result["decisions"]],
                         ["emergency", "raised", "normal"])
        route, = result["drones"]
        self.assertEqual(route["waypoints"][0], {"x": 114.6, "y": 500})
        self.assertAlmostEqual(route["remaining_pct"], 70 - route["energy_pct"])
        self.assertGreaterEqual(route["remaining_pct"], 15)

    def test_simultaneous_zone_depletion_and_failure_reassign_unfinished_work(self):
        target = task("unfinished", 420, 500, "Urgent")
        result = replan([drone("failed", 300, 500, status="Failed"),
                         drone("low", 400, 500, 16), drone("spare", 110, 500)],
                        [target], [dict(x=230, y=465, width=50, height=70)])
        decision, = result["decisions"]
        self.assertEqual(decision["drone_id"], "spare")
        rejected = {c["drone_id"]: c["reasons"] for c in decision["candidates"]}
        self.assertIn("Drone is not available", rejected["failed"])
        self.assertIn("Insufficient battery for return and reserve", rejected["low"])
        route = next(d for d in result["drones"] if d["drone_id"] == "spare")
        self.assertGreater(route["total_m"], 630)
        self.assertTrue(any(p["y"] != 500 for p in route["waypoints"]))
        self.assertEqual(route["waypoints"][-1], {"x": 100, "y": 500})

    def test_live_position_inside_new_zone_has_no_safe_route(self):
        result = replan([drone("A", 250, 500)], [task("unfinished", 420, 500)],
                        [dict(x=230, y=465, width=50, height=70)])
        self.assertIsNone(result["decisions"][0]["drone_id"])
        self.assertEqual(result["drones"][0]["waypoints"], [])
        self.assertIn("blocked", " ".join(result["drones"][0]["failure_reasons"]))
