// ボクセルの街(首里城公園・国際通り): place_voxel.js で組み、上から見下ろす箱庭として眺めるページ。
// place-voxel.html?place=shuri / ?place=kokusai。作りは kodomo_voxel.js と同じ。
// ドラッグ=回す、2 本指/右ドラッグ=動かす、ピンチ/ホイール=寄る。下のボタンで名所へ飛ぶ。
// 右下の「歩く」で歩くモード(place_walk.js)。?walk を付けると歩くモードで始まる。
// 歩いて車に近づくと「乗る」で運転(place_drive.js)。?drive で運転から始まる。
import * as THREE from './lib/three.module.js';
import { createPlace, PLACES } from './place_voxel.js?v=7';
import { createPeople } from './place_people.js?v=4';
import { createWalker } from './place_walk.js?v=6';
import { createDriver } from './place_drive.js?v=1';
import { createSea, createSky } from './place_sea.js?v=5';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbcd9ea);
scene.fog = new THREE.Fog(0xbcd9ea, 260, 900);
const hemi = new THREE.HemisphereLight(0xf4f8ff, 0x7b6a4c, 1.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 1, 6000);
// 眺める中心・向き・距離
const view = { x: 0, y: 0, z: 0, yaw: 0.75, pitch: 0.72, dist: 120 };

const toast = document.getElementById('toast');
let toastT = 0;
function say(text) { toast.textContent = text; toast.style.opacity = 1; toastT = 5; }

const Q = new URLSearchParams(location.search);
const id = PLACES[Q.get('place')] ? Q.get('place') : 'shuri';
const place = createPlace({ scene, place: id });
const P = place.place;
document.title = P.title;
document.querySelector('#hud h1').textContent = P.title;
const msg = document.getElementById('msg');
await place.load((t) => { msg.textContent = t; });
// 海のある場所: 空と水面をシェーダーで描き、光を海辺の昼に合わせる(place_sea.js)
let sea = null, sky = null;
if (P.sea && place.seaGrid()) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  const skyHor = new THREE.Color(0xa9cde6);
  sky = createSky({ scene, sunDir: new THREE.Vector3(-120, 260, 90).normalize(),
    skyTop: new THREE.Color(0x1b5fc8), skyHor, sunCol: new THREE.Color(3.2, 2.8, 2.2) });
  scene.background = null;
  scene.fog.color.copy(skyHor);
  hemi.color.setHex(0xcfe6ff); hemi.groundColor.setHex(0xcdbb92); hemi.intensity = 1.5;
  sun.color.setHex(0xfff0d8); sun.intensity = 2.6;
  sea = createSea({ scene, grid: place.seaGrid(), sky });
}
const B = place.bounds();
msg.textContent = '人を歩かせています…';
const nScene = scene.children.length;
const people = await createPeople({ scene, place, P });
// ?clean で画面の部品と人を隠す(写真との見比べ用)
if (Q.has('clean')) {
  for (const sel of ['#hud', '#back', '#toast', '#zones', '#places', '#walk', 'button']) document.querySelectorAll(sel).forEach((e) => { e.style.display = 'none'; });
  scene.children.slice(nScene).forEach((o) => { o.visible = false; });
}

let walker = null, driver = null;
// 名所へ飛ぶボタン
const zbar = document.getElementById('zones');
function goSpot(sp, talk = true) {
  view.x = sp.x; view.z = sp.z;
  view.y = place.groundAt(sp.x, sp.z);
  view.dist = sp.dist;
  if (driver?.active) driver.exit();
  if (walker?.active) walker.teleport(sp.x, sp.z);
  if (talk) say(`${sp.name} — ${sp.note}`);
}
for (const sp of P.spots) {
  const b = document.createElement('button'); b.textContent = sp.name;
  b.addEventListener('click', () => goSpot(sp)); zbar.append(b);
}
// ?spot=seiden&dist=40&yaw=0.8&pitch=0.6 で始めの眺めを変えられる
goSpot(P.spots.find((s) => s.id === (Q.get('spot') ?? P.start)) ?? P.spots[0], false);
for (const k of ['dist', 'yaw', 'pitch']) if (Q.has(k)) view[k] = +Q.get(k);
// ?fov=60 で画角を広げる(写真と同じ見え方にそろえる用)
if (Q.has('fov')) { camera.fov = +Q.get('fov'); camera.updateProjectionMatrix(); }
// ?x=..&z=.. で見る中心を直接指定(写真と同じ場所から見比べる用)
if (Q.has('x') && Q.has('z')) { view.x = +Q.get('x'); view.z = +Q.get('z'); view.y = place.groundAt(view.x, view.z); }
const hh = new Intl.DateTimeFormat('ja-JP', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Tokyo' }).format(new Date());
const credit = `いま${hh}ごろの人出の目安: ${people.count}人 ・ © ${P.data ? '国土地理院' : 'PLATEAU'} / OSM / 国勢調査`;
msg.textContent = credit;

// 歩くモード(右下の「歩く」。こどもの国と同じ操作)
walker = createWalker({ scene, camera, place, canvas: renderer.domElement, view, B,
  onMode: (on) => { msg.textContent = on ? 'スティック・WASD で歩く、ジャンプ・スペースで跳ぶ' : credit; } });
// 運転(歩いて車に近づき「乗る」。place_drive.js)。?drive で車に乗った状態から始まる
driver = createDriver({ scene, camera, place, canvas: renderer.domElement, view, B, walker,
  onMode: (on) => { if (on) msg.textContent = 'スティック・WASD で運転、ブレーキ・スペースで止まる'; } });
driver.park(view.x, view.z, view.yaw);
if (Q.has('debug')) window.__driver = driver;
if (Q.has('walk') || Q.has('drive')) walker.setWalking(true);
if (Q.has('drive')) await driver.enter();

// ------------------------------------------------ 操作
const ptrs = new Map();
let last = null, moved = 0;
const el = renderer.domElement;
el.addEventListener('contextmenu', (e) => e.preventDefault());
el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); last = null; moved = 0; });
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
    moved += Math.abs(dx) + Math.abs(dy);
    if (P.length > 1 || e.buttons === 2 || e.shiftKey) {
      const k = view.dist / innerHeight * 1.1;
      const c = Math.cos(view.yaw), s = Math.sin(view.yaw);
      view.x -= (dx * c + dy * s / Math.sin(view.pitch)) * k * 0.6;
      view.z -= (-dx * s + dy * c / Math.sin(view.pitch)) * k * 0.6;
      if (P.length > 1 && last.span) view.dist = clampDist(view.dist * last.span / span);
    } else {
      view.yaw -= dx * 0.006;
      view.pitch = Math.min(1.45, Math.max(0.1, view.pitch + dy * 0.004));
    }
  }
  last = { n: P.length, cx, cy, span };
});
el.addEventListener('wheel', (e) => { e.preventDefault(); view.dist = clampDist(view.dist * Math.exp(e.deltaY * 0.001)); }, { passive: false });
const clampDist = (d) => Math.min(1400, Math.max(6, d));

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

// ------------------------------------------------ 描画
let prev = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  view.x = Math.min(B.maxx, Math.max(B.minx, view.x)); view.z = Math.min(B.maxz, Math.max(B.minz, view.z));
  if (driver.active) {
    driver.step(dt);
    scene.fog.near = 250; scene.fog.far = 900;
  } else if (walker.active) {
    walker.step(dt);
    driver.watch(walker.me);
    scene.fog.near = 250; scene.fog.far = 900;
  } else {
    view.y += (place.groundAt(view.x, view.z) - view.y) * Math.min(1, dt * 4);
    scene.fog.near = view.dist * 1.6 + 120; scene.fog.far = view.dist * 4 + 700;
    const cp = Math.cos(view.pitch);
    camera.position.set(view.x + Math.sin(view.yaw) * cp * view.dist, view.y + Math.sin(view.pitch) * view.dist,
      view.z + Math.cos(view.yaw) * cp * view.dist);
    camera.lookAt(view.x, view.y, view.z);
  }
  // 影は見ている範囲だけ
  const r = walker.active || driver.active ? 40 : Math.min(260, view.dist * 0.9 + 20);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 800 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.set(view.x, view.y, view.z);
  sun.position.set(view.x - 120, view.y + 260, view.z + 90);
  people.step(dt);
  if (sea) { sea.update(now / 1000); sky.update(camera); }
  if (toastT > 0 && (toastT -= dt) <= 0) toast.style.opacity = 0;
  renderer.render(scene, camera);
});
