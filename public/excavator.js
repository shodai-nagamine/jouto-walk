// 油圧ショベル (0.25〜0.3 m3 級・7〜8 t クラス)
//
// 寸法の根拠: コマツ PC78US / 日立 ZX75US 級のカタログ値の「だいたい」を使った。
// 公表値を再取得して突き合わせたわけではなく、記憶にある範囲の概数(要確認)。
//   運転質量 7.5〜8 t / 全幅 2.3〜2.5 m / 全高(キャブ上端) 2.5 m / 後端旋回半径 1.6〜1.75 m
//   ブーム(モノブーム・くの字) 3.7〜4.0 m / アーム 1.6〜2.1 m / バケット 0.25〜0.3 m3
//   最大掘削深さ 約 4.0 m / 最大掘削半径 約 6.5〜6.7 m / 最大掘削高さ 約 7 m
// この造形: ブーム(ピン間)3.7m・曲がり込みで実長 約3.95m / アーム 2.0m / バケット ピン〜歯先 0.92m。
//   → 最大掘削深さ 約4.2m、地上でのリーチ 約6.9m (可動域を総当たりして実測した値)。
//
// 座標は「旋回体の側面図」で考える。u=前方(-Z)・y=上。
// 各リンクのグループは rotation.x だけで回す。**+Z 軸まわりでなく X 軸まわり**で、
// リンクの長手方向を局所の -Z に取ってあるので、rotation.x = +θ は「前方が θ だけ上がる」。
// このため側面図の 2D の角度が、そのまま rotation.x の値になる。
//
// 軽さ: 1台あたり メッシュ13個。ジオメトリは頂点色つきで静的な部分を結合し、
// モジュールで1回だけ作って全台で共有する(1タイルに数台出る)。
// 毎フレーム動かすのは 関節3つ + 油圧シリンダ3本(筒+ロッド) + リンク2本だけ。
import * as THREE from './lib/three.module.js';

// ------------------------------------------------------------ 寸法・可動域
export const SWING_Y = 0.8;                 // 旋回軸の高さ(接地面から)。クローラ上面
const L1 = 3.7;                             // ブーム ピン間(ブームフット〜アームピン)
const L2 = 2.0;                             // アーム  ピン間(アームピン〜バケットピン)
const TIP = [0.92, -0.05];                  // バケット座標での歯先(ピン原点・長手が+x)
const FOOT = [0.85, 0.55];                  // ブームフット(旋回体座標 u,y)
const BX = 0.22;                            // ブーム面の横位置(右寄り。左はキャブ)
const GROUND_FOOT = SWING_Y + FOOT[1];      // 地面からのブームフット高 1.35m

// 関節の可動域(rad)。実機のブーム下げ限界 約-40°・上げ 約+60°、
// アームの内角 約 48°〜140°(arm = 内角-180°)、バケット全角度 約 150°
export const LIMITS = {
  swing: [-Math.PI, Math.PI],
  boom: [-0.78, 1.05],
  arm: [-2.35, -0.70],
  bucket: [-2.6, 0.05],
};
// 見た目の確認・当たり判定で使う寸法
export const CAB_EYE = [-0.62, 1.2, -0.15];            // 運転席の目(旋回体座標)
export const BUCKET_LOAD = { pos: [0, -0.1, -0.42], size: [0.7, 0.24, 0.5] };   // バケット内の土

// バケットのリンク(4節リンク)。探索で選んだ値。ブーム全可動でなくバケット全域
// (-2.8〜+0.1 rad) で 解が存在し、シリンダ長が単調に 0.90〜1.46m(ストローク約 0.56m・
// 縮み長の 1.62 倍)になる。実機の油圧シリンダは 縮み長に対しストローク 0.6〜0.65 倍
const G = [1.893, -0.148];     // サイドリンクのアーム側ピン(アーム座標)
const LS = 0.374;              // サイドリンク長
const LH = 0.62;               // Hリンク長(Hピン〜バケット側ピン)
const KP = [0.252, 0.441];     // Hリンクのバケット側ピン(バケット座標)
const C_BKT = [0.785, 0.329];  // バケットシリンダ筒側ピン(アーム座標・アーム上面)
// ブームシリンダ(旋回体下部のブラケット → ブーム下面)、
// アームシリンダ(ブーム上面のこぶ → アーム根元の上)
const BOOM_CYL_P = [1.02, 0.28];   // 旋回体座標
const BOOM_CYL_Q = [1.35, 0.20];   // ブーム座標(a,p)
const ARM_CYL_P = [2.475, 0.99];   // ブーム座標(上面のこぶ。探索で決めた: ストローク 0.8m・縮み長の 1.62 倍)
const ARM_CYL_Q = [-0.29, 0.51];   // アーム座標(根元の上)

// ------------------------------------------------------------ 2D 幾何
const rot = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a; };
const ptOf = (o, a, p) => { const r = rot(p[0], p[1], a); return [o[0] + r[0], o[1] + r[1]]; };

/** 円と円の交点のうち、y(上)が大きい方。無ければ null。 */
function upperIntersection(P, r1, Q, r2) {
  const dx = Q[0] - P[0], dy = Q[1] - P[1], d = Math.hypot(dx, dy);
  if (d > r1 + r2 || d < Math.abs(r1 - r2) || d < 1e-9) return null;
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
  const ex = dx / d, ey = dy / d, mx = P[0] + a * ex, my = P[1] + a * ey;
  const c1 = [mx - h * ey, my + h * ex], c2 = [mx + h * ey, my - h * ex];
  return c1[1] >= c2[1] ? c1 : c2;
}

/**
 * 関節角から、側面図の各点(旋回体座標 u,y)を求める。
 * Hリンク機構はここで解く: バケット角 κ からバケット側ピン K が決まり、
 * 「Gから LS・Kから LH」の交点が H。シリンダ長は |H−C|。
 */
export function solveChain(pose) {
  const F = FOOT;
  const bm = pose.boom, armAbs = bm + pose.arm, bktAbs = armAbs + pose.bucket;
  const A = ptOf(F, bm, [L1, 0]);
  const B = ptOf(A, armAbs, [L2, 0]);
  const T = ptOf(B, bktAbs, TIP);
  // バケットリンク(アーム座標で解く)
  const Karm = ptOf([L2, 0], pose.bucket, KP);
  const Harm = upperIntersection(G, LS, Karm, LH) ?? [G[0] + LS, G[1]];
  return {
    F, A, B, T, armAbs, bktAbs,
    boomCyl: [BOOM_CYL_P, ptOf(F, bm, BOOM_CYL_Q)],
    armCyl: [ptOf(F, bm, ARM_CYL_P), ptOf(A, armAbs, ARM_CYL_Q)],
    bktCyl: [ptOf(A, armAbs, C_BKT), ptOf(A, armAbs, Harm)],
    link: { G: ptOf(A, armAbs, G), H: ptOf(A, armAbs, Harm), K: ptOf(A, armAbs, Karm) },
  };
}

/** 歯先の位置(旋回体座標で u=前方, y=旋回軸からの高さ)。 */
export const tipOf = (pose) => solveChain(pose).T;

/**
 * 歯先を (u, y) に、バケットの向きを d(絶対角・歯先方向)にするブーム/アーム/バケット角。
 * y は接地面からの高さ。ブームもアームも「肘が上」の解を取る。届かなければ届く所まで。
 */
export function ikTip(u, y, d) {
  const [tx, ty] = rot(TIP[0], TIP[1], d);
  const wx = u - tx - FOOT[0], wy = y - ty - GROUND_FOOT;
  let D = Math.hypot(wx, wy);
  D = Math.min(L1 + L2 - 0.01, Math.max(Math.abs(L1 - L2) + 0.01, D));
  const al = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D))));
  const boom = Math.atan2(wy, wx) + al;
  const ax = FOOT[0] + L1 * Math.cos(boom), ay = GROUND_FOOT + L1 * Math.sin(boom);
  const armAbs = Math.atan2(y - ty - ay, u - tx - ax);
  return { boom, arm: wrap(armAbs - boom), bucket: wrap(d - armAbs) };
}

// ------------------------------------------------------------ 造形の部品
const _tmpC = new THREE.Color();

/** 頂点色つき・インデックス無しにして、法線と位置と色だけにそろえる。 */
function paint(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  _tmpC.set(hex);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = _tmpC.r; col[i * 3 + 1] = _tmpC.g; col[i * 3 + 2] = _tmpC.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function merge(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  m.computeBoundingSphere();
  return m;
}
/** 箱。rx で X 軸まわりに傾ける。 */
function box(w, h, d, x, y, z, hex, rx = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  return paint(g, hex);
}
/** 側面図の多角形(u,y)を横幅 w で押し出す。中心は横位置 xc。穴(holes)も取れる。 */
function slab(pts, w, xc, hex, holes = []) {
  const sh = new THREE.Shape(pts.map(([u, y]) => new THREE.Vector2(u, y)));
  for (const h of holes) sh.holes.push(new THREE.Path(h.map(([u, y]) => new THREE.Vector2(u, y))));
  const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false, curveSegments: 1 });
  // 形状の (x,y,押し出し z) → (横, y, -u) へ。回転なので面の向きは保たれる
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1));
  g.translate(xc - w / 2, 0, 0);
  return paint(g, hex);
}
/** 平面図の多角形(x,z)を y0〜y1 に押し出す。 */
function prism(pts, y0, y1, hex) {
  const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 });
  g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1));
  g.translate(0, y0, 0);
  return paint(g, hex);
}
/** X 軸方向に軸を向けた八角柱(転輪・スプロケット)。 */
function disc(r, w, x, y, z, hex, seg = 8) {
  const g = new THREE.CylinderGeometry(r, r, w, seg);
  g.rotateZ(Math.PI / 2);
  g.translate(x, y, z);
  return paint(g, hex);
}
/** 側面図で p0→p1 の細長い板(厚さ t・横幅 w)。バケットの殻に使う。 */
function seg(p0, p1, t, w, hex) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
  const g = new THREE.BoxGeometry(w, t, Math.hypot(dx, dy));     // 長手が局所Z
  // rotateX(φ) で +Z は (0,-sinφ,cosφ)。これを (0,dy,-dx) に合わせる
  g.rotateX(Math.atan2(-dy, -dx));
  g.translate(0, (p0[1] + p1[1]) / 2, -(p0[0] + p1[0]) / 2);
  return paint(g, hex);
}

// 色(コマツ系の黄色・カウンタウェイトは濃いグレー)
const YEL = 0xe6ad12, YEL2 = 0xc9940f, DARK = 0x2b2c2e, GREY = 0x4a4b4e, STEEL = 0x74787c,
  RUBBER = 0x202123, GLASS = 0x1b2a33, TOOTH = 0xa8abae;

// 曲がりブーム(バナナ形)。中心線 (a,p,厚み): アームピン側へ細くなり、
// 中ほど(a≈1.5)で上へ 0.5m 張り出す。くの字の角度は約 150°
const BOOM_C = [
  [-0.25, 0.00, 0.78], [0.60, 0.33, 0.74], [1.50, 0.52, 0.66],
  [2.50, 0.45, 0.54], [3.30, 0.16, 0.42], [3.70, 0.00, 0.38],
];
function boomOutline() {
  const up = [], lo = [];
  for (let i = 0; i < BOOM_C.length; i++) {
    const [a, p, h] = BOOM_C[i];
    const a0 = BOOM_C[Math.max(0, i - 1)], a1 = BOOM_C[Math.min(BOOM_C.length - 1, i + 1)];
    let tx = a1[0] - a0[0], ty = a1[1] - a0[1]; const tl = Math.hypot(tx, ty); tx /= tl; ty /= tl;
    up.push([a - ty * h / 2, p + tx * h / 2]);
    lo.push([a + ty * h / 2, p - tx * h / 2]);
  }
  return [...lo, ...up.reverse()];
}
// アーム(先細り)。根元(-0.3)にこぶ、先端(2.0)へ細くなる
const ARM_OUT = [
  [-0.30, -0.15], [0.00, -0.26], [0.80, -0.21], [1.45, -0.12], [2.05, -0.12],
  [2.10, 0.12], [1.45, 0.20], [0.80, 0.30], [0.45, 0.42], [0.10, 0.52], [-0.30, 0.45],
];
// バケットの側板の輪郭(バケット座標。ピンが原点・歯先が +x・口は -y 側)
const BKT_OUT = [
  [0.06, -0.30], [0.80, -0.04], [0.78, 0.12], [0.62, 0.30], [0.36, 0.40],
  [0.10, 0.34], [-0.08, 0.14], [-0.10, -0.08],
];

/** 履帯の輪の輪郭(角を丸めた長円)。中心 (cu,cy)・半径 r・直線部の半長 half */
function stadium(cu, cy, r, half, n = 5) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; pts.push([cu + half + r * Math.cos(a), cy + r * Math.sin(a)]); }
  for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + Math.PI * i / n; pts.push([cu - half + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts;
}


// ------------------------------------------------------------ 共有ジオメトリ(モジュールで1回)
let GEO = null;
function buildGeo() {
  if (GEO) return GEO;
  // 下回り: 履帯の輪×2、トラックフレーム、スプロケット/アイドラ/転輪、センターフレーム、ブレード
  // (横=x・前=-z。履帯の輪は側面図 (u,y) で作って押し出す)
  const under = [];
  for (const sx of [-1, 1]) {
    const xc = sx * 0.95;
    const outer = stadium(0, 0.34, 0.34, 1.45), inner = stadium(0, 0.34, 0.26, 1.45).reverse();
    under.push(slab(outer, 0.5, xc, RUBBER, [inner]));                    // 履帯(シュー)の輪。中が抜けている
    under.push(slab(stadium(0, 0.34, 0.22, 1.40), 0.3, xc, YEL2));        // トラックフレーム
    const xo = xc + sx * 0.16;                                            // 輪の内側に見える面
    under.push(disc(0.2, 0.04, xo, 0.34, 1.45, STEEL));                   // スプロケット(後ろ・駆動)
    under.push(disc(0.2, 0.04, xo, 0.34, -1.45, STEEL));                  // アイドラ(前)
    for (const z of [-0.65, 0, 0.65]) under.push(disc(0.075, 0.04, xo, 0.12, z, GREY, 6));   // 下転輪
  }
  under.push(box(1.5, 0.34, 2.5, 0, 0.5, 0, GREY));                       // センターフレーム
  under.push(disc(0.62, 0.14, 0, 0.74, 0, STEEL, 10));                    // 旋回ベアリング
  under.push(box(2.35, 0.5, 0.16, 0, 0.3, -2.05, YEL));                   // ドーザブレード
  for (const sx of [-1, 1]) under.push(box(0.1, 0.12, 0.5, sx * 0.55, 0.28, -1.78, GREY));

  // 旋回体(原点=旋回軸・y=0 が甲板)。キャブは左前、エンジンフードは後ろ
  const plan = [[-1.15, -1.0], [1.15, -1.0], [1.15, 0.9], [1.02, 1.45], [0.6, 1.72], [-0.6, 1.72], [-1.02, 1.45], [-1.15, 0.9]];
  const up = [];
  up.push(prism(plan, 0.0, 0.34, YEL));                                   // 甲板・スカート
  up.push(box(2.2, 0.9, 1.25, 0, 0.8, 0.72, YEL));                        // エンジンフード
  up.push(prism([[-1.17, 1.2], [1.17, 1.2], [1.04, 1.46], [0.61, 1.74], [-0.61, 1.74], [-1.04, 1.46]], 0.05, 1.3, YEL2));   // カウンタウェイト(PC78 は車体と同色)
  up.push(box(1.0, 0.55, 1.2, 0.62, 0.62, -0.1, YEL));                    // 作動油・燃料タンク(右)
  up.push(box(0.5, 0.55, 0.35, BX, 0.3, -0.85, YEL2));                    // ブームフットのブラケット
  up.push(box(0.09, 0.45, 0.09, -0.85, 1.5, 1.0, DARK));                  // 排気管
  // キャブ(左前): ガラスの箱 + 柱4本 + 屋根 + 下のドア板 + ミラー
  up.push(box(1.0, 1.4, 1.15, -0.6, 1.05, -0.43, GLASS));
  for (const [x, z] of [[-1.1, -1.0], [-0.1, -1.0], [-1.1, 0.15], [-0.1, 0.15]]) up.push(box(0.07, 1.4, 0.07, x, 1.05, z, DARK));
  up.push(box(1.16, 0.08, 1.3, -0.6, 1.76, -0.43, YEL));                  // 屋根(ひさし)
  up.push(box(1.02, 0.42, 1.17, -0.6, 0.55, -0.43, YEL2));                // ドア下の板
  up.push(box(0.04, 0.5, 0.04, -1.2, 1.0, -1.02, STEEL));                 // ミラーの支柱
  up.push(box(0.04, 0.14, 0.2, -1.22, 1.3, -1.06, DARK));                 // ミラー

  // ブーム(くの字)。(a,p)=ブーム座標 → 3D は (0, p, -a)
  const boom = [slab(boomOutline(), 0.36, 0, YEL),
    box(0.14, 0.12, 0.2, 0, BOOM_CYL_Q[1], -BOOM_CYL_Q[0], STEEL),        // 下面のシリンダ座
    box(0.14, 0.4, 0.22, 0, 0.8, -ARM_CYL_P[0], STEEL)];                  // 上面のこぶ(アームシリンダの筒側)
  // アーム
  const arm = [slab(ARM_OUT, 0.30, 0, YEL),
    box(0.14, 0.1, 0.24, 0, C_BKT[1], -C_BKT[0], STEEL),                  // バケットシリンダの筒側
    box(0.14, 0.12, 0.2, 0, ARM_CYL_Q[1] - 0.03, -ARM_CYL_Q[0], STEEL)];   // アームシリンダのロッド側
  // バケット: 側板2枚 + 殻(輪郭の背中側に沿った薄い板) + 歯5本 + Hリンクのこぶ
  const bk = [];
  for (const sx of [-1, 1]) bk.push(slab(BKT_OUT, 0.04, sx * 0.385, 0x55585b));
  for (let i = 1; i < BKT_OUT.length - 1; i++) bk.push(seg(BKT_OUT[i], BKT_OUT[i + 1], 0.04, 0.77, 0x6a6d70));
  for (let i = 0; i < 5; i++) bk.push(box(0.09, 0.07, 0.14, -0.31 + i * 0.155, -0.05, -0.86, TOOTH));
  bk.push(box(0.3, 0.1, 0.14, 0, KP[1], -KP[0], STEEL));
  GEO = { under: merge(under), upper: merge(up), boom: merge(boom), arm: merge(arm), bucket: merge(bk) };
  return GEO;
}

// ------------------------------------------------------------ 組み立て
let MATS = null;
function buildMats() {
  if (MATS) return MATS;
  MATS = {
    paint: new THREE.MeshLambertMaterial({ vertexColors: true }),
    barrel: new THREE.MeshLambertMaterial({ color: 0x3a3b3d }),     // シリンダの筒(黒塗り)
    rod: new THREE.MeshLambertMaterial({ color: 0xc4c8cc }),        // ロッド(クロームめっき)
    steel: new THREE.MeshLambertMaterial({ color: 0x4d5155 }),      // リンク
  };
  return MATS;
}

// 単位長のシリンダ(軸が -Z・原点が根元)。長さは scale.z で伸ばす。全台・全本で共有
let CYL_GEO = null, LINK_GEOS = null;
function cylGeo() {
  if (CYL_GEO) return CYL_GEO;
  CYL_GEO = new THREE.CylinderGeometry(1, 1, 1, 8);
  CYL_GEO.rotateX(-Math.PI / 2);          // 軸を -Z へ
  CYL_GEO.translate(0, 0, -0.5);          // z∈[-1,0]
  return CYL_GEO;
}
function linkGeo(len) {
  // 両側2枚のリンク板。ピン中心間が len・両端に 0.05 ずつ出す
  const g = [];
  for (const sx of [-1, 1]) g.push(box(0.04, 0.07, len + 0.1, sx * 0.18, 0, -len / 2, 0));
  return merge(g);
}

// シリンダの筒の長さは、可動域全体での最短長(縮み長)の 0.62 倍。
// 実機は 筒がストロークより少し長く、最大に伸びてもロッドが筒に残る
let CYL_DIM = null;
function cylDims() {
  if (CYL_DIM) return CYL_DIM;
  const range = (lim, fn) => {
    let lo = 1e9, hi = 0;
    for (let i = 0; i <= 40; i++) {
      const v = lim[0] + (lim[1] - lim[0]) * i / 40, l = fn(v);
      lo = Math.min(lo, l); hi = Math.max(hi, l);
    }
    return { lo, hi };
  };
  const len = (c) => Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]);
  const base = { swing: 0, boom: 0.4, arm: -1.2, bucket: -1.2 };
  CYL_DIM = {
    boom: range(LIMITS.boom, (v) => len(solveChain({ ...base, boom: v }).boomCyl)),
    arm: range(LIMITS.arm, (v) => len(solveChain({ ...base, arm: v }).armCyl)),
    bucket: range(LIMITS.bucket, (v) => len(solveChain({ ...base, bucket: v }).bktCyl)),
  };
  return CYL_DIM;
}

export function makeExcavator() {
  const geo = buildGeo(), M = buildMats(), dims = cylDims();
  const group = new THREE.Group();
  const parts = {};
  group.userData.parts = parts;

  group.add(new THREE.Mesh(geo.under, M.paint));

  const swing = new THREE.Group();
  swing.position.y = SWING_Y;
  group.add(swing);
  parts.swing = swing;
  swing.add(new THREE.Mesh(geo.upper, M.paint));

  const boom = new THREE.Group();
  boom.position.set(BX, FOOT[1], -FOOT[0]);
  swing.add(boom);
  boom.add(new THREE.Mesh(geo.boom, M.paint));
  parts.boom = boom;

  const arm = new THREE.Group();
  arm.position.set(0, 0, -L1);
  boom.add(arm);
  arm.add(new THREE.Mesh(geo.arm, M.paint));
  parts.arm = arm;

  const bucket = new THREE.Group();
  bucket.position.set(0, 0, -L2);
  arm.add(bucket);
  bucket.add(new THREE.Mesh(geo.bucket, M.paint));
  parts.bucket = bucket;

  // 歯先。掘る/放す判定の基準点(空のオブジェクト。メッシュには数えない)
  const tip = new THREE.Object3D();
  tip.position.set(0, TIP[1], -TIP[0]);
  bucket.add(tip);
  parts.tip = tip;

  // 油圧シリンダ3本とバケットリンク2本。旋回体の子にして、毎フレーム
  // 両端の点(側面図の u,y)から向きと長さを決める
  if (!LINK_GEOS) LINK_GEOS = { side: linkGeo(LS), h: linkGeo(LH) };
  const mkCyl = (d, r) => {
    const g = new THREE.Group();
    const barrel = new THREE.Mesh(cylGeo(), M.barrel);
    const rod = new THREE.Mesh(cylGeo(), M.rod);
    const bl = d.lo * 0.62;
    barrel.scale.set(r, r, bl);
    rod.scale.set(r * 0.52, r * 0.52, 1);
    rod.position.z = -bl * 0.5;
    g.add(barrel, rod);
    g.position.x = BX;
    swing.add(g);
    return { g, rod, bl };
  };
  const mkLink = (geom) => {
    const m = new THREE.Mesh(geom, M.steel);
    m.position.x = BX;
    swing.add(m);
    return m;
  };
  group.userData.rig = {
    boomC: mkCyl(dims.boom, 0.085), armC: mkCyl(dims.arm, 0.075), bktC: mkCyl(dims.bucket, 0.065),
    side: mkLink(LINK_GEOS.side), h: mkLink(LINK_GEOS.h),
  };
  poseExcavator(group, REST_POSE);
  return group;
}

/** 待機姿勢。歯先が接地面の少し上に来る(従来の初期姿勢と同じ意図)。 */
export const REST_POSE = { swing: 0, boom: 0.30, arm: -1.55, bucket: -0.9 };

function setCyl(c, [P, Q]) {
  const dx = Q[0] - P[0], dy = Q[1] - P[1], D = Math.hypot(dx, dy);
  c.g.position.y = P[1];
  c.g.position.z = -P[0];
  c.g.rotation.x = Math.atan2(dy, dx);
  c.rod.scale.z = Math.max(0.01, D - 0.04 - c.bl * 0.5);    // 筒の中ほどから目玉の手前まで
}
function setLink(m, P, Q) {
  m.position.y = P[1];
  m.position.z = -P[0];
  m.rotation.x = Math.atan2(Q[1] - P[1], Q[0] - P[0]);
}

/**
 * 関節角を設定し、シリンダとリンクを両端のピンに合わせ直す。
 * 角は可動域に丸める。丸めた後の角度を返す(userData.pose にも残す)。
 * swing は旋回(rotation.y)、boom/arm/bucket は側面図の相対角(rad)。
 */
export function poseExcavator(group, pose) {
  const parts = group.userData.parts, rig = group.userData.rig;
  const p = {
    swing: clamp(pose.swing ?? 0, LIMITS.swing), boom: clamp(pose.boom, LIMITS.boom),
    arm: clamp(pose.arm, LIMITS.arm), bucket: clamp(pose.bucket, LIMITS.bucket),
  };
  parts.swing.rotation.y = p.swing;
  parts.boom.rotation.x = p.boom;
  parts.arm.rotation.x = p.arm;
  parts.bucket.rotation.x = p.bucket;
  const c = solveChain(p);
  setCyl(rig.boomC, c.boomCyl);
  setCyl(rig.armC, c.armCyl);
  setCyl(rig.bktC, c.bktCyl);
  setLink(rig.side, c.link.G, c.link.H);
  setLink(rig.h, c.link.H, c.link.K);
  group.userData.pose = p;
  return p;
}

/** バケット(歯・殻)のいちばん低い点の、接地面からの高さ。地面に潜らせない判定に使う。 */
export function lowestY(pose) {
  const c = solveChain(pose);
  let lo = SWING_Y + c.T[1];
  for (const [bu, by] of BKT_OUT) {
    const y = SWING_Y + c.B[1] + bu * Math.sin(c.bktAbs) + by * Math.cos(c.bktAbs);
    if (y < lo) lo = y;
  }
  return lo;
}
/** 歯先の接地面からの高さ。 */
export const tipHeight = (pose) => SWING_Y + solveChain(pose).T[1];

// ------------------------------------------------------------ 待機中の作業サイクル
// 掘る→(アームを引き込みながらバケットを返す)→ブームを上げる→90°旋回→放す→戻す→下ろす。
// 実機の1サイクルは 15〜20 秒(積み込み作業の標準 約 17 秒)。
// 歯先の目標 (u=旋回軸からの前方, y=接地面からの高さ, d=バケットの向き) を
// キーフレームに置き、曲線でなめらかに補間してから ikTip でブーム・アーム・バケット角にする。
// 関節角を直接補間するより、歯先が地面をなぞる軌道を保てる。
export const CYCLE_T = 17.6;
const D2R = Math.PI / 180;
const KEYS = [
  // t,   u,    y,     d(度)
  [0.0, 5.2, 0.50, -100],    // 掘る場所の上で待つ
  [1.3, 5.4, -0.13, -106],   // 歯を地面へ入れる(噛み込み 0.13m)
  [3.0, 4.6, -0.16, -128],   // アームを引き込みながらバケットを起こす
  [4.6, 3.7, -0.15, -160],
  [5.8, 3.1, 0.00, -186],    // 土を抱えて地面を離れる
  [7.4, 3.0, 1.40, -203],    // ブームを上げる
  [10.2, 3.9, 2.10, -200],   // 旋回しながら運ぶ
  [12.0, 4.6, 1.75, -194],   // 放す位置の上
  [13.0, 4.9, 1.55, -125],   // バケットを開いて土を落とす
  [14.2, 4.8, 1.60, -118],
  [15.8, 5.0, 1.00, -108],   // 戻りながら下ろす
];
const SW_OUT = [6.0, 10.4], SW_BACK = [14.2, 17.4], SW_MAX = Math.PI / 2;
const smoother = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10); };

function hermite(k, t) {
  // 周期つきの Catmull-Rom(時間が不等間隔なので接線は 時間で割る)
  const n = k.length;
  t = ((t % CYCLE_T) + CYCLE_T) % CYCLE_T;
  let i = 0;
  while (i < n - 1 && t >= k[i + 1][0]) i++;
  const at = (j) => {
    const w = Math.floor(j / n), r = ((j % n) + n) % n;
    return [k[r][0] + w * CYCLE_T, k[r][1], k[r][2], k[r][3] * D2R];
  };
  const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
  const h = p2[0] - p1[0], s = (t - p1[0]) / h;
  const s2 = s * s, s3 = s2 * s;
  const out = [];
  for (let c = 1; c <= 3; c++) {
    const m1 = (p2[c] - p0[c]) / (p2[0] - p0[0]) * h;
    const m2 = (p3[c] - p1[c]) / (p3[0] - p1[0]) * h;
    out.push((2 * s3 - 3 * s2 + 1) * p1[c] + (s3 - 2 * s2 + s) * m1 + (-2 * s3 + 3 * s2) * p2[c] + (s3 - s2) * m2);
  }
  return out;
}

/**
 * 時刻 t(秒)の姿勢。dy は掘る場所の地面の高さの差(機体の接地面より何 m 高いか)。
 * dir は旋回の向き(±1)。バケットのどこも接地面より 0.2m 以上は潜らせない
 * (地面は掘れないので、潜ると埋まって見える。従来は歯先が 0.21m まで噛んでいた)。
 */
export function excavatorCycle(t, dy = 0, dir = 1) {
  const [u, y, d] = hermite(KEYS, t);
  let yy = y + dy;
  let pose;
  for (let it = 0; it < 3; it++) {
    pose = ikTip(u, yy, d);
    const deficit = (-0.2 + dy) - lowestY(pose);
    if (deficit <= 0) break;
    yy += deficit;
  }
  const tt = ((t % CYCLE_T) + CYCLE_T) % CYCLE_T;
  const sw = smoother((tt - SW_OUT[0]) / (SW_OUT[1] - SW_OUT[0])) - smoother((tt - SW_BACK[0]) / (SW_BACK[1] - SW_BACK[0]));
  pose.swing = sw * SW_MAX * dir;
  return pose;
}

// ------------------------------------------------------------ 計測
/** 1台のメッシュ数と三角形数(重さの目安)。 */
export function excavatorStats(group) {
  let meshes = 0, triangles = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry;
    triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return { meshes, triangles };
}
