import { BookOpen, Play } from "lucide-react";
import { useState } from "react";
import { useMission } from "../context/mission";
import { demos } from "../data/demos";

export default function DemoGuide() {
  const mission = useMission();
  const [selection, setSelection] = useState(demos[0].id);
  const selected = demos.find(({ id }) => id === selection);
  const { demo, sim } = mission;
  const checkpoint = sim?.demoCheckpoint && !mission.demoApplied;
  const waiting = demo?.disruptions.length && !mission.demoApplied;
  return <section className="panel demo-guide" aria-labelledby="demo-heading">
    <div>
      <span className="eyebrow"><BookOpen size={14} /> IGNITE 2026 / GUIDED DEMO</span>
      <h2 id="demo-heading">Flood response walkthrough</h2>
      <p>{selected.description}</p>
      <p>Loading a scenario replaces the current configuration. Analytics benchmarks stay unchanged.</p>
    </div>
    <div>
      <label>Guided scenario
        <select value={selection} onChange={(event) => setSelection(event.target.value)}>
          {demos.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
        </select>
      </label>
      <div className="control-row demo-actions">
        <button className="accent-btn" onClick={() => mission.loadScenario(selection)}><Play size={14} /> Load scenario</button>
        {demo && <button onClick={() => mission.loadScenario(null)}>Restore benchmark configuration</button>}
      </div>
      {demo && <div className="demo-step">
        <strong>{demo.name}</strong>
        {!sim && <p>Generate weighted routes below, then select Start Mission. Playback is set to 10×.</p>}
        {sim && waiting && !checkpoint && <p>The guided checkpoint pauses the mission at 8.0 s.</p>}
        {checkpoint && <div className="control-row">
          <button className="accent-btn" disabled={mission.planning} onClick={mission.applyDemoEvent}>{demo.action}</button>
        </div>}
        {mission.demoApplied && <p>{mission.planning ? "Calculating replacement routes…" :
          "Review the before/after panel and the map. Use Resume Mission to continue if the plan is safe."}</p>}
        {sim?.status === "completed" && <p role="status">All inspections completed and all operating drones have landed.</p>}
      </div>}
    </div>
  </section>;
}
