import { DEPTH_TICKS, MAX_DEPTH, SITES } from "./data";
import css from "./tem.module.css";

const W = 1100, H = 480, LEFT = 60, TOP = 40, BAR = 74;
const y = (metres: number) => TOP + metres / MAX_DEPTH * (H - TOP - 24);
const step = (W - LEFT) / SITES.length;

/** All sites side by side on one true-to-scale depth axis. */
export default function Compare({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  return (
    <div className="table-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className={css.compare} role="group" aria-label="Layer depths at the five sites">
        {DEPTH_TICKS.map(d => <g key={d}>
          <line x1={LEFT} x2={W} y1={y(d)} y2={y(d)} stroke={d ? "#e3e8ef" : "#475569"} strokeWidth={d ? 1 : 2} />
          <text x={LEFT - 8} y={y(d) + 4} textAnchor="end" fontSize="12" fill="#64748b">{d} m</text>
        </g>)}
        <text x="13" y={y(50)} transform={`rotate(-90 13 ${y(50)})`} textAnchor="middle" fontSize="12" fill="#64748b">Depth below ground</text>
        {SITES.map((site, i) => {
          const x = LEFT + step * i + 18;
          const on = site.id === selected;
          return (
            <g key={site.id} className={css.bar} role="button" tabIndex={0} aria-pressed={on}
              aria-label={`${site.id}: ${site.layers.map(l => `${l.name} ${l.top} to ${l.bottom} metres`).join(", ")}`}
              onClick={() => onSelect(site.id)}
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(site.id); } }}>
              <rect x={LEFT + step * i + 3} y="4" width={step - 6} height={H - 6} rx="8" className={css.hit} fill={on ? "#e0f2f7" : "transparent"} />
              <text x={x} y="27" fontSize="14" fontWeight="600" fill="#0f172a">{site.id}</text>
              {site.layers.map(l => (
                <g key={l.name}>
                  <title>{`${site.id} · ${l.name}\n${l.top}–${l.bottom} m below ground\n${l.water}`}</title>
                  <rect x={x} y={y(l.top) + 1} width={BAR} height={y(l.bottom) - y(l.top) - 2} rx="2" fill={l.color} />
                  <text x={x + BAR + 8} y={(y(l.top) + y(l.bottom)) / 2 + 4} fontSize="12" fill="#0f172a">{l.name} {l.metres} m</text>
                </g>
              ))}
              <text x={x} y={y(site.depth) + 15} fontSize="12" fill="#64748b">Ends at {site.depth} m</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
