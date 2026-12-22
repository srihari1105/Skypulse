import unittest
from planner import PlanRequest, plan
def drone(**kw):
    return dict(id='D', x=0, y=0, battery=100, speed=10, range=1000, sensor='RGB', **kw)
def task(id, x, priority='Normal', sensor='RGB'):
    return dict(id=id, name=id, x=x, y=0, priority=priority, sensor=sensor, duration_s=0)
def run(drones, tasks, mode):
    return plan(PlanRequest(drones=drones,tasks=tasks,base_x=0,base_y=0),mode)
class PlannerTests(unittest.TestCase):
    def test_normal(self):
        for mode in ('weighted','baseline'):
            r=run([drone()],[task('T',100)],mode)
            self.assertEqual(r['decisions'][0]['drone_id'],'D')
            self.assertTrue(r['decisions'][0]['explanation'])
            self.assertAlmostEqual(r['drones'][0]['total_m'],200)
            self.assertAlmostEqual(r['drones'][0]['remaining_pct'],80)
    def test_urgent_first(self):
        for mode in ('weighted','baseline'):
            r=run([drone()],[task('normal',50),task('urgent',100,'Urgent')],mode)
            self.assertEqual(r['decisions'][0]['task_id'],'urgent')
    def test_low_battery_and_return(self):
        for mode in ('weighted','baseline'):
            d={**drone(),'battery':20}
            r=run([d],[task('T',100)],mode)
            self.assertIsNone(r['decisions'][0]['drone_id'])
            self.assertIn('battery', ' '.join(r['decisions'][0]['candidates'][0]['reasons']).lower())
    def test_sensor(self):
        for mode in ('weighted','baseline'):
            r=run([drone()],[task('T',100,sensor='Thermal')],mode)
            self.assertIsNone(r['decisions'][0]['drone_id'])
            self.assertIn('sensor',' '.join(r['decisions'][0]['candidates'][0]['reasons']).lower())
    def test_cumulative(self):
        for mode in ('weighted','baseline'):
            r=plan(PlanRequest(drones=[dict(drone(),x=200)],tasks=[task('A',400,'Urgent'),task('B',0,'High'),task('C',400,'Normal')],base_x=200,base_y=0),mode)
            self.assertEqual([d['drone_id'] for d in r['decisions']],['D','D',None])
            self.assertAlmostEqual(r['drones'][0]['total_m'],800)
            self.assertGreaterEqual(r['drones'][0]['remaining_pct'],15)
    def test_unassignable(self):
        for mode in ('weighted','baseline'):
            r=run([],[task('T',100)],mode)
            self.assertIsNone(r['decisions'][0]['drone_id'])
            self.assertIn('unassigned',r['decisions'][0]['explanation'].lower())
    def test_nearest_task_baseline(self):
        r=run([drone()],[task('far',300),task('near',100)],'baseline')
        self.assertEqual(r['decisions'][0]['task_id'],'near')
if __name__ == '__main__': unittest.main()


class InspectionEnergyTests(unittest.TestCase):
    def test_service_energy_and_feasibility(self):
        for mode in ('weighted', 'baseline'):
            t = {**task('T', 100), 'duration_s': 30}
            r = run([drone()], [t], mode)
            self.assertEqual(r['decisions'][0]['drone_id'], 'D')
            self.assertAlmostEqual(r['drones'][0]['remaining_pct'], 50)
            t['duration_s'] = 70
            r = run([drone()], [t], mode)
            self.assertIsNone(r['decisions'][0]['drone_id'])