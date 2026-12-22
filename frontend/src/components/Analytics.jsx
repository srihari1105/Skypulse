import { useEffect, useRef, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Activity, BarChart3, Clock3, Download, Play, RotateCcw, Target, Zap } from "lucide-react";
import { comparisonCsv, measuredFields, runComparison } from "../analytics/comparison.js";
import { DEFAULT_WEIGHTS, scenarios, TICK_SECONDS } from "../analytics/scenarios.js";
import { requestError } from "../api.js";
import "./Analytics.css";

const colors = { weighted: "#22d3ee", baseline: "#a78bfa", time: "#38bdf8", energy: "#34d399", priority: "#a78bfa" };
const names = { weighted: "Weighted", baseline: "Nearest baseline", time: "Time", energy: "Energy", priority: "Task priority" };
const tooltipStyle = { background: "#102033", border: "1px solid #38516a", color: "#e7f0f9", borderRadius: 8 };
const axis = { fill: "#9ab1c9", fontSize: 11 };
const format = (value, unit) => value == null ? "—" : `${Number(value.toFixed(2))}${unit ? ` ${unit}` : ""}`;
const cards = [
  ["elapsedSec", Clock3], ["completionPct", Activity], ["coveragePct", Target], ["energyPoints", Zap],
];

function delta(a, b, lower) {
  if (a == null || b == null || lower == null) return { text: "—", tone: "" };
  const gain = (a - b) * (lower ? -1 : 1);
  if (Math.abs(gain) < 1e-8) return { text: "Tied", tone: "" };
  const winner = gain > 0 ? "Weighted" : "Baseline";
  return {
    text: b === 0 ? `${winner} leads · zero baseline` : `${gain > 0 ? "+" : "−"}${Math.abs(100 * gain / b).toFixed(1)}% · ${winner} leads`,
    tone: gain > 0 ? "weighted" : "baseline",
  };
}

function download(report, extension) {
  const data = extension === "json" ? JSON.stringify(report, null, 2) : comparisonCsv(report);
  const type = extension === "json" ? "application/json" : "text/csv";
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `skypulse-${report.scenario.id}.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ProgressChart({ report }) {
  const moments = [...new Set(report.runs.flatMap(({ progress }) => progress.map(({ seconds }) => seconds)))].sort((a, b) => a - b);
  const data = moments.map((seconds) => ({
    seconds,
    ...Object.fromEntries(report.runs.map(({ mode, progress }) => [
      mode, progress.findLast((point) => point.seconds <= seconds)?.completed ?? 0,
    ])),
  }));
  return <section className="panel analytics-chart">
    <span className="eyebrow">MEASURED · EXECUTION</span>
    <h2>Completed inspections over time</h2>
    <p>Simulation clock, including holds and departure delays. Dashed marker: scripted disruption.</p>
    <div className="analytics-chart-body">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={data} margin={{ top: 20, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="#29405a" strokeDasharray="4 5" vertical={false} />
          <XAxis dataKey="seconds" type="number" domain={[0, "auto"]} tick={axis} unit=" s" />
          <YAxis allowDecimals={false} width={30} tick={axis} domain={[0, Math.max(...report.runs.map((run) => run.measured.tasks))]} />
          <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "#e7f0f9" }} labelFormatter={(value) => `${value} s`} />
          <Legend />
          {report.scenario.disruptions.map(({ tick }) =>
            <ReferenceLine key={tick} x={tick * TICK_SECONDS} stroke="#fbbf24" strokeDasharray="4 4" />)}
          {report.runs.map(({ mode }) => <Line key={mode} dataKey={mode} name={names[mode]} type="stepAfter"
            stroke={colors[mode]} strokeWidth={2.5} dot={false} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  </section>;
}

function ScoreChart({ report }) {
  const data = report.runs.map(({ mode, score }) => ({
    algorithm: names[mode], ...Object.fromEntries(Object.entries(score.components)
      .map(([key, { contribution }]) => [key, contribution])),
  }));
  return <section className="panel analytics-chart">
    <span className="eyebrow">MEASURED · SHARED SCORECARD</span>
    <h2>Objective score breakdown</h2>
    <p>Out of 100. Both results use the same normalized weights; less completed work reduces time and energy credit.</p>
    <div className="analytics-chart-body">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={data} margin={{ top: 16, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="#29405a" strokeDasharray="4 5" vertical={false} />
          <XAxis dataKey="algorithm" tick={axis} />
          <YAxis width={35} domain={[0, 100]} tick={axis} />
          <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: "#e7f0f9" }} formatter={(value) => format(value, "points")} />
          <Legend />
          {["time", "energy", "priority"].map((key) => <Bar key={key} dataKey={key} name={names[key]} stackId="score"
            fill={colors[key]} maxBarSize={74} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
    <p className="analytics-score-totals">{report.runs.map(({ mode, score }) =>
      <span key={mode} className={mode}>{names[mode]} <strong>{format(score.total)}</strong></span>)}</p>
    <p className="analytics-score-totals">{Object.entries(report.weights).map(([key, weight]) =>
      <span key={key}>{names[key]} {format(weight * 100, "%")}</span>)}</p>
  </section>;
}

function PlannerScores({ stages }) {
  const choices = stages.flatMap(({ seconds, plan }) => plan.decisions.flatMap((decision) => {
    const choice = decision.candidates.find((candidate) => candidate.drone_id === decision.drone_id);
    return choice?.score_components ? [{ seconds, id: decision.task_id, choice }] : [];
  }));
  if (!choices.length) return null;
  return <details className="analytics-explanation">
    <summary>Weighted planner scores by assigned task</summary>
    <p>These are candidate score contributions at decision time, separate from the measured evaluation score above.</p>
    <div className="analytics-scroll"><table>
      <thead><tr><th>When</th><th>Task / drone</th><th>Time</th><th>Energy</th><th>Priority</th><th>Total (out of 1)</th></tr></thead>
      <tbody>{choices.map(({ seconds, id, choice }) => <tr key={`${seconds}-${id}`}>
        <td>{format(seconds, "s")}</td><th scope="row">{id} / {choice.drone_id}</th>
        {["time", "energy", "priority"].map((key) => <td key={key}>{choice.score_components[key].contribution.toFixed(3)}</td>)}
        <td>{choice.score.toFixed(3)}</td>
      </tr>)}</tbody>
    </table></div>
  </details>;
}

function Rejections({ run }) {
  const rejected = run.plans.flatMap(({ seconds, plan }) =>
    plan.decisions.filter((decision) => !decision.drone_id).map((decision) => ({ seconds, decision })));
  return <div className="analytics-diagnostics">
    <h3 className={run.mode}>{names[run.mode]}</h3>
    {rejected.length === 0 && <p>No tasks rejected by this planner.</p>}
    {rejected.map(({ seconds, decision }) => {
      const standalone = decision.standalone_candidates?.filter((candidate) => candidate.sensor === decision.sensor) ?? [];
      return <details key={`${seconds}-${decision.task_id}`}>
        <summary>{seconds.toFixed(1)} s · {decision.task_id} {decision.task_name} <span>{decision.sensor}</span></summary>
        <p className="analytics-standalone">If planned alone from this snapshot: {standalone.length
          ? standalone.map((candidate) => `${candidate.drone_id}: ${candidate.remaining_pct == null ? candidate.reasons.join("; ") : `${format(candidate.remaining_pct, "%")} remaining${candidate.feasible ? " (feasible)" : ""}`}`).join(" · ")
          : "No sensor-compatible drone"}.</p>
        <ul>{decision.candidates.map((candidate) => <li key={candidate.drone_id}>
          <b>{candidate.drone_id} · {candidate.sensor}</b> — {candidate.reasons.join("; ")}
          {candidate.remaining_pct != null && <> · {format(candidate.remaining_pct, "%")} projected (15% minimum)</>}
          {candidate.projected_total_m != null && <> · {format(candidate.projected_total_m, "m")} / {format(candidate.range_m, "m")} range</>}
        </li>)}</ul>
      </details>;
    })}
    {run.measured.assignedUnfinishedIds.length > 0 && <p>Assigned but unfinished: {run.measured.assignedUnfinishedIds.join(", ")}</p>}
    {run.measured.notIntroducedIds.length > 0 && <p>Not introduced before the run stopped: {run.measured.notIntroducedIds.join(", ")}</p>}
  </div>;
}

function Results({ report }) {
  const [weighted, baseline] = report.runs;
  return <>
    <div className="analytics-run-header">
      <div><span className="eyebrow">COMPARISON RESULT</span><h2>{report.scenario.name}</h2></div>
      <div className="analytics-actions">
        <button onClick={() => download(report, "csv")}><Download size={15} /> Export CSV</button>
        <button onClick={() => download(report, "json")}><Download size={15} /> Export JSON</button>
      </div>
    </div>
    <div className="analytics-cards">
      {cards.map(([key, Icon]) => {
        const field = measuredFields.find((metric) => metric.key === key);
        const a = weighted.measured[key], b = baseline.measured[key];
        const change = delta(a, b, field.lower ?? false);
        return <article key={key} className="panel analytics-card">
          <div><span className="eyebrow">{field.label}</span><Icon size={17} /></div>
          <strong className="weighted">{format(a, field.unit)}</strong>
          <p>Baseline {format(b, field.unit)}</p>
          <small className={change.tone}>{change.text}</small>
        </article>;
      })}
    </div>
    <div className="analytics-split"><ProgressChart report={report} /><ScoreChart report={report} /></div>
    <section className="panel analytics-sheet">
      <h2>Measured simulation results</h2>
      <p>Positive improvement favors weighted. Shorter evaluation time can reflect less work; compare coverage and terminal status. Fleet energy is the sum of per-drone battery percentage points, not kWh.</p>
      <div className="analytics-scroll"><table>
        <thead><tr><th>Metric</th><th className="weighted">Weighted</th><th className="baseline">Nearest baseline</th><th>Relative to baseline</th></tr></thead>
        <tbody>
          <tr><th scope="row">Terminal status</th>{report.runs.map(({ mode, measured }) => <td key={mode}>
            {measured.status} · {measured.completed}/{measured.tasks} complete
            {measured.alert && <p>{measured.alert}</p>}</td>)}<td>—</td></tr>
          {measuredFields.map(({ key, label, unit, lower }) => {
            const a = weighted.measured[key], b = baseline.measured[key];
            const change = delta(a, b, lower ?? (key === "detected" || key === "resolved" ? null : false));
            return <tr key={key}><th scope="row">{label}</th><td>{format(a, unit)}</td><td>{format(b, unit)}</td>
              <td className={change.tone}>{change.text}</td></tr>;
          })}
          <tr><th scope="row">Evaluation score (out of 100)</th><td>{format(weighted.score.total)}</td>
            <td>{format(baseline.score.total)}</td><td>{delta(weighted.score.total, baseline.score.total, false).text}</td></tr>
        </tbody>
      </table></div>
      <p>Full mission completion time is unavailable unless every task was completed and the fleet reached a terminal state. The constraint row counts ticks rejected by runtime guards; they are rolled back. Runtime values vary by machine and load.</p>
    </section>
    <section className="panel analytics-sheet">
      <span className="eyebrow">ESTIMATES · INITIAL PLANNER ONLY</span>
      <h2>Before takeoff</h2>
      <p>Proposed assignments and routes, with no departure waits, disruptions or hover energy. Longest flight excludes inspection time.</p>
      <div className="analytics-scroll"><table>
        <thead><tr><th>Algorithm</th><th>Assigned</th><th>Longest flight</th><th>Fleet energy</th><th>Distance</th></tr></thead>
        <tbody>{report.runs.map(({ mode, estimate }) => <tr key={mode}><th scope="row" className={mode}>{names[mode]}</th>
          <td>{estimate.assigned}/{estimate.tasks}</td><td>{format(estimate.maxFlightSec, "s")}</td>
          <td>{format(estimate.energyPoints, "pp")}</td><td>{format(estimate.distanceM, "m")}</td></tr>)}</tbody>
      </table></div>
      <details className="analytics-explanation"><summary>How the planner and evaluation objectives work</summary>
        <p>The weighted planner selects within the existing priority order. Time favors a shorter projected round trip, energy favors remaining battery, and priority favors earlier inspection completion more strongly for urgent work. The baseline always chooses the nearest feasible routed task and drone within a priority tier. Both enforce the same constraints.</p>
        <p>The measured score uses completion share × 100 ÷ (1 + elapsed seconds / 300) for time, completion share × unspent share of starting battery budget × 100 for energy, and priority-weighted coverage (Urgent 3, High 2, Normal 1) for priority. Each component is multiplied by its normalized slider weight.</p>
      </details>
      <PlannerScores stages={weighted.plans} />
    </section>
    <section className="panel analytics-sheet">
      <span className="eyebrow">ESTIMATES · REJECTION DIAGNOSTICS</span>
      <h2>Why tasks were unassigned</h2>
      <p>Expand decisions to see each candidate’s route, sensor, projected reserve and other rejection reasons at the time of planning.</p>
      <div className="analytics-split">{report.runs.map((run) => <Rejections key={run.mode} run={run} />)}</div>
    </section>
  </>;
}

export default function Analytics() {
  const [scenarioId, setScenarioId] = useState(scenarios[0].id);
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = useRef(null);
  const scenario = scenarios.find(({ id }) => id === scenarioId);
  const changed = report && Object.keys(weights).some((key) => weights[key] !== report.settings[key]);
  useEffect(() => () => current.current?.abort(), []);

  async function run() {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setError("");
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
      const result = await runComparison(scenario, weights, signal);
      if (current.current === controller && !controller.signal.aborted) setReport(result);
    } catch (failure) {
      if (current.current === controller && !controller.signal.aborted) setError(requestError(failure));
    } finally {
      if (current.current === controller) {
        current.current = null;
        setBusy(false);
      }
    }
  }

  function reset() {
    current.current?.abort();
    current.current = null;
    setScenarioId(scenarios[0].id);
    setWeights(DEFAULT_WEIGHTS);
    setReport(null);
    setBusy(false);
    setError("");
  }

  return <div className="analytics">
    <section className="panel analytics-hero">
      <div className="analytics-hero-copy">
        <span className="eyebrow"><BarChart3 size={16} /> PHASE 7 · PERFORMANCE ANALYTICS</span>
        <h2>Compare mission performance</h2>
        <p>Run weighted assignment and the nearest-task baseline against the same fleet, restrictions, and scripted events. Both runs use the same simulator and keep their own planning strategy after a disruption.</p>
      </div>
      <div className="analytics-config">
        <label>Evaluation scenario<select disabled={busy} value={scenarioId} onChange={(event) => {
          setScenarioId(event.target.value); setReport(null); setError("");
        }}>{scenarios.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
        <p>{scenario.description}</p>
        <div className="analytics-sliders">{Object.keys(weights).map((key) => <label key={key}>
          <span>{names[key]} <b>{weights[key]}</b></span>
          <input aria-label={`${names[key]} weight`} type="range" min="0" max="100" value={weights[key]} disabled={busy}
            onChange={(event) => setWeights({ ...weights, [key]: Number(event.target.value) })} />
        </label>)}</div>
        <p>Weights are normalized when the comparison runs. They affect weighted assignments and the shared evaluation score, never feasibility or baseline assignments.</p>
        <div className="analytics-actions">
          <button className="accent-btn" onClick={run} disabled={busy}><Play size={15} />{busy ? "Running…" : "Run Comparison"}</button>
          <button onClick={reset}><RotateCcw size={15} /> Reset</button>
        </div>
        {changed && <p role="status">Weights changed. Run again to recalculate; the displayed results use the previous weights.</p>}
        {busy && <p role="status">Planning and simulating both algorithms…</p>}
        {error && <p role="alert" className="analytics-error">{error}</p>}
      </div>
    </section>
    {report ? <Results report={report} /> : !busy && <p className="analytics-empty">Run a comparison to see measured results, estimates, and rejection details.</p>}
  </div>;
}
