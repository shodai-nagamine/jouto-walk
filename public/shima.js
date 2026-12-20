// てぃーだ島ぐらし: 水納島の形をしたボクセルの島で、のんびり暮らすゲーム(shima.html)。
// 島の形は国土地理院の標高から作った data/shima_minna.json(tools/build_island.py)。
// 時計と季節は端末の時刻どおり(?h=20 で時刻、?m=1 で月を試せる)。セーブは localStorage。
// 遊び: 貝・流木・雑草を拾う / 木をゆすって果物 / 海に向かって釣り / まちやぐゎーで売り買い /
//       買った家具を島に置く / 住民(くいな・やまにゃー・やどぅ)と話す・頼まれ物を届ける。
import * as THREE from './lib/three.module.js';

const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);

// ---------- 時刻・季節 ----------
function now() {
  const d = new Date();
  if (Q.has('h')) d.setHours(+Q.get('h'), Q.has('min') ? +Q.get('min') : 0);
  if (Q.has('m')) d.setMonth(+Q.get('m') - 1);
  return d;
}
const dayKey = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const seasonOf = (m) => (m === 12 || m <= 2) ? '冬' : m <= 5 ? '春' : m <= 9 ? '夏' : '秋';
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- 品物 ----------
// m: 取れる月(無ければ通年)。f: 家具(置ける)
const ITEMS = {
  takara: { n: 'タカラガイ', e: '🐚', p: 60 }, sango: { n: 'サンゴのかけら', e: '🪸', p: 30 },
  hoshi: { n: '星砂', e: '⭐', p: 200 }, yakou: { n: '夜光貝', e: '🌀', p: 1500 },
  ryuboku: { n: '流木', e: '🪵', p: 40 }, zassou: { n: '雑草', e: '🌿', p: 10 },
  shikwasa: { n: 'シークヮーサー', e: '🍋', p: 100 }, banana: { n: '島バナナ', e: '🍌', p: 120 }, papaya: { n: 'パパイヤ', e: '🥭', p: 150 },
  gurukun: { n: 'グルクン', e: '🐟', p: 300, m: [4, 5, 6, 7, 8, 9, 10] }, miibai: { n: 'ミーバイ', e: '🐠', p: 600 },
  tamaan: { n: 'タマン', e: '🐟', p: 800, m: [10, 11, 12, 1, 2, 3, 4, 5] }, abasa: { n: 'アバサー', e: '🐡', p: 250, m: [5, 6, 7, 8, 9, 10] },
  seika: { n: 'セーイカ', e: '🦑', p: 900, m: [11, 12, 1, 2, 3] }, irabucha: { n: 'イラブチャー', e: '🐠', p: 500 },
  shisa: { n: 'シーサー置物', e: '🦁', b: 2000, f: 1 }, hibi: { n: 'ハイビスカスの鉢', e: '🌺', b: 800, f: 1 },
  bench: { n: '木のベンチ', e: '🪑', b: 1200, f: 1 }, lamp: { n: '琉球ランプ', e: '🏮', b: 1500, f: 1 },
  ishi: { n: '石垣', e: '🧱', b: 300, f: 1 }, hammock: { n: 'ハンモック', e: '🏝️', b: 3000, f: 1 },
  sanshin: { n: '三線スタンド', e: '🪕', b: 2500, f: 1 }, kame: { n: '水がめ', e: '🏺', b: 900, f: 1 },
};
for (const it of Object.values(ITEMS)) if (it.f) it.p = Math.round(it.b / 4);
const FISH = ['gurukun', 'miibai', 'tamaan', 'abasa', 'seika', 'irabucha'];

// ---------- セーブ ----------
const SAVE_KEY = 'tiida-shima-v1';
const S = Object.assign({ money: 500, inv: {}, placed: [], fr: {}, taken: {}, shaken: {}, done: {}, day: 0, talked: {} },
  JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify(S));
const add = (id, n = 1) => { S.inv[id] = (S.inv[id] || 0) + n; if (S.inv[id] <= 0) delete S.inv[id]; save(); };

// ---------- 画面 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x8ccdf0, 40, 90);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 300);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const hemi = new THREE.HemisphereLight(0xffffff, 0x88aa66, 0.8); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2dd, 1.8);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 });
scene.add(sun, sun.target);

// ボクセルの部品を 1 つの形にまとめる。parts: [x,y,z, w,h,d, color]
const BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
function vox(parts) {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  const P = BOX.attributes.position.array, N = BOX.attributes.normal.array;
  for (const [x, y, z, w, h, d, hex] of parts) {
    c.set(hex);
    for (let i = 0; i < P.length; i += 3) {
      pos.push(P[i] * w + x, P[i + 1] * h + y, P[i + 2] * d + z); nor.push(N[i], N[i + 1], N[i + 2]); col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
const VMAT = new THREE.MeshLambertMaterial({ vertexColors: true });
const geoCache = {};
function mesh(key, parts, shadow = true) {
  const g = geoCache[key] || (geoCache[key] = vox(typeof parts === 'function' ? parts() : parts));
  const m = new THREE.Mesh(g, VMAT); m.castShadow = shadow; m.receiveShadow = true; return m;
}

// ---------- 島 ----------
const isl = await (await fetch('./data/shima_minna.json')).json();
const W = isl.meta.w, H = isl.meta.h;
const lv = (x, z) => (x < 0 || z < 0 || x >= W || z >= H) ? 0 : +isl.grid[z * W + x];
const TOP = [-1.6, -0.35, 0.3, 0.7, 1.4];
const topAt = (x, z) => TOP[lv(Math.floor(x), Math.floor(z))];
{
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), W * H);
  const m = new THREE.Matrix4(), c = new THREE.Color(), r = rng(7);
  const COL = ['#2a6f9a', '#e9dcb0', '#f1e4bb', '#7cc25a', '#69ad4c'];
  let i = 0;
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const L = lv(x, z), t = TOP[L], b = -2.2;
    m.makeScale(1, t - b, 1).setPosition(x + .5, (t + b) / 2, z + .5);
    inst.setMatrixAt(i, m);
    c.set(COL[L]).offsetHSL(0, 0, (r() - .5) * .05);
    inst.setColorAt(i++, c);
  }
  inst.receiveShadow = true;
  scene.add(inst);
  // 海
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x3bb6c9, transparent: true, opacity: .62 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(W / 2, 0, H / 2); sea.receiveShadow = true;
  scene.add(sea);
  const deep = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x1d6f9a }));
  deep.rotation.x = -Math.PI / 2; deep.position.set(W / 2, -2.2, H / 2); scene.add(deep);
  scene.userData.sea = sea;
}

// ---------- 物(木・家・拾い物・家具) ----------
const objs = new Map();               // "x,z" → { type, x, z, mesh, block }
const K = (x, z) => x + ',' + z;
const world = new THREE.Group(); scene.add(world);
function put(type, x, z, m, block, extra = {}) {
  m.position.set(x + .5, TOP[lv(x, z)], z + .5); world.add(m);
  const o = Object.assign({ type, x, z, mesh: m, block }, extra); objs.set(K(x, z), o); return o;
}
const free = (x, z) => lv(x, z) >= 2 && !objs.has(K(x, z));

// 形
const TREE = (leaf, flower) => () => {
  const p = [[0, .9, 0, .3, 1.8, .3, '#7a5534'], [0, 2.1, 0, 1.5, .9, 1.5, leaf], [0, 2.7, 0, 1, .6, 1, leaf]];
  if (flower) for (const [x, y, z] of [[.5, 2.3, .3], [-.4, 2.5, -.5], [.2, 3, -.2], [-.6, 2, .5], [.6, 2.6, -.4]]) p.push([x, y, z, .3, .3, .3, flower]);
  return p;
};
const PALM = () => [[0, .6, 0, .25, 1.2, .25, '#9b7a52'], [.1, 1.6, 0, .25, 1, .25, '#9b7a52'], [.2, 2.3, 0, .25, .6, .25, '#9b7a52'],
  [.2, 2.65, 0, 2, .15, .5, '#3f9a45'], [.2, 2.65, 0, .5, .15, 2, '#3f9a45'], [.2, 2.8, 0, .6, .2, .6, '#4fae52']];
const ADAN = () => [[0, .5, 0, .2, 1, .2, '#8a6a44'], [0, 1.1, 0, 1.3, .35, 1.3, '#5f9d4a'], [0, 1.4, 0, .9, .35, .9, '#6db255'], [.3, .9, .3, .35, .35, .35, '#e3a33c']];
const FRUIT = { shikwasa: '#9ccc3c', banana: '#f4d34a', papaya: '#f19a3e' };
const ROCK = () => [[0, .3, 0, .9, .6, .8, '#9a9890'], [.15, .6, -.1, .5, .3, .5, '#b0aea6']];
const SHELL = { takara: '#f6e2c4', sango: '#f08a7e', hoshi: '#fff6c8', yakou: '#7fd1c4' };
const RED_ROOF = '#c4533c';
function HOUSE(wall, roof) {
  return () => {
    const p = [[0, .9, 0, 2.6, 1.8, 2.6, wall], [0, 1.95, 0, 3, .3, 3, roof], [0, 2.25, 0, 2.3, .3, 2.3, roof], [0, 2.5, 0, 1.4, .25, 1.4, roof],
      [0, .6, 1.31, .7, 1.2, .05, '#6b4a2c'], [.9, 1.1, 1.31, .5, .5, .05, '#bfe3f0'], [-.9, 1.1, 1.31, .5, .5, .05, '#bfe3f0'],
      [0, 2.85, 0, .4, .4, .4, '#e8e2d6']];  // 屋根のしっくい
    for (let i = -1.3; i <= 1.3; i += .65) p.push([i, .2, 1.9, .5, .4, .5, '#bdb7a8']); // 石垣
    return p;
  };
}
const SHOP = () => [...HOUSE('#f3ead8', RED_ROOF)(), [0, 1.65, 1.6, 2.6, .12, .7, '#4f8fc9'], [0, 1.55, 1.92, 2.6, .25, .05, '#ffffff'],
  [-.9, .5, 1.7, .7, 1, .5, '#b48654'], [.9, .5, 1.7, .7, 1, .5, '#b48654'], [-.9, 1.05, 1.7, .5, .1, .3, '#f4d34a'], [.9, 1.05, 1.7, .5, .1, .3, '#f19a3e']];
const HUT = (roof) => () => [[0, .6, 0, 1.8, 1.2, 1.8, '#d8c29a'], [0, 1.35, 0, 2.2, .3, 2.2, roof], [0, 1.6, 0, 1.4, .3, 1.4, roof], [0, .45, .91, .5, .9, .05, '#6b4a2c']];
const FURN = {
  shisa: () => [[0, .25, 0, .6, .5, .6, '#b8a58a'], [0, .65, .05, .5, .4, .55, '#c96b3c'], [0, .8, .3, .4, .25, .15, '#e0a060'], [-.15, .9, .32, .08, .08, .05, '#222'], [.15, .9, .32, .08, .08, .05, '#222'], [0, .95, -.15, .6, .2, .2, '#c96b3c']],
  hibi: () => [[0, .2, 0, .5, .4, .5, '#b5643c'], [0, .6, 0, .6, .45, .6, '#3f8f3f'], [.2, .75, .2, .22, .18, .22, '#e8344d'], [-.2, .8, -.1, .22, .18, .22, '#e8344d'], [.05, .9, -.2, .2, .15, .2, '#ff5b6e']],
  bench: () => [[0, .4, 0, 1.6, .12, .5, '#a2733f'], [-.65, .2, 0, .12, .4, .45, '#7a5534'], [.65, .2, 0, .12, .4, .45, '#7a5534'], [0, .7, -.22, 1.6, .4, .08, '#a2733f']],
  lamp: () => [[0, .5, 0, .12, 1, .12, '#4a3a2a'], [0, 1.15, 0, .35, .4, .35, '#ffcf6a'], [0, 1.4, 0, .45, .1, .45, RED_ROOF]],
  ishi: () => [[0, .35, 0, 1, .7, .9, '#bdb7a8'], [-.2, .72, 0, .5, .08, .9, '#a9a294']],
  hammock: () => [[-1, .7, 0, .2, 1.4, .2, '#7a5534'], [1, .7, 0, .2, 1.4, .2, '#7a5534'], [0, .55, 0, 1.7, .1, .6, '#e9c46a'], [0, .6, 0, 1.2, .1, .5, '#e76f51']],
  sanshin: () => [[0, .3, 0, .5, .6, .4, '#5a3c22'], [0, .85, 0, .3, .3, .1, '#1d1d1d'], [0, 1.35, 0, .07, .9, .07, '#1d1d1d'], [0, 1.85, 0, .1, .15, .1, '#1d1d1d']],
  kame: () => [[0, .35, 0, .7, .7, .7, '#8a5b3c'], [0, .75, 0, .5, .12, .5, '#6e4630'], [0, .8, 0, .4, .02, .4, '#5bb3d0']],
};
let lampMeshes = [];

// 家・店・住民の家を、島の真ん中寄りの平らな所に置く
const land = [];
for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (lv(x, z) >= 3) land.push([x, z]);
const cx = land.reduce((s, p) => s + p[0], 0) / land.length, cz = land.reduce((s, p) => s + p[1], 0) / land.length;
const flat3 = (x, z, r) => { for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (lv(x + dx, z + dz) !== 3 || objs.has(K(x + dx, z + dz))) return false; return true; };
function spot(nx, nz, r) {
  let best = null, bd = 1e9;
  for (const [x, z] of land) { const d = (x - nx) ** 2 + (z - nz) ** 2; if (d < bd && flat3(x, z, r + 1)) { bd = d; best = [x, z]; } }
  return best;
}
function building(type, x, z, r, m, extra) {
  const o = put(type, x, z, m, true, extra);
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx || dz) objs.set(K(x + dx, z + dz), { type: 'part', block: true, of: o });
  return o;
}
const homeP = spot(cx, cz, 1);
building('home', homeP[0], homeP[1], 1, mesh('home', HOUSE('#efe4cc', RED_ROOF)));
const shopP = spot(cx + 7, cz, 1);
building('shop', shopP[0], shopP[1], 1, mesh('shop', SHOP));
const RES = [
  { id: 'kuina', n: 'くいな', like: 'gurukun', roof: '#3b6fb0', at: [-9, -2] },
  { id: 'yama', n: 'やまにゃー', like: 'shikwasa', roof: '#7a4fa0', at: [14, 3] },
  { id: 'yadu', n: 'やどぅ', like: 'takara', roof: '#c97a2b', at: [-4, 6] },
];
for (const r of RES) {
  r.home = spot(cx + r.at[0], cz + r.at[1], 1) || spot(cx, cz, 1);
  building('hut', r.home[0], r.home[1], 1, mesh('hut_' + r.id, HUT(r.roof)), { res: r });
}
// 道しるべの小道(家→店)を砂色に… は v2 で。代わりに家の前に街灯
for (const p of [[homeP[0] + 2, homeP[1] + 2], [shopP[0] - 2, shopP[1] + 2]]) if (free(...p)) { const o = put('lampfix', p[0], p[1], mesh('lamp', FURN.lamp), true); lampMeshes.push(o.mesh); }

// 木・岩(場所は決まり。月で花が変わる)
const D0 = now(), MON = D0.getMonth() + 1;
const kanhiBloom = MON === 1 || MON === 2, deigoBloom = MON >= 3 && MON <= 5;
{
  const r = rng(42);
  const nearVillage = (x, z) => [homeP, shopP, ...RES.map((q) => q.home)].some((p) => Math.abs(p[0] - x) <= 3 && Math.abs(p[1] - z) <= 3);
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const L = lv(x, z); if (!free(x, z) || nearVillage(x, z)) continue;
    const v = r();
    if (L >= 3) {
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => lv(x + a, z + b) === 2);
      if (v < .045) { const ft = ['shikwasa', 'banana', 'papaya'][Math.floor(r() * 3)]; fruitTree(x, z, ft); }
      else if (v < .11) { const k = r(); const kind = k < .15 ? 'kanhi' : k < .3 ? 'deigo' : 'gaju';
        const fl = kind === 'kanhi' && kanhiBloom ? '#f06b9a' : kind === 'deigo' && deigoBloom ? '#e2312d' : null;
        put('tree', x, z, mesh('tree_' + kind + (fl ? 'f' : ''), TREE(kind === 'gaju' ? '#3e8c3a' : '#57a347', fl)), true).mesh.rotation.y = Math.floor(r() * 4) * Math.PI / 2; }
      else if (edge && v < .2) put('tree', x, z, mesh('adan', ADAN), true);
      else if (v < .125) put('rock', x, z, mesh('rock', ROCK), true);
    } else if (L === 2 && v < .05 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => lv(x + a, z + b) >= 3)) put('tree', x, z, mesh('palm', PALM), true).mesh.rotation.y = r() * 6;
  }
}
function fruitTree(x, z, ft) {
  const o = put('fruit', x, z, mesh('ftree_' + ft, TREE(ft === 'banana' ? '#5fb34a' : '#3f9442')), true, { ft });
  o.fruits = mesh('fruits_' + ft, [[.5, 2, .5, .25, .25, .25, FRUIT[ft]], [-.5, 1.9, .3, .25, .25, .25, FRUIT[ft]], [.3, 2.2, -.55, .25, .25, .25, FRUIT[ft]]], false);
  o.mesh.add(o.fruits);
}

// 置いた家具
function placeFurn(f) { const o = put('furn', f.x, f.z, mesh('f_' + f.id, FURN[f.id]), true, { f }); o.mesh.rotation.y = f.rot || 0; if (f.id === 'lamp') lampMeshes.push(o.mesh); }
S.placed = S.placed.filter((f) => FURN[f.id] && free(f.x, f.z)); S.placed.forEach(placeFurn);

// その日の拾い物(日付で決まる。拾った物は S.taken[日])
let today = 0;
function spawnDaily() {
  const d = now(); today = dayKey(d);
  if (S.day !== today) { S.day = today; S.taken = {}; S.shaken = {}; S.done = {}; S.talked = {}; save(); }
  for (const [k, o] of objs) if (o.daily) { world.remove(o.mesh); objs.delete(k); }
  const r = rng(today);
  const sand = [], grass = [];
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (free(x, z)) (lv(x, z) === 2 ? sand : grass).push([x, z]);
  const pick = (arr) => arr.splice(Math.floor(r() * arr.length), 1)[0];
  const items = [];
  for (let i = 0; i < 16; i++) { const v = r(); items.push([v < .02 ? 'yakou' : v < .15 ? 'hoshi' : v < .55 ? 'takara' : 'sango', pick(sand)]); }
  for (let i = 0; i < 4; i++) items.push(['ryuboku', pick(sand)]);
  for (let i = 0; i < 10; i++) items.push(['zassou', pick(grass)]);
  items.forEach(([id, p], i) => {
    if (!p || S.taken[i]) return;
    const m = id === 'ryuboku' ? mesh('wood', [[0, .1, 0, .9, .16, .2, '#b49a78'], [.3, .12, .12, .3, .12, .15, '#a88d6a']])
      : id === 'zassou' ? mesh('weed', [[0, .15, 0, .12, .3, .12, '#4c9a2a'], [.12, .12, .05, .1, .24, .1, '#5cb034'], [-.1, .1, -.06, .1, .2, .1, '#5cb034']])
        : mesh('sh_' + id, [[0, .06, 0, .28, .12, .2, SHELL[id]], [.05, .13, 0, .14, .06, .12, SHELL[id]]], false);
    m.rotation.y = r() * 6;
    put('pick', p[0], p[1], m, false, { id, idx: i, daily: true });
  });
  for (const o of objs.values()) if (o.type === 'fruit') o.fruits.visible = !S.shaken[K(o.x, o.z)] && (o.ft !== 'shikwasa' || [8, 9, 10, 11, 12, 1].includes(MON));
}
spawnDaily();


// ---------- 人と住民 ----------
function person() {
  const g = new THREE.Group();
  const body = mesh('me', [[0, .45, 0, .45, .5, .3, '#3d7fc4'], [-.12, .12, 0, .15, .25, .18, '#3b3b48'], [.12, .12, 0, .15, .25, .18, '#3b3b48'],
    [0, .95, 0, .5, .5, .45, '#f0c8a0'], [0, 1.0, .23, .32, .1, .02, '#222'], [0, 1.25, 0, .9, .08, .9, '#d9b46a'], [0, 1.37, 0, .45, .18, .45, '#d9b46a'],
    [-.3, .5, 0, .12, .4, .14, '#f0c8a0'], [.3, .5, 0, .12, .4, .14, '#f0c8a0']]);
  g.add(body); g.userData.body = body; return g;
}
const RES_SHAPE = {
  kuina: () => [[0, .5, 0, .5, .45, .7, '#4a3b32'], [0, .48, .05, .52, .12, .6, '#f3f3f3'], [0, .9, .3, .4, .4, .4, '#3a2f29'], [0, .9, .55, .12, .1, .25, '#d6332b'],
    [-.12, .98, .45, .08, .08, .05, '#fff'], [.12, .98, .45, .08, .08, .05, '#fff'], [-.12, .13, 0, .08, .26, .08, '#d6332b'], [.12, .13, 0, .08, .26, .08, '#d6332b'], [0, .6, -.4, .3, .2, .2, '#3a2f29']],
  yama: () => [[0, .4, 0, .55, .4, .8, '#9a7b55'], [0, .85, .35, .55, .45, .45, '#9a7b55'], [-.2, 1.13, .35, .14, .15, .1, '#7a5f40'], [.2, 1.13, .35, .14, .15, .1, '#7a5f40'],
    [-.12, .9, .58, .1, .1, .05, '#e9d44c'], [.12, .9, .58, .1, .1, .05, '#e9d44c'], [0, .78, .6, .12, .08, .05, '#3a2a20'], [0, .5, -.55, .14, .14, .4, '#7a5f40'],
    [-.15, .5, .1, .1, .1, .1, '#5a432c'], [.15, .45, -.15, .1, .1, .1, '#5a432c'], [-.2, .1, .25, .14, .2, .14, '#9a7b55'], [.2, .1, .25, .14, .2, .14, '#9a7b55'], [-.2, .1, -.25, .14, .2, .14, '#9a7b55'], [.2, .1, -.25, .14, .2, .14, '#9a7b55']],
  yadu: () => [[0, .5, -.1, .75, .7, .7, '#e8d6b6'], [0, .9, -.1, .5, .2, .5, '#d8b98e'], [0, .3, .3, .5, .3, .35, '#c9473f'], [-.3, .35, .55, .25, .25, .3, '#a83a5c'], [.25, .3, .5, .18, .18, .25, '#a83a5c'],
    [-.1, .6, .45, .05, .25, .05, '#c9473f'], [.1, .6, .45, .05, .25, .05, '#c9473f'], [-.1, .75, .45, .09, .09, .09, '#222'], [.1, .75, .45, .09, .09, .09, '#222']],
};
const me = person(); scene.add(me);
me.position.set(homeP[0] + .5, TOP[3], homeP[1] + 3.3);
let dir = 0;   // 向き(rad、0=+z)
for (const r of RES) {
  r.g = new THREE.Group(); r.g.add(r.body = mesh('res_' + r.id, RES_SHAPE[r.id])); scene.add(r.g);
  r.g.position.set(r.home[0] + .5, TOP[3], r.home[1] + 2.5); r.target = null; r.wait = 1 + Math.random() * 3;
}

// ---------- 当たり ----------
function walkable(x, z, who) {
  for (const [a, b] of [[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]]) {
    const tx = Math.floor(x + a), tz = Math.floor(z + b);
    if (lv(tx, tz) < 2) return false;
    const o = objs.get(K(tx, tz)); if (o && o.block) return false;
  }
  if (who !== me && Math.hypot(me.position.x - x, me.position.z - z) < .7) return false;
  for (const r of RES) if (r.g !== who && Math.hypot(r.g.position.x - x, r.g.position.z - z) < .7) return false;
  return true;
}

// ---------- 入力 ----------
const keys = {}; addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); action(); } if (e.code === 'KeyB') toggleBag(); if (e.code === 'KeyQ') rot(-1); if (e.code === 'KeyR') rot(1); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const stEl = $('stick'), knob = $('knob');
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (stick.id !== null || e.clientX > innerWidth * .6) return;
  Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
  stEl.style.display = 'block'; stEl.style.left = e.clientX - 55 + 'px'; stEl.style.top = e.clientY - 55 + 'px'; $('help').style.display = 'none';
});
addEventListener('pointermove', (e) => {
  if (e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const l = Math.hypot(dx, dy); if (l > 45) { dx *= 45 / l; dy *= 45 / l; }
  stick.x = dx / 45; stick.y = dy / 45; knob.style.left = 35 + dx + 'px'; knob.style.top = 35 + dy + 'px';
});
const endStick = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; stEl.style.display = 'none'; knob.style.left = knob.style.top = '35px'; };
addEventListener('pointerup', endStick); addEventListener('pointercancel', endStick);
let camYaw = 0, camYawT = 0;
const rot = (s) => { camYawT += s * Math.PI / 4; };
$('rotL').onclick = () => rot(-1); $('rotR').onclick = () => rot(1);
$('act').onclick = () => action();
$('bagBtn').onclick = () => toggleBag();

// ---------- 表示 ----------
let toastT = 0;
function toast(t) { const el = $('toast'); el.textContent = t; el.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => (el.style.opacity = 0), 2200); }
const money = () => { $('money').textContent = S.money.toLocaleString() + ' 円'; };
money();
const panels = ['bag', 'shop', 'talk'];
const closeAll = () => panels.forEach((p) => ($(p).style.display = 'none'));
const open = (p) => { closeAll(); $(p).style.display = 'block'; };
const isOpen = () => panels.some((p) => $(p).style.display === 'block');

// かばん。mode: 'use'(家具を置く) / 'gift'(住民にあげる)
let bagMode = 'use', giftTo = null;
function toggleBag() { if ($('bag').style.display === 'block') closeAll(); else { bagMode = 'use'; renderBag(); open('bag'); } }
function renderBag() {
  const ids = Object.keys(S.inv);
  $('bag').innerHTML = `<h2>${bagMode === 'gift' ? giftTo.n + 'に何をあげる?' : 'かばん'}<button class="x">とじる</button></h2>` +
    (ids.length ? '<div class="grid">' + ids.map((id) => `<button class="it" data-id="${id}"><span class="e">${ITEMS[id].e}</span>${ITEMS[id].n}<br>×${S.inv[id]}</button>`).join('') + '</div>'
      : '<p>まだ何も持っていない。浜で貝をさがしてみよう。</p>') +
    (bagMode === 'use' ? '<p style="font-size:12px;opacity:.7">家具をタップすると、向いている所に置ける</p>' : '');
  $('bag').querySelector('.x').onclick = closeAll;
  $('bag').querySelectorAll('.it').forEach((b) => (b.onclick = () => useItem(b.dataset.id)));
}
function front() { return [Math.floor(me.position.x + Math.sin(dir) * 1.1), Math.floor(me.position.z + Math.cos(dir) * 1.1)]; }
function useItem(id) {
  if (bagMode === 'gift') return gift(giftTo, id);
  if (!ITEMS[id].f) { toast(`${ITEMS[id].n}。まちやぐゎーで ${ITEMS[id].p} 円で売れる`); return; }
  const [x, z] = front();
  if (!free(x, z) || Math.hypot(x + .5 - me.position.x, z + .5 - me.position.z) < .6) { toast('ここには置けない。平らな空き地のほうを向いてね'); return; }
  const f = { id, x, z, rot: Math.round(dir / (Math.PI / 2)) * Math.PI / 2 };
  S.placed.push(f); add(id, -1); placeFurn(f); closeAll(); toast(`${ITEMS[id].n}を置いた`);
}

// 店
let shopTab = 'sell';
function renderShop() {
  const sell = Object.keys(S.inv).filter((id) => ITEMS[id].p);
  const body = shopTab === 'sell'
    ? (sell.length ? sell.map((id) => `<div class="row"><span>${ITEMS[id].e}</span><span class="n">${ITEMS[id].n} ×${S.inv[id]}<br><small>${ITEMS[id].p} 円</small></span><button data-s="${id}">1つ売る</button><button data-a="${id}">ぜんぶ</button></div>`).join('') : '<p>売る物がないよ。</p>')
    : Object.entries(ITEMS).filter(([, it]) => it.b).map(([id, it]) => `<div class="row"><span>${it.e}</span><span class="n">${it.n}<br><small>${it.b.toLocaleString()} 円${S.inv[id] ? ` ・持っている ${S.inv[id]}` : ''}</small></span><button data-b="${id}" ${S.money < it.b ? 'disabled' : ''}>買う</button></div>`).join('');
  $('shop').innerHTML = `<h2>まちやぐゎー<button class="x">とじる</button></h2><div class="tabs"><button data-t="sell" class="${shopTab === 'sell' ? 'on' : ''}">売る</button><button data-t="buy" class="${shopTab === 'buy' ? 'on' : ''}">買う</button></div>${body}`;
  const el = $('shop');
  el.querySelector('.x').onclick = closeAll;
  el.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { shopTab = b.dataset.t; renderShop(); }));
  el.querySelectorAll('[data-s],[data-a]').forEach((b) => (b.onclick = () => { const id = b.dataset.s || b.dataset.a, n = b.dataset.a ? S.inv[id] : 1; S.money += ITEMS[id].p * n; add(id, -n); money(); toast(`${ITEMS[id].p * n} 円になった`); renderShop(); }));
  el.querySelectorAll('[data-b]').forEach((b) => (b.onclick = () => { const id = b.dataset.b; if (S.money < ITEMS[id].b) return; S.money -= ITEMS[id].b; add(id); money(); toast(`${ITEMS[id].n}を買った。かばんから置けるよ`); renderShop(); }));
}

// 住民との話
function hearts(r) { const v = S.fr[r.id] || 0; return '♥'.repeat(Math.min(10, Math.floor(v / 10))) + '♡'.repeat(Math.max(0, 10 - Math.floor(v / 10))); }
function request(r) { const pool = ['takara', 'sango', 'ryuboku', 'zassou', 'shikwasa', 'banana', 'papaya', ...FISH.filter(inSeason)]; return pool[Math.floor(rng(today * 7 + RES.indexOf(r) * 977)() * pool.length)]; }
const inSeason = (id) => !ITEMS[id].m || ITEMS[id].m.includes(MON);
function line(r) {
  const d = now(), h = d.getHours(), sea = seasonOf(d.getMonth() + 1), f = S.fr[r.id] || 0, rr = rng(today + h + r.id.length)();
  const greet = h < 5 ? 'こんな夜ふけに、どうしたの?' : h < 11 ? 'はいさい! いい朝だね。' : h < 17 ? 'はいさい! てぃーだが まぶしいね。' : h < 20 ? '夕焼けがきれいだね〜。' : 'こんばんは。星がよく見えるね。';
  const bySeason = { 冬: ['ミーニシ(北風)が吹くと、冬が来たなって思うよ。', '冬でも島は あったかいさ〜。'], 春: ['デイゴの花が咲くころは、なんだかうれしいね。', 'うりずんの風、気持ちいいね。'],
    夏: ['カーチーベー(夏至南風)が吹いたら夏本番!', '海がいちばん青い季節だね。'], 秋: ['新北風(ミーニシ)が待ち遠しいなあ。', 'シークヮーサーが色づいてきたよ。'] }[sea];
  const own = { kuina: ['走るのは得意だけど、飛ぶのはちょっとね。', `${ITEMS[r.like].n}が大好物なんだ。`],
    yama: ['夜のほうが目がさえるんだよね。', 'ぼくの毛のもよう、かっこいいでしょ?'], yadu: ['この貝がら、そろそろ小さいかも…。', 'なんくるないさ〜。'] }[r.id];
  const close = f >= 50 ? ['きみがいると、島がもっと好きになるよ。', 'ゆいまーるって、こういうことだね。'] : [];
  const all = [...bySeason, ...own, ...close];
  return greet + ' ' + all[Math.floor(rr * all.length)];
}
function talk(r) {
  r.face = true;
  const req = request(r), done = S.done[r.id], has = S.inv[req] > 0;
  const say = S.talked[r.id] && !done ? `${ITEMS[req].e} ${ITEMS[req].n}、見つかったら持ってきてくれる?` : line(r) + (done ? '' : `<br>そうだ、きょうは ${ITEMS[req].e}<b>${ITEMS[req].n}</b> がほしいな。`);
  if (!S.talked[r.id]) { S.talked[r.id] = 1; S.fr[r.id] = (S.fr[r.id] || 0) + 1; save(); }
  $('talk').innerHTML = `<div><span class="who">${r.n}</span><span class="hearts">${hearts(r)}</span></div><div class="txt">${say}</div>
    <div class="btns">${!done && has ? `<button data-g="req">${ITEMS[req].n}をわたす</button>` : ''}<button data-g="gift">プレゼント</button><button data-g="bye">またね</button></div>`;
  open('talk');
  $('talk').querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => {
    if (b.dataset.g === 'bye') { closeAll(); r.face = false; }
    else if (b.dataset.g === 'gift') { bagMode = 'gift'; giftTo = r; renderBag(); open('bag'); }
    else { add(req, -1); S.done[r.id] = 1; S.fr[r.id] = (S.fr[r.id] || 0) + 10; const pay = ITEMS[req].p * 2 + 200; S.money += pay; save(); money();
      $('talk').querySelector('.txt').innerHTML = `わあ、にふぇーでーびる!(ありがとう) お礼に ${pay} 円どうぞ。`; b.remove(); }
  }));
}
function gift(r, id) {
  add(id, -1);
  const like = id === r.like, pt = like ? 8 : ITEMS[id].f ? 6 : 3;
  S.fr[r.id] = (S.fr[r.id] || 0) + pt; save();
  open('talk');
  $('talk').innerHTML = `<div><span class="who">${r.n}</span><span class="hearts">${hearts(r)}</span></div><div class="txt">${like ? `${ITEMS[id].n}! いちばん好きなやつだ! ほんとうに にふぇーでーびる!` : `${ITEMS[id].n}、もらっていいの? ありがとう!`}</div><div class="btns"><button>またね</button></div>`;
  $('talk').querySelector('button').onclick = () => { closeAll(); r.face = false; };
}

// ---------- 行動 ----------
let fishing = null;     // { t, bite, bob }
function target() {
  let best = null, bd = 1.6;
  for (const r of RES) { const d = Math.hypot(r.g.position.x - me.position.x, r.g.position.z - me.position.z); if (d < bd) { bd = d; best = { kind: 'res', r }; } }
  if (best) return best;
  const [fx, fz] = front(), px = Math.floor(me.position.x), pz = Math.floor(me.position.z);
  for (const [x, z] of [[px, pz], [fx, fz]]) {
    const o = objs.get(K(x, z)); if (!o) continue;
    const b = o.type === 'part' ? o.of : o;
    if (b.type === 'pick') return { kind: 'pick', o: b };
    if (b.type === 'fruit') return { kind: 'shake', o: b };
    if (b.type === 'shop') return { kind: 'shop' };
    if (b.type === 'home') return { kind: 'home' };
    if (b.type === 'hut') return { kind: 'hut', r: b.res };
    if (b.type === 'furn') return { kind: 'furn', o: b };
  }
  if (lv(fx, fz) <= 1) return { kind: 'fish' };
  return null;
}
const LABEL = { res: '話す', pick: '拾う', shake: 'ゆする', shop: 'お店', home: '休む', hut: '見る', furn: 'しまう', fish: '釣る' };
function action() {
  if (isOpen()) return;
  if (fishing) {
    if (fishing.t >= fishing.bite && fishing.t < fishing.bite + .9) {
      const pool = FISH.filter(inSeason), r = Math.random(), id = r < .1 ? (pool.includes('seika') ? 'seika' : 'tamaan') : pool[Math.floor(Math.random() * pool.length)];
      add(id); toast(`${ITEMS[id].e} ${ITEMS[id].n}が釣れた!`);
    } else toast(fishing.t < fishing.bite ? 'あわてすぎて にげられた…' : 'にげられた…');
    endFish(); return;
  }
  const t = target(); if (!t) return;
  if (t.kind === 'res') talk(t.r);
  else if (t.kind === 'pick') { const o = t.o; add(o.id); S.taken[o.idx] = 1; save(); world.remove(o.mesh); objs.delete(K(o.x, o.z)); toast(`${ITEMS[o.id].e} ${ITEMS[o.id].n}を拾った`); }
  else if (t.kind === 'shake') {
    const o = t.o; o.shake = .5;
    if (o.fruits.visible) { o.fruits.visible = false; S.shaken[K(o.x, o.z)] = 1; add(o.ft, 3); toast(`${ITEMS[o.ft].e} ${ITEMS[o.ft].n}が3つ落ちてきた`); }
    else toast('何も落ちてこない。また明日ためそう');
  }
  else if (t.kind === 'shop') { shopTab = 'sell'; renderShop(); open('shop'); }
  else if (t.kind === 'home') { const h = now().getHours(); toast(h >= 20 || h < 5 ? 'ゆっくり休んだ。おやすみなさい…' : 'わが家。赤瓦の屋根が自慢だ'); }
  else if (t.kind === 'hut') { const r = t.r; toast(r.n + 'の家。' + (Math.hypot(r.g.position.x - me.position.x, r.g.position.z - me.position.z) < 6 ? '本人は近くにいるみたい' : 'どこかへ散歩中みたい')); }
  else if (t.kind === 'furn') { const o = t.o; S.placed = S.placed.filter((f) => f !== o.f); add(o.f.id); world.remove(o.mesh); objs.delete(K(o.x, o.z)); lampMeshes = lampMeshes.filter((m) => m !== o.mesh); toast(`${ITEMS[o.f.id].n}をかばんにしまった`); }
  else if (t.kind === 'fish') {
    const [x, z] = front();
    const bob = mesh('bob', [[0, 0, 0, .18, .18, .18, '#e8344d'], [0, .12, 0, .1, .08, .1, '#ffffff']], false);
    bob.position.set(x + .5 + Math.sin(dir) * .8, 0.05, z + .5 + Math.cos(dir) * .8); scene.add(bob);
    fishing = { t: 0, bite: 1.5 + Math.random() * 4, bob }; toast('ウキを投げた… ピクッとしたら押す!');
  }
}
function endFish() { if (fishing) { scene.remove(fishing.bob); fishing = null; } }

// ---------- 空・時刻 ----------
const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(
  Array.from({ length: 900 }, (_, i) => { const r = rng(i * 3 + 1); const a = r() * 6.28, b = r() * 1.3 + .15; return i % 3 === 0 ? Math.cos(a) * Math.cos(b) * 150 : i % 3 === 1 ? Math.sin(b) * 150 : Math.sin(a) * Math.cos(b) * 150; }), 3)),
  new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: false, transparent: true, fog: false }));
scene.add(stars);
const lampLight = new THREE.PointLight(0xffc070, 0, 14, 1.5); scene.add(lampLight);
const cNight = new THREE.Color('#0c1633'), cDusk = new THREE.Color('#f0a070'), cDay = new THREE.Color('#8ccdf0'), sky = new THREE.Color();
const WD = '日月火水木金土';
let lastSec = -1;
function updateTime() {
  const d = now(), h = d.getHours() + d.getMinutes() / 60;
  if (d.getSeconds() !== lastSec) {
    lastSec = d.getSeconds();
    $('clock').textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    $('date').textContent = `${d.getMonth() + 1}月${d.getDate()}日(${WD[d.getDay()]}) ${seasonOf(d.getMonth() + 1)}`;
    if (dayKey(d) !== today) spawnDaily();
  }
  const el = Math.sin((h - 6) / 12 * Math.PI);                    // 太陽の高さ(-1〜1)
  const day = THREE.MathUtils.clamp(el * 2.5 + .3, 0, 1), dusk = THREE.MathUtils.clamp(1 - Math.abs(el) * 4, 0, 1);
  sky.copy(cNight).lerp(cDay, day).lerp(cDusk, dusk * .6);
  scene.background = sky; scene.fog.color.copy(sky);
  const az = (h - 6) / 12 * Math.PI;
  sun.position.set(me.position.x + Math.cos(az) * 30, Math.max(5, el * 40 + 8), me.position.z - 12);
  sun.target.position.copy(me.position);
  sun.intensity = .25 + 1.7 * day; sun.color.set(dusk > .4 ? 0xffb27a : 0xfff2dd);
  hemi.intensity = .35 + .6 * day; hemi.color.set(day < .3 ? 0x8899cc : 0xffffff);
  stars.material.opacity = 1 - day; stars.position.copy(me.position);
  const night = day < .35;
  lampLight.intensity = night ? 6 : 0;
  if (night) { let b = null, bd = 1e9; for (const m of lampMeshes) { const q = m.position.distanceToSquared(me.position); if (q < bd) { bd = q; b = m; } } if (b) lampLight.position.set(b.position.x, b.position.y + 1.5, b.position.z); }
  return night;
}

// ---------- ループ ----------
const clock = new THREE.Clock();
const camOff = new THREE.Vector3();
function step(o, dx, dz) {
  const p = o.position;
  if (walkable(p.x + dx, p.z, o)) p.x += dx;
  if (walkable(p.x, p.z + dz, o)) p.z += dz;
}
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  updateTime();
  // 自分
  let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x;
  let iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + stick.y;
  const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
  const moving = il > .15 && !isOpen();
  if (moving) {
    if (fishing) endFish();
    const c = Math.cos(camYaw), s = Math.sin(camYaw);
    const wx = ix * c + iz * s, wz = -ix * s + iz * c, sp = 4.2 * dt;
    step(me, wx * sp, wz * sp);
    const want = Math.atan2(wx, wz); let dd = want - dir; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); dir += dd * Math.min(1, dt * 12);
  }
  me.rotation.y = dir;
  me.position.y += (topAt(me.position.x, me.position.z) - me.position.y) * Math.min(1, dt * 12);
  me.userData.body.position.y = moving ? Math.abs(Math.sin(t * 12)) * .08 : 0;
  // 住民
  for (const r of RES) {
    const p = r.g.position;
    if (r.face) { r.g.rotation.y = Math.atan2(me.position.x - p.x, me.position.z - p.z); r.body.position.y = 0; }
    else if (r.target) {
      const dx = r.target[0] - p.x, dz = r.target[1] - p.z, l = Math.hypot(dx, dz);
      if (l < .2 || r.stuck > 1.5) { r.target = null; r.wait = 2 + Math.random() * 5; r.body.position.y = 0; }
      else { const ox = p.x, oz = p.z; step(r.g, dx / l * 1.6 * dt, dz / l * 1.6 * dt); r.stuck = (Math.hypot(p.x - ox, p.z - oz) < .001) ? (r.stuck || 0) + dt : 0;
        r.g.rotation.y = Math.atan2(dx, dz); r.body.position.y = Math.abs(Math.sin(t * 10)) * .06; }
    } else if ((r.wait -= dt) < 0) {
      const a = Math.random() * 6.28, d = 1 + Math.random() * 5;
      const tx = r.home[0] + .5 + Math.cos(a) * d, tz = r.home[1] + 2.5 + Math.sin(a) * d;
      if (lv(Math.floor(tx), Math.floor(tz)) >= 2) r.target = [tx, tz]; else r.wait = 1;
    }
    p.y += (topAt(p.x, p.z) - p.y) * Math.min(1, dt * 10);
  }
  // 木のゆれ
  for (const o of objs.values()) if (o.shake > 0) { o.shake -= dt; o.mesh.rotation.z = Math.sin(o.shake * 40) * .06 * o.shake * 2; }
  // 釣り
  if (fishing) {
    fishing.t += dt; const b = fishing.bob, bite = fishing.t >= fishing.bite && fishing.t < fishing.bite + .9;
    b.position.y = bite ? -.12 + Math.sin(t * 30) * .05 : .04 + Math.sin(t * 3) * .03;
    if (fishing.t > fishing.bite + .9) { toast('にげられた…'); endFish(); }
    else if (bite && !fishing.shown) { fishing.shown = 1; toast('ピクッ!'); }
  }
  scene.userData.sea.position.y = Math.sin(t * .8) * .04;
  // 行動ボタン
  const tg = fishing ? { kind: 'reel' } : target();
  const lb = fishing ? '引く!' : tg ? LABEL[tg.kind] : '…';
  const act = $('act'); if (act.textContent !== lb) act.textContent = lb; act.disabled = !tg;
  // カメラ
  camYaw += (camYawT - camYaw) * Math.min(1, dt * 8);
  camOff.set(Math.sin(camYaw) * 13, 15, Math.cos(camYaw) * 13);
  camera.position.copy(me.position).add(camOff);
  camera.lookAt(me.position.x, me.position.y + .6, me.position.z);
  renderer.render(scene, camera);
});
if (Q.has('debug')) window.__shima = { S, me, objs, RES, action, target, useItem, setDir: (a) => { dir = a; }, isOpen };
