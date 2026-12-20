// ボクセルの街を歩く人たち(place-voxel.html 用)。
//
// 街路ごとの人流の実測データは公開されていないので(国交省の「人流オープンデータ」は
// 1km メッシュ・月単位で、通り 1 本ずつの人出には使えない)、次の 3 つから人出を見積もる:
//   1. 国勢調査 250m メッシュの人口(data/mesh_pop.json)… 住宅地の歩道の人の多さ
//   2. 道の種類と場所 … 国際通りの歩道・市場のアーケード・首里城公園の園路は観光客で多め
//   3. 時刻(日本時間)… 昼から夕方が多く、夜は減る。首里城公園は夜はほとんど人がいない
// 人は歩道・園路の線に沿って歩き、端まで来たら引き返す。
import * as THREE from './lib/three.module.js';
import { VoxelBuilder, voxelMat, hash3 } from './voxel.js';

const SHIRTS = [0xd8463a, 0x2f7fc1, 0xf2f0ea, 0xe8b23a, 0x3c9a5f, 0xc2407c, 0x26a3a8, 0x4a4f57];
const PANTS = [0x3a4a6b, 0x2d2d33, 0x8a7a62, 0x3a4a6b];
const SKIN = 0xe0b48e, HAIR = [0x2a221c, 0x3b2e24, 0x1d1d1f];

/** 箱の人(高さ約 1.6m、前は +z)。frame=0/1 で足の開き */
function personGeo(v, frame) {
  const s = 0.11, b = new VoxelBuilder(s, [-2 * s, 0, -1 * s]);
  const shirt = SHIRTS[v % SHIRTS.length], pants = PANTS[v % PANTS.length], hair = HAIR[v % HAIR.length];
  // 足(frame 1 は前後に開く)
  for (let y = 0; y < 7; y++) {
    const d = frame && y < 4 ? 1 : 0;
    b.set(0, y, d, pants); b.set(3, y, -d, pants);
    if (y > 3) { b.set(1, y, 0, pants); b.set(2, y, 0, pants); }
  }
  // 胴と腕
  for (let y = 7; y < 12; y++) for (let x = 0; x < 4; x++) { b.set(x, y, 0, shirt); b.set(x, y, 1, shirt); }
  for (let y = 7; y < 12; y++) {
    const d = frame && y < 9 ? 1 : 0;
    b.set(-1, y, -d, y < 8 ? SKIN : shirt); b.set(4, y, d, y < 8 ? SKIN : shirt);
  }
  // 頭と髪
  for (let y = 12; y < 15; y++) for (let x = 1; x < 3; x++) for (let z = 0; z < 2; z++) b.set(x, y, z, y === 14 || z === 0 && y > 12 ? hair : SKIN);
  b.set(0, 13, 0, hair); b.set(3, 13, 0, hair);
  return b.build(0.06);
}

/** 時刻(日本時間)による人出の倍率。park=true は公園(夜は閉まる) */
export function crowdFactor(date = new Date(), park = false) {
  const h = (date.getUTCHours() + 9 + date.getUTCMinutes() / 60) % 24;
  const day = [0.08, 0.05, 0.04, 0.04, 0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95,
    1, 1, 1, 1, 1, 1, 0.95, 0.9, 0.8, 0.6, 0.4, 0.2];
  const f = day[Math.floor(h)];
  if (park) return h >= 8.5 && h < 18 ? f : 0.03;
  return f;
}

export async function createPeople({ scene, place, P }) {
  // 人口メッシュ
  let cells = [];
  try { cells = (await (await fetch('./data/mesh_pop.json')).json()).cells; } catch { /* 無ければ一律 */ }
  const popAt = (x, z) => {
    for (const c of cells) if (Math.abs(x - c.x) <= c.w / 2 && Math.abs(z - c.z) <= c.d / 2) return c.p;
    return 400;
  };
  const inPoly = (pts, x, z) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[j];
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
    }
    return inside;
  };
  const lineDist = (x, z) => {
    if (!P.line) return Infinity;
    let d = Infinity;
    for (let i = 1; i < P.line.length; i++) {
      const [ax, az] = P.line[i - 1], [bx, bz] = P.line[i], dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return d;
  };
  const CITY = P.mode === 'city';
  const parks = place.parkRings();
  const hot = CITY ? [[-4370, 950, 170]] : [];   // 牧志公設市場まわりのアーケード

  // 歩く線を、作った範囲の中だけに切りそろえる
  const lines = [];
  const addLine = (pts, perM) => {
    let cur = [];
    const flush = () => { if (cur.length > 1) lines.push({ pts: cur, perM }); cur = []; };
    for (const p of pts) { if (place.masked(p[0], p[1])) cur.push(p); else flush(); }
    flush();
  };
  for (const w of place.walkLines()) {
    const m = w.pts[Math.floor(w.pts.length / 2)];
    let per;
    if (CITY) {
      const near = lineDist(m[0], m[1]) < 16;
      per = near ? 1 / 4 : ({ sidewalk: 1 / 30, crossing: 1 / 12, path: 1 / 18, steps: 1 / 30 }[w.k] ?? 1 / 30);
      if (!near) per *= Math.min(2, Math.max(0.3, popAt(m[0], m[1]) / 700));
      if (hot.some(([x, z, r]) => Math.hypot(m[0] - x, m[1] - z) < r)) per *= 3;
    } else {
      const park = parks.some((r) => inPoly(r, m[0], m[1]));
      per = park ? 1 / 8 : (1 / 45) * Math.min(2, Math.max(0.3, popAt(m[0], m[1]) / 400));
    }
    addLine(w.pts, per);
  }
  // 国際通りは、歩道の線が抜けていても歩けるよう中心線から 9.5m の両側にも線を引く
  if (P.line && CITY) {
    for (const side of [-1, 1]) {
      const pts = [];
      for (let i = 0; i < P.line.length; i++) {
        const a = P.line[Math.max(0, i - 1)], b = P.line[Math.min(P.line.length - 1, i + 1)];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        pts.push([P.line[i][0] - (b[1] - a[1]) / L * 9.5 * side, P.line[i][1] + (b[0] - a[0]) / L * 9.5 * side]);
      }
      addLine(pts, 1 / 5);
    }
  }
  // 首里城の御庭: 奉神門から正殿へ向かう人
  const pz = place.plaza?.();
  if (pz) {
    for (const off of [-8, -3, 3, 8]) {
      const vx = -pz.uz * off, vz = pz.ux * off;
      addLine([[pz.cx - pz.ux * pz.L / 2 + vx, pz.cz - pz.uz * pz.L / 2 + vz], [pz.cx + pz.ux * pz.L / 2 + vx, pz.cz + pz.uz * pz.L / 2 + vz]], 1 / 5);
    }
  }
  for (const l of lines) {
    l.cum = [0];
    for (let i = 1; i < l.pts.length; i++) l.cum.push(l.cum[i - 1] + Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]));
    l.len = l.cum[l.cum.length - 1];
  }

  // 人の数: 線の長さ × 密度 × 時刻。スマホで重くならないよう上限を置く
  const factor = crowdFactor(new Date(), !CITY);
  const MAX = CITY ? 1100 : 600;
  const people = [];
  let want = lines.reduce((s, l) => s + l.len * l.perM, 0) * factor;
  const k = want > MAX ? MAX / want : 1;
  lines.forEach((l, li) => {
    let n = l.len * l.perM * factor * k;
    n = Math.floor(n) + (hash3(li, 1, 1) < n % 1 ? 1 : 0);
    for (let j = 0; j < n; j++) {
      const r = (a) => hash3(li, j, a);
      people.push({ l, s: r(2) * l.len, dir: r(3) < 0.5 ? 1 : -1, v: 0.9 + r(4) * 0.6,
        off: (r(5) - 0.5) * 2.2, kind: Math.floor(r(6) * SHIRTS.length), ph: r(7) * 10 });
    }
  });

  const V = SHIRTS.length;
  const meshes = [];
  for (let v = 0; v < V; v++) {
    const n = people.filter((p) => p.kind === v).length || 1;
    const pair = [0, 1].map((f) => {
      const im = new THREE.InstancedMesh(personGeo(v, f), voxelMat, n);
      im.castShadow = true; im.frustumCulled = false;
      scene.add(im);
      return im;
    });
    meshes.push(pair);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
  function at(l, s) {
    let i = 1;
    while (i < l.cum.length - 1 && l.cum[i] < s) i++;
    const a = l.pts[i - 1], b = l.pts[i], L = l.cum[i] - l.cum[i - 1] || 1, t = (s - l.cum[i - 1]) / L;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / L, (b[1] - a[1]) / L];
  }
  function step(dt) {
    dt = Math.max(0, dt || 0);
    const cnt = meshes.map(() => [0, 0]);
    for (const p of people) {
      p.s += p.v * p.dir * dt;
      if (p.s > p.l.len) { p.s = p.l.len; p.dir = -1; }
      if (p.s < 0) { p.s = 0; p.dir = 1; }
      p.ph += dt * p.v * 3.2;
      const [x, z, ux, uz] = at(p.l, p.s);
      // 進む向きの右側を歩く(すれ違える)
      const sx = x - uz * p.off * p.dir, sz = z + ux * p.off * p.dir;
      const f = Math.floor(p.ph) & 1;
      pos.set(sx, place.groundAt(sx, sz) + Math.abs(Math.sin(p.ph * Math.PI)) * 0.04, sz);
      q.setFromAxisAngle(Y, Math.atan2(ux * p.dir, uz * p.dir));
      const im = meshes[p.kind][f];
      im.setMatrixAt(cnt[p.kind][f]++, m4.compose(pos, q, one));
    }
    meshes.forEach((pair, v) => pair.forEach((im, f) => { im.count = cnt[v][f]; im.instanceMatrix.needsUpdate = true; }));
  }
  step(0);
  return { step, count: people.length, factor };
}
