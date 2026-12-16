type Layer = { name: string; color: string; top: number; bottom: number; metres: number };
type Site = { id: string; depth: number; layers: Layer[] };

export function CoreLighting() {
  return <defs>
    <linearGradient id="shade">
      <stop stopColor="#180d06" stopOpacity=".72" />
      <stop offset=".09" stopColor="#432a16" stopOpacity=".31" />
      <stop offset=".27" stopColor="#fff5d9" stopOpacity=".32" />
      <stop offset=".49" stopColor="#fff3cb" stopOpacity=".05" />
      <stop offset=".87" stopColor="#231207" stopOpacity=".54" />
      <stop offset="1" stopColor="#0e0804" stopOpacity=".82" />
    </linearGradient>
    <filter id="grains" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".43 .82" numOctaves="4" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
      <feComponentTransfer>
        <feFuncR type="linear" slope="3" intercept="-1" />
        <feFuncG type="linear" slope="3" intercept="-1" />
        <feFuncB type="linear" slope="3" intercept="-1" />
      </feComponentTransfer>
    </filter>
    <pattern id="soil" width="64" height="64" patternUnits="userSpaceOnUse">
      <rect width="64" height="64" filter="url(#grains)" />
    </pattern>
  </defs>;
}

export function Core({ site, x, y, zoom, tilt, active, layerIndex }: {
  site: Site; x: number; y: number; zoom: number; tilt: number; active: boolean; layerIndex: number;
}) {
  if (zoom < 0.35) return <circle data-site={site.id} cx={x} cy={y} r={5}
    fill={active ? "#67e8f9" : "#234654"} stroke="white"><title>{site.id}</title></circle>;

  // Grow continuously, leaving room for the deepest profile and labels at maximum zoom.
  const growth = Math.log(Math.max(1, zoom)) / Math.log(30);
  const scale = Math.min(zoom, 1) + growth * 0.88;
  const radius = 20 * scale * (1 + growth * 0.45);
  const ry = radius * Math.sin(tilt);
  const vertical = 2.25 * Math.cos(tilt) * scale;
  const detail = zoom >= 3 && active;
  const side = x > 480 ? -1 : 1;
  const accent = "#71f5ff";
  let previous = -40;

  return <g data-site={site.id} transform={`translate(${x} ${y})`} style={{cursor:"pointer"}}>
    {site.layers.map((layer, i) => {
      const top = vertical * layer.top, bottom = vertical * layer.bottom;
      const body = `M${-radius} ${top} V${bottom} a${radius} ${ry} 0 0 0 ${2*radius} 0 V${top} a${radius} ${ry} 0 0 1 ${-2*radius} 0`;
      const chosen = active && layerIndex === i;
      const middle = (top + bottom) / 2;
      const label = Math.max(previous + 48, middle);
      previous = label;
      return <g key={layer.name} data-layer={i}>
        <title>{`${site.id} · ${layer.name} · ${layer.top}–${layer.bottom} m · ${layer.metres} m thick`}</title>
        <path d={body} fill={layer.color} />
        <path d={body} fill="url(#soil)" opacity={[.52,.32,.75,.58][i]} />
        <path d={body} fill="url(#shade)" stroke={chosen ? accent : "#321e1366"} strokeWidth={chosen ? 2.5 : 0.7} />
        {detail && <>
          <path d={`M${side*radius} ${middle} L${side*(radius+28)} ${label}`} stroke={chosen ? accent : "white"} strokeWidth="1.5" />
          <g transform={`translate(${side*(radius+28)-(side<0?154:0)} ${label-21})`}>
            <rect width="154" height="42" rx="6" fill="#08222ef5" stroke={chosen ? accent : "#ffffff55"} />
            <circle cx="12" cy="13" r="4" fill={layer.color} />
            <text pointerEvents="none" x="22" y="17" fontSize="13" fontWeight="600" fill={chosen ? accent : "white"}>{layer.name}</text>
            <text pointerEvents="none" x="10" y="33" fontSize="12" fill="#dcebf0">{layer.top}–{layer.bottom} m · {layer.metres} m thick</text>
          </g>
        </>}
      </g>;
    })}
    <g data-layer="0">
      <ellipse rx={radius} ry={ry} fill={site.layers[0].color} />
      <ellipse rx={radius} ry={ry} fill="url(#soil)" stroke={active ? accent : "#fff"} strokeWidth={active ? 2 : 1} />
    </g>
    <rect x="-37" y={-ry-32} width="74" height="24" rx="6" fill={active ? accent : "#234654"} />
    <text y={-ry-15} textAnchor="middle" fontWeight="600" fill={active ? "#082631" : "white"}>{site.id}</text>
    <text y={vertical*site.depth+ry+19} stroke="#0b2530" strokeWidth="4" paintOrder="stroke" textAnchor="middle" fill="white">{site.depth} m</text>
  </g>;
}
