import sites from "./sites.json";

// Source: fast_backend/media/Book1.xlsx, Sheet1 B2:J6 (layer thickness in metres; every site has the same layer order).
// Site IDs follow the row order. Ground elevation is read from UP_DEM.tif at each site.
export const MATERIALS = [
  { name: "Silt", color: "#1f9a8a", water: "Water passes slowly" },
  { name: "Clay", color: "#b8432f", water: "Nearly blocks water" },
  { name: "Sand", color: "#e3a81c", water: "Holds and passes water easily" },
  { name: "Sandy clay", color: "#7d5ba6", water: "Water passes slowly" },
];
export const SAND = 2;

export interface Layer { name: string; color: string; water: string; top: number; bottom: number; metres: number }
export interface Site {
  id: string; lat: number; lon: number; elevation: number; depth: number; layers: Layer[];
  /** Kilometres east / north of the centre of the survey area. */
  east: number; north: number;
}

export const CENTER = { lat: 25.4323, lon: 82.5371 };
/** Half the side of the square ground block, km. */
export const HALF = 2.2;
/** Bottom of every depth axis, m. */
export const MAX_DEPTH = 100;
export const DEPTH_TICKS = [0, 20, 40, 60, 80, 100];

const KM_PER_DEG = 111.32;
export const kmPerDegLon = KM_PER_DEG * Math.cos(CENTER.lat * Math.PI / 180);
export const toKm = (lat: number, lon: number) => ({
  east: (lon - CENTER.lon) * kmPerDegLon,
  north: (lat - CENTER.lat) * KM_PER_DEG,
});

export const SITES: Site[] = sites.map(({ thickness, ...site }) => {
  let depth = 0;
  const layers = thickness.map((metres, i) => {
    const top = depth;
    depth += metres;
    return { ...MATERIALS[i], top, bottom: depth, metres };
  });
  return { ...site, layers, depth, ...toKm(site.lat, site.lon) };
});
