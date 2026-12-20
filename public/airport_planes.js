// ボクセル那覇空港の飛行機(ここだけローポリ)。
//
// 細かいボクセルでは翼の薄さや胴体の丸みが出にくいので、飛行機は八角形の胴体と板の翼で作る。
// 動きは 1 機ずつ「ゲート → 押し出し → 誘導路 → 36R(東)から離陸 → 左回りで海の上を一周 →
// 36L(西)に着陸 → 誘導路 → ゲート」の道すじ(track)を前もって作り、時刻で位置を引く。
// 道すじの誘導路部分は data/naha_airport.json の routes(OSM の誘導路を最短路でたどったもの)。
// 色は特定の航空会社ではなく、尾翼の色だけ変えた架空の塗り分け。
import * as THREE from './lib/three.module.js';
import { LAND_Y } from './airport_voxel.js';

const TYPES = {
  narrow: { L: 38, R: 2.0, span: 34, H: 3.4 },   // 737・A320 くらい
  wide: { L: 62, R: 3.0, span: 60, H: 4.8 },     // 777・787 くらい
};
const LIVERIES = [
  { tail: 0x1a4fa0, band: 0x3f8fd8 },
  { tail: 0xd22630, band: 0xd22630 },
  { tail: 0x1f2f6a, band: 0xf08a24 },
  { tail: 0xc2407c, band: 0xc2407c },
  { tail: 0x26a3a8, band: 0xf0c536 },
  { tail: 0xf08a24, band: 0x1f2f6a },
];

// ------------------------------------------------ 形
function planeGeometry(T, liv) {
  const pos = [], col = [];
  const c = new THREE.Color();
  const tri = (a, b, d, hex) => { pos.push(...a, ...b, ...d); c.setHex(hex); for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b); };
  const quad = (a, b, d, e, hex) => { tri(a, b, d, hex); tri(a, d, e, hex); };
  const { L, R, span, H } = T;
  // 胴体: 後ろ(-z)から機首(+z)へ、八角形の輪を並べる [z の割合, 半径の割合, 中心の高さ(R 倍)]
  const ST = [[-0.5, 0.12, 0.62], [-0.43, 0.42, 0.38], [-0.31, 0.88, 0.1], [-0.2, 1, 0], [0.34, 1, 0], [0.43, 0.84, -0.04], [0.48, 0.45, -0.14]];
  const N = 8;
  const ring = ([f, r, y]) => Array.from({ length: N }, (_, j) => {
    const a = (j + 0.5) / N * Math.PI * 2;
    return [Math.cos(a) * r * R, H + y * R + Math.sin(a) * r * R * 1.05, f * L];
  });
  const rings = ST.map(ring);
  for (let s = 0; s < rings.length - 1; s++) for (let j = 0; j < N; j++) {
    const a = rings[s][j], b = rings[s][(j + 1) % N], d = rings[s + 1][(j + 1) % N], e = rings[s + 1][j];
    const mid = ((j + 1) / N) * 360;   // この面の向き(0 = 右横、90 = 上)
    let hex = 0xf6f7f8;
    if (mid > 200 && mid < 340) hex = mid > 250 && mid < 290 ? 0xc9ced4 : liv.band;
    if (s === 5 && mid > 20 && mid < 160) hex = 0x22303e;          // 操縦席の窓
    quad(a, b, d, e, hex);
  }
  const nose = [0, H - 0.18 * R, 0.5 * L], tail = rings[0];
  for (let j = 0; j < N; j++) tri(rings[rings.length - 1][j], rings[rings.length - 1][(j + 1) % N], nose, j >= 4 && j < 8 ? 0xe9ecef : 0xf6f7f8);
  const tc = [0, H + 0.62 * R, -0.5 * L];
  for (let j = 0; j < N; j++) tri(tail[(j + 1) % N], tail[j], tc, liv.tail);

  // 板(翼・尾翼): 付け根の前後・先の前後と厚み
  function slab(r0, r1, t1, t0, th, hex) {
    const up = (p, k) => [p[0], p[1] + th * k, p[2]];
    const A = [r0, r1, t1, t0];
    quad(up(A[0], 0.5), up(A[1], 0.5), up(A[2], 0.2), up(A[3], 0.2), hex);
    quad(up(A[0], -0.5), up(A[3], -0.2), up(A[2], -0.2), up(A[1], -0.5), hex);
    for (let i = 0; i < 4; i++) {
      const p = A[i], q = A[(i + 1) % 4], kp = i < 2 ? 0.5 : 0.2, kq = (i + 1) % 4 < 2 ? 0.5 : 0.2;
      quad(up(p, kp), up(p, -kp), up(q, -kq), up(q, kq), hex);
    }
  }
  const wy = H - 0.55 * R, wz = 0.06 * L, cr = 0.22 * L, ct = 0.07 * L, sw = span * 0.28;
  for (const s of [1, -1]) {
    // 主翼(後退角・上反角つき)
    slab([s * R * 0.8, wy, wz], [s * R * 0.8, wy, wz - cr], [s * span / 2, wy + span * 0.05, wz - sw - ct], [s * span / 2, wy + span * 0.05, wz - sw], 0.5, 0xe3e6ea);
    // 翼端の小さな立ち上がり
    slab([s * span / 2, wy + span * 0.05, wz - sw], [s * span / 2, wy + span * 0.05, wz - sw - ct], [s * span / 2, wy + span * 0.05 + 2.2, wz - sw - ct - 0.6], [s * span / 2, wy + span * 0.05 + 2.2, wz - sw - 1.2], 0.2, liv.tail);
    // 水平尾翼
    const hz = -0.38 * L, hs = span * 0.19;
    slab([s * 0.4 * R, H + 0.35 * R, hz], [s * 0.4 * R, H + 0.45 * R, hz - 0.11 * L], [s * hs, H + 0.5 * R + hs * 0.06, hz - 0.16 * L], [s * hs, H + 0.5 * R + hs * 0.06, hz - 0.1 * L], 0.3, 0xe9ecef);
    // エンジン(八角柱)
    const ex = s * span * 0.17, ey = wy - R * 0.55 - (T === TYPES.wide ? 0.6 : 0), ez = wz + 0.035 * L - span * 0.17 / (span / 2) * sw * 0.9;
    const er = T === TYPES.wide ? 1.7 : 1.0, el = T === TYPES.wide ? 6.5 : 4.2;
    const er0 = [], er1 = [];
    for (let j = 0; j < N; j++) {
      const a = (j + 0.5) / N * Math.PI * 2;
      er0.push([ex + Math.cos(a) * er, ey + Math.sin(a) * er, ez + el * 0.55]);
      er1.push([ex + Math.cos(a) * er * 0.75, ey + Math.sin(a) * er * 0.75, ez - el * 0.45]);
    }
    for (let j = 0; j < N; j++) {
      quad(er0[j], er1[j], er1[(j + 1) % N], er0[(j + 1) % N], j === 1 || j === 2 ? liv.band : 0xd9dde2);
      tri(er0[(j + 1) % N], [ex, ey, ez + el * 0.55], er0[j], 0x2b2f35);
      tri(er1[j], [ex, ey, ez - el * 0.45], er1[(j + 1) % N], 0x55595f);
    }
    // 翼とエンジンをつなぐ柱
    slab([ex, wy - 0.2, ez + el * 0.2], [ex, wy - 0.2, ez - el * 0.3], [ex, ey + er * 0.8, ez - el * 0.3], [ex, ey + er * 0.8, ez + el * 0.2], 0.5, 0xd9dde2);
  }
  // 垂直尾翼(会社の色)
  const fz = -0.3 * L, fh = 0.2 * L * (T === TYPES.wide ? 0.85 : 1);
  slab([0, H + 0.75 * R, fz].map((v, i) => (i === 0 ? 0 : v)), [0, H + 0.6 * R, -0.5 * L], [0, H + 0.6 * R + fh, -0.52 * L], [0, H + 0.6 * R + fh, -0.43 * L], 0, liv.tail);
  quad([0.25, H + 0.75 * R, fz], [0.25, H + 0.6 * R, -0.5 * L], [0.25, H + 0.6 * R + fh, -0.52 * L], [0.25, H + 0.6 * R + fh, -0.43 * L], liv.tail);
  quad([-0.25, H + 0.75 * R, fz], [-0.25, H + 0.6 * R + fh, -0.43 * L], [-0.25, H + 0.6 * R + fh, -0.52 * L], [-0.25, H + 0.6 * R, -0.5 * L], liv.tail);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
function gearGeometry(T) {
  const parts = [];
  const leg = (x, z, h) => { const b = new THREE.BoxGeometry(0.5, h, 0.5); b.translate(x, h / 2, z); parts.push(b); };
  const wheel = (x, z, n) => { const b = new THREE.BoxGeometry(0.5 * n + 0.3, 1.1, 1.1); b.translate(x, 0.55, z); parts.push(b); };
  const h = T.H - T.R * 0.8;
  leg(0, T.L * 0.36, h); wheel(0, T.L * 0.36, 2);
  for (const s of [1, -1]) { leg(s * T.R * 1.3, 0, h); wheel(s * T.R * 1.3, 0, T === TYPES.wide ? 3 : 2); }
  const g = mergeBoxes(parts);
  return g;
}
function mergeBoxes(list) {
  const pos = [], nor = [];
  for (const b of list) {
    const nb = b.toNonIndexed();
    pos.push(...nb.attributes.position.array); nor.push(...nb.attributes.normal.array);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
const gearMat = new THREE.MeshLambertMaterial({ color: 0x3a3d42 });

export function makePlane(kind = 'narrow', livery = 0) {
  const T = TYPES[kind];
  const obj = new THREE.Group();
  const body = new THREE.Mesh(planeGeometry(T, LIVERIES[livery % LIVERIES.length]), bodyMat);
  body.castShadow = true;
  const gear = new THREE.Mesh(gearGeometry(T), gearMat);
  gear.castShadow = true;
  obj.add(body, gear);
  obj.userData = { T, gear };
  return obj;
}

// ------------------------------------------------ 道すじ
const V_TAXI = 15, V_PUSH = 3;
function unit(a, b) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; }

/**
 * 1 機ぶんの一周の道すじを作る。返すのは同じ長さの配列(位置・速さ・向きの反転・場面)と時刻。
 * route: data.routes の 1 つ(gate / push / dep / arr)、T: 機体の大きさ
 */
export function buildTrack(D, route, T) {
  const P = [];   // { x, y, z, v, rev, ph, wait }
  const east = D.rwy.find((r) => r.ref === '18L/36R'), west = D.rwy.find((r) => r.ref === '18R/36L');
  const add = (x, z, y, v, ph, rev = false, wait = 0) => {
    const q = P[P.length - 1];
    if (q && !wait && !q.wait && Math.hypot(q.x - x, q.z - z) < 0.3 && Math.abs(q.y - y) < 0.3) return;
    P.push({ x, y, z, v, ph, rev, wait });
  };
  // 線を step m おきに区切って足す
  function line(pts, ph, opt = {}) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (opt.step ?? 6)));
      for (let s = i === 1 ? 0 : 1; s <= n; s++) {
        const t = s / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        add(x, z, opt.y ? opt.y(x, z) : LAND_Y, opt.v ?? V_TAXI, ph, opt.rev);
      }
    }
  }
  // 左回り(+)/右回り(-)の円弧: 始点・向き(単位ベクトル)・角度・半径 → 点の列
  function arc(p, h, ang, R, step = 30) {
    const s = Math.sign(ang), left = [h[1], -h[0]];
    const c = [p[0] + left[0] * R * s, p[1] + left[1] * R * s];
    const a0 = Math.atan2(p[1] - c[1], p[0] - c[0]);
    const n = Math.max(2, Math.ceil(Math.abs(ang) * R / step));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 - s * ang * 0 - (Math.abs(ang) * i / n) * s;
      out.push([c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R]);
    }
    return out;
  }

  const g = route.gate, half = T.L / 2;
  const atGate = [g[0] - half + 5, g[1]];
  const hold = route.dep[0], Rp = 32;
  // ゲートに止まっている
  add(atGate[0], atGate[1], LAND_Y, 0, 'gate', false, 50);
  // 押し出し: まっすぐ下がり、尾を北へ振って機首を南へ
  const A = [hold[0] + Rp, g[1]];
  line([atGate, A], 'push', { v: V_PUSH, rev: true, step: 3 });
  const pb = [];
  for (let i = 1; i <= 8; i++) { const a = Math.PI / 2 + (Math.PI / 2) * i / 8; pb.push([A[0] + Math.cos(a) * Rp, g[1] - Rp + Math.sin(a) * Rp]); }
  line([A, ...pb], 'push', { v: V_PUSH, rev: true, step: 3 });
  add(P[P.length - 1].x, P[P.length - 1].z, LAND_Y, 0, 'push', false, 8);
  // 誘導路を 36R の南端へ
  const E = pb[pb.length - 1];
  const dep = route.dep.slice(route.dep.findIndex((p) => p[1] > E[1] + 8) >= 0 ? route.dep.findIndex((p) => p[1] > E[1] + 8) : 0);
  line([E, ...dep], 'taxi');
  // 滑走路に入って止まる
  const ue = unit(east.s, east.n);          // 南 → 北
  const T0 = [east.s[0] + ue[0] * 40, east.s[1] + ue[1] * 40];
  line([dep[dep.length - 1], T0], 'lineup', { v: 6 });
  add(T0[0], T0[1], LAND_Y, 0, 'lineup', false, 12);
  // 離陸滑走 → 浮く → 上昇
  const roll = 1350, climbD = 2600;
  const LO = [T0[0] + ue[0] * roll, T0[1] + ue[1] * roll];
  const steps = 40;
  for (let i = 1; i <= steps; i++) {
    const d = roll * i / steps;
    add(T0[0] + ue[0] * d, T0[1] + ue[1] * d, LAND_Y, Math.sqrt(2 * 2.1 * d), 'takeoff');
  }
  const C1 = [LO[0] + ue[0] * climbD, LO[1] + ue[1] * climbD];
  line([LO, C1], 'climb', { step: 40, v: 85, y: (x, z) => LAND_Y + 300 * smooth(Math.hypot(x - LO[0], z - LO[1]) / climbD, 0.35) });
  // 左へ 180° 回って海の上を南へ
  const R1 = 1800;
  const a1 = arc(C1, ue, Math.PI, R1);
  const dwX = a1[a1.length - 1][0];
  arcAlt(a1, 300, 450, 95, 'circuit');
  // 36L の最終進入の入口(接地点から 7km 手前、高さは 3° の坂)
  const uw = unit(west.s, west.n);
  const TD = [west.s[0] + uw[0] * 380, west.s[1] + uw[1] * 380];
  const FD = 7000, FS = [TD[0] - uw[0] * FD, TD[1] - uw[1] * FD];
  const R2 = (FS[0] - dwX) / 2;
  line([a1[a1.length - 1], [dwX, FS[1]]], 'circuit', { step: 60, v: 95, y: lerpY([a1[a1.length - 1], [dwX, FS[1]]], 450, 420) });
  const a2 = arc([dwX, FS[1]], [0, 1], Math.PI, R2);
  arcAlt(a2, 420, LAND_Y + FD * Math.tan(3 * Math.PI / 180), 85, 'approach');
  // 最終進入(3° で降り、接地前に少し起こす)
  line([a2[a2.length - 1], TD], 'final', { step: 40, v: 72, y: (x, z) => {
    const d = Math.hypot(x - TD[0], z - TD[1]);
    return LAND_Y + (d > 250 ? d * Math.tan(3 * Math.PI / 180) : 250 * Math.tan(3 * Math.PI / 180) * (d / 250) ** 1.6);
  } });
  // 着陸滑走 → 出口へ
  const ex = route.arr[0];
  const proj = (ex[0] - TD[0]) * uw[0] + (ex[1] - TD[1]) * uw[1];
  const slowD = (70 * 70 - 14 * 14) / (2 * 2.4);
  for (let i = 1; i <= 30; i++) {
    const d = slowD * i / 30;
    add(TD[0] + uw[0] * d, TD[1] + uw[1] * d, LAND_Y, Math.sqrt(Math.max(14 * 14, 70 * 70 - 2 * 2.4 * d)), 'landing');
  }
  const RE = [TD[0] + uw[0] * (proj - 40), TD[1] + uw[1] * (proj - 40)];
  line([[TD[0] + uw[0] * slowD, TD[1] + uw[1] * slowD], RE], 'landing', { v: 14, step: 10 });
  // 誘導路でゲートへ戻る
  line([RE, ...route.arr, [route.arr[route.arr.length - 1][0], g[1]], [hold[0] + Rp * 0.6, g[1]], atGate], 'taxi-in');
  add(atGate[0], atGate[1], LAND_Y, 0, 'gate', false, 0);

  function arcAlt(pts, y0, y1, v, ph) {
    const n = pts.length - 1;
    pts.forEach(([x, z], i) => { if (i) add(x, z, y0 + (y1 - y0) * i / n, v, ph); });
  }
  return finishTrack(P);
}
function smooth(t, k) { t = Math.min(1, Math.max(0, t)); return k * t + (1 - k) * t * t * (3 - 2 * t); }
function lerpY([a, b], y0, y1) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return (x, z) => y0 + (y1 - y0) * Math.min(1, Math.hypot(x - a[0], z - a[1]) / L);
}

/** 速さを加速度の上限でならし、各点の時刻・向き・傾きを決める */
function finishTrack(P) {
  const n = P.length;
  // 地上では止まる点(v=0)から、加減速 1.2 m/s² を超えないように
  for (let pass = 0; pass < 2; pass++) {
    const order = pass ? [...Array(n).keys()].reverse() : [...Array(n).keys()];
    for (let j = 1; j < n; j++) {
      const i = order[j], h = order[j - 1];
      if (P[i].ph === 'takeoff' || P[i].ph === 'landing' || P[i].y > LAND_Y + 1) continue;
      const ds = Math.hypot(P[i].x - P[h].x, P[i].z - P[h].z);
      P[i].v = Math.min(P[i].v, Math.sqrt(P[h].v ** 2 + 2 * 1.2 * ds));
    }
  }
  const t = new Float64Array(n), yaw = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    const ds = Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z, P[i].y - P[i - 1].y);
    t[i] = t[i - 1] + P[i - 1].wait + ds / Math.max(0.8, (P[i].v + P[i - 1].v) / 2);
  }
  // 向き: 次の点への方向(押し出し中は逆向き)。止まっている点は前の向きを引き継ぐ
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[Math.min(n - 1, i + 1)], c = P[Math.max(0, i - 1)];
    let dx = b.x - a.x, dz = b.z - a.z;
    if (Math.hypot(dx, dz) < 0.2) { dx = a.x - c.x; dz = a.z - c.z; }
    if (Math.hypot(dx, dz) < 0.2) { yaw[i] = i ? yaw[i - 1] : Math.PI / 2; continue; }
    yaw[i] = Math.atan2(dx, dz) + (a.rev ? Math.PI : 0);
  }
  if (P[0].wait) yaw[0] = Math.PI / 2;    // ゲートでは機首を東(ターミナル)へ
  yaw[n - 1] = Math.PI / 2;
  return { P, t, yaw, T: t[n - 1] + P[n - 1].wait };
}

/** 道すじの時刻 s での位置と向き */
export function sampleTrack(tr, s, out) {
  const { P, t, yaw } = tr;
  s = ((s % tr.T) + tr.T) % tr.T;
  let lo = 0, hi = t.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= s) lo = m; else hi = m; }
  const a = P[lo], b = P[hi];
  const span = t[hi] - t[lo] - a.wait;
  const f = s - t[lo] <= a.wait ? 0 : Math.min(1, (s - t[lo] - a.wait) / Math.max(1e-6, span));
  out.x = a.x + (b.x - a.x) * f; out.y = a.y + (b.y - a.y) * f; out.z = a.z + (b.z - a.z) * f;
  let dy = yaw[hi] - yaw[lo];
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  out.yaw = yaw[lo] + dy * f;
  out.ph = a.ph;
  out.v = a.v + (b.v - a.v) * f;
  const ds = Math.hypot(b.x - a.x, b.z - a.z);
  out.climb = ds > 0.5 ? Math.atan2(b.y - a.y, ds) : 0;
  return out;
}

export function phaseName(ph) {
  return { gate: 'ゲートで待っています', push: '押し出し中(プッシュバック)', taxi: '滑走路へ移動中', lineup: '離陸の順番待ち',
    takeoff: '離陸滑走中!', climb: '上昇中', circuit: '海の上を回っています', approach: '着陸の準備中', final: '着陸進入中',
    landing: '着陸!減速中', 'taxi-in': 'ゲートへ戻る途中' }[ph] ?? '';
}

/**
 * 飛行機たちを動かす。moving 機は道すじを時刻でずらして回し、残りのゲートには止まっている機を置く。
 */
export function createPlanes({ scene, D, moving = 6, parked = 9 }) {
  const list = [];
  const routes = D.routes;
  // 動く機はゲートを散らして選ぶ
  const pick = [];
  for (let i = 0; i < moving; i++) pick.push(Math.floor((i + 0.5) * routes.length / moving));
  let cycle = 0;
  pick.forEach((gi, n) => {
    const kind = n % 3 === 1 ? 'wide' : 'narrow';
    const obj = makePlane(kind, n);
    const tr = buildTrack(D, routes[gi], obj.userData.T);
    cycle = Math.max(cycle, tr.T);
    scene.add(obj);
    list.push({ obj, tr, off: 0, n, s: {}, bank: 0, pitch: 0, yaw: null });
  });
  // 出発の間隔をそろえる(同じ時刻に同じ滑走路を使わないように)
  list.forEach((p, i) => { p.off = (i / list.length) * cycle + (cycle - p.tr.T) * 0; });
  // 止まっている機
  const used = new Set(pick);
  let k = 0;
  for (let gi = 0; gi < routes.length && k < parked; gi += 2) {
    if (used.has(gi) || used.has(gi + 1) || used.has(gi - 1)) continue;
    const obj = makePlane(k % 4 === 2 ? 'wide' : 'narrow', k + 2);
    const g = routes[gi].gate;
    obj.position.set(g[0] - obj.userData.T.L / 2 + 5, LAND_Y, g[1]);
    obj.rotation.y = Math.PI / 2;
    scene.add(obj);
    k++;
  }
  let clock = 0;
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  return {
    list,
    step(dt) {
      clock += dt;
      for (const p of list) {
        const s = sampleTrack(p.tr, clock + p.off, p.s);
        if (p.yaw === null) p.yaw = s.yaw;
        let d = s.yaw - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        const turn = d / Math.max(dt, 1e-3);
        p.yaw += d;
        // 曲がる速さから翼の傾き、上り下りから機首の上げ下げ
        const air = s.y > LAND_Y + 0.5;
        const bankT = air ? Math.max(-0.5, Math.min(0.5, Math.atan(s.v * turn / 9.8))) : 0;
        p.bank += (bankT - p.bank) * Math.min(1, dt * 1.5);
        const pitchT = s.ph === 'takeoff' && s.v > 70 ? 0.15 : air ? s.climb + (s.ph === 'final' ? 0.05 : 0.04) : 0;
        p.pitch += (pitchT - p.pitch) * Math.min(1, dt * 2);
        p.obj.position.set(s.x, s.y, s.z);
        e.set(-p.pitch, p.yaw, -p.bank);
        p.obj.quaternion.setFromEuler(e);
        p.obj.userData.gear.visible = s.y < LAND_Y + 180;
        p.state = s;
      }
    },
  };
}
