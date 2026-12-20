// ボクセルこどもの国: kodomo.js を voxel モードで組み、上から見下ろす箱庭として眺めるページ。
// ドラッグ=回す、2 本指/右ドラッグ=動かす、ピンチ/ホイール=寄る。動物をタップすると紹介が出る。
import * as THREE from './lib/three.module.js';
import { createKodomo } from './kodomo.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbcd9ea);
scene.fog = new THREE.Fog(0xbcd9ea, 260, 900);
scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x7b6a4c, 1.5));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 1, 3000);
// 眺める中心・向き・距離
const view = { x: 0, y: 0, z: 0, yaw: 0.75, pitch: 0.72, dist: 120 };

const toast = document.getElementById('toast');
let toastT = 0;
function say(text) { toast.textContent = text; toast.style.opacity = 1; toastT = 5; }

const kodomo = createKodomo({
  scene, voxel: true, say,
  addSolid() {}, maxAniso: renderer.capabilities.getMaxAnisotropy(),
  getPlayer: () => ({ x: 1e9, z: 1e9 }),   // 箱庭では動物がこちらを向かない
});
await kodomo.load();
const B = kodomo.bounds();

// ゾーンへ飛ぶボタン
const zbar = document.getElementById('zones');
function goZone(zn) {
  const [x0, z0, x1, z1] = zn.box;
  view.x = (x0 + x1) / 2; view.z = zn.pens.length ? z1 - 20 : (z0 + z1) / 2;   // 柵は区画の手前寄り
  view.y = kodomo.groundAt(view.x, view.z) ?? 0;
  view.dist = Math.max(45, (x1 - x0) * 0.55);
}
for (const zn of kodomo.zones) {
  const b = document.createElement('button'); b.textContent = zn.name;
  b.addEventListener('click', () => goZone(zn)); zbar.append(b);
}
// ?zone=hunter&dist=40&yaw=0.8&pitch=0.6 で始めの眺めを変えられる
const Q = new URLSearchParams(location.search);
goZone(kodomo.zones.find((z) => z.id === (Q.get('zone') ?? 'ryukyu')) ?? kodomo.zones[0]);
for (const k of ['dist', 'yaw', 'pitch']) if (Q.has(k)) view[k] = +Q.get(k);
document.getElementById('msg').textContent = '動物をタップすると紹介が出ます';

// ------------------------------------------------ 操作
const ptrs = new Map();
let last = null, moved = 0;
const el = renderer.domElement;
el.addEventListener('contextmenu', (e) => e.preventDefault());
el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); last = null; moved = 0; });
el.addEventListener('pointerup', (e) => { ptrs.delete(e.pointerId); last = null; if (moved < 6) pick(e); });
el.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); last = null; });
el.addEventListener('pointermove', (e) => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, e);
  const P = [...ptrs.values()];
  const cx = P.reduce((s, p) => s + p.clientX, 0) / P.length, cy = P.reduce((s, p) => s + p.clientY, 0) / P.length;
  const span = P.length > 1 ? Math.hypot(P[0].clientX - P[1].clientX, P[0].clientY - P[1].clientY) : 0;
  if (last && last.n === P.length) {
    const dx = cx - last.cx, dy = cy - last.cy;
    moved += Math.abs(dx) + Math.abs(dy);
    if (P.length > 1 || e.buttons === 2 || e.shiftKey) {
      const k = view.dist / innerHeight * 1.1;
      const c = Math.cos(view.yaw), s = Math.sin(view.yaw);
      view.x -= (dx * c + dy * s / Math.sin(view.pitch)) * k * 0.6;
      view.z -= (-dx * s + dy * c / Math.sin(view.pitch)) * k * 0.6;
      if (P.length > 1 && last.span) view.dist = clampDist(view.dist * last.span / span);
    } else {
      view.yaw -= dx * 0.006;
      view.pitch = Math.min(1.45, Math.max(0.25, view.pitch + dy * 0.004));
    }
  }
  last = { n: P.length, cx, cy, span };
});
el.addEventListener('wheel', (e) => { e.preventDefault(); view.dist = clampDist(view.dist * Math.exp(e.deltaY * 0.001)); }, { passive: false });
const clampDist = (d) => Math.min(700, Math.max(6, d));

// 動物をタップ
const ray = new THREE.Raycaster();
function pick(e) {
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  let best = null, bd = 3;
  for (const a of kodomo.animals()) {
    const p = new THREE.Vector3(a.x, a.g.position.y + 0.5, a.z);
    const d = ray.ray.distanceToPoint(p) / Math.max(0.6, a.size ?? 1);
    if (d < bd) { bd = d; best = a; }
  }
  if (best) say(`${best.P.name} — ${best.P.note}`);
}

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

// ------------------------------------------------ 描画
let prev = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  view.x = Math.min(B.maxx, Math.max(B.minx, view.x)); view.z = Math.min(B.maxz, Math.max(B.minz, view.z));
  view.y += ((kodomo.groundAt(view.x, view.z) ?? view.y) - view.y) * Math.min(1, dt * 4);
  const cp = Math.cos(view.pitch);
  camera.position.set(view.x + Math.sin(view.yaw) * cp * view.dist, view.y + Math.sin(view.pitch) * view.dist,
    view.z + Math.cos(view.yaw) * cp * view.dist);
  camera.lookAt(view.x, view.y, view.z);
  // 影は見ている範囲だけ
  const r = Math.min(260, view.dist * 0.9 + 20);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 800 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.set(view.x, view.y, view.z);
  sun.position.set(view.x - 120, view.y + 260, view.z + 90);
  kodomo.step(dt, now, true);
  if (toastT > 0 && (toastT -= dt) <= 0) toast.style.opacity = 0;
  renderer.render(scene, camera);
});
