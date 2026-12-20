// ボクセルこどもの国: kodomo.js を voxel モードで組み、上から見下ろす箱庭として眺めるページ。
// ドラッグ=回す、2 本指/右ドラッグ=動かす、ピンチ/ホイール=寄る。動物をタップすると紹介が出る。
import * as THREE from './lib/three.module.js';
import { createKodomo } from './kodomo.js';
import { VoxelBuilder, voxelMat } from './voxel.js';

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

// 当たり判定(柵・建物)。向きのある長方形 {cx,cz,hw,hd,c,s}
const solids = [];
// 歩くモードの子ども
const me = { x: 0, z: 0, y: 0, vy: 0, air: false, yaw: 0, walking: false, ph: 0 };
const kodomo = createKodomo({
  scene, voxel: true, say,
  addSolid(cx, cz, w, d, yaw, top) { solids.push({ cx, cz, hw: w / 2, hd: d / 2, c: Math.cos(yaw), s: Math.sin(yaw), top: top ?? Infinity }); },
  maxAniso: renderer.capabilities.getMaxAnisotropy(),
  getPlayer: () => (me.walking ? me : { x: 1e9, z: 1e9 }),   // 眺めているときは動物がこちらを向かない
});
await kodomo.load();
const B = kodomo.bounds();

// ゾーンへ飛ぶボタン
const zbar = document.getElementById('zones');
function goZone(zn) {
  const [x0, z0, x1, z1] = zn.box;
  view.x = (x0 + x1) / 2; view.z = zn.pens.length ? z1 - 20 : (z0 + z1) / 2;   // 柵は区画の手前寄り
  if (zn.id === 'gate') { const m = kodomo.museum(); view.x = m.x; view.z = m.z + 12; }   // 入口はミュージアムを見せる
  view.y = kodomo.groundAt(view.x, view.z) ?? 0;
  view.dist = Math.max(45, (x1 - x0) * 0.55);
}
for (const zn of kodomo.zones) {
  const b = document.createElement('button'); b.textContent = zn.name;
  b.addEventListener('click', () => {
    goZone(zn);
    if (me.walking) { me.x = view.x; me.z = zn.box[3] - 3; me.yaw = 0; walkView.yaw = 0; me.y = kodomo.groundAt(me.x, me.z) ?? 0; }
  });
  zbar.append(b);
}
// ?zone=hunter&dist=40&yaw=0.8&pitch=0.6 (&x=..&z=.. で中心) で始めの眺めを変えられる
const Q = new URLSearchParams(location.search);
goZone(kodomo.zones.find((z) => z.id === (Q.get('zone') ?? 'ryukyu')) ?? kodomo.zones[0]);
for (const k of ['dist', 'yaw', 'pitch', 'x', 'z']) if (Q.has(k)) view[k] = +Q.get(k);
if (Q.has('x')) view.y = kodomo.groundAt(view.x, view.z) ?? 0;
setTimeout(() => { if (Q.has('walk')) setWalking(true); });
document.getElementById('msg').textContent = '動物をタップすると紹介が出ます';

// ------------------------------------------------ 操作
const ptrs = new Map();
let last = null, moved = 0;
const el = renderer.domElement;
el.addEventListener('contextmenu', (e) => e.preventDefault());
el.addEventListener('pointerdown', (e) => {
  el.setPointerCapture(e.pointerId);
  // 歩くモード: 画面の左下 = スティック
  if (me.walking && e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.45 && stick.id === null) {
    Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
    pad.style.left = `${e.clientX - 50}px`; pad.style.top = `${e.clientY - 50}px`; pad.style.bottom = 'auto';
    return;
  }
  ptrs.set(e.pointerId, e); last = null; moved = 0;
});
const endPtr = (e) => {
  if (e.pointerId === stick.id) {
    stick.id = null; knob.style.transform = '';
    Object.assign(pad.style, { left: '24px', top: 'auto', bottom: '64px' });
    return true;
  }
  ptrs.delete(e.pointerId); last = null; return false;
};
el.addEventListener('pointerup', (e) => { if (!endPtr(e) && moved < 6) pick(e); });
el.addEventListener('pointercancel', endPtr);
el.addEventListener('pointermove', (e) => {
  if (e.pointerId === stick.id) {
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const L = Math.hypot(dx, dy);
    if (L > 40) { dx *= 40 / L; dy *= 40 / L; }
    stick.x = dx / 40; stick.y = dy / 40; knob.style.transform = `translate(${dx}px,${dy}px)`;
    return;
  }
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, e);
  const P = [...ptrs.values()];
  const cx = P.reduce((s, p) => s + p.clientX, 0) / P.length, cy = P.reduce((s, p) => s + p.clientY, 0) / P.length;
  const span = P.length > 1 ? Math.hypot(P[0].clientX - P[1].clientX, P[0].clientY - P[1].clientY) : 0;
  if (last && last.n === P.length) {
    const dx = cx - last.cx, dy = cy - last.cy;
    moved += Math.abs(dx) + Math.abs(dy);
    if (me.walking && P.length > 1) {
      if (last.span) walkView.dist = Math.min(30, Math.max(3, walkView.dist * last.span / span));
    } else if (P.length > 1 || e.buttons === 2 || e.shiftKey) {
      const k = view.dist / innerHeight * 1.1;
      const c = Math.cos(view.yaw), s = Math.sin(view.yaw);
      view.x -= (dx * c + dy * s / Math.sin(view.pitch)) * k * 0.6;
      view.z -= (-dx * s + dy * c / Math.sin(view.pitch)) * k * 0.6;
      if (P.length > 1 && last.span) {
        if (me.walking) walkView.dist = Math.min(30, Math.max(3, walkView.dist * last.span / span));
        else view.dist = clampDist(view.dist * last.span / span);
      }
    } else if (me.walking) {
      walkView.yaw -= dx * 0.006;
      walkView.pitch = Math.min(1.2, Math.max(0.12, walkView.pitch + dy * 0.004));
    } else {
      view.yaw -= dx * 0.006;
      view.pitch = Math.min(1.45, Math.max(0.25, view.pitch + dy * 0.004));
    }
  }
  last = { n: P.length, cx, cy, span };
});
el.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (me.walking) walkView.dist = Math.min(30, Math.max(3, walkView.dist * Math.exp(e.deltaY * 0.001)));
  else view.dist = clampDist(view.dist * Math.exp(e.deltaY * 0.001));
}, { passive: false });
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

// ------------------------------------------------ 歩くモード
/** 箱で組んだ子ども(高さ 1.3m)。parts = 脚と腕の付け根 */
function makeKid() {
  const s = 0.065, g = new THREE.Group();
  const part = (y, fill) => {
    const piv = new THREE.Group(); piv.position.y = y; g.add(piv);
    const b = new VoxelBuilder(s, [0, -y, 0]); fill(b);
    const m = new THREE.Mesh(b.build(0.05), voxelMat); m.castShadow = true; piv.add(m);
    return piv;
  };
  const box = (b, x0, x1, y0, y1, z0, z1, c) => {
    for (let i = x0; i < x1; i++) for (let j = y0; j < y1; j++) for (let k = z0; k < z1; k++) b.set(i, j, k, typeof c === 'function' ? c(i, j, k) : c);
  };
  // 体と頭(前方 -Z)
  part(0, (b) => {
    box(b, -3, 3, 9, 16, -2, 2, (i, j) => (j < 10 ? 0x34507a : 0xe8503a));     // 半ズボンの上・赤いシャツ
    box(b, -3, 3, 16, 22, -3, 3, 0xf0c8a0);                                     // 顔
    box(b, -3, 3, 21, 23, -3, 4, 0x2a1d16); box(b, -3, 3, 17, 21, 2, 4, 0x2a1d16); // 髪
    b.set(-2, 19, -4, 0x1a1a1a); b.set(1, 19, -4, 0x1a1a1a);                    // 目
    box(b, -3, 3, 16, 22, -4, -3, (i, j) => (j === 19 && (i === -2 || i === 1) ? 0x1a1a1a : 0xf0c8a0));
    box(b, -4, 4, 22, 23, -5, 4, 0xf2d64a);                                      // 黄色い帽子
    box(b, -3, 3, 23, 24, -3, 3, 0xf2d64a);
  });
  const leg = (x) => part(9 * s, (b) => { box(b, x, x + 2, 1, 9, -1, 1, (i, j) => (j < 4 ? 0xf0c8a0 : 0x34507a)); box(b, x, x + 2, 0, 1, -2, 1, 0xf4f4f0); });
  const arm = (x) => part(15 * s, (b) => box(b, x, x + 1, 9, 16, -1, 1, (i, j) => (j < 12 ? 0xf0c8a0 : 0xe8503a)));
  g.userData.parts = { legL: leg(-3), legR: leg(1), armL: arm(-4), armR: arm(3) };
  return g;
}
const kid = makeKid(); kid.visible = false; scene.add(kid);
const keys = new Set();
addEventListener('keydown', (e) => { keys.add(e.key.toLowerCase()); if (e.key === ' ' && me.walking) { e.preventDefault(); jump(); } });
/** ジャンプ(地面にいるときだけ。高さ約 1.5m で柵も跳び越えられる) */
function jump() { if (!me.air) { me.vy = 5.4; me.air = true; } }
const jumpBtn = document.getElementById('jump');
jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); });
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const knob = document.getElementById('knob'), pad = document.getElementById('pad');
const walkBtn = document.getElementById('walk');
const walkView = { yaw: 0, pitch: 0.42, dist: 17 };
function setWalking(on) {
  me.walking = on; kid.visible = on;
  walkBtn.textContent = on ? '眺める' : '歩く';
  pad.style.display = on ? 'block' : 'none';
  jumpBtn.style.display = on ? 'block' : 'none';
  document.getElementById('msg').textContent = on ? 'スティック・WASD で歩く、ジャンプ・スペースで跳ぶ' : '動物をタップすると紹介が出ます';
  if (on) {
    // 眺めていた場所の近くの園路から歩き始める(初回は入口)
    const e = me.x ? null : kodomo.entrance();
    if (e) { me.x = e.x; me.z = e.z; me.yaw = Math.PI; }
    else if (!me.x) { me.x = view.x; me.z = view.z; }
    me.y = kodomo.groundAt(me.x, me.z) ?? 0;
    walkView.yaw = me.yaw;
  }
}
walkBtn.addEventListener('click', () => setWalking(!me.walking));
/** 柵・建物から押し出す(半径 r) */
function collide(r = 0.3) {
  for (const b of solids) {
    if (me.y > b.top) continue;            // 跳び越えている
    const dx = me.x - b.cx, dz = me.z - b.cz;
    if (Math.abs(dx) > b.hw + b.hd + 1 && Math.abs(dz) > b.hw + b.hd + 1) continue;
    // 長方形の local 座標(addSolid と同じ回し方)
    const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
    const px = b.hw + r - Math.abs(lx), pz = b.hd + r - Math.abs(lz);
    if (px <= 0 || pz <= 0) continue;
    let nx = 0, nz = 0;
    if (px < pz) nx = Math.sign(lx) * px; else nz = Math.sign(lz) * pz;
    me.x += nx * b.c + nz * b.s; me.z += -nx * b.s + nz * b.c;
  }
}
function stepWalk(dt) {
  let fx = 0, fz = 0;
  if (keys.has('w') || keys.has('arrowup')) fz -= 1;
  if (keys.has('s') || keys.has('arrowdown')) fz += 1;
  if (keys.has('a') || keys.has('arrowleft')) fx -= 1;
  if (keys.has('d') || keys.has('arrowright')) fx += 1;
  if (stick.id !== null) { fx += stick.x; fz += stick.y; }
  const L = Math.hypot(fx, fz);
  const P = kid.userData.parts;
  if (L > 0.1) {
    const k = Math.min(1, L), run = keys.has('shift') || L > 0.95;
    // カメラの向きに対して前後左右
    const c = Math.cos(walkView.yaw), sn = Math.sin(walkView.yaw);
    const wx = (fx * c + fz * sn) / L, wz = (-fx * sn + fz * c) / L;
    const v = (run ? 3.2 : 1.6) * k * dt;
    me.x += wx * v; me.z += wz * v;
    me.yaw = Math.atan2(-wx, -wz);
    collide();
    me.ph += v * 3.2;
  } else me.ph *= 0.8;
  me.x = Math.min(B.maxx - 1, Math.max(B.minx + 1, me.x)); me.z = Math.min(B.maxz - 1, Math.max(B.minz + 1, me.z));
  const sw = Math.sin(me.ph) * 0.7 * Math.min(1, L);
  P.legL.rotation.x = sw; P.legR.rotation.x = -sw; P.armL.rotation.x = -sw * 0.8; P.armR.rotation.x = sw * 0.8;
  const gy = kodomo.groundAt(me.x, me.z) ?? me.y;
  if (me.air) {
    me.vy -= 13 * dt; me.y += me.vy * dt;
    if (me.y <= gy && me.vy < 0) { me.y = gy; me.vy = 0; me.air = false; }
    // 空中は脚をそろえて腕を上げる
    P.legL.rotation.x = 0.5; P.legR.rotation.x = -0.3; P.armL.rotation.x = P.armR.rotation.x = -2.6;
  } else if (gy < me.y - 0.6) { me.air = true; me.vy = 0; }    // 段から落ちる
  else me.y += (gy - me.y) * Math.min(1, dt * 14);   // 0.5m の段はすっと上り下りする
  kid.position.set(me.x, me.y, me.z);
  kid.rotation.y += (((me.yaw - kid.rotation.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 10);
  // 後ろから追うカメラ(ゆっくり背中側へ回り込む)
  const cp = Math.cos(walkView.pitch);
  camera.position.set(me.x + Math.sin(walkView.yaw) * cp * walkView.dist, me.y + 1 + Math.sin(walkView.pitch) * walkView.dist,
    me.z + Math.cos(walkView.yaw) * cp * walkView.dist);
  camera.lookAt(me.x, me.y + 1, me.z);
  view.x = me.x; view.z = me.z; view.y = me.y;
}

// ------------------------------------------------ 描画
let prev = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  view.x = Math.min(B.maxx, Math.max(B.minx, view.x)); view.z = Math.min(B.maxz, Math.max(B.minz, view.z));
  if (me.walking) stepWalk(dt);
  else {
    view.y += ((kodomo.groundAt(view.x, view.z) ?? view.y) - view.y) * Math.min(1, dt * 4);
    const cp = Math.cos(view.pitch);
    camera.position.set(view.x + Math.sin(view.yaw) * cp * view.dist, view.y + Math.sin(view.pitch) * view.dist,
      view.z + Math.cos(view.yaw) * cp * view.dist);
    camera.lookAt(view.x, view.y, view.z);
  }
  // 影は見ている範囲だけ
  const r = me.walking ? 40 : Math.min(260, view.dist * 0.9 + 20);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 800 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.set(view.x, view.y, view.z);
  sun.position.set(view.x - 120, view.y + 260, view.z + 90);
  kodomo.step(dt, now, !me.walking);
  if (toastT > 0 && (toastT -= dt) <= 0) toast.style.opacity = 0;
  renderer.render(scene, camera);
});
