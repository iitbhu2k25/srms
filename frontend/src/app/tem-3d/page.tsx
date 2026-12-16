"use client";

import { useState } from "react";
import { ArrowDownToLine, Layers, MapPin, Ruler } from "lucide-react";
import { Card, PageHeader, Stat } from "@/components/ui";
import Compare from "./Compare";
import { MATERIALS, SAND, SITES } from "./data";
import Scene, { EXAGGERATION, type ViewName } from "./Scene";
import css from "./tem.module.css";

const range = (values: number[]) => `${Math.min(...values)}–${Math.max(...values)} m`;
const VIEWS: [ViewName, string][] = [["3d", "3D view"], ["side", "Side view"], ["top", "Top view"]];
const Swatch = ({ color }: { color: string }) => <span className={css.swatch} style={{ background: color }} />;

export default function Tem3D() {
  const [selected, select] = useState(SITES[0].id);
  const [view, setView] = useState<{ name: ViewName }>({ name: "3d" });
  const [between, setBetween] = useState(false);
  const site = SITES.find(s => s.id === selected)!;
  const sand = site.layers[SAND];

  return <>
    <PageHeader title="3D TEM Visualization" source="survey"
      subtitle="What lies under the ground at five TEM survey sites near the Varuna river, from the surface down to about 100 m." />

    <div className="grid g-4" style={{ marginBottom: 16 }}>
      <Stat icon={MapPin} label="Survey sites" value={SITES.length} hint="Same four layers at every site" />
      <Stat icon={ArrowDownToLine} label="Depth to sand" value={range(SITES.map(s => s.layers[SAND].top))} hint="Below silt and clay" />
      <Stat icon={Layers} label="Sand thickness" value={range(SITES.map(s => s.layers[SAND].metres))} hint="The layer most likely to hold groundwater" />
      <Stat icon={Ruler} label="Depth surveyed" value={range(SITES.map(s => s.depth))} hint="Varies by site" />
    </div>

    <div className="grid g-main">
      <Card flush title="Under the ground" actions={
        <div className="row">{VIEWS.map(([name, text]) =>
          <button key={name} type="button" className={`chip ${view.name === name ? "on" : ""}`} onClick={() => setView({ name })}>{text}</button>)}
        </div>
      }>
        <Scene selected={selected} onSelect={select} between={between} view={view} />
        <div className="map-legend">
          {MATERIALS.map(m => <span key={m.name}><Swatch color={m.color} />{m.name}</span>)}
          <span style={{ flex: 1 }} />
          <label style={{ display: "inline-flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
            <input type="checkbox" checked={between} onChange={e => setBetween(e.target.checked)} />
            Show estimated layers between sites
          </label>
        </div>
        <p className="small muted" style={{ margin: 0, padding: "0 16px 12px" }}>
          Drag to turn, scroll to zoom, click a column to select it. Depth is stretched {EXAGGERATION}× so the layers can be seen.
          {between && " The pale panels are straight lines drawn between neighbouring sites. They are an estimate, not a measurement."}
        </p>
      </Card>

      <Card title="Selected site" actions={
        <select aria-label="Survey site" value={selected} onChange={e => select(e.target.value)}>
          {SITES.map(s => <option key={s.id}>{s.id}</option>)}
        </select>
      }>
        <div aria-live="polite">
          <p style={{ margin: "0 0 12px", fontSize: 15 }}>
            At <b>{site.id}</b>, sand starts <b>{sand.top} m</b> below the ground and is <b>{sand.metres} m</b> thick.
          </p>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Layer</th><th className="num">Depth</th><th className="num">Thickness</th></tr></thead>
              <tbody>{site.layers.map(l => (
                <tr key={l.name}>
                  <td><span className="row"><Swatch color={l.color} /><b>{l.name}</b></span><div className="small muted">{l.water}</div></td>
                  <td className="num">{l.top}–{l.bottom} m</td>
                  <td className="num">{l.metres} m</td>
                </tr>))}
              </tbody>
            </table>
          </div>
          <dl className="kv" style={{ margin: "14px 0" }}>
            <dt>Location</dt><dd>{site.lat.toFixed(5)}° N, {site.lon.toFixed(5)}° E</dd>
            <dt>Ground elevation</dt><dd>about {site.elevation} m</dd>
            <dt>Profile ends</dt><dd>{site.depth} m below ground</dd>
          </dl>
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>
          The water notes describe how each material usually behaves; this survey file has no water measurements.
          Layer thicknesses are from Book1.xlsx and elevations from UP_DEM.tif (1 km cells). The ground is drawn flat because
          the sites differ by only {Math.max(...SITES.map(s => s.elevation)) - Math.min(...SITES.map(s => s.elevation))} m.
        </p>
      </Card>
    </div>

    <div style={{ marginTop: 16 }}>
      <Card title="Compare all sites" sub="Layer thickness on one depth scale · click a site to select it">
        <Compare selected={selected} onSelect={select} />
      </Card>
    </div>
  </>;
}
