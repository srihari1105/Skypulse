from math import hypot
from time import perf_counter
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

class Model(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")
class Drone(Model): id: str; x: float; y: float; battery: float = Field(ge=0, le=100); speed: float = Field(gt=0); range: float = Field(gt=0); sensor: str; status: str = "Available"
class Task(Model): id: str; name: str = ""; x: float; y: float; priority: Literal["Urgent", "High", "Normal"]; sensor: str
class PlanRequest(Model): drones: list[Drone]; tasks: list[Task]; base_x: float; base_y: float; reserve: float = Field(default=15, ge=0, le=100)
def plan(request, mode="weighted"):
    started = perf_counter()
    states = {d.id: {"x": d.x, "y": d.y, "distance": 0.0, "count": 0} for d in request.drones}
    max_speed = max((d.speed for d in request.drones), default=1)
    rank = {"Urgent": 0, "High": 1, "Normal": 2}
    ordered = sorted(enumerate(request.tasks), key=lambda pair: (rank[pair[1].priority], pair[0]))
    decisions = []
    def baseline_key(pair):
        index, task = pair
        legs = []
        for drone in request.drones:
            state = states[drone.id]
            leg = hypot(task.x - state["x"], task.y - state["y"])
            trip = state["distance"] + leg + hypot(task.x - request.base_x, task.y - request.base_y)
            remaining = drone.battery - 100 * trip / drone.range
            if drone.status == "Available" and drone.sensor == task.sensor and trip <= drone.range and remaining >= request.reserve:
                legs.append(leg)
        return (rank[task.priority], min(legs, default=float("inf")), index)
    while ordered:
        pair = min(ordered, key=baseline_key) if mode == "baseline" else ordered[0]
        ordered.remove(pair)
        _, task = pair
        candidates = []
        for drone in request.drones:
            state = states[drone.id]
            leg = hypot(task.x - state["x"], task.y - state["y"])
            back = hypot(task.x - request.base_x, task.y - request.base_y)
            trip = state["distance"] + leg + back
            remaining = drone.battery - 100 * trip / drone.range
            reasons = []
            if drone.status != "Available": reasons.append("Drone is not available")
            if drone.sensor != task.sensor: reasons.append("Required sensor is incompatible")
            if trip > drone.range: reasons.append("Projected flight exceeds full-battery range")
            if remaining < request.reserve: reasons.append("Insufficient battery for return and reserve")
            score = 0.30 * remaining / 100 + 0.20 * max(0, 1 - leg / drone.range) + 0.15 * drone.speed / max_speed + 0.20 * max(0, 1 - trip / drone.range) + 0.15 / (1 + state["count"])
            candidates.append({"drone_id": drone.id, "feasible": not reasons, "reasons": reasons, "leg_m": leg, "return_m": back, "projected_total_m": trip, "remaining_pct": remaining, "workload_before": state["count"], "score": score if not reasons else None})
        feasible = [c for c in candidates if c["feasible"]]
        if feasible:
            chosen = min(feasible, key=lambda c: (-c["score"], c["drone_id"])) if mode == "weighted" else min(feasible, key=lambda c: (c["leg_m"], c["drone_id"]))
            state = states[chosen["drone_id"]]
            state.update(x=task.x, y=task.y, distance=state["distance"] + chosen["leg_m"], count=state["count"] + 1)
            drone_id = chosen["drone_id"]
            explanation = (f"Highest weighted score {chosen['score']:.3f} among {len(feasible)} feasible drones." if mode == "weighted" else f"Nearest feasible drone: {chosen['leg_m']:.1f} m leg.")
        else:
            drone_id = None
            explanation = "No feasible drone; task remains unassigned."
        decisions.append({"task_id": task.id, "task_name": task.name, "priority": task.priority, "drone_id": drone_id, "explanation": explanation, "candidates": candidates})
    summaries = []
    for drone in request.drones:
        state = states[drone.id]
        back = hypot(state["x"] - request.base_x, state["y"] - request.base_y)
        total = state["distance"] + back
        summaries.append({"drone_id": drone.id, "tasks": state["count"], "route_m": state["distance"], "return_m": back, "total_m": total, "energy_pct": 100 * total / drone.range, "remaining_pct": drone.battery - 100 * total / drone.range, "flight_seconds": total / drone.speed})
    return {"mode": mode, "runtime_ms": (perf_counter() - started) * 1000, "decisions": decisions, "drones": summaries, "assumptions": "Straight-line metres; range is full-battery flight distance, energy is linear in distance, and time excludes task service. Estimates are not flight clearance."}

