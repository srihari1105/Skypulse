from time import perf_counter
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator
from routing import Router, distance

class Model(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")
class Drone(Model):
    id: str
    x: float
    y: float
    battery: float = Field(ge=0, le=100)
    speed: float = Field(gt=0)
    range: float = Field(gt=0)
    sensor: str
    status: str = "Available"
class Task(Model):
    id: str
    name: str = ""
    x: float
    y: float
    priority: Literal["Urgent", "High", "Normal"]
    sensor: str
    duration_s: float = Field(default=30, ge=0)
class Rectangle(Model):
    id: str = ""
    x: float
    y: float
    width: float = Field(gt=0)
    height: float = Field(gt=0)

class OptimizationWeights(Model):
    time: float = Field(ge=0, le=100)
    energy: float = Field(ge=0, le=100)
    priority: float = Field(ge=0, le=100)

    @model_validator(mode="after")
    def nonzero(self):
        if not any((self.time, self.energy, self.priority)):
            raise ValueError("At least one optimization weight must be positive")
        return self

    def normalized(self):
        weights = self.model_dump()
        total = sum(weights.values())
        return {key: weight / total for key, weight in weights.items()}

class PlanRequest(Model):
    drones: list[Drone]
    tasks: list[Task]
    base_x: float
    base_y: float
    reserve: float = Field(default=15, ge=0, le=100)
    margin: float = Field(default=10, ge=0, le=100)
    obstacles: list[Rectangle] = Field(default_factory=list)
    zones: list[Rectangle] = Field(default_factory=list)
    mode: Literal["weighted", "baseline"] = "weighted"
    weights: OptimizationWeights | None = None
    @model_validator(mode="after")
    def unique_ids(self):
        if len({d.id for d in self.drones}) != len(self.drones) or len({t.id for t in self.tasks}) != len(self.tasks):
            raise ValueError("Drone and task IDs must be unique")
        return self

def plan(request, mode="weighted"):
    started = perf_counter()
    router = Router(request.obstacles + request.zones, request.margin)
    base = (request.base_x, request.base_y)
    states = {d.id: {"position": (d.x,d.y), "distance": 0.0, "count": 0, "points": [(d.x,d.y)], "task_ids": []} for d in request.drones}
    max_speed = max((d.speed for d in request.drones), default=1)
    rank = {"Urgent": 0, "High": 1, "Normal": 2}
    weights = request.weights.normalized() if mode == "weighted" and request.weights else None
    ordered = sorted(enumerate(request.tasks), key=lambda pair: (rank[pair[1].priority], pair[0]))
    decisions = []
    def evaluate(drone, task, standalone=False):
        s = states[drone.id]
        position = (drone.x, drone.y) if standalone else s["position"]
        prior_distance = 0 if standalone else s["distance"]
        prior_count = 0 if standalone else s["count"]
        service = task.duration_s
        if not standalone:
            service += sum(t.duration_s for t in request.tasks if t.id in s["task_ids"])
        legpath, legerr = router.find(position, (task.x, task.y))
        backpath, backerr = router.find((task.x, task.y), base)
        reasons = []
        if drone.status != "Available": reasons.append("Drone is not available")
        if drone.sensor != task.sensor: reasons.append("Required sensor is incompatible")
        if legerr: reasons.append("Task leg: " + legerr)
        if backerr: reasons.append("Return leg: " + backerr)
        leg = distance(legpath) if legpath is not None else None
        back = distance(backpath) if backpath is not None else None
        trip = prior_distance + leg + back if leg is not None and back is not None else None
        energy = 100 * (trip + drone.speed * service) / drone.range if trip is not None else None
        remaining = drone.battery - energy if energy is not None else None
        if trip is not None and trip > drone.range: reasons.append("Projected flight exceeds full-battery range")
        if remaining is not None and remaining < request.reserve: reasons.append("Insufficient battery for return and reserve")
        score = components = None
        if not reasons:
            if weights:
                finish_s = (prior_distance + leg) / drone.speed + service
                round_trip_s = trip / drone.speed + service
                values = {
                    "time": 1 / (1 + round_trip_s / 120),
                    "energy": remaining / 100,
                    "priority": ((3 - rank[task.priority]) / 3) / (1 + finish_s / 120),
                }
                components = {key: {"value": value, "contribution": weights[key] * value}
                              for key, value in values.items()}
                score = sum(c["contribution"] for c in components.values())
            else:
                factors = {
                    "battery reserve": (remaining / 100, 0.30),
                    "short next leg": (max(0, 1 - leg / drone.range), 0.20),
                    "speed": (drone.speed / max_speed, 0.15),
                    "remaining range": (max(0, 1 - trip / drone.range), 0.20),
                    "light workload": (1 / (1 + prior_count), 0.15),
                }
                if mode == "weighted":
                    components = {key: {"value": value, "contribution": value * weight}
                                  for key, (value, weight) in factors.items()}
                score = sum(value * weight for value, weight in factors.values())
        return {"drone_id": drone.id, "sensor": drone.sensor, "feasible": not reasons, "reasons": reasons,
                "leg_m": leg, "return_m": back, "projected_total_m": trip, "range_m": drone.range,
                "energy_pct": energy, "remaining_pct": remaining, "workload_before": prior_count,
                "score": score, "score_components": components}
    def baseline_key(pair):
        index, task = pair
        candidates = [evaluate(d, task) for d in request.drones]
        legs = [c["leg_m"] for c in candidates if c["feasible"]]
        return (rank[task.priority], min(legs, default=float("inf")), index)
    while ordered:
        pair = min(ordered, key=baseline_key) if mode == "baseline" else ordered[0]
        ordered.remove(pair)
        _, task = pair
        candidates = [evaluate(d, task) for d in request.drones]
        feasible = [c for c in candidates if c["feasible"]]
        if feasible:
            chosen = min(feasible, key=lambda c: (-c["score"], c["drone_id"])) if mode == "weighted" else min(feasible, key=lambda c: (c["leg_m"], c["drone_id"]))
            drone_id = chosen["drone_id"]
            s = states[drone_id]
            path, _ = router.find(s["position"], (task.x,task.y))
            s["points"].extend(path[1:])
            s["position"] = (task.x,task.y)
            s["distance"] += chosen["leg_m"]
            s["count"] += 1
            s["task_ids"].append(task.id)
            explanation = ("Highest weighted score {:.3f} among {} feasible drones.".format(chosen["score"], len(feasible)) if mode == "weighted" else "Nearest feasible drone: {:.1f} m routed leg.".format(chosen["leg_m"]))
        else:
            drone_id = None
            explanation = "No feasible drone; task remains unassigned."
        decision = {"task_id": task.id, "task_name": task.name, "priority": task.priority,
                    "sensor": task.sensor, "drone_id": drone_id, "explanation": explanation, "candidates": candidates}
        if drone_id is None:
            decision["standalone_candidates"] = [evaluate(d, task, standalone=True) for d in request.drones]
        decisions.append(decision)
    summaries = []
    for drone in request.drones:
        s = states[drone.id]
        backpath, error = router.find(s["position"], base)
        back = distance(backpath) if backpath is not None else None
        total = s["distance"] + back if back is not None else None
        energy = 100 * (total + drone.speed * sum(t.duration_s for t in request.tasks if t.id in s["task_ids"])) / drone.range if total is not None else None
        remaining = drone.battery - energy if energy is not None else None
        failures = []
        if drone.status != "Available": failures.append("Drone is not available")
        if error: failures.append("Return leg: " + error)
        if total is not None and total > drone.range: failures.append("Return exceeds full-battery range")
        if remaining is not None and remaining < request.reserve: failures.append("Insufficient battery for return and reserve")
        points = s["points"] + (backpath[1:] if backpath is not None else [])
        summaries.append({"drone_id": drone.id, "tasks": s["count"], "task_ids": s["task_ids"], "route_m": s["distance"], "return_m": back, "total_m": total, "energy_pct": energy, "remaining_pct": remaining, "flight_seconds": total/drone.speed if total is not None else None, "waypoints": [{"x": x, "y": y} for x,y in points] if not failures else [], "failure_reasons": failures})
    return {"mode": mode, "weights": weights, "runtime_ms": (perf_counter()-started)*1000, "decisions": decisions, "drones": summaries, "assumptions": "20 m conservative grid; inflated rectangles, linear energy by full-battery range, constant speed. Energy includes inspection duration at cruise-equivalent draw; flight seconds exclude service. Estimates are not flight clearance."}
