import unittest
from planner import PlanRequest, Rectangle, plan
from routing import Router, distance
from main import routes

def rect(x,y,w,h): return Rectangle(x=x,y=y,width=w,height=h)
def drone(battery=100, range_m=4000): return dict(id="D",x=100,y=300,battery=battery,speed=10,range=range_m,sensor="RGB")
def task(x=500,y=300): return dict(id="T",name="Target",x=x,y=y,priority="Normal",sensor="RGB",duration_s=0)
def request(**kwargs): return PlanRequest(drones=[drone()],tasks=[task()],base_x=100,base_y=300,**kwargs)
def intersects(a,b,r,margin):
    xmin,xmax = r.x-margin,r.x+r.width+margin
    ymin,ymax = r.y-margin,r.y+r.height+margin
    dx,dy = b[0]-a[0],b[1]-a[1]
    lo,hi = 0.0,1.0
    for p,q in ((-dx,a[0]-xmin),(dx,xmax-a[0]),(-dy,a[1]-ymin),(dy,ymax-a[1])):
        if p == 0:
            if q < 0: return False
        elif p < 0: lo = max(lo,q/p)
        else: hi = min(hi,q/p)
        if lo > hi: return False
    return True

class RoutingTests(unittest.TestCase):
    def assert_clear(self,path,rectangles,margin=10):
        for a,b in zip(path,path[1:]):
            for r in rectangles: self.assertFalse(intersects(a,b,r,margin), (a,b,r))
    def test_unobstructed(self):
        path,err=Router([],10).find((100,300),(500,300))
        self.assertIsNone(err); self.assertAlmostEqual(distance(path),400)
        self.assertEqual(path[0],(100,300)); self.assertEqual(path[-1],(500,300))
    def test_blocked_direct(self):
        r=rect(280,240,60,120); path,err=Router([r],10).find((100,300),(500,300))
        self.assertIsNone(err); self.assertGreater(distance(path),400); self.assert_clear(path,[r])
    def test_multiple_obstacles(self):
        rs=[rect(300,200,80,200),rect(600,0,80,300)]
        path,err=Router(rs,10).find((100,300),(900,300))
        self.assertIsNone(err); self.assertGreater(distance(path),800); self.assert_clear(path,rs)
    def test_unreachable_barrier_and_blocked_endpoint(self):
        router=Router([rect(480,0,40,600)],10)
        path,err=router.find((100,300),(900,300))
        self.assertIsNone(path); self.assertIn("unreachable",err)
        path,err=router.find((100,300),(500,300))
        self.assertIsNone(path); self.assertIn("blocked",err)
    def test_battery_limitation(self):
        req=PlanRequest(drones=[drone(20,2000)],tasks=[task()],base_x=100,base_y=300)
        for mode in ("weighted","baseline"):
            result=plan(req,mode)
            self.assertIsNone(result["decisions"][0]["drone_id"])
            self.assertIn("battery"," ".join(result["decisions"][0]["candidates"][0]["reasons"]).lower())
    def test_return_metrics_and_clearance(self):
        r=rect(280,240,60,120); req=request(obstacles=[r])
        for mode in ("weighted","baseline"):
            result=plan(req,mode); d=result["drones"][0]
            self.assertEqual(result["decisions"][0]["drone_id"],"D")
            pts=[(p["x"],p["y"]) for p in d["waypoints"]]
            self.assertEqual(pts[0],(100,300)); self.assertEqual(pts[-1],(100,300))
            self.assertIn((500,300),pts); self.assert_clear(pts,[r])
            self.assertAlmostEqual(d["total_m"],distance(pts)); self.assertAlmostEqual(d["energy_pct"],100*d["total_m"]/4000)
            self.assertAlmostEqual(d["flight_seconds"],d["total_m"]/10); self.assertGreaterEqual(d["remaining_pct"],15)
    def test_new_zone_invalidates_feasibility(self):
        for mode in ("weighted","baseline"):
            self.assertEqual(plan(request(),mode)["decisions"][0]["drone_id"],"D")
            result=plan(request(zones=[rect(480,280,40,40)]),mode)
            self.assertIsNone(result["decisions"][0]["drone_id"])
            self.assertIn("blocked"," ".join(result["decisions"][0]["candidates"][0]["reasons"]))
    def test_detour_energy_applies_to_both_modes(self):
        r=rect(280,240,60,120)
        clear,_=Router([],10).find((100,300),(500,300))
        detour,_=Router([r],10).find((100,300),(500,300))
        battery=15+100*(distance(clear)+distance(detour))/2000
        for mode in ("weighted","baseline"):
            common=dict(drones=[drone(battery,2000)],tasks=[task()],base_x=100,base_y=300)
            self.assertEqual(plan(PlanRequest(**common),mode)["decisions"][0]["drone_id"],"D")
            blocked=plan(PlanRequest(**common,obstacles=[r]),mode)
            self.assertIsNone(blocked["decisions"][0]["drone_id"])
    def test_routes_endpoint_mode(self):
        result=routes(request(mode="baseline"))
        self.assertEqual(result["mode"],"baseline"); self.assertTrue(result["drones"][0]["waypoints"])

if __name__ == "__main__": unittest.main()
