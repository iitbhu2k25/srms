"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Card, PageHeader } from "@/components/ui";
import Satellite, { offsets } from "./Satellite";

import { Core, CoreLighting } from "./Core";
import sites from "./sites.json";

// Book1.xlsx, Sheet1 B2:J6. IDs follow row order. All rows share this sequence.
const materials = [
  { name: "Silt", color: "#b7ad8f" },
  { name: "Clay", color: "#b86443" },
  { name: "Sand", color: "#f0ca80" },
  { name: "Sandy clay", color: "#9e7560" },
];
const profiles = sites.map(site => {
  let depth = 0;
  const layers = site.thickness.map((metres, i) => {
    const top = depth;
    depth += metres;
    return { ...materials[i], top, bottom: depth, metres };
  });
  return { ...site, layers, depth, ...offsets(site.lat, site.lon) };
});

const defaultView = { focus: "", zoom: 1, x: 0, y: 0 };
const initialAngle = -32;
const initialTilt = 28;

export default function Tem3D() {
  const [selected, select] = useState(profiles[0]);
  const [layerIndex, chooseLayer] = useState(0);
  const layer = selected.layers[layerIndex];
  const [angle, rotate] = useState(initialAngle);
  const [tilt, incline] = useState(initialTilt);
  const [pan, setPan] = useState(true);
  const svg = useRef<SVGSVGElement>(null);
  const [camera, setView] = useState(defaultView);
  const drag = useRef<{
    x: number; y: number; pan: boolean; moved: boolean; site?: string; layer?: string;
  } | null>(null);

  useEffect(() => {
    const node = svg.current!;
    function zoomAtCursor(event: WheelEvent) {
      event.preventDefault();
      const matrix = node.getScreenCTM();
      if (!matrix) return;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      const target = (event.target as Element).closest<SVGGElement>("[data-site]")?.dataset.site;
      const hovered = profiles.find(site => site.id === target);
      if (hovered && !camera.focus && event.deltaY < 0) select(hovered);
      setView(old => {
        const zoom = Math.max(0.001, Math.min(30, old.zoom * Math.exp(-event.deltaY * 0.0015)));
        const focus = old.focus || target;
        if (focus && zoom >= 1) return { ...old, zoom, focus };
        if (old.focus) return { ...defaultView, zoom, x:350*(1-zoom), y:210*(1-zoom) };
        const ratio = zoom / old.zoom;
        return { zoom, focus: "", x: point.x + (old.x - point.x) * ratio, y: point.y + (old.y - point.y) * ratio };
      });
    }
    node.addEventListener("wheel", zoomAtCursor, { passive: false });
    return () => node.removeEventListener("wheel", zoomAtCursor);
  }, [camera.focus]);

  const a = angle * Math.PI / 180;
  const t = tilt * Math.PI / 180;
  const scale = 0.125;
  const vertical = scale * 18 * Math.cos(t);

  function project(east: number, north: number, elevation: number) {
    return {
      x: 350 + scale * (east * Math.cos(a) - north * Math.sin(a)),
      y: 210 - (elevation - 87) * vertical - scale * Math.sin(t) * (east * Math.sin(a) + north * Math.cos(a)),
    };
  }
  const columns = profiles.map(site => ({ site, ...project(site.east, site.north, site.elevation) }))
    .sort((p, q) => p.y - q.y);

  const focused = columns.find(c => c.site.id === camera.focus);
  const view = focused ? {
    ...camera, x: 350 - focused.x * camera.zoom, y: 76 - focused.y * camera.zoom,
  } : camera;
  function inspect(site: typeof selected, index: number) {
    select(site);
    chooseLayer(index);
    setView(v => ({ ...v, focus: site.id, zoom: Math.max(3, v.zoom) }));
  }

  return <>
    <PageHeader title="3D TEM Visualization" source="survey"
      subtitle="Book1.xlsx · Five survey sites in the Varuna basin. Select a column to inspect its layers." />
    <div className="grid g-main">
      <Card title="Satellite terrain & TEM profiles" actions={
        <button className="btn" onClick={() => { rotate(initialAngle); incline(initialTilt); setView(defaultView); }}>
          <RotateCcw size={14} /> Reset view
        </button>
      }>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <button className={pan ? "btn primary" : "btn"} aria-pressed={pan} onClick={() => setPan(true)}>Pan</button>
          <button className={!pan ? "btn primary" : "btn"} aria-pressed={!pan} onClick={() => setPan(false)}>Rotate</button>
          <button className="btn" onClick={() => setView({ ...defaultView, zoom: 30, focus: selected.id })}>Close-up</button>
          <label>Rotation <input type="range" min="-180" max="180" value={angle}
            onChange={e => rotate(Number(e.target.value))} /> {Math.round(angle)}°</label>
          <label>Tilt <input type="range" min="10" max="38" value={tilt}
            onChange={e => incline(Number(e.target.value))} /> {Math.round(tilt)}°</label>
        </div>
        <p className="muted">Drag to {pan ? "pan" : "rotate and tilt"} · Scroll to zoom · Click a layer to inspect it</p>
        <svg ref={svg}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {
              x: e.clientX, y: e.clientY, pan: pan || e.shiftKey, moved: false,
              layer: (e.target as Element).closest<SVGGElement>("[data-layer]")?.dataset.layer,
              site: (e.target as Element).closest<SVGGElement>("[data-site]")?.dataset.site,
            };
            e.currentTarget.style.cursor = "grabbing";
          }}
          onPointerMove={e => {
            const start = drag.current;
            if (!start || !e.isPrimary) return;
            const dx = e.clientX - start.x, dy = e.clientY - start.y;
            if (!start.moved && Math.hypot(dx, dy) < 4) return;
            start.moved = true;
            start.x = e.clientX;
            start.y = e.clientY;
            if (start.pan) {
              const factor = 700 / e.currentTarget.getBoundingClientRect().width;
              setView(v => ({ zoom: v.zoom, focus: "", x: (v.focus ? view.x : v.x) + dx * factor, y: (v.focus ? view.y : v.y) + dy * factor }));
            } else {
              rotate(value => ((value - dx + 180) % 360 + 360) % 360 - 180);
              incline(value => Math.min(38, Math.max(10, value + dy * 0.25)));
            }
          }}
          onPointerUp={e => {
            if (!e.isPrimary) return;
            const start = drag.current;
            const site = profiles.find(p => p.id === start?.site);
            if (site && !start?.moved) inspect(site, Number(start?.layer ?? layerIndex));
          }}
          onLostPointerCapture={e => {
            drag.current = null;
            e.currentTarget.style.cursor = "grab";
          }}
          viewBox="0 0 700 545" style={{ width: "100%", display: "block", margin: "12px 0", borderRadius: 10, background: "#0b2530", touchAction: "none", userSelect: "none", cursor: "grab" }}
          aria-label="TEM profiles positioned by longitude and latitude, with depth increasing downward">
          <CoreLighting />
          <Satellite view={view} angle={a} tilt={t} />
          <g transform={`translate(54 54) rotate(${-angle})`} fill="#8ce5ed" textAnchor="middle">
            <text y="-24" fontWeight="bold">N</text>
            <path d="M0 -18 L9 15 L0 9 L-9 15Z" />
          </g>
          {columns.map(({ site, x, y }) =>
            <Core key={site.id} site={site} x={view.x+x*view.zoom} y={view.y+y*view.zoom}
              zoom={view.zoom} tilt={t} active={site.id === selected.id} layerIndex={layerIndex} />
          )}
          <text x="18" y="526" fill="white" stroke="#0b2530" strokeWidth="4" paintOrder="stroke">{view.zoom < 0.35 ? "TEM locations" : view.zoom > 1 ? "Depth below ground (m)" : "18× vertical exaggeration"}</text>
          <text x="682" y="526" textAnchor="end" fill="white" stroke="#0b2530" strokeWidth="4" paintOrder="stroke">Imagery © Esri</text>
        </svg>
        <div className="row" style={{ flexWrap: "wrap" }}>
          {materials.map(m => <span key={m.name}><b style={{ color: m.color }}>■</b> {m.name}</span>)}
        </div>
      </Card>
      <Card title="Site profile" actions={
        <select aria-label="Survey site" value={selected.id}
          onChange={e => inspect(profiles[e.target.selectedIndex], layerIndex)}>
          {profiles.map(site => <option key={site.id}>{site.id}</option>)}
        </select>
      }>
        <div aria-live="polite">
          <p className="muted">{selected.lat.toFixed(6)}° N · {selected.lon.toFixed(6)}° E</p>
          <p>Ground elevation ≈ {selected.elevation} m · Profile base ≈ {selected.elevation - selected.depth} m</p>
          <h2>{selected.depth} m total depth</h2>
          <div style={{ marginTop:12, padding:12, background:"var(--accent-soft)", borderLeft:"5px solid "+layer.color }}>
            <strong>{layer.name} · {layer.metres} m thick</strong>
            <div>{layer.top}–{layer.bottom} m below ground</div>
            <div>Elevation ≈ {selected.elevation-layer.top} to {selected.elevation-layer.bottom} m</div>
          </div>
          <div style={{ display: "flex", height: 14, borderRadius: 5, overflow: "hidden", margin: "14px 0" }}>
            {selected.layers.map(l => <div key={l.name} style={{ flex: l.metres, background: l.color }} />)}
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Layer</th><th>Depth (m)</th><th>Thick. (m)</th></tr></thead>
              <tbody>{selected.layers.map((l,i) => <tr key={l.name} onClick={() => inspect(selected,i)}
                style={{cursor:"pointer",background:i===layerIndex ? "var(--accent-soft)" : undefined}}>
                <td><button type="button" aria-pressed={i===layerIndex} style={{border:0,padding:0,background:"none",cursor:"pointer",color:"inherit"}}><b style={{ color: l.color }}>■</b> {l.name}</button></td>
                <td>{l.top}–{l.bottom}</td><td>{l.metres}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </div>
        <p>Depth starts at each site’s ground surface. The workbook values are interpreted as layer thicknesses.</p>
        <p className="muted">Site IDs follow spreadsheet order. Column widths and soil textures are illustrative. Depth scales gradually with zoom to keep all layers visible. Terrain near the sites uses UP_DEM.tif (1 km cells, elevations assumed in metres). Layers between sites have not been interpolated.</p>
      </Card>
    </div>
  </>;
}
