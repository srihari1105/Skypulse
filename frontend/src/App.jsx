import { useMission } from "./context/mission";
import { lazy, Suspense, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  ClipboardList,
  LayoutDashboard,
  Plane,
  Radar,
} from "lucide-react";
import { MissionProvider } from "./context/MissionContext";
import DemoGuide from "./components/DemoGuide";
import { apiUrl } from "./api";
import {
  MissionStats,
  MissionControls,
  DronePanel,
  TaskPanel,
  DecisionLog,
} from "./components/Panels";
import MissionPlan from "./components/MissionPlan";
import "./App.css";
import "./Polish.css";
const Analytics = lazy(() => import("./components/Analytics"));
const MissionMap = lazy(() => import("./components/MissionMap"));
const nav = [
  ["Overview", LayoutDashboard],
  ["Mission Control", Radar],
  ["Drone Fleet", Plane],
  ["Task Management", ClipboardList],
  ["Analytics", BarChart3],
];
function Navbar() {
  const { sim } = useMission();
  const [health, setHealth] = useState("Checking");
  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const r = await fetch(apiUrl("health"), { signal: AbortSignal.timeout(5000) });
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
                aria-current={page === name ? "page" : undefined}
                aria-label={name}
                title={name}
                onClick={() => setPage(name)}
              >
                <Icon size={17} />
                {name}
              </button>
            ))}
          </nav>
          <div className="side-footer">
            <span className="dot cyan" /> SIMULATED ENVIRONMENT
            <small>Spotlight · Phase 08</small>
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
              <DemoGuide />
              <MissionStats />
              <MissionControls />
              <MissionPlan />
              <div className="work-grid">
                <Suspense fallback={<p className="panel" role="status">Loading mission map…</p>}><MissionMap /></Suspense>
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
                <Suspense fallback={<p className="panel" role="status">Loading mission map…</p>}><MissionMap /></Suspense>
                <TaskPanel />
              </div>
            </>
          )}
          {page === "Analytics" && (
            <Suspense fallback={<p role="status">Loading analytics…</p>}><Analytics /></Suspense>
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
