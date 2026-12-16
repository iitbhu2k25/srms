"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { useApi } from "@/lib/api";
import { DEPTH_TICKS, HALF, MATERIALS, MAX_DEPTH, SITES } from "./data";
import { createGroundCanvas, paintGround } from "./ground";
import css from "./tem.module.css";

/** Depth is stretched: 100 m of depth would be invisible next to 4.4 km of ground. */
export const EXAGGERATION = 20;
const RADIUS = 0.12;
const depthY = (metres: number) => -metres * EXAGGERATION / 1000;
const FLOOR = depthY(MAX_DEPTH);

export type ViewName = "3d" | "side" | "top";
const CAMERAS: Record<ViewName, [number, number, number]> = {
  "3d": [7, 4.2, 14.5],
  side: [0, -0.6, 16.5],
  top: [0, 17, 0.01],
};

interface Api {
  select(id: string): void;
  between(show: boolean): void;
  look(view: ViewName): void;
  ground(rivers: GeoJSON.FeatureCollection | undefined, done: (ok: boolean) => void): () => void;
  dispose(): void;
}

function label(text: string, className: string, x: number, y: number, z: number) {
  const el = document.createElement("div");
  el.className = className;
  el.textContent = text;
  const object = new CSS2DObject(el);
  object.position.set(x, y, z);
  return object;
}

function build(host: HTMLDivElement, tip: HTMLDivElement, onSelect: (id: string) => void): Api {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor("#eef3f7");
  const labels = new CSS2DRenderer();
  labels.domElement.className = css.labels;
  host.append(renderer.domElement, labels.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(19, 1, 0.1, 100);
  scene.add(new THREE.AmbientLight("#ffffff", 2.1));
  const sun = new THREE.DirectionalLight("#ffffff", 1.6);
  scene.add(sun);

  // Ground surface (depth 0) with satellite imagery; see-through so the columns below stay visible.
  const canvas = createGroundCanvas();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * HALF, 2 * HALF),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.renderOrder = 2;
  scene.add(ground);

  // Depth grid on the four sides; only the sides behind the columns are shown.
  const corners = [[-HALF, HALF], [HALF, HALF], [HALF, -HALF], [-HALF, -HALF]];
  const gridMaterial = new THREE.LineBasicMaterial({ color: "#b4c1ce" });
  const edgeMaterial = new THREE.LineBasicMaterial({ color: "#475569" });
  const lines = (points: number[][], material: THREE.Material) => new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))), material);
  const sides = corners.map(([x1, z1], i) => {
    const [x2, z2] = corners[(i + 1) % 4];
    const side = lines(DEPTH_TICKS.flatMap(d => [[x1, depthY(d), z1], [x2, depthY(d), z2]]), gridMaterial);
    scene.add(side, lines([[x1, 0, z1], [x2, 0, z2], [x1, 0, z1], [x1, FLOOR, z1], [x1, FLOOR, z1], [x2, FLOOR, z2]], edgeMaterial));
    return { side, normal: new THREE.Vector3((x1 + x2) / 2, 0, (z1 + z2) / 2) };
  });
  const axes = corners.map(([x, z]) => {
    const axis = new THREE.Group();
    for (const d of DEPTH_TICKS) axis.add(label(`${d} m`, css.tick, x * 1.02, depthY(d), z * 1.02));
    scene.add(axis);
    return axis;
  });
  const compass: CSS2DObject[] = [];
  for (const [text, x, z] of [["North", 0, -HALF], ["South", 0, HALF], ["East", HALF, 0], ["West", -HALF, 0]] as const) {
    const object = label(text, css.compass, x * 1.16, 0, z * 1.16);
    compass.push(object);
    scene.add(object);
  }

  // Measured columns.
  const pickable: THREE.Mesh[] = [];
  const columns = SITES.map(site => {
    const group = new THREE.Group();
    group.position.set(site.east, 0, -site.north);
    const outline = new THREE.Group();
    const detail = new THREE.Group();
    let labelY = Infinity;
    site.layers.forEach((layer, i) => {
      const height = depthY(layer.top) - depthY(layer.bottom);
      const geometry = new THREE.CylinderGeometry(RADIUS, RADIUS, height, 40);
      const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: layer.color }));
      mesh.position.y = (depthY(layer.top) + depthY(layer.bottom)) / 2;
      mesh.userData = { site, layer };
      pickable.push(mesh);
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 40), edgeMaterial);
      edge.position.copy(mesh.position);
      outline.add(edge);
      group.add(mesh);
      labelY = Math.min(mesh.position.y, labelY - 0.2); // keep labels of thin layers apart
      const text = label(`${layer.name} · ${layer.top}–${layer.bottom} m`, css.layer, 0, labelY, 0);
      text.element.style.borderLeftColor = MATERIALS[i].color;
      text.center.set(-0.18, 0.5);
      detail.add(text);
    });
    const name = label("", css.siteAnchor, 0, 0.3, 0);
    const button = document.createElement("button");
    button.type = "button";
    button.className = css.site;
    button.textContent = site.id;
    button.onclick = () => onSelect(site.id);
    name.element.append(button);
    group.add(outline, detail, name, lines([[0, 0, 0], [0, 0.3, 0]], edgeMaterial));
    scene.add(group);
    return { site, group, outline, detail, button };
  });

  // Estimated layers: straight lines joining neighbouring sites around the survey area.
  const fence = new THREE.Group();
  const ring = [...SITES].sort((a, b) => Math.atan2(a.north, a.east) - Math.atan2(b.north, b.east));
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    MATERIALS.forEach((material, k) => {
      const p = [[a, a.layers[k].top], [b, b.layers[k].top], [b, b.layers[k].bottom], [a, a.layers[k].bottom]] as const;
      const geometry = new THREE.BufferGeometry().setFromPoints(
        p.map(([site, depth]) => new THREE.Vector3(site.east, depthY(depth), -site.north)));
      geometry.setIndex([0, 1, 2, 0, 2, 3]);
      const panel = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        color: material.color, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false,
      }));
      panel.renderOrder = 1;
      fence.add(panel);
    });
  });
  fence.visible = false;
  scene.add(fence);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.minDistance = 5;
  controls.maxDistance = 45;
  controls.maxPolarAngle = Math.PI * 0.6;

  let frame = 0;
  let current = "";
  const projected = new THREE.Vector3();
  function draw() {
    frame = 0;
    const eye = camera.position;
    sun.position.set(eye.x - eye.z * 0.5, eye.y + 3, eye.z + eye.x * 0.5);
    // Seen from the side the ground is faint so layer colours stay true; from the top it becomes a map.
    const height = THREE.MathUtils.clamp(Math.cos(controls.getPolarAngle()), 0, 1);
    const above = height > 0.85;
    ground.material.opacity = 0.3 + 0.65 * THREE.MathUtils.smoothstep(height, 0.4, 0.9);
    for (const { site, detail } of columns) detail.visible = site.id === current && !above;
    for (const { side, normal } of sides) side.visible = normal.x * eye.x + normal.z * eye.z < 0;
    // Level with the ground, the near and far directions would print on top of each other.
    for (const object of compass) {
      const { x, z } = object.position;
      const facing = Math.abs(x * eye.x + z * eye.z) / (Math.hypot(x, z) * Math.hypot(eye.x, eye.z));
      object.visible = height > 0.12 || facing < 0.8;
    }
    const screenX = corners.map(([x, z]) => projected.set(x, FLOOR / 2, z).project(camera).x);
    const leftmost = screenX.indexOf(Math.min(...screenX));
    axes.forEach((axis, i) => { axis.visible = i === leftmost && !above; });
    renderer.render(scene, camera);
    labels.render(scene, camera);
  }
  const redraw = () => { frame ||= requestAnimationFrame(draw); };
  controls.addEventListener("change", redraw);

  function look(view: ViewName) {
    controls.target.set(0, view === "top" ? 0 : -0.9, 0);
    // Step back on narrow screens so the whole block stays in view.
    const fit = Math.max(1, 1.3 / camera.aspect * (host.clientWidth < 500 ? 1.15 : 1));
    camera.position.set(...CAMERAS[view]).sub(controls.target).multiplyScalar(fit).add(controls.target);
    controls.update();
    redraw();
  }

  let sized = false;
  const observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    labels.setSize(width, height);
    if (!sized) look("3d");
    sized = true;
    redraw();
  });
  observer.observe(host);

  const ray = new THREE.Raycaster();
  function hit(event: PointerEvent) {
    const box = host.getBoundingClientRect();
    const x = event.clientX - box.left, y = event.clientY - box.top;
    ray.setFromCamera(new THREE.Vector2(x / box.width * 2 - 1, 1 - y / box.height * 2), camera);
    const found = ray.intersectObjects(pickable)[0]?.object.userData as { site: typeof SITES[number]; layer: typeof SITES[number]["layers"][number] } | undefined;
    return { x, y, width: box.width, found };
  }
  const surface = renderer.domElement;
  let pressed: { x: number; y: number } | null = null;
  surface.addEventListener("pointerdown", e => { pressed = { x: e.clientX, y: e.clientY }; tip.hidden = true; });
  surface.addEventListener("pointerup", e => {
    if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 5) {
      const { found } = hit(e);
      if (found) onSelect(found.site.id);
    }
    pressed = null;
  });
  surface.addEventListener("pointercancel", () => { pressed = null; });
  surface.addEventListener("pointermove", e => {
    if (pressed) return;
    const { x, y, width, found } = hit(e);
    tip.hidden = !found;
    surface.style.cursor = found ? "pointer" : "grab";
    if (!found) return;
    const { site, layer } = found;
    tip.textContent = `${site.id} · ${layer.name}\n${layer.top}–${layer.bottom} m below ground (${layer.metres} m thick)\n${layer.water}`;
    tip.style.left = `${Math.min(x + 14, width - 250)}px`;
    tip.style.top = `${y + 14}px`;
  });
  surface.addEventListener("pointerleave", () => { tip.hidden = true; });

  return {
    select(id) {
      current = id;
      for (const { site, group, outline, button } of columns) {
        const on = site.id === id;
        group.scale.set(on ? 1.35 : 1, 1, on ? 1.35 : 1);
        outline.visible = on;
        button.setAttribute("aria-pressed", String(on));
      }
      redraw();
    },
    between(show) { fence.visible = show; redraw(); },
    look,
    ground(rivers, done) {
      const update = () => { texture.needsUpdate = true; redraw(); };
      const cancel = paintGround(canvas, rivers, ok => { update(); done(ok); });
      update();
      return cancel;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
          object.geometry.dispose();
          object.material.dispose();
        }
      });
      texture.dispose();
      renderer.dispose();
      host.replaceChildren();
    },
  };
}

export default function Scene({ selected, onSelect, between, view }: {
  selected: string; onSelect: (id: string) => void; between: boolean;
  /** A new object re-applies the camera position, even for the same view name. */
  view: { name: ViewName };
}) {
  const host = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [api, setApi] = useState<Api | null>(null);
  const [failed, setFailed] = useState(false);
  const [imagery, setImagery] = useState<"loading" | "ready" | "partial">("loading");
  const rivers = useApi<GeoJSON.FeatureCollection>("/gis/rivers").data;

  useEffect(() => {
    let built: Api;
    try {
      built = build(host.current!, tip.current!, onSelect);
    } catch {
      setFailed(true); // WebGL is not available
      return;
    }
    setApi(built);
    return () => { built.dispose(); setApi(null); };
  }, [onSelect]);

  useEffect(() => api?.select(selected), [api, selected]);
  useEffect(() => api?.between(between), [api, between]);
  useEffect(() => api?.look(view.name), [api, view]);
  useEffect(() => api?.ground(rivers, ok => setImagery(ok ? "ready" : "partial")), [api, rivers]);

  return (
    <div className={css.scene}>
      <div ref={host} className={css.host} role="group" aria-label="3D view of the five TEM sites. The same values are in the comparison chart and table on this page." />
      <div ref={tip} className={css.tip} hidden />
      {failed
        ? <div className={css.failed}>This browser cannot show 3D graphics. Use the comparison chart below; it has the same data.</div>
        : <div className={css.credit}>{imagery === "partial" ? "Some satellite images did not load · " : imagery === "loading" ? "Loading satellite image… · " : ""}Imagery © Esri</div>}
    </div>
  );
}
