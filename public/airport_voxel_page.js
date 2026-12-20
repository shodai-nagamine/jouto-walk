// ボクセル那覇空港のページ(airport-voxel.html)。操作は place_voxel_page.js と同じ:
// ドラッグ=回す、2 本指/右ドラッグ=動かす、ピンチ/ホイール=寄る。下のボタンで名所へ。
// 「飛行機を追う」で 1 機ずつ追いかけ、「はやおくり」で時間を速める。
import * as THREE from './lib/three.module.js';
import { createAirport } from './airport_voxel.js?v=1';
import { createPlanes, phaseName } from './airport_planes.js?v=1';

const Q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: Q.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbcd9ea);
scene.fog = new THREE.Fog(0xbcd9ea, 600, 4000);
scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x7b6a4c, 1.5));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 2, 30000);
const view = { x: 0, y: 3, z: 0, yaw: 0.75, pitch: 0.62, dist: 300 };

const toast = document.getElementById('toast');
let toastT = 0;
function say(text, sec = 5) { toast.textContent = text; toast.style.opacity = 1; toastT = sec; }

const msg = document.getElementById('msg');
const airport = createAirport({ scene });
await airport.load((t) => { msg.textContent = t; });
const B = airport.bounds();
msg.textContent = '飛行機を用意しています…';
const planes = createPlanes({ scene, D: airport.data() });
msg.textContent = '© OpenStreetMap contributors ・ 飛行機の色は架空';

// 名所へ
let follow = -1;
function goSpot(sp, talk = true) {
  follow = -1;
  view.x = sp.x; view.z = sp.z; view.y = airport.groundAt(sp.x, sp.z); view.dist = sp.dist;
  if (talk) say(`${sp.name} — ${sp.note}`);
}
const zbar = document.getElementById('zones');
for (const sp of airport.spots) {
  const b = document.createElement('button'); b.textContent = sp.name;
  b.addEventListener('click', () => goSpot(sp)); zbar.append(b);
}
goSpot(airport.spots.find((s) => s.id === (Q.get('spot') ?? 'terminal')) ?? airport.spots[0], false);
for (const k of ['x', 'z', 'dist', 'yaw', 'pitch']) if (Q.has(k)) view[k] = +Q.get(k);

// 飛行機を追う: 押すたびに次の機へ。空にいる機を先に選ぶ
document.getElementById('follow').addEventListener('click', () => {
  const L = planes.list, n = L.length;
  let best = (follow + 1) % n;
  for (let i = 1; i <= n; i++) {
    const j = (follow + i) % n;
    if (L[j].state && L[j].state.y > 10) { best = j; break; }
  }
  follow = best;
  view.dist = 140; view.pitch = 0.35; view.y = L[follow].obj.position.y;
  say(`${follow + 1}番機 — ${phaseName(L[follow].state?.ph)}`, 3);
});
let speed = 1;
const fastBtn = document.getElementById('fast');
fastBtn.addEventListener('click', () => {
  speed = speed === 1 ? 4 : speed === 4 ? 10 : 1;
  fastBtn.textContent = `はやおくり ×${speed}`;
});

// ------------------------------------------------ 操作
const ptrs = new Map();
let last = null;
const el = renderer.domElement;
el.addEventListener('contextmenu', (e) => e.preventDefault());
el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); last = null; });
el.addEventListener('pointerup', (e) => { ptrs.delete(e.pointerId); last = null; });
el.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); last = null; });
el.addEventListener('pointermove', (e) => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, e);
  const P = [...ptrs.values()];
  const cx = P.reduce((s, p) => s + p.clientX, 0) / P.length, cy = P.reduce((s, p) => s + p.clientY, 0) / P.length;
  const span = P.length > 1 ? Math.hypot(P[0].clientX - P[1].clientX, P[0].clientY - P[1].clientY) : 0;
  if (last && last.n === P.length) {
    const dx = cx - last.cx, dy = cy - last.cy;
    if (P.length > 1 || e.buttons === 2 || e.shiftKey) {
      if (follow < 0) {
        const k = view.dist / innerHeight * 1.1;
        const c = Math.cos(view.yaw), s = Math.sin(view.yaw);
        view.x -= (dx * c + dy * s / Math.sin(view.pitch)) * k * 0.6;
        view.z -= (-dx * s + dy * c / Math.sin(view.pitch)) * k * 0.6;
      }
      if (P.length > 1 && last.span) view.dist = clampDist(view.dist * last.span / span);
    } else {
      view.yaw -= dx * 0.006;
      view.pitch = Math.min(1.45, Math.max(0.08, view.pitch + dy * 0.004));
    }
  }
  last = { n: P.length, cx, cy, span };
});
el.addEventListener('wheel', (e) => { e.preventDefault(); view.dist = clampDist(view.dist * Math.exp(e.deltaY * 0.001)); }, { passive: false });
const clampDist = (d) => Math.min(9000, Math.max(20, d));

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

// ------------------------------------------------ 描画
// ?t=秒 で時計を進めた状態から始める(プレビュー撮影用)
if (Q.has('t')) planes.step(+Q.get('t'));
if (Q.has('follow')) { follow = +Q.get('follow'); view.dist = +(Q.get('dist') ?? 140); view.y = planes.list[follow].obj.position.y; }
let prev = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  planes.step(dt * speed);
  if (follow >= 0) {
    const p = planes.list[follow].obj.position;
    view.x = p.x; view.z = p.z;
    view.y += (p.y - view.y) * Math.min(1, dt * 6);
  } else {
    view.x = Math.min(B.maxx, Math.max(B.minx, view.x)); view.z = Math.min(B.maxz, Math.max(B.minz, view.z));
    view.y += (airport.groundAt(view.x, view.z) - view.y) * Math.min(1, dt * 4);
  }
  scene.fog.near = view.dist * 1.5 + 400; scene.fog.far = view.dist * 4 + 3500;
  camera.near = Math.max(2, view.dist * 0.03); camera.updateProjectionMatrix();
  const cp = Math.cos(view.pitch);
  camera.position.set(view.x + Math.sin(view.yaw) * cp * view.dist, view.y + Math.sin(view.pitch) * view.dist,
    view.z + Math.cos(view.yaw) * cp * view.dist);
  if (camera.position.y < 4) camera.position.y = 4;
  camera.lookAt(view.x, view.y, view.z);
  const r = Math.min(400, view.dist * 0.9 + 40);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 1600 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.set(view.x, view.y, view.z);
  sun.position.set(view.x - 240, view.y + 520, view.z + 180);
  if (toastT > 0 && (toastT -= dt) <= 0) toast.style.opacity = 0;
  renderer.render(scene, camera);
});
