// りゅうたまの建物(沖縄の古地図風 + 竜の飾り。ユーザー決定 2026-12-21)。
// こどもの国の実在の建物(ワンダーミュージアム・海族工房)の場所と大きさはそのままに、
// 見た目だけを物語の建物に建てかえる。kodomo.js には skip で元の見た目を建てさせず、当たりは元のまま使う。
//   P01 ひかり卵の円殿(まるどの) … 琉球石灰岩の曲線の石垣(グスク)、アーチの門、赤瓦の円い屋根、
//       屋根を金の竜が巻き、てっぺんで 6 色の竜玉が光る
//   P02 潮鳴り工房(しおなりこうぼう) … 石積みの腰壁に板壁、赤瓦の寄棟屋根、屋根の上に帆柱と竜の紋の帆
import * as THREE from './lib/three.module.js';
import { VoxelBuilder, voxelMat, hash3 } from './voxel.js';

const C = {
  lime: 0xd6ccb0, lime2: 0xc2b694, lime3: 0xe4dcc6, cope: 0xeee6d2, pave: 0xb8a888,
  plaster: 0xf0eadc, pillar: 0xa83a2e, door: 0x4a2a1a, tile: 0xc4553a, tile2: 0xa8442e, mortar: 0xf2eee6,
  gold: 0xe8b84a, gold2: 0xf6e08a, wood: 0x8a5a3a, wood2: 0x6e4428, slit: 0x2a1a10, sail: 0xf4efe2,
  shisa: 0xb0603a, shisa2: 0x8a4428,
};
const stone = (i, j, k) => { const h = hash3(i >> 1, j >> 1, k >> 1); return h < 0.33 ? C.lime : h < 0.66 ? C.lime2 : C.lime3; };
const mesh = (vb, jitter = 0.05) => { const m = new THREE.Mesh(vb.build(jitter), voxelMat); m.castShadow = m.receiveShadow = true; return m; };

/** 木の看板(2 行: 名前とよみ) */
export function woodSign(name, yomi, w = 7, h = 1.8) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
  const g = cv.getContext('2d');
  g.fillStyle = '#5a3a22'; g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = '#e8b84a'; g.lineWidth = 8; g.strokeRect(8, 8, cv.width - 16, cv.height - 16);
  g.fillStyle = '#fff1d6'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${Math.round(cv.height * 0.42)}px serif`; g.fillText(name, cv.width / 2, cv.height * 0.42);
  g.font = `${Math.round(cv.height * 0.18)}px sans-serif`; g.fillStyle = '#e8c88a'; g.fillText(yomi, cv.width / 2, cv.height * 0.8);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
}

/** 小さなシーサー(石の像)。0.125m の箱で組む */
function shisa(vb, ox, oy, oz, flip) {
  const f = flip ? -1 : 1;
  const B = (x0, x1, y0, y1, z0, z1, c) => { for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) vb.set(ox + x * f, oy + y, oz + z, c); };
  B(-3, 3, 0, 2, -3, 4, C.shisa2);   // 台
  B(-2, 2, 2, 6, -2, 3, C.shisa);    // 胴
  B(-3, 3, 6, 11, -1, 5, C.shisa);   // 頭
  B(-4, 4, 6, 12, -2, 0, C.shisa2);  // たてがみ
  B(-2, -1, 8, 9, 5, 6, 0x1a1410); B(1, 2, 8, 9, 5, 6, 0x1a1410);   // 目
  B(-2, 2, 6, 7, 5, 6, 0xf2eee6);    // 牙
}

/** P01 ひかり卵の円殿 */
export function buildEnden(scene, { cx, cz, y0, R }, groundAt) {
  const g = new THREE.Group(); scene.add(g);
  const s = 0.5, vb = new VoxelBuilder(s, [cx, y0, cz]);
  let lowest = y0;
  for (let a = 0; a < 32; a++) lowest = Math.min(lowest, groundAt(cx + Math.cos(a / 32 * 6.28) * R, cz + Math.sin(a / 32 * 6.28) * R));
  const jb = Math.floor((lowest - y0 - 0.5) / s);
  const N = Math.ceil((R + 1) / s);
  const HALL = 8, ROOF = 10, EAVE = 5;    // 本殿の半径、屋根の半径、軒の高さ(m)
  for (let i = -N; i < N; i++) for (let k = -N; k < N; k++) {
    const x = (i + 0.5) * s, z = (k + 0.5) * s, r = Math.hypot(x, z);
    if (r > R) continue;
    const a = Math.atan2(x, z);                         // 0 = +z(入口側)
    // 基壇: 斜面の下まで石を積む(外側だけ)
    if (r > R - 1.2) for (let j = jb; j < 0; j++) vb.set(i, j, k, stone(i, j, k));
    else vb.set(i, -1, k, r < HALL ? C.lime3 : C.pave);
    // 外の石垣: 上辺がゆるく波打つ(グスクの曲線)。入口側はアーチ門で高くなる
    if (r > R - 1.2) {
      const gate = Math.abs(a) < 0.35;
      const hw = gate ? 5.5 : 3.4 + 0.9 * Math.abs(Math.sin(a * 2.5));
      for (let j = 0; j < Math.round(hw / s); j++) {
        const y = (j + 0.5) * s;
        if (gate && (Math.abs(x) < 2 && y < 2.4 || Math.hypot(x, Math.max(0, y - 2.4)) < 2)) continue;   // アーチの穴
        vb.set(i, j, k, j === Math.round(hw / s) - 1 ? C.cope : stone(i, j, k));
      }
    }
    // 本殿の円い壁(白い漆喰と赤い柱、入口側に扉)
    if (r > HALL - 0.8 && r <= HALL) {
      const col = ((Math.floor((a + Math.PI) / (Math.PI * 2) * 24) % 2) === 0) && (Math.abs(((a + Math.PI) / (Math.PI * 2) * 24) % 1 - 0.5) > 0.3);
      for (let j = 0; j < Math.round(EAVE / s); j++) {
        let c = col ? C.pillar : C.plaster;
        if (Math.abs(a) < 0.18 && j < 6) c = C.door;
        vb.set(i, j, k, c);
      }
    }
    // 赤瓦の円い屋根: 瓦の列は斜面に沿って(放射状に)白い漆喰の目地
    if (r <= ROOF) {
      const hy = EAVE + (ROOF - r) * 0.6, j = Math.round(hy / s);
      const lane = Math.floor((a + Math.PI) * Math.max(r, 1) / 0.75);
      const c = r > ROOF - 0.6 ? C.tile2 : (lane % 4 === 0 ? C.mortar : C.tile);
      vb.set(i, j, k, c); vb.set(i, j - 1, k, C.tile2);
    }
    // てっぺんの金の宝珠台
    if (r < 0.8) for (let j = Math.round((EAVE + ROOF * 0.6) / s); j < Math.round((EAVE + ROOF * 0.6 + 1.5) / s); j++) vb.set(i, j, k, C.gold);
  }
  g.add(mesh(vb));
  // 竜の飾り(細かい箱 0.25m): 屋根を 2 周して巻きのぼる金の竜、門の上のシーサー一対
  const fb = new VoxelBuilder(0.25, [cx, y0, cz]), q = 4;
  const ball = (x, y, z, rad, c) => {
    for (let i = Math.floor((x - rad) * q); i <= Math.ceil((x + rad) * q); i++) for (let j = Math.floor((y - rad) * q); j <= Math.ceil((y + rad) * q); j++) for (let k = Math.floor((z - rad) * q); k <= Math.ceil((z + rad) * q); k++) {
      if (Math.hypot((i + 0.5) / q - x, (j + 0.5) / q - y, (k + 0.5) / q - z) <= rad) fb.set(i, j, k, typeof c === 'function' ? c(i, j, k) : c);
    }
  };
  const roofY = (r) => EAVE + (ROOF - r) * 0.6;
  const STEPS = 140;
  for (let n = 0; n <= STEPS; n++) {
    const t = n / STEPS, ang = Math.PI * 0.6 + t * Math.PI * 4, r = ROOF - 0.6 - t * 8.4;
    const x = Math.sin(ang) * r, z = Math.cos(ang) * r, y = roofY(r) + 0.7 + Math.sin(t * 40) * 0.12;
    const rad = 0.25 + Math.sin(Math.min(1, t * 1.3) * Math.PI) * 0.3;   // しっぽは細く、胴は太く
    ball(x, y, z, rad, (i, j) => ((j + n) % 3 === 0 ? C.gold2 : C.gold));
    if (n % 10 === 5 && t < 0.9) ball(x, y + rad + 0.15, z, 0.14, C.pillar);   // 背びれ
  }
  // 頭: てっぺんの宝珠台の手前で、門のほうを向く
  const hx = 0, hz = 1.2, hy = roofY(1.2) + 1.2;
  ball(hx, hy, hz, 0.6, C.gold); ball(hx, hy - 0.1, hz + 0.6, 0.38, C.gold2);
  for (const sx of [-0.28, 0.28]) { ball(hx + sx, hy + 0.2, hz + 0.45, 0.1, 0x1a1410); ball(hx + sx * 1.2, hy + 0.7, hz - 0.2, 0.12, C.mortar); ball(hx + sx * 1.4, hy + 0.95, hz - 0.35, 0.09, C.mortar); }
  // 門の上のシーサー(左右で口の開け閉めは省略、向きだけ外へ)
  const sb = new VoxelBuilder(0.125, [cx, y0, cz]);   // シーサーは 12.5cm の箱(高さ 1.5m)
  for (const sx of [-3.2, 3.2]) {
    const ox = Math.round(sx * 8), oz = Math.round((Math.sqrt(R * R - sx * sx) - 0.6) * 8);
    shisa(sb, ox, Math.round(5.5 * 8), oz, false);
  }
  g.add(mesh(fb, 0.04)); g.add(mesh(sb, 0.04));
  // 6 色の竜玉(光る球)
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  orb.position.set(cx, y0 + EAVE + ROOF * 0.6 + 2.4, cz); g.add(orb);
  const ORB = [0xff6a3a, 0x3a9ae8, 0x4ac86a, 0x9a7ae8, 0xffb43a, 0xf2f2f2].map((c) => new THREE.Color(c));
  // 看板(門の上、外向き)
  const sign = woodSign('ひかり卵の円殿', 'ひかりたまごの まるどの', 6.5, 1.5);
  sign.position.set(cx, y0 + 6.4, cz + R + 0.1); g.add(sign);
  return {
    group: g,
    update(t) {
      const n = (t * 0.4) % 6, a = ORB[Math.floor(n)], b = ORB[(Math.floor(n) + 1) % 6];
      orb.material.color.copy(a).lerp(b, n % 1); orb.rotation.y = t; orb.position.y = y0 + EAVE + ROOF * 0.6 + 2.4 + Math.sin(t * 1.5) * 0.2;
    },
  };
}

const inPoly = (P, x, z) => {
  let o = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) o = !o;
  }
  return o;
};
const segDist = (x, z, [ax, az], [bx, bz]) => {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};

/** P02 潮鳴り工房 */
export function buildShionari(scene, { pts, lo }) {
  const g = new THREE.Group(); scene.add(g);
  const s = 0.5, vb = new VoxelBuilder(s, [0, lo, 0]);
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  const edgeD = (x, z) => Math.min(...pts.map((p, n) => segDist(x, z, p, pts[(n + 1) % pts.length])));
  const WALL = 12;                     // 6m(石の腰壁 2m + 板壁 4m)
  let top = 0, tx = 0, tz = 0;
  for (let i = Math.floor(Math.min(...xs) / s) - 2; i <= Math.ceil(Math.max(...xs) / s) + 2; i++) {
    for (let k = Math.floor(Math.min(...zs) / s) - 2; k <= Math.ceil(Math.max(...zs) / s) + 2; k++) {
      const x = (i + 0.5) * s, z = (k + 0.5) * s, inside = inPoly(pts, x, z), d = edgeD(x, z);
      if (!inside && d > 0.8) continue;                 // 軒は 0.8m 外へ出す
      if (inside && d < 0.6) {
        for (let j = 0; j < WALL; j++) {
          let c = j < 4 ? stone(i, j, k) : C.wood;
          if (j >= 4 && (i + k) % 6 === 0) c = C.wood2;                       // 板の継ぎ目の柱
          if (j >= 7 && j <= 8 && ((i + k) % 6 + 6) % 6 >= 2 && ((i + k) % 6 + 6) % 6 <= 4) c = C.slit;   // 窓
          vb.set(i, j, k, c);
        }
      }
      // 寄棟の赤瓦: 縁からの距離で高くなる。てっぺんの棟は白い漆喰
      const dd = inside ? d : -d;
      const jr = WALL + Math.floor((dd + 0.8) * 1.1);
      const ridge = inside && d > 0.5 && edgeD(x + s, z) <= d + 0.01 && edgeD(x - s, z) <= d + 0.01 && edgeD(x, z + s) <= d + 0.01 && edgeD(x, z - s) <= d + 0.01;
      vb.set(i, jr, k, ridge ? C.mortar : (((i - k) % 4 + 4) % 4 === 0 ? C.mortar : C.tile));
      vb.set(i, jr - 1, k, C.tile2);
      if (jr > top) { top = jr; tx = i; tz = k; }
    }
  }
  // 帆柱と竜の紋の帆(屋根のいちばん高いところ)
  for (let j = top; j < top + 16; j++) vb.set(tx, j, tz, C.wood2);
  for (let a = -5; a <= 5; a++) vb.set(tx + a, top + 15, tz, C.wood2);
  for (let a = -5; a <= 5; a++) for (let j = top + 6; j < top + 15; j++) {
    const em = Math.hypot(a, j - (top + 10.5)) < 2.6 && Math.hypot(a, j - (top + 10.5)) > 1.4;   // 竜玉の輪の紋
    vb.set(tx + a, j, tz + 1, em ? C.pillar : C.sail);
  }
  g.add(mesh(vb, 0.05));
  // 看板: 西(駐車場側)にいちばん向いた長い辺
  const cx = xs.reduce((a, b) => a + b) / xs.length, cz = zs.reduce((a, b) => a + b) / zs.length;
  let best = null, bestDot = -Infinity;
  for (let n = 0; n < pts.length; n++) {
    const [px, pz] = pts[n], [qx, qz] = pts[(n + 1) % pts.length], L = Math.hypot(qx - px, qz - pz);
    if (L < 10) continue;
    let ux = (qz - pz) / L, uz = -(qx - px) / L;
    if (ux * ((px + qx) / 2 - cx) + uz * ((pz + qz) / 2 - cz) < 0) { ux = -ux; uz = -uz; }
    if (-ux > bestDot) { bestDot = -ux; best = { x: (px + qx) / 2 + ux * 0.4, z: (pz + qz) / 2 + uz * 0.4, ux, uz }; }
  }
  if (best) {
    const sign = woodSign('潮鳴り工房', 'しおなりこうぼう', 7, 1.7);
    sign.position.set(best.x, lo + 4.2, best.z); sign.rotation.y = Math.atan2(best.ux, best.uz); g.add(sign);
  }
  return { group: g };
}

/** ゾーンの名前(設定シート P03〜P10)。kodomo.load() の前に書きかえると、看板とメッセージに出る */
export const PLACE_NAMES = {
  gate: 'はじまりの広場', farm: 'ヤギ鈴の牧場', pond: '月映しの池', ryukyu: '島風の小径',
  savanna: '大足の草原', lion: '白金のたてがみ岩', hunter: 'ひそみの密林', satoyama: '迷い沢の森',
};
export const GATE_SIGNS = {
  arch: [['竜とたまごの森', 40], ['はじまりの広場', 28]],
  gatehouse: [['RYU TO TAMAGO NO MORI', 30], ['竜とたまごの森', 64]],
};
