import unittest

from pydantic import ValidationError
from planner import PlanRequest, plan


def drone(id, battery, speed, range_m):
    return dict(id=id, x=100, y=500, battery=battery, speed=speed, range=range_m, sensor="RGB")


def task(id, x, priority="Urgent"):
    return dict(id=id, x=x, y=500, priority=priority, sensor="RGB", duration_s=30)


class OptimizationTests(unittest.TestCase):
    def request(self, **kwargs):
        return PlanRequest(drones=[drone("fast", 70, 20, 4000), drone("efficient", 95, 8, 6000)],
                           tasks=[task("T", 400)], base_x=100, base_y=500, **kwargs)

    def test_weights_change_assignment_and_report_normalized_contributions(self):
        fast = self.request(weights=dict(time=100, energy=0, priority=0))
        efficient = self.request(weights=dict(time=0, energy=65, priority=0))
        self.assertEqual(plan(fast)["decisions"][0]["drone_id"], "fast")
        self.assertEqual(plan(efficient)["decisions"][0]["drone_id"], "efficient")
        result = plan(self.request(weights=dict(time=20, energy=40, priority=20)))
        self.assertEqual(result["weights"], dict(time=0.25, energy=0.5, priority=0.25))
        for candidate in result["decisions"][0]["candidates"]:
            self.assertAlmostEqual(candidate["score"], sum(
                component["contribution"] for component in candidate["score_components"].values()))

    def test_baseline_ignores_weights_and_zero_weights_are_invalid(self):
        weighted = self.request(weights=dict(time=0, energy=0, priority=100))
        base = self.request()
        self.assertEqual(plan(weighted, "baseline")["decisions"], plan(base, "baseline")["decisions"])
        with self.assertRaises(ValidationError):
            self.request(weights=dict(time=0, energy=0, priority=0))

    def test_standalone_diagnostics_distinguish_cumulative_load_from_intrinsic_infeasibility(self):
        request = PlanRequest(drones=[drone("A", 100, 10, 1600)], base_x=100, base_y=500,
                              tasks=[task("T1", 300), task("T2", 600, "High"), task("T3", 800, "Normal")])
        _, cumulative, intrinsic = plan(request)["decisions"]
        self.assertIsNone(cumulative["drone_id"])
        self.assertLess(cumulative["candidates"][0]["remaining_pct"], request.reserve)
        self.assertTrue(cumulative["standalone_candidates"][0]["feasible"])
        self.assertFalse(intrinsic["standalone_candidates"][0]["feasible"])
        self.assertIn("Insufficient battery for return and reserve",
                      intrinsic["standalone_candidates"][0]["reasons"])
