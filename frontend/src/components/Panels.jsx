import { remainingBattery, remainingDistance, RESERVE } from "../simulation";
import RouteDetails from "./RouteDetails";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Plane,
  Plus,
  Radio,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { useMission } from "../context/mission";
import { SENSORS } from "../data/initial";
export function MissionStats() {
  const m = useMission();
  const stats = [
    ["Total drones", m.drones.length, Plane],
    [
      "Available",
      (m.sim?.drones ?? m.drones).filter((d) =>
        ["Available", "Idle", "Completed"].includes(d.status) && remainingBattery(d) > RESERVE
      ).length,
      Radio,
    ],
    ["Total tasks", m.tasks.length, ClipboardList],
    ["Completed", m.sim?.completed.length || 0, CheckCircle2],
    [
      "Active emergencies",
      m.tasks.filter((t) => t.priority === "Urgent" && !m.sim?.completed.includes(t.id))
        .length,
      AlertTriangle,
    ],
    ["Flight conflicts", m.sim?.conflicts ?? 0, ShieldAlert],
  ];
  return (
    <div className="stats">
      {stats.map(([label, value, Icon]) => (
        <div className="stat" key={label}>
          <div>
            <span>{label}</span>
            <strong>{value}</strong>
            {label === "Flight conflicts" && <small>{m.sim?.resolvedConflicts ?? 0} resolved</small>}
          </div>
          <Icon size={18} />
        </div>
      ))}
    </div>
  );
}
export function MissionControls() {
  const m = useMission(),
    s = m.sim,
    d = m.drones.find((x) => x.id === m.selectedDrone),
    total = new Set([...m.tasks.map(({ id }) => id), ...(s?.completed ?? [])]).size;
  return (
    <section className="panel controls">
      <div className="section-title">
        <div>
          <span className="eyebrow">MISSION OPERATIONS</span>
          <h2>Mission simulation</h2>
        </div>
        <span>{s?.status || "stopped"}</span>
      </div>
      <div className="control-row">
        <button className="accent-btn" disabled={!m.plan || !!s} onClick={m.startMission}>
          Start Mission
        </button>
        <button disabled={s?.status !== "running"} onClick={m.pauseMission}>
          Pause Mission
        </button>
        <button disabled={s?.status !== "paused" || s.safetyStop || s.demoCheckpoint} onClick={m.resumeMission}>
          Resume Mission
        </button>
        <button onClick={m.resetMission}>Reset Mission</button>
        {s && !s.demoCheckpoint && ["blocked", "incomplete", "paused"].includes(s.status) &&
          <button onClick={m.retryPlan}>Replan unfinished tasks</button>}
        <label>
          Simulation speed{" "}
          <select
            value={m.simSpeed}
            onChange={(e) => m.setSimSpeed(Number(e.target.value))}
          >
            {[1, 2, 5, 10].map((x) => (
              <option key={x} value={x}>
                {x}x
              </option>
            ))}
          </select>
        </label>
      </div>
      {(m.simError || s?.alert) && <p role="alert">{m.simError || s.alert}</p>}
      {s?.status === "replanning" && <p role="status">Replanning from live positions. The simulation clock is paused.</p>}
      {s && (
        <div>
          <p>
            Simulation time: {s.time.toFixed(1)} s | Completed:{" "}
            {s.completed.length}/{total} | Progress:{" "}
            {total ? Math.round((100 * s.completed.length) / total) : 0}%
          </p>
          <p>Completed tasks: {s.completed.join(", ") || "None"} · Unassigned:{" "}
            {m.plan?.decisions.filter((decision) => !decision.drone_id).length ?? "—"}
          </p>
          {s.replanCount > 0 && <p>Replans: {s.replanCount} · Last replan: {s.replanMs.toFixed(1)} ms total
            {" "}({s.plan.runtime_ms.toFixed(1)} ms planner)</p>}
          <details className="mission-telemetry"><summary>Live drone telemetry</summary>
          {s.drones.map((x) => (
            <p key={x.id}>
              <b>
                {x.id}: {x.status}
              </b>{" "}
              | Position ({x.pos.x.toFixed(1)}, {x.pos.y.toFixed(1)}) m |
              Battery {remainingBattery(x).toFixed(1)}% | Used{" "}
              {x.energy.toFixed(1)}% | Travel {x.travel.toFixed(1)} m |
              Remaining route {m.plan ? `${remainingDistance(x).toFixed(1)} m` : "—"} | Range{" "}
              {((remainingBattery(x) * x.range) / 100).toFixed(1)}{" "}
              m | Above reserve {Math.max(0, remainingBattery(x) - RESERVE).toFixed(1)}%
              {m.plan && x.launchAt > s.time && <> | {x.airborne ? "Hold remaining:" : "Departure in"} {(x.launchAt - s.time).toFixed(1)} s</>}
            </p>
          ))}
          </details>
          <details className="mission-telemetry"><summary>Simulation events</summary>
          <div className="log">
            {s.events
              .slice(-30)
              .reverse()
              .map((event, i) => (
                <div key={i}>{event}</div>
              ))}
          </div>
          </details>
        </div>
      )}
      <div className="control-row">
        <button aria-pressed={m.mode === "task"} title="Select a map point for a normal RGB inspection" onClick={() => m.setMode("task")}>Add Task</button>
        <button aria-pressed={m.mode === "emergency"} title="Select a map point for an urgent RGB inspection" onClick={() => m.setMode("emergency")}>Add Emergency</button>
        <button aria-pressed={m.mode === "zone"} title="Drag a rectangle on the map to restrict airspace" onClick={() => m.setMode("zone")}>Add No-Fly Zone</button>
        <button
          title={d ? `Subtract 10 battery points from ${d.id}` : "Select a drone first"}
          disabled={!d || d.battery <= 0 || d.status === "Failed"}
          onClick={() =>
            d && m.updateDrone(d.id, { battery: Math.max(0, d.battery - 10) })
          }
        >
          Reduce Drone Battery
        </button>
        <button title={d ? `Stop ${d.id} and reassign its unfinished work` : "Select a drone first"} disabled={!d || d.status === "Failed"} onClick={() => m.updateDrone(d.id, { status: "Failed" })}>
          Simulate Drone Failure
        </button>
        <button onClick={m.reset}>Reset Configuration</button>
      </div>
    </section>
  );
}
export function DronePanel() {
  const m = useMission();
  const d = m.drones.find((x) => x.id === m.selectedDrone);
  const numeric = (key, value, max = 100000) =>
    m.updateDrone(d.id, {
      [key]: Math.max(key === "speed" || key === "range" ? 1 : 0, Math.min(max, Number(value) || 0)),
    });
  return (
    <section className="panel">
      <div className="section-title">
        <div>
          <span className="eyebrow">ASSET READINESS</span>
          <h2>Drone fleet</h2>
        </div>
        <span className="count">{m.drones.length} ASSETS</span>
      </div>
      <div className="fleet-list">
        {m.drones.map((x) => {
          const live = m.sim?.drones.find(({ id }) => id === x.id);
          const battery = remainingBattery(live ?? x);
          const tasks = m.plan?.drones.find(({ drone_id }) => drone_id === x.id)?.task_ids
            .filter((id) => !m.sim?.completed.includes(id)) ?? [];
          return (
          <button
            key={x.id}
            className={
              "fleet-item " + (x.id === m.selectedDrone ? "selected" : "")
            }
            onClick={() => m.setSelectedDrone(x.id)}
          >
            <div className="fleet-top">
              <b>
                <i style={{ background: x.color }} />
                {x.name}
              </b>
              <span style={x.status === "Failed" || live?.status === "Stranded" ? { color: "#fb8b8b" } : undefined}>
                {x.status === "Failed" ? "Failed" : live?.status ?? (battery > 0 ? x.status : "Depleted")}
              </span>
            </div>
            <div className="battery-line">
              <div
                style={{
                  width: battery + "%",
                  background: battery < 25 ? "#EF4444" : x.color,
                }}
              />
            </div>
            <div className="fleet-meta">
              <span>
                {battery.toFixed(1)}% · {x.speed} m/s
              </span>
              <span>{x.sensor}</span>
            </div>
            <small>
              Assigned:{" "}
              {tasks.length ? tasks.join(", ") : "None"}
            </small>
          </button>
          );
        })}
      </div>
      {d && (
        <div className="editor">
          <h3>Edit {d.id}</h3>
          <RouteDetails plan={m.plan} droneId={d.id} />
          <div className="form-grid">
            <label>
              Name
              <input
                value={d.name}
                onChange={(e) => m.updateDrone(d.id, { name: e.target.value })}
              />
            </label>
            <label>
              Battery {m.sim ? "budget" : ""} %
              <input
                type="number"
                min="0"
                max="100"
                value={d.battery}
                onChange={(e) => numeric("battery", e.target.value, 100)}
              />
            </label>
            <label>
              Speed m/s
              <input
                type="number"
                min="1"
                value={d.speed}
                onChange={(e) => numeric("speed", e.target.value)}
              />
            </label>
            <label>
              Max range m
              <input
                type="number"
                min="1"
                value={d.range}
                onChange={(e) => numeric("range", e.target.value)}
              />
            </label>
            <label>
              X m
              <input
                type="number"
                min="0"
                max="1000"
                disabled={!!m.sim}
                value={d.x}
                onChange={(e) => numeric("x", e.target.value, 1000)}
              />
            </label>
            <label>
              Y m
              <input
                type="number"
                min="0"
                max="600"
                disabled={!!m.sim}
                value={d.y}
                onChange={(e) => numeric("y", e.target.value, 600)}
              />
            </label>
            <label className="wide">
              Sensor
              <select
                value={d.sensor}
                onChange={(e) =>
                  m.updateDrone(d.id, { sensor: e.target.value })
                }
              >
                {SENSORS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}
    </section>
  );
}
export function TaskPanel() {
  const m = useMission();
  const t = m.tasks.find((x) => x.id === m.selectedTask);
  const assigned = (id) => m.sim?.completedBy[id] ??
    m.plan?.decisions.find(({ task_id }) => task_id === id)?.drone_id;
  const status = (id) => {
    if (m.sim?.completed.includes(id)) return "Completed";
    if (m.sim?.drones.some((d) => d.status === "Inspecting" && d.queue[d.next]?.id === id) && m.plan) return "Inspecting";
    return assigned(id) ? "Assigned" : "Pending";
  };
  return (
    <section className="panel">
      <div className="section-title">
        <div>
          <span className="eyebrow">INSPECTION QUEUE</span>
          <h2>Task management</h2>
        </div>
        <button onClick={() => m.setMode("task")}>
          <Plus size={14} /> Add on map
        </button>
      </div>
      <div className="task-layout">
        <div className="task-list">
          {m.tasks.map((x) => (
            <button
              key={x.id}
              className={
                "task-item " + (x.id === m.selectedTask ? "selected" : "")
              }
              onClick={() => m.setSelectedTask(x.id)}
            >
              <span className={"priority " + x.priority.toLowerCase()} />
              <span>
                <b>{x.name}</b>
                <small>
                  {x.id} · {status(x.id)}
                </small>
              </span>
              <em>{x.priority}</em>
            </button>
          ))}
        </div>
        <div className="editor task-editor">
          {t ? (
            <>
              <div className="section-title">
                <h3>{t.id}</h3>
                <button
                  className="danger-link"
                  onClick={() => m.deleteTask(t.id)}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>
              <div className="form-grid">
                <label className="wide">
                  Task name
                  <input
                    value={t.name}
                    onChange={(e) =>
                      m.updateTask(t.id, { name: e.target.value })
                    }
                  />
                </label>
                <label>
                  Priority
                  <select
                    value={t.priority}
                    onChange={(e) =>
                      m.updateTask(t.id, { priority: e.target.value })
                    }
                  >
                    {["Urgent", "High", "Normal"].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Required sensor
                  <select
                    value={t.sensor}
                    onChange={(e) =>
                      m.updateTask(t.id, { sensor: e.target.value })
                    }
                  >
                    {SENSORS.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
              <p>
                Position: {t.x}, {t.y} m
              </p>
              <p>
                Status: {status(t.id)} · Assigned drone:{" "}
                {assigned(t.id) || "None"}
              </p>
            </>
          ) : (
            <p>
              Select a task on the map or in the queue to inspect and edit it.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
export function DecisionLog() {
  const { log, sim } = useMission();
  return (
    <section className="panel">
      <div className="section-title">
        <div>
          <span className="eyebrow">SYSTEM ACTIVITY</span>
          <h2>Mission decision log</h2>
        </div>
        <Activity size={18} />
      </div>
      <div className="log">
        {sim?.events.filter((event) => /Replan|Separation|delayed|holding|Failed|Stranded/.test(event))
          .slice(-30).reverse().map((event, i) => <div key={i}>{event}</div>)}
        {log.map((item) => (
          <div key={item.id}>
            <time>{item.time}</time>
            <span>{item.message}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
