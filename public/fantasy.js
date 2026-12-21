// 竜とたまごの森(dragon-voxel.html): ボクセルこどもの国の地形を舞台にしたファンタジーのゲーム。
// 1) 歩いて 6 つの竜のたまごを集める。闇の竜ヤミドラが火の玉を落とす(赤い輪の中から逃げる)。
// 2) 入口の神殿(ワンダーミュージアム)へ持ち帰ると、たまごがかえって光の竜ヒカリが生まれる。
// 3) ヒカリに乗って空を飛び、浮島のまわりの星の輪をくぐる。
// こどもの国のページ(kodomo-voxel.html / kodomo_voxel.js)は変えずに、kodomo.js の voxel モードを借りる。
// テスト用: ?eggs=6(たまごを持った状態で始める)、?ride(すぐ竜に乗る)、?skip(タイトルを飛ばす)
import * as THREE from './lib/three.module.js';
import { VoxelBuilder, voxelMat, hash3 } from './voxel.js';
import { createKodomo } from './kodomo.js';
import { makeDragon, animateDragon, makeHero, makeEgg, makeIsland } from './fantasy_dragon.js';
import { createFineGround } from './fantasy_fine.js';
import { buildEnden, buildShionari, GATE_SIGNS } from './fantasy_buildings.js';
import { asset, PLACE_NAMES } from './assets/ryutama/index.js';   // R・P 番号のアセット目録
import { makeTonton, makePao, makeShirogane, makeDobon, makeNagashita, makeGabu } from './fantasy_chars.js';
import { makeMamoru, makeGaju, makeHoho, makeBat, makeNusutton, makeKodoragon, makeYamidoraLight, KODORA, makeKuina, makeWashi, makeYamane } from './fantasy_chars.js';

const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

// ------------------------------------------------ 魔法の夕暮れ
const scene = new THREE.Scene();
const FOG = 0x7a64a8;
scene.background = new THREE.Color(FOG);
scene.fog = new THREE.Fog(FOG, 220, 950);
scene.add(new THREE.HemisphereLight(0xc8b8ff, 0x5a3f5a, 1.35));
const sun = new THREE.DirectionalLight(0xffb27a, 2.3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 4000);

// 空のドーム(上は紺、地平は桃色)と星
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { top: { value: new THREE.Color(0x1a1446) }, mid: { value: new THREE.Color(0x6a4fa8) }, low: { value: new THREE.Color(0xff9a8a) } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform vec3 top, mid, low; varying vec3 vP;
    void main(){ float h = vP.y; vec3 c = h > 0.15 ? mix(mid, top, smoothstep(0.15, 0.7, h)) : mix(low, mid, smoothstep(-0.05, 0.15, h)); gl_FragColor = vec4(c, 1.); }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), skyMat);
sky.renderOrder = -1; scene.add(sky);
{
  const n = 900, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * Math.PI * 2, v = Math.acos(1 - Math.random() * 0.85);
    p.set([Math.sin(v) * Math.cos(u) * 1900, Math.cos(v) * 1900, Math.sin(v) * Math.sin(u) * 1900], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  sky.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff6d0, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })));
  // 大きな月
  const moon = new THREE.Mesh(new THREE.CircleGeometry(90, 32), new THREE.MeshBasicMaterial({ color: 0xfff0c8, fog: false }));
  moon.position.set(-900, 1100, -1300); moon.lookAt(0, 0, 0); sky.add(moon);
}

// ------------------------------------------------ 画面の文字
let toastT = 0;
function say(text, sec = 4) { $('toast').textContent = text; $('toast').style.opacity = 1; toastT = sec; }
function hurtFlash() { $('flash').style.opacity = 0.45; setTimeout(() => ($('flash').style.opacity = 0), 160); }

// ------------------------------------------------ 舞台(こどもの国のボクセル地形)
const solids = [];
const me = { x: 0, z: 0, y: 0, vy: 0, air: false, yaw: 0, ph: 0, hearts: 3, inv: 0 };
const SK = { dj: false, shisa: false, shield: 0, bonus: 0 };   // スキル(仕様書 S02・S03)と ★ の数
window.__load = { p: 15, next: 70 };   // ローディング画面の % 表示用
const kodomo = createKodomo({
  scene, voxel: true, say: () => {},
  skip: ['museum', 'kaizoku'], signs: GATE_SIGNS,   // 建物は fantasy_buildings.js で物語の姿に建てかえる
  addSolid(cx, cz, w, d, yaw, top) { solids.push({ cx, cz, hw: w / 2, hd: d / 2, c: Math.cos(yaw), s: Math.sin(yaw), top: top ?? Infinity }); },
  maxAniso: renderer.capabilities.getMaxAnisotropy(),
  getPlayer: () => me,
});
for (const z of kodomo.zones) if (PLACE_NAMES[z.id]) z.name = PLACE_NAMES[z.id];   // 設定シート P03〜P10 の名前
await kodomo.load();
const BLD = kodomo.buildings();
const enden = BLD.museum ? buildEnden(scene, BLD.museum, kodomo.groundAt) : null;
if (BLD.kaizoku) buildShionari(scene, BLD.kaizoku);
window.__load = { p: 70, next: 92 };
const B = kodomo.bounds();
// 足元 56m は 1m・25cm 刻みの細かい地形(fantasy_fine.js)、その外はこどもの国の 2m・50cm の箱
const fine = createFineGround({ kodomo, scene });
const PLAT = [];   // 乗れる台(ひみつの岩など): { x, z, r, top }
const platAt = (x, z) => PLAT.reduce((m, p) => (Math.hypot(x - p.x, z - p.z) < p.r ? Math.max(m, p.top) : m), -Infinity);
const ground = (x, z) => Math.max(platAt(x, z), groundBase(x, z));
const groundBase = (x, z) => fine.groundAt(x, z) ?? kodomo.groundAt(Math.min(B.maxx - 0.5, Math.max(B.minx + 0.5, x)), Math.min(B.maxz - 0.5, Math.max(B.minz + 0.5, z))) ?? 0;
const MID = { x: (B.minx + B.maxx) / 2, z: (B.minz + B.maxz) / 2 };
const temple = kodomo.museum();
temple.y = ground(temple.x, temple.z);

// 舞う光の粒(主人公のまわり)
const motes = (() => {
  const n = 260, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([(Math.random() - 0.5) * 80, Math.random() * 25, (Math.random() - 0.5) * 80], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffe08a, size: 0.35, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(pts); return pts;
})();

// 浮島
const islands = [];
for (let i = 0; i < 5; i++) {
  const a = i / 5 * Math.PI * 2 + 0.4, r = 70 + (i % 2) * 45;
  const x = MID.x + Math.cos(a) * r, z = MID.z + Math.sin(a) * r;
  const m = makeIsland(7 + (i % 3) * 2, i + 1);
  const y = ground(x, z) + 42 + i * 7;
  m.position.set(x, y, z); scene.add(m);
  islands.push({ m, y0: y, ph: i });
}

// ------------------------------------------------ たまご
// 子竜(R06)の色に合わせる: 火・水・森・星・砂・雲
const EGG_COL = [[0xc8462e, 0x262228], [0x3a9ae8, 0xffffff], [0x4ac86a, 0x2a5a3a], [0x4e4396, 0x9ad8f2], [0xffb43a, 0x8a3a1a], [0xf2f2f2, 0x5ad0e8]];
const eggs = [];
{
  const spots = kodomo.zones.filter((z) => z.id !== 'gate');
  spots.slice(0, 6).forEach((zn, i) => {
    const [x0, z0, x1, z1] = zn.box;
    let x = x0 + (x1 - x0) * (0.3 + 0.4 * ((i * 37) % 10) / 10), z = z0 + (z1 - z0) * (0.35 + 0.3 * ((i * 53) % 10) / 10);
    // 建物の中なら少しずらす
    for (let t = 0; t < 20 && solids.some((b) => b.top === Infinity && Math.abs((x - b.cx) * b.c - (z - b.cz) * b.s) < b.hw + 1 && Math.abs((x - b.cx) * b.s + (z - b.cz) * b.c) < b.hd + 1); t++) x += 3;
    const g = new THREE.Group();
    const egg = makeEgg(...EGG_COL[i]); egg.position.y = 0.6; g.add(egg);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 70, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: EGG_COL[i][0], transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.position.y = 35; g.add(beam);
    g.position.set(x, ground(x, z), z); scene.add(g);
    eggs.push({ g, egg, x, z, ox: x, oz: z, oZone: zn.name, got: false, zone: zn.name });
  });
}
let eggCount = 0;
const startAt = performance.now();

// ------------------------------------------------ 主人公・竜
const hero = makeHero(); scene.add(hero);
const yami = makeDragon({ body: 0x3a2a52, body2: 0x2a1e3e, belly: 0x6a3a5a, wing: 0x5a2a4a, bone: 0x1e1428, horn: 0xd8d0c0, eye: 0xff3a2a }, 0.34);
scene.add(yami);
const hikari = makeDragon({ body: 0x3ac8b0, body2: 0x2aa898, belly: 0xffe8a0, wing: 0x8ae8ff, bone: 0xf6d84a, horn: 0xfff4c8, eye: 0x2a2a6a }, 0.28);
hikari.visible = false; scene.add(hikari);
const Y = { x: MID.x, z: MID.z, y: 60, a: 0, yaw: 0, cool: 12, gone: false };
const H = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0 };
const ST = { mode: 'walk' };   // walk | hatch | fly

// 星の輪(竜に乗ってくぐる)
const rings = [];
for (let i = 0; i < 8; i++) {
  const a = i / 8 * Math.PI * 2, r = 40 + (i % 3) * 35;
  const x = MID.x + Math.cos(a) * r, z = MID.z + Math.sin(a) * r;
  const m = new THREE.Mesh(new THREE.TorusGeometry(5, 0.5, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffd75a, fog: false }));
  m.position.set(x, ground(x, z) + 18 + (i % 4) * 9, z); m.rotation.y = a; m.visible = false;
  scene.add(m); rings.push({ m, got: false });
}

// ------------------------------------------------ 操作
const keys = new Set();
addEventListener('keydown', (e) => { keys.add(e.key.toLowerCase()); if (e.key === ' ') { e.preventDefault(); jump(); } });
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
const hold = { up: false, down: false, boost: false };
for (const k of ['up', 'down', 'boost']) {
  const b = $(k);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); hold[k] = true; });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => (hold[k] = false));
}
$('jump').addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); });
function jump() {
  if (ST.mode !== 'walk') return;
  if (!me.air) { me.vy = me.mount ? 6.2 : 5.6; me.air = true; me.dj2 = false; }
  else if (SK.dj && !me.dj2) { me.vy = 5.8; me.dj2 = true; burst(me.x, me.y + 0.5, me.z, 0xf6f0ff, 14, 0.6); }   // S02 2段ジャンプ(風の羽)
}

const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const pad = $('pad'), knob = $('knob');
const view = { yaw: 0, pitch: 0.38, dist: 9, hako: false, hyaw: 0.6, hpitch: 0.85, hdist: 0 };
const ptrs = new Map();
let last = null;
const el = renderer.domElement;
el.addEventListener('contextmenu', (e) => e.preventDefault());
el.addEventListener('pointerdown', (e) => {
  el.setPointerCapture(e.pointerId);
  if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.4 && stick.id === null) {
    Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
    pad.style.left = `${e.clientX - 55}px`; pad.style.top = `${e.clientY - 55}px`; pad.style.bottom = 'auto';
    return;
  }
  ptrs.set(e.pointerId, e); last = null;
});
const endPtr = (e) => {
  if (e.pointerId === stick.id) {
    stick.id = null; stick.x = stick.y = 0; knob.style.transform = '';
    Object.assign(pad.style, { left: '24px', top: 'auto', bottom: '40px' });
    return;
  }
  ptrs.delete(e.pointerId); last = null;
};
el.addEventListener('pointerup', endPtr);
el.addEventListener('pointercancel', endPtr);
el.addEventListener('pointermove', (e) => {
  if (e.pointerId === stick.id) {
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const L = Math.hypot(dx, dy);
    if (L > 44) { dx *= 44 / L; dy *= 44 / L; }
    stick.x = dx / 44; stick.y = dy / 44; knob.style.transform = `translate(${dx}px,${dy}px)`;
    return;
  }
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, e);
  const P = [...ptrs.values()];
  const cx = P.reduce((s, p) => s + p.clientX, 0) / P.length, cy = P.reduce((s, p) => s + p.clientY, 0) / P.length;
  const span = P.length > 1 ? Math.hypot(P[0].clientX - P[1].clientX, P[0].clientY - P[1].clientY) : 0;
  if (last && last.n === P.length) {
    if (view.hako) {   // 箱庭ビュー: 公園全体をまわして見る
      if (P.length > 1 && last.span) view.hdist = Math.min(hakoFar * 1.8, Math.max(hakoFar * 0.25, view.hdist * last.span / span));
      else if (P.length === 1) { view.hyaw -= (cx - last.cx) * 0.006; view.hpitch = Math.min(1.45, Math.max(0.3, view.hpitch + (cy - last.cy) * 0.004)); }
    } else if (P.length > 1 && last.span) view.dist = clampDist(view.dist * last.span / span);
    else if (P.length === 1) {
      view.yaw -= (cx - last.cx) * 0.006;
      // 歩いているときは下向き(マイナス)まで回せる = 見上げる
      view.pitch = Math.min(1.25, Math.max(ST.mode === 'walk' ? -0.6 : 0.05, view.pitch + (cy - last.cy) * 0.004));
    }
  }
  last = { n: P.length, cx, cy, span };
});
el.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (view.hako) view.hdist = Math.min(hakoFar * 1.8, Math.max(hakoFar * 0.25, view.hdist * Math.exp(e.deltaY * 0.001)));
  else view.dist = clampDist(view.dist * Math.exp(e.deltaY * 0.001));
}, { passive: false });
const clampDist = (d) => Math.min(ST.mode === 'fly' ? 60 : 30, Math.max(3, d));
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

function showButtons() {
  const walk = ST.mode === 'walk', fly = ST.mode === 'fly';
  $('jump').style.display = walk ? 'block' : 'none';
  $('hako').style.display = walk ? 'block' : 'none';
  $('mount').style.display = walk && SK.shisa ? 'block' : 'none';
  for (const k of ['up', 'down']) $(k).style.display = fly ? 'block' : 'none';
  $('land').style.display = fly && ST.cleared ? 'block' : 'none';
  $('boost').style.display = fly || walk ? 'block' : 'none';   // ダッシュは歩きでも飛行でも
  pad.style.display = walk || fly ? 'block' : 'none';
  $('msg').textContent = walk && ST.cleared ? 'クリア！森の仲間たちに会いに行こう。ヒカリのそばで 🐉 に乗れる' : walk ? (eggCount < 6 ? '光の柱がたまごの目印。右上の矢印の方へ' : '矢印の方の神殿へ戻ろう')
    : fly ? 'スティックで曲がる・上へ/下へで高さ。星の輪をくぐろう' : '';
}
function stat() {
  const h = '❤️'.repeat(me.hearts) + '🤍'.repeat(3 - me.hearts);
  const r = rings.filter((x) => x.got).length;
  $('stat').textContent = ST.mode === 'walk' || ST.mode === 'hatch' ? `${h}　🥚 ${eggCount}/6${SK.bonus ? `　★ ${SK.bonus}/2` : ''}${SK.dj ? '　🪽' : ''}${SK.shisa ? '　🦁' : ''}` : `🐉 ヒカリ　⭐ ${r}/${rings.length}`;
}

// ------------------------------------------------ 歩く
function collide(r = 0.3) {
  for (const b of solids) {
    if (me.y > b.top) continue;
    const dx = me.x - b.cx, dz = me.z - b.cz;
    if (Math.abs(dx) > b.hw + b.hd + 1 && Math.abs(dz) > b.hw + b.hd + 1) continue;
    const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
    const px = b.hw + r - Math.abs(lx), pz = b.hd + r - Math.abs(lz);
    if (px <= 0 || pz <= 0) continue;
    if (b.thorn && me.mount) { breakThorn(b); continue; }   // シーサーなら茂みを突っ切る
    let nx = 0, nz = 0;
    if (px < pz) nx = Math.sign(lx) * px; else nz = Math.sign(lz) * pz;
    me.x += nx * b.c + nz * b.s; me.z += -nx * b.s + nz * b.c;
  }
}
function input() {
  let fx = 0, fz = 0;
  if (keys.has('w') || keys.has('arrowup')) fz -= 1;
  if (keys.has('s') || keys.has('arrowdown')) fz += 1;
  if (keys.has('a') || keys.has('arrowleft')) fx -= 1;
  if (keys.has('d') || keys.has('arrowright')) fx += 1;
  if (stick.id !== null) { fx += stick.x; fz += stick.y; }
  return [fx, fz];
}
function stepWalk(dt) {
  const [fx, fz] = input();
  const L = Math.hypot(fx, fz), P = hero.userData.parts;
  if (L > 0.1) {
    const k = Math.min(1, L), dash = hold.boost || keys.has('shift'), run = dash || L > 0.9;
    const c = Math.cos(view.yaw), sn = Math.sin(view.yaw);
    const wx = (fx * c + fz * sn) / L, wz = (-fx * sn + fz * c) / L;
    // ダッシュ(ボタン長押し / Shift)は 8m/s。クイナ走り(R08)でさらに速くなる
    const v = (dash ? 8 : run ? 4.2 : 2) * (me.mount ? 1.25 : 1) * (me.boost > 0 ? 1.6 : 1) * (dash ? 1 : k) * dt;
    me.dash = dash;
    if (dash && !me.air && (me.dustT = (me.dustT ?? 0) - dt) < 0) { me.dustT = 0.12; burst(me.x - wx * 0.5, me.y + 0.1, me.z - wz * 0.5, 0xd8c8a0, 3); }
    me.x += wx * v; me.z += wz * v;
    me.yaw = Math.atan2(-wx, -wz);
    collide();
    me.ph += v * 3;
    // カメラはゆっくり背中側へ
    view.yaw += angleDiff(me.yaw, view.yaw) * Math.min(1, dt * 0.8) * (stick.id !== null || ptrs.size === 0 ? 1 : 0);
  } else me.ph *= 0.8;
  me.x = Math.min(B.maxx - 1, Math.max(B.minx + 1, me.x)); me.z = Math.min(B.maxz - 1, Math.max(B.minz + 1, me.z));
  const sw = Math.sin(me.ph) * 0.7 * Math.min(1, L);
  P.legL.rotation.x = sw; P.legR.rotation.x = -sw; P.armL.rotation.x = -sw * 0.8; P.armR.rotation.x = sw * 0.8;
  P.cape.rotation.x = 0.15 + Math.min(1, L) * 0.5 + Math.sin(performance.now() / 180) * 0.05;
  const gy = ground(me.x, me.z);
  if (me.air) {
    me.vy -= 13 * dt; me.y += me.vy * dt;
    if (me.y <= gy && me.vy < 0) { me.y = gy; me.vy = 0; me.air = false; }
    P.legL.rotation.x = 0.5; P.legR.rotation.x = -0.3; P.armL.rotation.x = -2.6; P.cape.rotation.x = 0.9;
  } else if (gy < me.y - 0.6) { me.air = true; me.vy = 0; }
  else me.y += (gy - me.y) * Math.min(1, dt * 14);
  hero.position.set(me.x, me.y + (me.mount ? 1.05 : 0), me.z);
  hero.rotation.y += angleDiff(me.yaw, hero.rotation.y) * Math.min(1, dt * 10);
  stepMount(dt, L);
  hero.visible = me.inv <= 0 || Math.floor(me.inv * 10) % 2 === 0;
  me.inv -= dt;

  // たまごを拾う
  for (const e of eggs) {
    if (e.got) continue;
    if (Math.hypot(e.x - me.x, e.z - me.z) < 2.2 && Math.abs(e.g.position.y - me.y) < 3) {
      e.got = true; eggCount++; e.g.visible = false;
      say(eggCount < 6 ? `たまごを見つけた！(${e.zone}) あと ${6 - eggCount} こ` : '6 つ全部そろった！神殿(入口のミュージアム)へ戻ろう', 4);
      burst(e.x, e.g.position.y + 1, e.z, EGG_COL[eggs.indexOf(e)][0], 40);
      stat(); showButtons();
    }
  }
  // 神殿に戻った
  if (eggCount === 6 && !ST.hatched && Math.hypot(me.x - temple.x, me.z - temple.z) < 34) startHatch();
  // カメラ
  if (view.hako) { hakoCamera(); return; }
  // 見上げ: pitch が 0.05 より下では、カメラは主人公の後ろ低めにとどめて、見る点を空へ上げる
  const lp = Math.max(0.05, view.pitch), cp = Math.cos(lp);
  const dist = view.pitch < 0.05 ? view.dist * (1 - Math.min(0.5, (0.05 - view.pitch) * 0.6)) : view.dist;
  camera.position.set(me.x + Math.sin(view.yaw) * cp * dist, me.y + 1.2 + Math.sin(lp) * dist, me.z + Math.cos(view.yaw) * cp * dist);
  const cg = ground(camera.position.x, camera.position.z) + 0.8;
  if (camera.position.y < cg) camera.position.y = cg;
  const up = view.pitch < 0.05 ? Math.tan(Math.min(1.3, 0.05 - view.pitch)) * dist * 1.1 : 0;
  camera.lookAt(me.x, me.y + 1.2 + up, me.z);
}
// ------------------------------------------------ 箱庭ビュー: 公園全体を小さな模型のように上から見る(主人公は光の矢印で示す)
const hakoC = { x: (B.minx + B.maxx) / 2, z: (B.minz + B.maxz) / 2 };
const hakoFar = Math.hypot(B.maxx - B.minx, B.maxz - B.minz) * 0.75;
const hakoMark = new THREE.Mesh(new THREE.ConeGeometry(4, 10, 4), new THREE.MeshBasicMaterial({ color: 0xffd75a, fog: false }));
hakoMark.rotation.x = Math.PI; hakoMark.visible = false; scene.add(hakoMark);
const baseFog = { near: scene.fog.near, far: scene.fog.far }, baseFov = camera.fov;
function setHako(on) {
  view.hako = on;
  if (on && !view.hdist) view.hdist = hakoFar;
  scene.fog.near = on ? hakoFar * 3 : baseFog.near; scene.fog.far = on ? hakoFar * 6 : baseFog.far;
  camera.fov = on ? 30 : baseFov; camera.far = on ? hakoFar * 8 : 4000; camera.updateProjectionMatrix();
  hakoMark.visible = on;
  $('hako').textContent = on ? '🧍 もどる' : '🏝 箱庭';
}
function hakoCamera() {
  const cp = Math.cos(view.hpitch);
  camera.position.set(hakoC.x + Math.sin(view.hyaw) * cp * view.hdist, Math.sin(view.hpitch) * view.hdist, hakoC.z + Math.cos(view.hyaw) * cp * view.hdist);
  camera.lookAt(hakoC.x, 0, hakoC.z);
  hakoMark.position.set(me.x, me.y + 12 + Math.sin(performance.now() / 250) * 2, me.z);
}
const angleDiff = (a, b) => ((a - b + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

// ------------------------------------------------ 闇の竜ヤミドラと火の玉
const fireballs = [];
const fbGeo = new THREE.SphereGeometry(0.9, 12, 8), fbMat = new THREE.MeshBasicMaterial({ color: 0xffa030 });
const ringGeo = new THREE.RingGeometry(2.4, 3.0, 32);
function stepYami(dt, t) {
  if (Y.mode === 'return' || Y.mode === 'light') { stepRedeem(dt, t); return; }
  if (Y.gone) {   // 空のかなたへ
    Y.y += dt * 25; Y.x += Math.sin(Y.yaw) * -dt * 30; Y.z += Math.cos(Y.yaw) * -dt * 30;
    yami.position.set(Y.x, Y.y, Y.z); animateDragon(yami, t, 1.2);
    if (Y.y > 400) yami.visible = false;
    return;
  }
  // 主人公(または竜)のまわりを大きく回る
  const cx = ST.mode === 'fly' ? H.x : me.x, cz = ST.mode === 'fly' ? H.z : me.z;
  Y.a += dt * 0.35;
  const tx = cx + Math.cos(Y.a) * 38, tz = cz + Math.sin(Y.a) * 38;
  const ty = ground(cx, cz) + 26 + Math.sin(t * 0.5) * 4;
  const px = Y.x, pz = Y.z;
  Y.x += (tx - Y.x) * Math.min(1, dt * 0.8); Y.z += (tz - Y.z) * Math.min(1, dt * 0.8); Y.y += (ty - Y.y) * Math.min(1, dt * 0.6);
  const vx = Y.x - px, vz = Y.z - pz;
  if (Math.hypot(vx, vz) > 1e-4) Y.yaw = Math.atan2(-vx, -vz);
  yami.position.set(Y.x, Y.y, Y.z);
  yami.rotation.set(0, Y.yaw, 0);
  yami.rotateZ(0.35);   // 内側へ傾く
  animateDragon(yami, t, 0.8, 0.3);
  // 火の玉(神殿のそばは安全)
  if (ST.mode !== 'walk') return;
  Y.cool -= dt;
  const safe = Math.hypot(me.x - temple.x, me.z - temple.z) < 30;
  if (Y.cool <= 0 && !safe) {
    Y.cool = 3.2 + Math.random() * 2.2 - eggCount * 0.2;
    const lead = 1.4, mv = me.lastV ?? [0, 0];
    const gx = me.x + mv[0] * lead + (Math.random() - 0.5) * 3, gz = me.z + mv[1] * lead + (Math.random() - 0.5) * 3;
    const gy = ground(gx, gz);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(gx, gy + 0.15, gz); scene.add(ring);
    const s = yami.userData.s;
    const mouth = new THREE.Vector3(0, 16.6 * s, -21 * s).applyMatrix4(yami.matrixWorld);
    const ball = new THREE.Mesh(fbGeo, fbMat); ball.position.copy(mouth); scene.add(ball);
    fireballs.push({ ring, ball, from: mouth.clone(), to: new THREE.Vector3(gx, gy + 0.5, gz), t: 0, T: me.guard > 0 ? 2.8 : 1.7 });   // ワシノスケ(R09)がいると早く気づける
  }
}
function stepFire(dt) {
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const f = fireballs[i];
    f.t += dt;
    const k = Math.min(1, f.t / f.T), e = k * k;
    f.ball.position.lerpVectors(f.from, f.to, e);
    f.ring.scale.setScalar(1 + Math.sin(f.t * 14) * 0.08);
    f.ring.material.opacity = 0.5 + k * 0.45;
    if (Math.random() < 0.6) burst(f.ball.position.x, f.ball.position.y, f.ball.position.z, 0xff7a2a, 1, 0.4);
    if (k >= 1) {
      scene.remove(f.ring, f.ball); f.ring.material.dispose();
      burst(f.to.x, f.to.y, f.to.z, 0xff6a20, 50, 1.4);
      fireballs.splice(i, 1);
      if (ST.mode === 'walk' && me.inv <= 0 && Math.hypot(me.x - f.to.x, me.z - f.to.z) < 3.0 && me.y - f.to.y < 2.5) hurt(f.to);
    }
  }
}
function hurt(from) {
  if (me.mount && SK.shield <= 0) {   // S03 シーサーは火の玉を 1 回防ぐ(20 秒で戻る)
    SK.shield = 20; me.inv = 1.2; burst(me.x, me.y + 1, me.z, 0xffd24c, 30, 1.2); say('マモルが火の玉をはね返した！(20 秒後にまた守れる)', 3); return;
  }
  if (me.water > 0) { me.inv = 1.0; burst(me.x, me.y + 1, me.z, 0x6ac8ff, 30, 1.2); say('パオの水が火の玉を消した！', 2); return; }   // R12
  me.hearts--; me.inv = 1.6; hurtFlash();
  const d = Math.hypot(me.x - from.x, me.z - from.z) || 1;
  me.x += (me.x - from.x) / d * 2; me.z += (me.z - from.z) / d * 2; me.vy = 4; me.air = true;
  if (me.hearts <= 0) {
    say('たおれてしまった… 神殿からやりなおし(集めたたまごはそのまま)', 5);
    me.hearts = 3; placeAtGate();
  } else say('あちっ！赤い輪から逃げて！', 2.5);
  stat();
}

// 火花・きらめき(小さな箱を飛ばす)
const sparks = [];
const sparkGeo = new THREE.BoxGeometry(0.25, 0.25, 0.25);
function burst(x, y, z, color, n, size = 1) {
  for (let i = 0; i < n; i++) {
    if (sparks.length > 400) break;
    const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.set(x, y, z); m.scale.setScalar(size * (0.6 + Math.random()));
    scene.add(m);
    sparks.push({ m, v: [(Math.random() - 0.5) * 8 * size, Math.random() * 7 * size, (Math.random() - 0.5) * 8 * size], life: 0.6 + Math.random() * 0.6 });
  }
}
function stepSparks(dt) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]; s.life -= dt;
    s.v[1] -= 9 * dt;
    s.m.position.x += s.v[0] * dt; s.m.position.y += s.v[1] * dt; s.m.position.z += s.v[2] * dt;
    s.m.material.opacity = Math.min(1, s.life * 2);
    if (s.life <= 0) { scene.remove(s.m); s.m.material.dispose(); sparks.splice(i, 1); }
  }
}

// ------------------------------------------------ たまごがかえる
let hatchT = 0;
const hatchEggs = [];
function startHatch() {
  if (view.hako) setHako(false);
  if (ST.mode !== 'walk') return;
  ST.mode = 'hatch'; ST.hatched = true; hatchT = 0; showButtons(); stat();
  for (const f of fireballs) scene.remove(f.ring, f.ball);
  fireballs.length = 0;
  const sec = Math.round((performance.now() - startAt) / 1000);
  const best = +(localStorage.getItem('jouto-walk:dragon-best') ?? 0);
  if (!best || sec < best) localStorage.setItem('jouto-walk:dragon-best', sec);
  say(`神殿にたまごがそろった！(${Math.floor(sec / 60)}分${sec % 60}秒${best && sec >= best ? `、最高 ${Math.floor(best / 60)}分${best % 60}秒` : '、最高記録'})`, 5);
  const cx = temple.x, cz = temple.z + 26;
  EGG_COL.forEach((c, i) => {
    const e = makeEgg(...c), a = i / 6 * Math.PI * 2;
    e.position.set(cx + Math.cos(a) * 4, ground(cx, cz) + 0.1, cz + Math.sin(a) * 4);
    scene.add(e); hatchEggs.push(e);
  });
  Object.assign(H, { x: cx, z: cz, y: ground(cx, cz), yaw: 0 });
  me.x = cx; me.z = cz + 12; me.yaw = 0; view.yaw = 0; view.pitch = 0.3; view.dist = 26;
}
function stepHatch(dt, t) {
  hatchT += dt;
  const cx = H.x, cz = H.z, gy = ground(cx, cz);
  if (hatchT < 2.5) hatchEggs.forEach((e, i) => { e.rotation.z = Math.sin(t * 30 + i) * 0.15 * hatchT; });
  else if (hatchEggs.length) {
    for (const e of hatchEggs) { burst(e.position.x, e.position.y + 0.6, e.position.z, 0xfff0a0, 30, 1.2); scene.remove(e); }
    hatchBabies(hatchEggs);
    hatchEggs.length = 0;
    hikari.visible = true; Y.gone = true;
    say('6 匹の子竜が生まれた！母さん竜の光の竜「ヒカリ」も来てくれた。ヤミドラは逃げていった', 6);
  }
  if (hikari.visible) {
    const k = Math.min(1, (hatchT - 2.5) / 3);
    hikari.scale.setScalar(0.15 + 0.85 * (1 - (1 - k) ** 3));
    hikari.position.set(cx, gy + Math.sin(k * Math.PI) * 6, cz);
    hikari.rotation.set(0, Math.PI + t * 0.4 * (1 - k), 0);
    animateDragon(hikari, t, k < 1 ? 1.4 : 0);
    if (k >= 1 && $('ride').style.display !== 'block') { $('ride').style.display = 'block'; H.yaw = hikari.rotation.y; }
  }
  hero.position.set(me.x, ground(me.x, me.z), me.z); hero.rotation.y = Math.PI * 0 + Math.atan2(-(cx - me.x), -(cz - me.z));
  const cp = Math.cos(view.pitch);
  camera.position.set(me.x + Math.sin(view.yaw) * cp * view.dist, gy + 3 + Math.sin(view.pitch) * view.dist, me.z + Math.cos(view.yaw) * cp * view.dist);
  camera.lookAt(cx, gy + 3, cz);
}
$('ride').addEventListener('click', () => { setHako(false); startFly(); });
$('hako').addEventListener('click', () => setHako(!view.hako));
function startFly() {
  $('ride').style.display = 'none';
  ST.mode = 'fly'; ST.landed = false;
  hikari.visible = true; hikari.scale.setScalar(1);
  if (!H.x) Object.assign(H, { x: temple.x, z: temple.z + 26, yaw: 0 });
  H.y = ground(H.x, H.z) + 3; H.speed = 0; H.pitch = 0.3;
  // 主人公を首の付け根に乗せる
  hikari.add(hero);
  const s = hikari.userData.s;
  hero.position.set(0, 13 * s, -4 * s); hero.rotation.set(0, 0, 0); hero.visible = true;
  const P = hero.userData.parts; P.legL.rotation.set(-1.3, 0, 0.5); P.legR.rotation.set(-1.3, 0, -0.5); P.armL.rotation.x = P.armR.rotation.x = -1.0;
  for (const r of rings) r.m.visible = true;
  view.dist = 20; view.pitch = 0.25; view.yaw = H.yaw;
  showButtons(); stat();
  say('ヒカリに乗った！星の輪を 8 つくぐろう', 4);
}
function stepFly(dt, t) {
  const [fx, fz] = input();
  const climb = (hold.up || keys.has('e') ? 1 : 0) - (hold.down || keys.has('q') ? 1 : 0);
  const boost = hold.boost || keys.has('shift');
  const target = boost ? 30 : 16;
  H.speed += (target - H.speed) * Math.min(1, dt * 1.5);
  const turn = -fx * 1.3;
  H.yaw += turn * dt;
  const wantPitch = climb !== 0 ? climb * 0.45 : -fz * 0.45;   // スティックを上へ倒すと上昇
  H.pitch += (wantPitch - H.pitch) * Math.min(1, dt * 3);
  H.roll += (-turn * 0.45 - H.roll) * Math.min(1, dt * 3);
  H.x += -Math.sin(H.yaw) * Math.cos(H.pitch) * H.speed * dt;
  H.z += -Math.cos(H.yaw) * Math.cos(H.pitch) * H.speed * dt;
  H.y += Math.sin(H.pitch) * H.speed * dt;
  // 場所の外へ出たら戻るように曲げる
  const m = 15;
  if (H.x < B.minx + m || H.x > B.maxx - m || H.z < B.minz + m || H.z > B.maxz - m) {
    const want = Math.atan2(-(MID.x - H.x), -(MID.z - H.z));
    H.yaw += angleDiff(want, H.yaw) * Math.min(1, dt * 1.5);
    H.x = Math.min(B.maxx, Math.max(B.minx, H.x)); H.z = Math.min(B.maxz, Math.max(B.minz, H.z));
  }
  const gy = ground(H.x, H.z);
  if (H.y < gy + 2) { H.y = gy + 2; H.pitch = Math.max(H.pitch, 0); }
  if (H.y > gy + 160) H.y = gy + 160;
  hikari.position.set(H.x, H.y, H.z);
  hikari.rotation.set(-H.pitch * 0.6, H.yaw, 0, 'YXZ');
  hikari.rotation.z = H.roll;
  animateDragon(hikari, t, boost ? 1.4 : 1, H.pitch < -0.1 ? 0.7 : 0.15);
  hero.userData.parts.cape.rotation.x = 1.2 + Math.sin(t * 9) * 0.1;
  // 星の輪
  for (const r of rings) {
    r.m.rotation.z += dt * 0.6;
    if (!r.got && r.m.position.distanceTo(hikari.position) < 6) {
      r.got = true; r.m.material.color.set(0x7ae8ff); r.m.material.transparent = true; r.m.material.opacity = 0.35;
      burst(r.m.position.x, r.m.position.y, r.m.position.z, 0xffd75a, 40, 1.5);
      const n = rings.filter((x) => x.got).length;
      say(n < rings.length ? `星の輪 ${n}/${rings.length}！` : '星の輪を全部くぐった！ヒカリと森を守りぬいた。おめでとう！', 5);
      if (n === rings.length) setTimeout(startRedeem, 4000);
      stat();
    }
  }
  // カメラ(竜の後ろ上)
  view.yaw += angleDiff(H.yaw, view.yaw) * Math.min(1, dt * (ptrs.size ? 0 : 2));
  const cp = Math.cos(view.pitch);
  camera.position.set(H.x + Math.sin(view.yaw) * cp * view.dist, H.y + 3 + Math.sin(view.pitch) * view.dist, H.z + Math.cos(view.yaw) * cp * view.dist);
  const cg = ground(camera.position.x, camera.position.z) + 1;
  if (camera.position.y < cg) camera.position.y = cg;
  camera.lookAt(H.x, H.y + 2, H.z);
}

// ------------------------------------------------ 新キャラ R01〜R07(fantasy_chars.js、設定は docs/characters/README.md)
const KTYPES = ['fire', 'water', 'forest', 'star', 'sand', 'cloud'];   // EGG_COL と同じ順
const zoneById = (id) => kodomo.zones.find((z) => z.id === id) ?? kodomo.zones[1];
const zoneAt = (id, fx, fz) => { const [x0, z0, x1, z1] = zoneById(id).box; return { x: x0 + (x1 - x0) * fx, z: z0 + (z1 - z0) * fz }; };
const faceTo = (g, x, z, dt, k = 4) => { const want = Math.atan2(-(x - g.position.x), -(z - g.position.z)); g.rotation.y += angleDiff(want, g.rotation.y) * Math.min(1, dt * k); };
const dirWord = (dx, dz) => ['北', '北東', '東', '南東', '南', '南西', '西', '北西'].at(Math.round((Math.atan2(dx, -dz) / (Math.PI / 4) + 8)) % 8);
const npcs = [];
function npc(g, x, z, r, talk) {
  g.position.set(x, ground(x, z), z); scene.add(g);
  const n = { g, x, z, r, talk, cool: 0, talkT: 0, met: false, home: { x, z }, roam: 0, spd: 1, tx: x, tz: z, wait: Math.random() * 3, moving: false };
  npcs.push(n); return n;
}
// R01 シーサーのマモル: 神殿の門番。近づくとハートを満タンにしてくれる
const mamoru = npc(makeMamoru(), temple.x - 7, temple.z + 21, 5, (n) => {
  if (!n.met) return 'わしはマモル、神殿の門番じゃ。たまご 6 つを森から連れて帰っておくれ';
  if (!SK.shisa && eggCount >= 3) { unlock('shisa'); return 'たまごを 3 つも！ よし、わしの背に乗るがよい。茂みも突っ切り、火の玉も一度ははね返してやろう(🦁 ボタン)'; }
  if (me.hearts < 3) { me.hearts = 3; stat(); burst(me.x, me.y + 1, me.z, 0xff8a8a, 20); return 'けがをしておるな。ほれ、元気を分けてやろう(ハート満タン)'; }
  if (eggCount === 6) return 'よくぞ集めた！神殿の前へ進むのじゃ';
  return `あと ${6 - eggCount} こじゃ。カゲコウモリは上から踏めば追い払えるぞ`;
});
// R03 フクロウ博士ホーホー: たまごの図鑑
const hoho = npc(makeHoho(), temple.x + 7, temple.z + 21, 5, () => {
  if (!SK.dj && eggCount >= 2) { unlock('dj'); return 'ホー、たまごを 2 つ。ごほうびに「風の羽」を授けよう。空中でもう一度ジャンプできるぞ(2段ジャンプ)'; }
  const got = eggs.map((e, i) => (e.got ? KODORA[KTYPES.at(i)].name : null)).filter(Boolean);
  return got.length ? `ホー、図鑑によれば ${got.join('・')} が生まれるたまごじゃ。あと ${6 - got.length} こ` : 'ホー。赤は火、青は水、緑は森、紫は星、橙は砂、白は雲の子竜のたまごじゃよ';
});
// R02 キジムナーのガジュ: 森の 3 か所に隠れていて、見つけると近いたまごの方角を教えてくれる
const gajuSpots = [zoneAt('satoyama', 0.5, 0.3), zoneAt('hunter', 0.3, 0.7), zoneAt('ryukyu', 0.75, 0.6)];
let gajuAt = 0;
const gaju = npc(makeGaju(), gajuSpots[0].x, gajuSpots[0].z, 3.5, (n) => {
  const left = eggs.filter((e) => !e.got);
  let msg = 'ガジュだよ！たまごはもう全部見つけたんだね';
  if (left.length) {
    const e = left.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
    e.hint = 12;
    msg = `ガジュだよ！ここから${dirWord(e.x - me.x, e.z - me.z)}に ${Math.round(Math.hypot(e.x - me.x, e.z - me.z))}m、${e.zone}に光るたまごがあるよ。柱を太くしといた！`;
  }
  // 次の隠れ場所へ
  setTimeout(() => {
    burst(n.g.position.x, n.g.position.y + 0.5, n.g.position.z, 0xd93628, 20);
    gajuAt = (gajuAt + 1) % gajuSpots.length; n.x = n.tx = gajuSpots.at(gajuAt).x; n.z = n.tz = gajuSpots.at(gajuAt).z; n.home = { x: n.x, z: n.z };
  }, 3500);
  return msg;
});
// 歩き回り: roam > 0 のキャラは home のまわり roam m を、立ち止まっては次の場所へ歩く。
// 主人公が近く(6m)にいると立ち止まってこちらを向く
function roam(n, dt, d) {
  n.moving = false;
  if (!n.roam || n.talkT > 0 || d < 6) return;
  if (n.wait > 0) { n.wait -= dt; return; }
  const dx = n.tx - n.x, dz = n.tz - n.z, L = Math.hypot(dx, dz);
  if (L < 0.4) {                                   // 着いた: ひと休みして次の行き先
    n.wait = 1.5 + Math.random() * 3.5;
    const a = Math.random() * Math.PI * 2, r = n.roam * Math.sqrt(Math.random());
    n.tx = n.home.x + Math.cos(a) * r; n.tz = n.home.z + Math.sin(a) * r;
    return;
  }
  const v = Math.min(L, n.spd * dt);
  n.x += dx / L * v; n.z += dz / L * v; n.moving = true;
  faceTo(n.g, n.tx, n.tz, dt, 5);
}
function stepNpcs(dt, t) {
  for (const n of npcs) {
    n.cool -= dt; n.talkT -= dt;
    const d = Math.hypot(me.x - n.x, me.z - n.z);
    roam(n, dt, d);
    n.g.position.set(n.x, ground(n.x, n.z), n.z);
    if (n.moving) { n.g.position.y += Math.abs(Math.sin(t * 9)) * 0.08; n.g.rotation.z = Math.sin(t * 9) * 0.06; } else n.g.rotation.z = 0;   // てくてく揺れる
    if (d < 14 && !n.moving) faceTo(n.g, me.x, me.z, dt, 3);
    if (ST.mode === 'walk' && d < n.r && n.cool <= 0 && $('title').style.display === 'none') { say(n.talk(n), 5); n.met = true; n.cool = 10; n.talkT = 2.5; }
    if (!n.ownAnim) n.g.userData.anim(t, n.talkT > 0);
  }
  for (const e of eggs) if (e.hint > 0) { e.hint -= dt; e.g.children.at(1).scale.set(e.hint > 0 ? 3 : 1, 1, e.hint > 0 ? 3 : 1); }
}

// R08 クイナ隊長: やぶを走り回る伝令。会うと「クイナ走り」(30 秒、足が速くなる)を教えてくれる
// (本物のヤンバルクイナはほとんど飛べず、地上を速く走る。夜は木に登って眠る)
const kuinaPath = [zoneAt('ryukyu', 0.2, 0.3), zoneAt('ryukyu', 0.8, 0.3), zoneAt('ryukyu', 0.8, 0.8), zoneAt('ryukyu', 0.2, 0.8)];
let kuinaLeg = 0;
const kuina = npc(makeKuina(), kuinaPath[0].x, kuinaPath[0].z, 2.8, () => {
  me.boost = 30;
  return 'クイナ隊長である！伝令は足が命。クイナ走りを教えてやろう(30 秒、足が速くなる)';
});
kuina.move = (dt) => {
  if (kuina.talkT > 0) return false;   // 話している間は止まる
  const p = kuinaPath.at(kuinaLeg), dx = p.x - kuina.x, dz = p.z - kuina.z, L = Math.hypot(dx, dz);
  if (L < 1) { kuinaLeg = (kuinaLeg + 1) % kuinaPath.length; return true; }
  kuina.x += dx / L * 3.2 * dt; kuina.z += dz / L * 3.2 * dt;
  kuina.g.rotation.y = Math.atan2(-dx, -dz);
  return true;
};
// R09 ワシノスケ: 琉球弧エリアの高い木の上の見張り番。会うと 60 秒いっしょに飛び、
// 火の玉の赤い輪を早めに知らせ(落ちるまでが長くなる)、近づくカゲコウモリを追い払う(本物のカンムリワシは小動物をねらう猛禽)
const washiHome = zoneAt('ryukyu', 0.6, 0.45);
const washi = npc(makeWashi(), washiHome.x, washiHome.z, 4, () => {
  me.guard = 60;
  return 'ワシノスケだ。しばらく空から見張ってやる。火の玉もカゲコウモリも、先に見つけてやるぞ';
});
washi.perchY = 7;
// R10 ヤマネ: 里山の沢ぞいにいる夜目のきく猫。会うと、ヌスットンが隠したたまごの光を見つけてくれる
const yamaneHome = zoneAt('satoyama', 0.4, 0.6);
const yamane = npc(makeYamane(), yamaneHome.x, yamaneHome.z, 3, () => {
  const hid = eggs.filter((e) => !e.got && e.hidden);
  for (const e of eggs) if (!e.got) e.hint = 20;
  return hid.length ? `ヤマネだにゃ。ヌスットンが隠したたまごは${hid.map((e) => e.zone).join('と')}だにゃ。全部の光を太くしておいたにゃ` : 'ヤマネだにゃ。暗くても光は見えるにゃ。残りのたまごの光を太くしておいたにゃ';
});
// それぞれの暮らしの範囲(設定 Doc の「暮らし」に合わせて): マモル・ホーホーは神殿の前、ガジュは隠れ場所の近く、ヤマネは沢ぞい
// 数値はアセット(assets/ryutama/R0x_*.js の params)から
for (const [n, id] of [[mamoru, 'R01'], [gaju, 'R02'], [hoho, 'R03'], [yamane, 'R10']]) { const { roam: r, spd } = asset(id).params; Object.assign(n, { roam: r, spd }); }
yamane.ownAnim = true;
kuina.ownAnim = true; washi.ownAnim = true;
// R11〜R16 どうぶつの住人(役割は docs/characters/README.md)。数値は assets/ryutama/R1x の params
const tonton = npc(makeTonton(), ...Object.values(zoneAt('farm', 0.35, 0.4)), 3, () => {
  if (me.hearts < 3) { me.hearts++; stat(); burst(me.x, me.y + 1, me.z, 0xe8c27a, 16); return 'トントンだブー。焼きたてのちんすこう、ひとつどうぞ(ハート +1)'; }
  return 'トントンだブー。鼻で土を掘るのが得意。おなかがすいたら、また来てね';
});
const pao = npc(makePao(), ...Object.values(zoneAt('savanna', 0.5, 0.45)), 5, () => {
  me.water = 40;
  return 'わしはパオ。鼻の水で守ってやろう。しばらく火の玉は消えてしまうぞ(40 秒)';
});
const shirogane = npc(makeShirogane(), ...Object.values(zoneAt('lion', 0.55, 0.5)), 3.5, () => {
  me.inv = 8;
  return 'われはシロガネ、円殿の騎士。マモルには負けぬ。騎士の守りを授けよう(8 秒なにも効かない)';
});
const dobon = npc(makeDobon(), ...Object.values(zoneAt('savanna', 0.25, 0.75)), 4, () => 'ふわぁ…ドボンだよ。池を渡りたくなったら、いつか背中に乗せてあげる…ふわぁ');
const nagashita = npc(makeNagashita(), ...Object.values(zoneAt('hunter', 0.6, 0.35)), 3, () => {
  const hid = eggs.filter((e) => !e.got && e.hidden);
  for (const e of hid) { e.x = e.ox; e.z = e.oz; e.zone = e.oZone; e.hidden = false; e.g.position.set(e.x, ground(e.x, e.z), e.z); }
  return hid.length ? `ナガシタだよ。ヌスットンの袋から、たまごを ${hid.length} こ取り返して元の場所に戻しといた` : 'ナガシタだよ。長い舌で、なくし物ならなんでも探すよ';
});
const gabu = npc(makeGabu(), ...Object.values(zoneAt('hunter', 0.3, 0.3)), 3.5, () => 'ガ、ガブです…こわくないよ。沼の渡し守なんだ。背中の板を渡っていいよ');
for (const [n, id] of [[tonton, 'R11'], [pao, 'R12'], [shirogane, 'R13'], [dobon, 'R14'], [nagashita, 'R15'], [gabu, 'R16']]) {
  const { roam: r = 6, spd = 1 } = asset(id).params; Object.assign(n, { roam: r, spd, ownAnim: true });
}
const animals16 = [tonton, pao, shirogane, dobon, nagashita, gabu];
// 同じ種族の仲間(アセットの kin)。見た目はリーダーの make を色味・大きさ違いで使い回し、リーダーの暮らす場所のまわりを歩く
const kinNpcs = [];
for (const [lead, id] of [[mamoru, 'R01'], [gaju, 'R02'], [hoho, 'R03'], [kuina, 'R08'], [washi, 'R09'], [yamane, 'R10'],
  [tonton, 'R11'], [pao, 'R12'], [shirogane, 'R13'], [dobon, 'R14'], [nagashita, 'R15'], [gabu, 'R16']]) {
  const A = asset(id);
  (A.kin ?? []).forEach((k, i) => {
    const g = A.make(); g.scale.multiplyScalar(k.scale ?? 1);
    if (k.tint) g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.setHex(k.tint); } });
    const a = (i + 1) * 2.1 + id.length, r = 4 + i * 2, hx = lead.home.x + Math.cos(a) * r, hz = lead.home.z + Math.sin(a) * r;
    const n = npc(g, hx, hz, Math.max(2.5, (A.params.talkR ?? 3) * (k.scale ?? 1)), () => `【${k.name}・${A.species.name}】${k.talk}`);
    Object.assign(n, { roam: Math.max(5, A.params.roam ?? 6), spd: (A.params.spd ?? 1) * (k.scale < 0.8 ? 1.3 : 1), ownAnim: true, talkAnim: ['R01', 'R02', 'R03'].includes(id), kin: k });
    kinNpcs.push(n);
  });
}

function stepHelpers(dt, t) {
  me.water = Math.max(0, (me.water ?? 0) - dt);
  for (const n of animals16) n.g.userData.anim(t, n.moving);
  for (const n of kinNpcs) n.g.userData.anim(t, n.talkAnim ? n.talkT > 0 : n.moving);
  me.boost = Math.max(0, (me.boost ?? 0) - dt); me.guard = Math.max(0, (me.guard ?? 0) - dt);
  kuina.g.userData.anim(t, kuina.move(dt));
  // ワシノスケ: 見張り中は主人公の上を回る。それ以外は木の上
  if (me.guard > 0 && ST.mode === 'walk') {
    const a = t * 0.8; washi.x = me.x + Math.cos(a) * 9; washi.z = me.z + Math.sin(a) * 9;
    washi.g.position.set(washi.x, me.y + 8, washi.z); washi.g.rotation.y = -a;
    washi.g.userData.anim(t, true);
    for (const b of bats) if (b.down <= 0 && b.flee <= 0 && Math.hypot(b.x - me.x, b.z - me.z) < 16) {
      b.flee = 8; burst(b.x, b.y, b.z, 0x6b4a33, 15); say('ワシノスケがカゲコウモリを追い払った！', 2.5);
    }
  } else {
    if (Math.hypot(washi.x - washiHome.x, washi.z - washiHome.z) > 1) { washi.x = washiHome.x; washi.z = washiHome.z; }
    washi.g.position.y += washi.perchY;
    washi.g.userData.anim(t, false);
  }
  yamane.g.userData.anim(t, yamane.moving);
}

// ------------------------------------------------ スキルとギミック(仕様書 GDD の S02・S03、鍵と扉)
// S02 2段ジャンプ: ホーホーにたまご 2 こで。S03 シーサーに乗る: マモルにたまご 3 こで。
// 扉: 2段ジャンプでしか届かない「ひみつの岩」、シーサーでしか通れない「イバラの茂み」。その先に ★ ひみつのたまご
function unlock(k) {
  SK[k] = true; stat(); showButtons();
  burst(me.x, me.y + 1.5, me.z, k === 'dj' ? 0xf6f0ff : 0xffb43a, 40, 1.4);
}
const mountG = makeMamoru(); mountG.scale.multiplyScalar(1.6); mountG.visible = false; scene.add(mountG);
$('mount').addEventListener('click', () => {
  me.mount = !me.mount; mountG.visible = me.mount;
  $('mount').textContent = me.mount ? 'おりる' : '🦁 乗る';
  say(me.mount ? 'マモルに乗った！イバラの茂みも突っ切れる' : 'マモルからおりた', 2);
});
function stepMount(dt, L) {
  SK.shield = Math.max(0, SK.shield - dt);
  if (!me.mount) return;
  mountG.position.set(me.x, me.y, me.z); mountG.rotation.y = hero.rotation.y;
  mountG.userData.anim(performance.now() / 1000, false);
  mountG.position.y += Math.abs(Math.sin(me.ph * 0.8)) * 0.15 * Math.min(1, L);
}
// ひみつのたまご(★、金色)
const bonusEggs = [];
function bonusEgg(x, z, y) {
  const g = new THREE.Group(), egg = makeEgg(0xffd24c, 0xffffff); egg.position.y = 0.6; g.add(egg);
  g.position.set(x, y, z); scene.add(g); bonusEggs.push({ g, egg, x, z, got: false });
}
// 扉 1: ひみつの岩(高さ 2m。ふつうのジャンプは 1.2m、2段ジャンプで 2.4m)
{
  const p = zoneAt('pond', 0.82, 0.25), r = 2.2, base = groundBase(p.x, p.z), top = base + 2.0;
  const vb = new VoxelBuilder(0.25, [p.x, base, p.z]);
  for (let i = -10; i < 10; i++) for (let k = -10; k < 10; k++) {
    const d = Math.hypot(i + 0.5, k + 0.5) * 0.25; if (d > r) continue;
    for (let j = -4; j < 8; j++) vb.set(i, j, k, j === 7 ? 0x8a9a6a : (hash3(i >> 1, j >> 1, k >> 1) < 0.5 ? 0x9a948a : 0x7e786e));
  }
  const m = new THREE.Mesh(vb.build(0.06), voxelMat); m.castShadow = m.receiveShadow = true; scene.add(m);
  PLAT.push({ x: p.x, z: p.z, r, top });
  for (let a = 0; a < 8; a++) solids.push({ cx: p.x + Math.sin(a / 8 * 6.28) * (r - 0.4), cz: p.z + Math.cos(a / 8 * 6.28) * (r - 0.4), hw: 0.9, hd: 0.4, c: Math.cos(a / 8 * 6.28), s: Math.sin(a / 8 * 6.28), top: top - 0.05 });
  bonusEgg(p.x, p.z, top);
  SK.rock = p;
}
// 扉 2: イバラの茂み(輪になって、まん中のたまごを守る)
const thorns = [];
{
  const p = zoneAt('farm', 0.15, 0.85), R = 4;
  for (let a = 0; a < 14; a++) {
    const t = a / 14 * Math.PI * 2, x = p.x + Math.sin(t) * R, z = p.z + Math.cos(t) * R, y = groundBase(x, z);
    const vb = new VoxelBuilder(0.25, [x, y, z]);
    for (let i = -4; i < 4; i++) for (let k = -4; k < 4; k++) for (let j = 0; j < 7; j++) {
      const h = hash3(i + a * 9, j, k); if (Math.hypot(i + 0.5, k + 0.5, (j - 3) * 0.9) > 4 || h < 0.25) continue;
      vb.set(i, j, k, h > 0.93 ? 0xc8325a : h > 0.5 ? 0x3a5a2a : 0x5a3a2a);   // とげの枝と赤い実
    }
    const m = new THREE.Mesh(vb.build(0.08), voxelMat); m.castShadow = true; scene.add(m);
    const b = { cx: x, cz: z, hw: 1.0, hd: 1.0, c: Math.cos(t), s: Math.sin(t), top: Infinity, thorn: true, mesh: m };
    solids.push(b); thorns.push(b);
  }
  bonusEgg(p.x, p.z, groundBase(p.x, p.z));
  SK.thorn = p;
}
function breakThorn(b) {
  b.broken = true; b.mesh.visible = false; b.top = -Infinity;
  burst(b.cx, ground(b.cx, b.cz) + 0.8, b.cz, 0x3a5a2a, 18, 0.9);
}
function stepBonus(dt, t) {
  for (const e of bonusEggs) {
    if (e.got) continue;
    e.egg.rotation.y = t * 1.5; e.egg.position.y = 0.6 + Math.sin(t * 2) * 0.1;
    if (ST.mode === 'walk' && Math.hypot(me.x - e.x, me.z - e.z) < 1.3 && Math.abs(me.y - e.g.position.y) < 1.6) {
      e.got = true; e.g.visible = false; SK.bonus++; stat();
      burst(e.x, e.g.position.y + 0.6, e.z, 0xffd24c, 40, 1.4);
      say(`★ ひみつのたまごを見つけた！(${SK.bonus}/2)`, 3);
    }
  }
}
if (Q.has('skills')) { SK.dj = SK.shisa = true; }   // テスト用: 2段ジャンプとシーサーを最初から

// R04 カゲコウモリ(3 匹): 近づくと追ってくる。触られるとたまごを 1 つ元の場所へ戻される。上から踏めば追い払える
const bats = ['hunter', 'satoyama', 'lion'].map((id, i) => {
  const h = zoneAt(id, 0.5, 0.5), g = makeBat(); scene.add(g);
  return { g, home: h, x: h.x, z: h.z, y: ground(h.x, h.z) + 3, a: i * 2, flee: 0, down: 0 };
});
function stepBats(dt, t) {
  for (const b of bats) {
    b.g.userData.anim(t);
    if (b.down > 0) { b.down -= dt; b.g.visible = b.down <= 0; if (b.down <= 0) Object.assign(b, { x: b.home.x, z: b.home.z }); continue; }
    const d = Math.hypot(me.x - b.x, me.z - b.z);
    let tx, tz, ty, sp;
    if (b.flee > 0) { b.flee -= dt; tx = b.home.x; tz = b.home.z; ty = ground(b.x, b.z) + 9; sp = 7; }
    else if (ST.mode === 'walk' && d < 14 && eggCount < 6 + 1) { tx = me.x; tz = me.z; ty = me.y + 1.1; sp = 3.0; }
    else { b.a += dt * 0.6; tx = b.home.x + Math.cos(b.a) * 12; tz = b.home.z + Math.sin(b.a) * 12; ty = ground(b.x, b.z) + 2.5 + Math.sin(t * 2 + b.a) * 0.6; sp = 3.5; }
    const dx = tx - b.x, dz = tz - b.z, L = Math.hypot(dx, dz) || 1;
    if (L > 0.3) { b.x += dx / L * Math.min(L, sp * dt); b.z += dz / L * Math.min(L, sp * dt); }
    b.y += (ty - b.y) * Math.min(1, dt * 2);
    b.g.position.set(b.x, b.y, b.z); b.g.rotation.y = Math.atan2(-dx, -dz);
    if (ST.mode !== 'walk' || b.flee > 0) continue;
    if (Math.hypot(me.x - b.x, me.z - b.z) < 1.2 && Math.abs(me.y + 0.8 - b.y) < 1.4) {
      if (me.air && me.vy < 0 && me.y + 0.3 > b.y - 0.6) {   // 上から踏んだ
        burst(b.x, b.y, b.z, 0x6a4a78, 30); b.down = 15; b.g.visible = false; me.vy = 5;
        say('カゲコウモリを追い払った！', 2.5);
      } else if (me.inv <= 0) {
        const e = [...eggs].reverse().find((x) => x.got);
        if (e) {
          e.got = false; e.g.visible = true; eggCount--; stat(); showButtons();
          say(`カゲコウモリにたまごを取られた！${e.zone}に戻されたよ`, 4);
        } else say('カゲコウモリにつつかれた！ジャンプして上から踏もう', 3);
        me.inv = 2; b.flee = 5; hurtFlash();
      }
    }
  }
}

// R05 ヌスットン: 40 秒たつと動き出し、近いたまごを袋に入れて別の場所へ隠す。触るとしばらく目を回す
const nus = { g: makeNusutton(), x: 0, z: 0, delay: Q.has('eggs') ? 1e9 : 40, stun: 0, rest: 0 };
{ const p = zoneAt('pond', 0.5, 0.5); nus.x = p.x; nus.z = p.z; scene.add(nus.g); }
function stepNus(dt, t) {
  const g = nus.g; let walking = false;
  nus.delay -= dt; nus.stun -= dt; nus.rest -= dt;
  const left = eggs.filter((e) => !e.got);
  if (ST.mode === 'walk' && nus.delay <= 0 && nus.stun <= 0 && nus.rest <= 0 && left.length) {
    const e = left.sort((a, b) => Math.hypot(a.x - nus.x, a.z - nus.z) - Math.hypot(b.x - nus.x, b.z - nus.z))[0];
    const dx = e.x - nus.x, dz = e.z - nus.z, L = Math.hypot(dx, dz);
    nus.x += dx / L * 1.25 * dt; nus.z += dz / L * 1.25 * dt; walking = true;
    g.rotation.y = Math.atan2(-dx, -dz);
    if (L < 1.4) {
      // 別のエリアへ隠す
      const others = kodomo.zones.filter((z) => z.id !== 'gate' && z.name !== e.zone);
      const zn = others.at(Math.floor(Math.random() * others.length)), [x0, z0, x1, z1] = zn.box;
      e.x = x0 + (x1 - x0) * (0.25 + Math.random() * 0.5); e.z = z0 + (z1 - z0) * (0.25 + Math.random() * 0.5); e.zone = zn.name;
      e.g.position.set(e.x, ground(e.x, e.z), e.z); e.hidden = true;
      burst(nus.x, ground(nus.x, nus.z) + 1.5, nus.z, 0xc29b6a, 20);
      say(`ヌスットンがたまごを袋に入れて、${zn.name}に隠した！`, 4);
      nus.rest = 10;
    }
  } else if (nus.stun > 0) g.rotation.y += dt * 8;   // 目を回す
  g.position.set(nus.x, ground(nus.x, nus.z), nus.z);
  g.userData.anim(t, walking);
  if (ST.mode === 'walk' && nus.stun <= 0 && Math.hypot(me.x - nus.x, me.z - nus.z) < 1.6) {
    nus.stun = 8; say('ヌスットンをつかまえた！目を回しているうちに先へ', 3);
    const d = Math.hypot(nus.x - me.x, nus.z - me.z) || 1; nus.x += (nus.x - me.x) / d * 2; nus.z += (nus.z - me.z) / d * 2;
  }
}

// R06 6 色の子竜: たまごから 1 匹ずつ生まれ、ヒカリに乗ると後ろをついて飛ぶ
const babies = [];
function hatchBabies(eggMeshes) {
  eggMeshes.forEach((e, i) => {
    const g = makeKodoragon(KTYPES.at(i)); g.position.copy(e.position); g.scale.setScalar(0.3); scene.add(g);
    babies.push({ g, born: 0 });
  });
}
function stepBabies(dt, t) {
  babies.forEach((b, i) => {
    b.born += dt; const g = b.g;
    if (ST.mode === 'fly') {
      const side = (i % 2 ? 1 : -1) * (4 + (i >> 1) * 3), back = 7 + (i >> 1) * 4;
      const c = Math.cos(H.yaw), s = Math.sin(H.yaw);
      const tx = H.x + side * c + back * s, tz = H.z - side * s + back * c, ty = H.y + 1 + (i >> 1) * 0.8 + Math.sin(t * 3 + i) * 0.4;
      g.position.x += (tx - g.position.x) * Math.min(1, dt * 3); g.position.z += (tz - g.position.z) * Math.min(1, dt * 3); g.position.y += (ty - g.position.y) * Math.min(1, dt * 3);
      g.rotation.set(0, H.yaw, 0); g.scale.setScalar(1.4);
      g.userData.anim(t + i, true);
    } else {
      g.scale.setScalar(Math.min(1.4, 0.3 + b.born * 0.5));
      g.position.y = ground(g.position.x, g.position.z) + Math.abs(Math.sin(t * 4 + i)) * 0.4;   // ぴょんぴょん
      faceTo(g, me.x, me.z, dt, 2);
      g.userData.anim(t + i, b.born < 2);
    }
  });
}

// R07 ヤミドラの正体: 星の輪を全部くぐると戻ってきて、光の姿にかわる
let yamiLight = null;
function startRedeem() {
  Y.gone = false; Y.mode = 'return'; yami.visible = true;
  Object.assign(Y, { x: H.x + 120, y: H.y + 60, z: H.z });
  say('ヤミドラが戻ってきた…！', 3);
}
function stepRedeem(dt, t) {
  const side = 16, c = Math.cos(H.yaw), s = Math.sin(H.yaw);
  const tx = H.x + side * c + 4 * s, tz = H.z - side * s + 4 * c, ty = H.y + 3;
  const k = Math.min(1, dt * (Y.mode === 'light' ? 2 : 0.7));
  Y.x += (tx - Y.x) * k; Y.y += (ty - Y.y) * k; Y.z += (tz - Y.z) * k;
  const d = Math.hypot(tx - Y.x, ty - Y.y, tz - Y.z);
  const body = Y.mode === 'light' ? yamiLight : yami;
  body.position.set(Y.x, Y.y, Y.z); body.rotation.set(0, H.yaw, 0);
  animateDragon(body, t, 1, 0.2);
  if (Y.mode === 'return' && d < 6) {
    Y.mode = 'light';
    yamiLight = makeYamidoraLight(); scene.add(yamiLight);
    yami.visible = false;
    burst(Y.x, Y.y, Y.z, 0xffd24c, 120, 2.5);
    say('ヤミドラが光に戻った！本当は独りぼっちでさみしかったんだね。これからは一緒に夜明けを運ぼう。🛬 で降りて森を歩けるよ', 7);
    ST.cleared = true; showButtons();
  }
}

// クリア後: ヒカリから降りて森を歩ける。ヒカリはその場に降りて待ち、🐉 ボタンでまた乗れる
function land() {
  if (ST.mode !== 'fly') return;
  const gx = H.x, gz = H.z, gy = ground(gx, gz);
  H.y = gy; H.pitch = 0; H.speed = 0;
  hikari.position.set(gx, gy, gz); hikari.rotation.set(0, H.yaw, 0);
  scene.add(hero); hero.rotation.set(0, 0, 0);
  const P = hero.userData.parts; P.legL.rotation.set(0, 0, 0); P.legR.rotation.set(0, 0, 0); P.armL.rotation.x = P.armR.rotation.x = 0;
  const c = Math.cos(H.yaw), sn = Math.sin(H.yaw);
  me.x = gx + c * 8; me.z = gz - sn * 8; me.y = ground(me.x, me.z); me.vy = 0; me.air = false; me.yaw = H.yaw;
  ST.mode = 'walk'; ST.landed = true;
  view.dist = 9; view.pitch = 0.38; view.yaw = H.yaw;
  burst(gx, gy + 1, gz, 0xfff4c8, 40, 1.5);
  $('ride').style.display = 'block'; $('ride').textContent = '🐉 ヒカリに乗る';
  showButtons(); stat();
  say('ヒカリから降りた。森の仲間たちに会いに行こう(🐉 でまた乗れる)', 4);
}
$('land').addEventListener('click', land);
function stepLanded(t) {
  if (!ST.landed) return;
  animateDragon(hikari, t, 0.15, 0.6);
  const d = Math.hypot(me.x - hikari.position.x, me.z - hikari.position.z);
  $('ride').style.display = d < 12 ? 'block' : 'none';   // ヒカリのそばでだけ乗れる
}

// ------------------------------------------------ 矢印(いちばん近い目当て)
function stepCompass() {
  let tx, tz, label;
  if (ST.mode === 'walk' && eggCount < 6) {
    let bd = Infinity;
    for (const e of eggs) if (!e.got) { const d = Math.hypot(e.x - me.x, e.z - me.z); if (d < bd) { bd = d; tx = e.x; tz = e.z; } }
    label = `たまごまで ${Math.round(bd)}m`;
  } else if (ST.mode === 'walk') { tx = temple.x; tz = temple.z; label = `神殿まで ${Math.round(Math.hypot(tx - me.x, tz - me.z))}m`; }
  else if (ST.mode === 'fly') {
    let bd = Infinity;
    for (const r of rings) if (!r.got) { const d = r.m.position.distanceTo(hikari.position); if (d < bd) { bd = d; tx = r.m.position.x; tz = r.m.position.z; } }
    label = bd < Infinity ? `星の輪まで ${Math.round(bd)}m` : '';
  }
  const on = tx !== undefined;
  $('compass').style.display = on ? 'flex' : 'none'; $('dist').textContent = on ? label : '';
  if (!on) return;
  const ox = ST.mode === 'fly' ? H.x : me.x, oz = ST.mode === 'fly' ? H.z : me.z;
  const dx = tx - ox, dz = tz - oz;
  const fwdx = -Math.sin(view.yaw), fwdz = -Math.cos(view.yaw), rx = Math.cos(view.yaw), rz = -Math.sin(view.yaw);
  const ang = Math.atan2(dx * rx + dz * rz, dx * fwdx + dz * fwdz);
  $('arrow').style.transform = `rotate(${ang}rad)`;
}

// ------------------------------------------------ はじまり
function placeAtGate() {
  const e = kodomo.entrance() ?? { x: temple.x, z: temple.z + 30 };
  me.x = e.x; me.z = e.z;
  // いちばん近いたまごの方を向いて始める
  const n = eggs.filter((g) => !g.got).sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0] ?? temple;
  me.yaw = view.yaw = Math.atan2(-(n.x - e.x), -(n.z - e.z));
  me.y = ground(me.x, me.z); me.air = false; me.vy = 0;
}
placeAtGate();
if (Q.has('debug')) window.__ryu = { me, SK, view, bonusEggs, thorns, animals16, kinNpcs, ST, showButtons };   // テスト用
if (Q.get('at') === 'rock') { me.x = SK.rock.x + 5; me.z = SK.rock.z; } else if (Q.get('at') === 'thorn') { me.x = SK.thorn.x + 7; me.z = SK.thorn.z; }   // テスト用
fine.update(me.x, me.z); me.y = ground(me.x, me.z);
Y.x = me.x + 60; Y.z = me.z;
if (Q.has('eggs')) { const n = Math.min(6, +Q.get('eggs') || 6); for (const e of eggs.slice(0, n)) { e.got = true; e.g.visible = false; } eggCount = n; }
stat(); showButtons();
window.__load = { p: 100, next: 100 };
$('start').disabled = false; $('start').textContent = 'はじめる';
const begin = () => {
  $('title').style.display = 'none';
  say('ヤミドラが目をさました！光の柱を目指してたまごを探そう', 5);
  if (Q.has('ride')) { startHatch(); hatchT = 9; stepHatch(0.01, 0); startFly(); }
};
$('start').addEventListener('click', begin);
if (Q.has('skip') || Q.has('ride')) begin();

// ------------------------------------------------ 描画
let prev = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.max(0, Math.min(0.05, (now - prev) / 1000)); prev = now;   // rAF の時刻が prev より前のことがある
  const t = now / 1000;
  const playing = $('title').style.display === 'none';
  const px = me.x, pz = me.z;
  if (ST.mode === 'walk') {
    if (playing) stepWalk(dt); else { stepWalk(0); }
    me.lastV = dt > 0 ? [(me.x - px) / dt, (me.z - pz) / dt] : [0, 0];
  } else if (ST.mode === 'hatch') stepHatch(dt, t);
  else stepFly(dt, t);
  stepNpcs(dt, t); stepHelpers(dt, t); stepBonus(dt, t); stepLanded(t); stepBabies(dt, t);
  if (playing) { stepYami(dt, t); stepFire(dt); stepBats(dt, t); stepNus(dt, t); } else { yami.position.set(Y.x, Y.y, Y.z); animateDragon(yami, t, 0.8); }
  stepSparks(dt);
  stepCompass();
  // たまご・浮島・光の粒
  for (const e of eggs) if (!e.got) { e.egg.rotation.y = t * 0.8; e.egg.position.y = 0.6 + Math.sin(t * 2 + e.x) * 0.25; }
  for (const s of islands) s.m.position.y = s.y0 + Math.sin(t * 0.4 + s.ph) * 1.5;
  const focus = ST.mode === 'fly' ? hikari.position : hero.getWorldPosition(new THREE.Vector3());
  fine.update(focus.x, focus.z);
  motes.position.set(focus.x, focus.y - 5, focus.z);
  motes.rotation.y = t * 0.03;
  sky.position.copy(camera.position);
  // 影は見ている範囲だけ
  const r = ST.mode === 'fly' ? 90 : 40;
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 900 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.target.position.copy(focus);
  sun.position.set(focus.x - 220, focus.y + 160, focus.z - 120);
  kodomo.step(dt, now, true);
  enden?.update(now / 1000);
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').style.opacity = 0;
  renderer.render(scene, camera);
});
