import { useEffect, useRef, useState } from "react";
import terrain from "./terrain.json";

const latitude = 25.4323;
const longitude = 82.5371;
const mercatorY = (lat: number) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2;
const originX = (longitude + 180) / 360;
const originY = mercatorY(latitude);
const circumference = 40075016.686 * Math.cos(latitude * Math.PI / 180);

export function offsets(lat: number, lon: number) {
  return {
    east: (lon - longitude) / 360 * circumference,
    north: (originY - mercatorY(lat)) * circumference,
  };
}

type View = { zoom: number; x: number; y: number };
type Point = { x: number; y: number };
type Tile = { image: HTMLImageElement; failed: boolean };

// Warp only the surveyed area. Beyond the DEM sample grid the map stays planar.
function drape(ctx: CanvasRenderingContext2D, source: HTMLCanvasElement, map: DOMMatrix, vertical: number) {
  const rows = terrain.map((row, j) => row.map((height, i) => {
    const { east, north } = offsets(latitude + (j-4)*500/111000,
      longitude + (i-4)*500/(111320*Math.cos(latitude*Math.PI/180)));
    const point = map.transformPoint({ x: east, y: -north });
    return { x: point.x, y: point.y, shift: (87-height)*vertical };
  }));
  type Vertex = Point & { shift: number };
  function triangle(a: Vertex, b: Vertex, c: Vertex) {
    if (Math.max(a.x,b.x,c.x)<0 || Math.min(a.x,b.x,c.x)>700 ||
        Math.max(a.y,b.y,c.y)<0 || Math.min(a.y,b.y,c.y)>545) return;
    const basis = (k: number) => new DOMMatrix([b.x-a.x, b.y-a.y+k*(b.shift-a.shift),
      c.x-a.x, c.y-a.y+k*(c.shift-a.shift), a.x, a.y+k*a.shift]);
    const warp = basis(1).multiply(basis(0).inverse());
    ctx.save();
    ctx.transform(warp.a, warp.b, warp.c, warp.d, warp.e, warp.f);
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(b.x,b.y);
    ctx.lineTo(c.x,c.y);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(source,0,0,700,545);
    ctx.restore();
  }
  for (let j=1; j<rows.length; j++) {
    for (let i=1; i<rows[j].length; i++) {
      const a = rows[j][i-1], b = rows[j-1][i];
      triangle(a,b,rows[j][i]);
      triangle(a,b,rows[j-1][i-1]);
    }
  }
}

export default function Satellite({ view, angle, tilt }: { view: View; angle: number; tilt: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cache = useRef(new Map<string, Tile>());
  const [status, setStatus] = useState("");
  useEffect(() => {
    const node = canvas.current!;
    const ctx = node.getContext("2d")!;
    const scale = view.zoom * 0.125;
    const cos = Math.cos(angle), sin = Math.sin(angle), pitch = Math.sin(tilt);
    const map = new DOMMatrix([scale*cos, -scale*pitch*sin, scale*sin, scale*pitch*cos,
      view.x + view.zoom*350, view.y + view.zoom*210]);
    const inverse = map.inverse();
    // Choose the native XYZ resolution closest to the screen's horizontal resolution.
    const level = Math.max(2, Math.min(17, Math.round(Math.log2(scale*circumference/256))));
    const count = 2 ** level;
    const size = circumference/count;
    const corners = [[0,0],[700,0],[700,545],[0,545]].map(([x,y]) => inverse.transformPoint({x,y}));
    const xs = corners.map(p => Math.floor(p.x/size + originX*count));
    const ys = corners.map(p => Math.floor(p.y/size + originY*count));
    const tiles = cache.current;
    const visible: { x: number; y: number; left: number; top: number; tile: Tile }[] = [];
    const key = (z: number, x: number, y: number) => {
      const n = 2 ** z;
      return `${z}/${y}/${((x%n)+n)%n}`;
    };
    for (let x=Math.min(...xs); x<=Math.max(...xs); x++) {
      for (let y=Math.max(0,Math.min(...ys)); y<=Math.min(count-1,Math.max(...ys)); y++) {
        const left = (x-originX*count)*size, top = (y-originY*count)*size;
        const center = map.transformPoint({x:left+size/2,y:top+size/2});
        const radius = size*scale*(Math.abs(cos)+Math.abs(sin))/2;
        if (Math.abs(center.x-350)>350+radius || Math.abs(center.y-272.5)>272.5+radius*pitch) continue;
        const id = key(level,x,y);
        const tile = tiles.get(id) ?? {image:new Image(), failed:false};
        tiles.delete(id);
        tiles.set(id,tile);
        visible.push({x,y,left,top,tile});
      }
    }
    while (tiles.size > Math.max(192,visible.length)) tiles.delete(tiles.keys().next().value!);
    const source = document.createElement("canvas");
    source.width = node.width;
    source.height = node.height;
    const plane = source.getContext("2d")!;
    function render() {
      plane.setTransform(2,0,0,2,0,0);
      plane.clearRect(0,0,700,545);
      plane.transform(map.a,map.b,map.c,map.d,map.e,map.f);
      let loading = false, failed = false;
      for (const {x,y,left,top,tile} of visible) {
        failed ||= tile.failed;
        loading ||= !tile.image.complete;
        // Keep cached parent imagery visible while higher-resolution tiles arrive.
        for (let d=0; d<=Math.min(5,level); d++) {
          const n = 2 ** d;
          const image = tiles.get(key(level-d,Math.floor(x/n),Math.floor(y/n)))?.image;
          if (!image?.naturalWidth || !image.complete) continue;
          const step = image.naturalWidth/n;
          plane.drawImage(image, ((x%n)+n)%n*step, y%n*step, step, step,
            left, top, size+0.8/scale, size+0.8/scale);
          break;
        }
      }
      ctx.setTransform(2,0,0,2,0,0);
      ctx.clearRect(0,0,700,545);
      ctx.drawImage(source,0,0,700,545);
      drape(ctx,source,map,scale*18*Math.cos(tilt));
      setStatus(failed ? "Some satellite tiles unavailable" : loading ? "Loading imagery…" : "");
    }
    let frame = 0;
    function refresh() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(render);
    }
    for (const {x,y,tile} of visible) {
      tile.image.onload = refresh;
      tile.image.onerror = () => { tile.failed = true; refresh(); };
      if (!tile.image.src) tile.image.src = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/"+key(level,x,y);
    }
    render();
    return () => {
      cancelAnimationFrame(frame);
      for (const {tile} of visible) tile.image.onload = tile.image.onerror = null;
    };
  }, [view,angle,tilt]);

  return <>
    <foreignObject width="700" height="545" pointerEvents="none">
      <canvas ref={canvas} width={1400} height={1090} style={{width:700,height:545}} />
    </foreignObject>
    <rect width="700" height="545" fill="#001c28" opacity=".18" />
    {status && <text x="350" y="32" textAnchor="middle" fill="white" stroke="#0b2530" strokeWidth="4" paintOrder="stroke">{status}</text>}
  </>;
}
