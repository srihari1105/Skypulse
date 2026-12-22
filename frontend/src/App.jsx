import { useMission } from "./context/MissionContext";
import { lazy, Suspense, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  ClipboardList,
  LayoutDashboard,
  Plane,
  Radar,
  Settings2,
} from "lucide-react";
import { MissionProvider } from "./context/MissionContext";
import MissionMap from "./components/MissionMap";
import {
  MissionStats,
  MissionControls,
  DronePanel,
  TaskPanel,
  DecisionLog,
} from "./components/Panels";
import MissionPlan from "./components/MissionPlan";
import "./App.css";
const Analytics = lazy(() => import("./components/Analytics"));
const nav = [
  ["Overview", LayoutDashboard],
  ["Mission Control", Radar],
  ["Drone Fleet", Plane],
  ["Task Management", ClipboardList],
  ["Analytics", BarChart3],
  ["Settings", Settings2],
];
function Navbar() {
  const { sim } = useMission();
  const [health, setHealth] = useState("Checking");
  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const r = await fetch("http://127.0.0.1:8000/api/health");
        const data = await r.json();
        if (alive)
          setHealth(r.ok && data.status === "ok" ? "Connected" : "Unavailable");
      } catch {
        if (alive) setHealth("Unavailable");
      }
    };
    check();
    const timer = setInterval(check, 10000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">
          <Activity size={21} />
        </div>
        <div>
          <b>SkyPulse</b>
          <small>INTELLIGENT FLIGHTS</small>
        </div>
      </div>
      <div className="top-status">
        <div>
          <small>MISSION STATUS</small>
          <b>
            <i className="dot amber" />
            {sim?.status ?? "Configuration"}
          </b>
        </div>
        <div>
          <small>BACKEND</small>
          <b>
            <i
              className={"dot " + (health === "Connected" ? "green" : "red")}
            />
            {health}
          </b>
        </div>
        <div>
          <small>MODE</small>
          <b>Simulation</b>
        </div>
        <div>
          <small>SIM CLOCK</small>
          <b className="mono">{(sim?.time ?? 0).toFixed(1)}s</b>
        </div>
      </div>
    </header>
  );
}
function Shell() {
  const [page, setPage] = useState("Mission Control");
  return (
    <div className="app">
      <Navbar />
      <div className="shell">
        <aside className="sidebar">
          <div className="side-label">WORKSPACE</div>
          <nav>
            {nav.map(([name, Icon]) => (
              <button
                key={name}
                className={page === name ? "active" : ""}
                onClick={() => setPage(name)}
              >
                <Icon size={17} />
                {name}
              </button>
            ))}
          </nav>
          <div className="side-footer">
            <span className="dot cyan" /> SIMULATED ENVIRONMENT
            <small>Spotlight · Phase 07</small>
          </div>
        </aside>
        <main>
          <div className="page-heading">
            <div>
              <span className="eyebrow">SKYPULSE / {page.toUpperCase()}</span>
              <h1>{page}</h1>
              <p>Emergency response mission planning simulator</p>
            </div>
            <span className="badge">SIMULATION ONLY</span>
          </div>
          {page === "Mission Control" && (
            <>
              <MissionStats />
              <MissionControls />
              <MissionPlan />
              <div className="work-grid">
                <MissionMap />
                <DronePanel />
              </div>
              <div className="lower-grid">
                <TaskPanel />
                <DecisionLog />
              </div>
            </>
          )}
          {page === "Overview" && (
            <>
              <MissionStats />
              <div className="panel overview">
                <span className="eyebrow">MISSION WORKSPACE</span>
                <h2>Build a response scenario</h2>
                <p>
                  Configure aircraft, inspection locations and restricted
                  airspace in the fictional environment. Generate and run a
                  mission to see how it adapts to disruptions.
                </p>
                <button
                  className="accent-btn"
                  onClick={() => setPage("Mission Control")}
                >
                  Open Mission Control →
                </button>
              </div>
              <DecisionLog />
            </>
          )}
          {page === "Drone Fleet" && (
            <>
              <MissionStats />
              <DronePanel />
            </>
          )}
          {page === "Task Management" && (
            <>
              <MissionStats />
              <div className="work-grid">
                <MissionMap />
                <TaskPanel />
              </div>
            </>
          )}
          {page === "Analytics" && (
            <Suspense fallback={<p role="status">Loading analytics…</p>}><Analytics /></Suspense>
          )}
          {page === "Settings" && (
            <div className="panel overview">
              <span className="eyebrow">FUTURE PHASE</span>
              <h2>Under development</h2>
              <p>
                {page} will be available in a later phase. No results are
                calculated here yet.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
export default function App() {
  return (
    <MissionProvider>
      <Shell />
    </MissionProvider>
  );
}
