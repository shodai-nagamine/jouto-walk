// 竜とたまごの森(dragon-voxel.html)の竜・主人公・たまご・浮島を、細かい箱で組む。
// 竜は前が -Z。parts = 翼(左右)・首・しっぽ 3 節の回転の付け根。
import * as THREE from './lib/three.module.js';
import { VoxelBuilder, voxelMat } from './voxel.js';

// 形は「単位の箱」の座標で書き、b.k 倍に細かく割って積む(k=2 なら箱は半分の大きさ・数は 8 倍)。
/** 中心(cx,cy,cz)・半径(rx,ry,rz)の楕円体を詰める。色の関数には単位の座標を渡す */
export function ell(b, cx, cy, cz, rx, ry, rz, c) {
  const k = b.k ?? 1, f = (v) => (v + 0.5) / k - 0.5;
  for (let X = Math.floor((cx - rx) * k) - 1; X <= Math.ceil((cx + rx) * k) + 1; X++)
    for (let Y = Math.floor((cy - ry) * k) - 1; Y <= Math.ceil((cy + ry) * k) + 1; Y++)
      for (let Z = Math.floor((cz - rz) * k) - 1; Z <= Math.ceil((cz + rz) * k) + 1; Z++) {
        const x = f(X), y = f(Y), z = f(Z);
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;
        if (d <= 1) b.set(X, Y, Z, typeof c === 'function' ? c(Math.round(x), Math.round(y), Math.round(z)) : c);
      }
}
/** 単位の座標で [x0,x1)×[y0,y1)×[z0,z1) を詰める */
export const box = (b, x0, x1, y0, y1, z0, z1, c) => {
  const k = b.k ?? 1;
  for (let i = Math.round(x0 * k); i < Math.round(x1 * k); i++) for (let j = Math.round(y0 * k); j < Math.round(y1 * k); j++) for (let l = Math.round(z0 * k); l < Math.round(z1 * k); l++)
    b.set(i, j, l, typeof c === 'function' ? c(Math.floor(i / k), Math.floor(j / k), Math.floor(l / k)) : c);
};
export const dot = (b, x, y, z, c) => box(b, x, x + 1, y, y + 1, z, z + 1, c);
/** k 倍に細かい VoxelBuilder */
export const fineBuilder = (s, k, origin) => { const b = new VoxelBuilder(s / k, origin); b.k = k; return b; };

/**
 * 竜。col = { body, belly, wing, bone, horn, eye }。s = 箱 1 つの大きさ(m)。
 * 全長はおよそ 46 箱(s=0.3 で 14m)、翼を広げて 50 箱。
 */
export function makeDragon(col, s = 0.3, k = 2) {
  const g = new THREE.Group();
  const part = (parent, P, fill, jitter = 0.06) => {
    const piv = new THREE.Group(); piv.position.set(P[0] * s, P[1] * s, P[2] * s); parent.add(piv);
    const b = fineBuilder(s, k, [-P[0] * s, -P[1] * s, -P[2] * s]); fill(b);
    const m = new THREE.Mesh(b.build(jitter), voxelMat); m.castShadow = true; piv.add(m);
    piv.userData.base = P;
    return piv;
  };
  const scale = (x, y, z) => (y < 6 ? col.belly : ((x + z) & 3) === 0 ? col.body2 ?? col.body : col.body);
  // 胴・脚・背中のとげ
  const torso = part(g, [0, 0, 0], (b) => {
    ell(b, 0, 8, 0, 5, 4.6, 9, scale);
    for (let z = -6; z <= 8; z += 3) box(b, 0, 1, 12, 14 - (z > 4 ? 1 : 0), z, z + 2, col.horn);
    for (const [x, z] of [[-4, -5], [3, -5], [-4, 5], [3, 5]]) {
      box(b, x, x + 2, 1, 6, z, z + 2, col.body);
      box(b, x, x + 2, 0, 1, z - 1, z + 2, col.horn);       // 爪
    }
  });
  // 首と頭
  const neck = part(torso, [0, 10, -7], (b) => {
    for (let t = 0; t <= 1.0001; t += 0.12) ell(b, 0, 10 + t * 7, -7 - t * 6, 3 - t * 0.6, 3 - t * 0.6, 3, scale);
    ell(b, 0, 17.5, -15, 3.2, 3, 3.6, col.body);            // 頭
    ell(b, 0, 16.6, -19, 2.2, 1.9, 2.6, col.body);          // 鼻先
    box(b, -1, 1, 15, 16, -21, -15, col.belly);             // あご
    box(b, -1.5, -0.5, 17, 17.5, -21.5, -20.5, 0x231a1a); box(b, 0.5, 1.5, 17, 17.5, -21.5, -20.5, 0x231a1a);   // 鼻の穴
    for (const sx of [-1, 1]) {
      const ex = sx > 0 ? 2.5 : -3.5;
      box(b, ex, ex + 1, 17.5, 18.5, -17.5, -15.5, col.eye); box(b, ex + (sx > 0 ? 0.5 : 0), ex + (sx > 0 ? 1 : 0.5), 18, 18.5, -17, -16, 0x111111);   // 目と瞳
      for (let t = 0; t < 10; t++) { const w = t < 6 ? 1 : 0.5; box(b, sx * (2 + t * 0.25) - (sx < 0 ? w : 0), sx * (2 + t * 0.25) + (sx > 0 ? w : 0), 20 + t * 0.5, 20.5 + t * 0.5, -13 + t * 0.5, -12 + t * 0.5, col.horn); }   // 角(先ほど細く)
    }
    for (let z = -12; z <= -9; z += 1) box(b, -0.5, 0.5, 20.5 - (z + 12) / 2, 21.5 - (z + 12) / 2, z, z + 1, col.horn);   // たてがみ
  });
  // しっぽ 3 節
  const seg = (parent, P, len, r0, r1, tip) => part(parent, P, (b) => {
    for (let k = 0; k <= len; k++) { const r = r0 + (r1 - r0) * k / len; ell(b, P[0], P[1] + k * 0.15, P[2] + k, r, r, 1.2, scale); }
    if (tip) { for (let w = 0; w < 8; w++) box(b, P[0] - 3 + w * 0.5, P[0] + 4 - w * 0.5, P[1] + len * 0.15, P[1] + len * 0.15 + 0.5, P[2] + len + w * 0.5, P[2] + len + w * 0.5 + 0.5, col.horn); }
  });
  const tail1 = seg(torso, [0, 7, 8], 8, 3.6, 2.6);
  const tail2 = seg(tail1, [0, 8.2, 16], 8, 2.4, 1.6);
  const tail3 = seg(tail2, [0, 9.4, 24], 8, 1.5, 0.8, true);
  // 翼(付け根は肩)。右が +X
  const wing = (sx) => part(torso, [sx * 4, 11, -3], (b) => {
    // 翼の膜は細かい箱 1 枚の厚さ、骨は 2 枚
    const L = 22, kk = b.k;
    for (let U = 0; U < L * kk; U++) {
      const u = U / kk;
      const z0 = -3 + u * 0.28;
      const chord = 11 * (1 - u / L) ** 0.6 + 2 - 2.2 * Math.abs(Math.sin(u * Math.PI / 5.5));
      const X = sx > 0 ? 4 * kk + U : -4 * kk - 1 - U;
      const Z0 = Math.round(z0 * kk), Z1 = Math.round((z0 + chord) * kk);
      const finger = Math.floor(u) % 6 === 5 && U % kk === 0;
      for (let Z = Z0; Z < Z1; Z++) b.set(X, 11 * kk, Z, Z <= Z0 + 1 || finger ? col.bone : col.wing);
      b.set(X, 11 * kk + 1, Z0, col.bone); b.set(X, 11 * kk + 1, Z0 + 1, col.bone);   // 前縁の骨は太く
      if (U === L * kk - 1) for (let t = 1; t <= 3; t++) b.set(X + sx * t, 11 * kk + t, Z0 - t, col.horn);   // 先の爪
    }
  }, 0.04);
  g.userData.parts = { wingL: wing(-1), wingR: wing(1), neck, tail: [tail1, tail2, tail3], torso };
  g.userData.s = s;
  return g;
}

/** 竜を動かす。flap = 羽ばたきの速さ(0 でたたむ)、t = 時刻(秒) */
export function animateDragon(d, t, flap = 1, glide = 0) {
  const P = d.userData.parts;
  const a = flap > 0 ? Math.sin(t * 5 * flap) * 0.75 * (1 - glide) + 0.12 : 1.15;   // たたむと上に立てる
  P.wingR.rotation.z = a; P.wingL.rotation.z = -a;
  P.wingR.rotation.y = P.wingL.rotation.y = 0;
  P.torso.position.y = flap > 0 ? -Math.sin(t * 5 * flap) * 0.15 * (1 - glide) : 0;
  P.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * 1.8 - i * 0.7) * 0.18; s.rotation.x = Math.sin(t * 1.3 - i) * 0.06; });
  P.neck.rotation.x = Math.sin(t * 1.1) * 0.05;
}

/** 主人公(マントの子ども、高さ 1.3m)。parts = 脚・腕・マント */
export function makeHero() {
  const s = 0.065, g = new THREE.Group();
  const part = (y, fill, z = 0) => {
    const piv = new THREE.Group(); piv.position.set(0, y, z); g.add(piv);
    const b = new VoxelBuilder(s, [0, -y, -z]); fill(b);
    const m = new THREE.Mesh(b.build(0.05), voxelMat); m.castShadow = true; piv.add(m);
    return piv;
  };
  part(0, (b) => {
    box(b, -3, 3, 9, 16, -2, 2, (i, j) => (j < 10 ? 0x3b2f55 : j === 11 ? 0xc9a23a : 0x2f6fb8));   // 青い服・金の帯
    box(b, -3, 3, 16, 22, -3, 3, 0xf0c8a0);
    box(b, -3, 3, 21, 23, -3, 4, 0x2a1d16); box(b, -3, 3, 17, 21, 2, 4, 0x2a1d16);
    box(b, -3, 3, 16, 22, -4, -3, (i, j) => (j === 19 && (i === -2 || i === 1) ? 0x1a1a1a : 0xf0c8a0));
    // とんがり帽子(紫に星)
    for (let j = 0; j < 7; j++) { const r = 4 - Math.floor(j * 0.6); box(b, -r, r, 22 + j, 23 + j, -r - 1, r, (i, jj, k) => ((i + k + j) % 5 === 0 ? 0xf6d84a : 0x6b3fa0)); }
    b.set(0, 29, 0, 0xf6d84a);
  });
  const leg = (x) => part(9 * s, (b) => { box(b, x, x + 2, 1, 9, -1, 1, 0x3b2f55); box(b, x, x + 2, 0, 1, -2, 1, 0x7a4a2a); });
  const arm = (x, wand) => part(15 * s, (b) => {
    box(b, x, x + 1, 9, 16, -1, 1, (i, j) => (j < 11 ? 0xf0c8a0 : 0x2f6fb8));
    if (wand) { box(b, x, x + 1, 6, 10, -4, -1, 0x8a5a2a); box(b, x - 1, x + 2, 5, 7, -5, -3, 0xfff07a); }   // 星の杖
  });
  const cape = part(16 * s, (b) => box(b, -3, 3, 6, 16, 2, 3, (i, j) => (j > 14 ? 0xc9a23a : 0xc8323a)), 0);
  g.userData.parts = { legL: leg(-3), legR: leg(1), armL: arm(-4), armR: arm(3, true), cape };
  return g;
}

/** 竜のたまご(高さ約 1.2m)。col = 地の色、dot = 模様 */
export function makeEgg(col, dot) {
  const b = fineBuilder(0.12, 2, [0, 0, 0]);
  ell(b, 0, 5, 0, 4, 5.2, 4, (x, y, z) => (((x * 3 + y * 5 + z * 7) & 7) === 0 && y > 1 ? dot : col));
  return new THREE.Mesh(b.build(0.08), voxelMat);
}

/** 空に浮かぶ島(半径 r 箱、箱 1m)。下は岩のつらら、上は草と光る結晶 */
export function makeIsland(r, seed = 1) {
  const b = fineBuilder(1, 2, [0, 0, 0]);
  const rnd = (n) => { const x = Math.sin(seed * 91.7 + n * 13.3) * 43758.5; return x - Math.floor(x); };
  for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) {
    const d = Math.hypot(x, z) / r; if (d > 1) continue;
    const depth = Math.round((1 - d) ** 1.4 * r * 1.6 + rnd(x * 7 + z) * 3);
    for (let y = -depth; y <= 0; y++) dot(b, x, y, z, y === 0 ? 0x6fbf5a : y > -2 ? 0x7a5a3a : y < -depth + 2 ? 0x5a5070 : 0x6e6478);
  }
  // 結晶
  for (let n = 0; n < 5; n++) {
    const a = rnd(n) * 6.28, rr = rnd(n + 9) * r * 0.6, h = 3 + Math.round(rnd(n + 3) * 5);
    const cx = Math.round(Math.cos(a) * rr), cz = Math.round(Math.sin(a) * rr);
    for (let y = 1; y <= h; y++) { const w = y < h - 1 ? 1 : 0; box(b, cx - w, cx + w + 1, y, y + 1, cz - w, cz + w + 1, n % 2 ? 0x7ee8ff : 0xd08cff); }
  }
  // 小さな木
  for (let n = 0; n < 3; n++) {
    const cx = Math.round((rnd(n + 20) - 0.5) * r), cz = Math.round((rnd(n + 30) - 0.5) * r);
    box(b, cx, cx + 1, 1, 4, cz, cz + 1, 0x6a4a2a); ell(b, cx, 5, cz, 2.2, 2, 2.2, 0x3f9a4a);
  }
  const m = new THREE.Mesh(b.build(0.08), voxelMat); m.castShadow = true;
  return m;
}
