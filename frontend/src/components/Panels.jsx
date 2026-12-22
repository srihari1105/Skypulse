import { remainingDistance } from "../simulation";
import RouteDetails from "./RouteDetails";
import {
  Activity,
  AlertTriangle,
  Battery,
  CheckCircle2,
  ClipboardList,
  Plane,
  Plus,
  Radio,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { useMission } from "../context/MissionContext";
import { SENSORS } from "../data/initial";
export function MissionStats() {
  const m = useMission();
  const stats = [
    ["Total drones", m.drones.length, Plane],
    [
      "Available",
      m.drones.filter((d) => d.status === "Available" && d.battery > 0).length,
      Radio,
    ],
    ["Total tasks", m.tasks.length, ClipboardList],
    ["Completed", m.sim?.completed.length || 0, CheckCircle2],
    [
      "Active emergencies",
      m.tasks.filter((t) => t.priority === "Urgent" && t.status !== "Completed")
        .length,
      AlertTriangle,
    ],
    ["Flight conflicts", m.sim?.events.filter(e => e.includes("ALERT: Separation conflict")).length ?? 0, ShieldAlert],
  ];
  return (
    <div className="stats">
      {stats.map(([label, value, Icon]) => (
        <div className="stat" key={label}>
          <div>
            <span>{label}</span>
            <strong>{value}</strong>
            {label === "Flight conflicts" && <small>Alerts logged</small>}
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
    total = s ? s.drones.reduce((n, x) => n + x.queue.length, 0) : 0;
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
        <button disabled={!m.plan || !!s} onClick={m.startMission}>
          Start Mission
        </button>
        <button disabled={s?.status !== "running"} onClick={m.pauseMission}>
          Pause Mission
        </button>
        <button disabled={s?.status !== "paused"} onClick={m.resumeMission}>
          Resume Mission
        </button>
        <button onClick={m.resetMission}>Reset Mission</button>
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
      {s && (
        <div>
          <p>
            Simulation time: {s.time.toFixed(1)} s | Completed:{" "}
            {s.completed.length}/{total} | Progress:{" "}
            {total ? Math.round((100 * s.completed.length) / total) : 0}%
          </p>
          <p>Completed tasks: {s.completed.join(", ") || "None"}</p>
          {s.drones.map((x) => (
            <p key={x.id}>
              <b>
                {x.id}: {x.status}
              </b>{" "}
              | Position ({x.pos.x.toFixed(1)}, {x.pos.y.toFixed(1)}) m |
              Battery {Math.max(0, x.battery - x.energy).toFixed(1)}% | Used{" "}
              {x.energy.toFixed(1)}% | Travel {x.travel.toFixed(1)} m |
              Remaining route {remainingDistance(x).toFixed(1)} m | Range{" "}
              {Math.max(0, ((x.battery - x.energy) * x.range) / 100).toFixed(1)}{" "}
              m | Reserve {Math.max(0, x.battery - x.energy - 15).toFixed(1)}%
            </p>
          ))}
          <h3>Simulation events</h3>
          <div className="log">
            {s.events
              .slice(-30)
              .reverse()
              .map((event, i) => (
                <div key={i}>{event}</div>
              ))}
          </div>
        </div>
      )}
      <div className="control-row">
        <button onClick={() => m.setMode("task")}>Add Task</button>
        <button onClick={() => m.setMode("emergency")}>Add Emergency</button>
        <button onClick={() => m.setMode("zone")}>Add No-Fly Zone</button>
        <button
          onClick={() =>
            d && m.updateDrone(d.id, { battery: Math.max(0, d.battery - 10) })
          }
        >
          Reduce Drone Battery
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
      [key]: Math.max(0, Math.min(max, Number(value) || 0)),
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
        {m.drones.map((x) => (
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
              <span>{x.battery > 0 ? x.status : "Depleted"}</span>
            </div>
            <div className="battery-line">
              <div
                style={{
                  width: x.battery + "%",
                  background: x.battery < 25 ? "#EF4444" : x.color,
                }}
              />
            </div>
            <div className="fleet-meta">
              <span>
                {x.battery}% · {x.speed} m/s
              </span>
              <span>{x.sensor}</span>
            </div>
            <small>
              Assigned:{" "}
              {x.assignedTasks.length ? x.assignedTasks.join(", ") : "None"}
            </small>
          </button>
        ))}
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
              Battery %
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
                min="0"
                value={d.speed}
                onChange={(e) => numeric("speed", e.target.value)}
              />
            </label>
            <label>
              Max range m
              <input
                type="number"
                min="0"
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
                  {x.id} · {x.status}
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
                Status: {t.status} · Assigned drone:{" "}
                {t.assignedDroneId || "None"}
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
  const { log } = useMission();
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
