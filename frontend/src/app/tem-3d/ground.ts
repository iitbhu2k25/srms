import { CENTER, HALF, toKm } from "./data";

const ZOOM = 15;
const TILE = 256;
const WORLD = TILE * 2 ** ZOOM;
const pixelX = (lon: number) => (lon + 180) / 360 * WORLD;
const pixelY = (lat: number) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * WORLD;

const { east: kmLon, north: kmLat } = toKm(CENTER.lat + 1, CENTER.lon + 1);
const left = pixelX(CENTER.lon - HALF / kmLon), right = pixelX(CENTER.lon + HALF / kmLon);
const top = pixelY(CENTER.lat + HALF / kmLat), bottom = pixelY(CENTER.lat - HALF / kmLat);

export function createGroundCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(right - left);
  canvas.height = Math.round(bottom - top);
  return canvas;
}

/** Paints satellite imagery and the river on the canvas; `onUpdate(false)` means some tiles could not be loaded. */
export function paintGround(canvas: HTMLCanvasElement, rivers: GeoJSON.FeatureCollection | undefined, onUpdate: (ok: boolean) => void) {
  const ctx = canvas.getContext("2d")!;
  let cancelled = false;

  function drawRivers() {
    ctx.lineJoin = ctx.lineCap = "round";
    for (const { geometry } of rivers?.features ?? []) {
      const lines = geometry.type === "LineString" ? [geometry.coordinates]
        : geometry.type === "MultiLineString" ? geometry.coordinates : [];
      for (const [color, width] of [["#ffffff", 15], ["#0284c7", 9]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        for (const line of lines) {
          ctx.beginPath();
          line.forEach(([lon, lat]) => ctx.lineTo(pixelX(lon) - left, pixelY(lat) - top));
          ctx.stroke();
        }
      }
    }
  }

  ctx.fillStyle = "#a9b8a0";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawRivers();

  const jobs: Promise<{ image: HTMLImageElement; x: number; y: number } | null>[] = [];
  for (let x = Math.floor(left / TILE); x <= Math.floor(right / TILE); x++) {
    for (let y = Math.floor(top / TILE); y <= Math.floor(bottom / TILE); y++) {
      jobs.push(new Promise(resolve => {
        const image = new Image();
        image.crossOrigin = "anonymous"; // required to use the canvas as a WebGL texture
        image.onload = () => resolve({ image, x, y });
        image.onerror = () => resolve(null);
        image.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${ZOOM}/${y}/${x}`;
      }));
    }
  }
  Promise.all(jobs).then(tiles => {
    if (cancelled) return;
    for (const tile of tiles) if (tile) ctx.drawImage(tile.image, tile.x * TILE - left, tile.y * TILE - top);
    drawRivers();
    onUpdate(tiles.every(Boolean));
  });
  return () => { cancelled = true; };
}
