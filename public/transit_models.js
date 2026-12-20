// 時刻表で走らせる車両の形(main.js の stepTrainLive / stepLiveBuses から使う)。
// 向き: +z が進行方向の前。原点は車両の床下中央(バス)・桁の上(列車)。
//
// 軽さのため、1台 = メッシュ1つ。色は頂点色で持ち、形は1回だけ作って
// 全車両で共有する(列車 約20本・バス 約20台が同時に出る)。
// 写真: ゆいレール1000形は Wikimedia Commons(CC0)の 1207 号車ほか、
// 沖縄バスは Mapillary の那覇バスターミナル前(CC BY-SA)、東陽バスは Commons の車両写真を見て色を決めた。
import * as THREE from './lib/three.module.js';

// ---- 面を貯めて、最後に1つの BufferGeometry にまとめる小さな道具
class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.mirror = false; }
  /** 外から見て反時計回りの頂点(THREE.Vector3 でなく [x,y,z])で三角形を出す */
  tri(a, b, c, col) {
    if (this.mirror) { a = [a[0], a[1], -a[2]]; b = [b[0], b[1], -b[2]]; c = [c[0], c[1], -c[2]]; [b, c] = [c, b]; }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = new THREE.Color(col);
    for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.n.push(nx, ny, nz); this.c.push(k.r, k.g, k.b); }
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /** 凸多角形(扇) */
  poly(pts, col) { for (let i = 1; i < pts.length - 1; i++) this.tri(pts[0], pts[i], pts[i + 1], col); }
  box(cx, cy, cz, w, h, d, col) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col);   // +x
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col);   // -x
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col);   // +y
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col);   // -y
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col);   // +z
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col);   // -z
  }
  /** x 軸まわりの円柱(タイヤ)。cx は中心、len は軸方向の長さ */
  wheel(cx, cy, cz, r, len, col, hub) {
    const N = 10, x0 = cx - len / 2, x1 = cx + len / 2;
    const ring = (x, rr) => Array.from({ length: N }, (_, i) => {
      const a = i / N * Math.PI * 2; return [x, cy + Math.cos(a) * rr, cz + Math.sin(a) * rr];
    });
    const A = ring(x0, r), B = ring(x1, r);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; this.quad(A[i], A[j], B[j], B[i], col); }
    const side = cx > 0 ? 1 : -1;      // 外側の面にホイールを描く
    const cap = (side > 0 ? ring(x1 + 0.001, r * 0.62) : ring(x0 - 0.001, r * 0.62));
    this.poly(side > 0 ? cap : cap.slice().reverse(), hub);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    g.userData.tris = this.p.length / 9;
    g.dispose = () => {};            // 共有物。disposeTree に捨てられても GPU から消さない
    return g;
  }
}

// 全車両で1つのマテリアル(頂点色)。disposeTree はこれを捨てない
const VMAT = new THREE.MeshLambertMaterial({ vertexColors: true });
VMAT.userData.shared = true;

// ================================================================ ゆいレール 1000形
// 写真(Commons 1207): 上半分が白に近い銀、その下に赤い帯、帯より下は濃いグレー(桁をまたぐ台車カバー)。
// 前面は黒い大きな曲面ガラスで、丸く後ろへ傾く。
const Y = {
  white: 0xeceae4, red: 0xd9262c, dark: 0x565a63, glass: 0x2a3644, wind: 0x161c24,
  door: 0xc4c7cb, roof: 0xb7babe, gang: 0x4a4e54, lamp: 0xfff1bd, disp: 0xff8a1f,
};
const CAR_L = 13.4, HW = 1.45;       // 車体長 / 半幅(幅 2.9m)

/** 1両ぶん。先頭側(+z)が前面、後ろ側は連結(幌)。mirror=true で前後を逆にする(後ろの車両の先端用) */
function addCar(m, cz, nose, mirror, tail) {
  m.mirror = mirror;
  const zr = cz + (mirror ? -1 : 1) * 0;            // 見た目の位置は mirror 側で反転するので素のまま
  const L = CAR_L / 2;
  // 断面(x は半幅の倍率, y)。下から: 台車カバー下端 → 帯の下 → 帯の上 → 肩 → 屋根の端 → 屋根の中央
  const ring = (s, roof, bot) => [
    [0.74 * s, bot], [0.97 * s, -0.68], [1.0 * s, -0.68], [1.0 * s, -0.2], [1.0 * s, Math.min(1.1, roof - 0.3)],
    [0.82 * s, roof - 0.1], [0.0, roof],
  ];
  // 各区間(ring[i]→ring[i+1])の色
  const cols = [Y.dark, Y.dark, Y.red, Y.white, Y.white, Y.white];
  const st = [];        // 断面の並び(前=+z から後ろへ)
  const E = (e, s, roof, bot) => st.push({ z: L - e, r: ring(s, roof, bot) });
  if (nose) { E(0, 0.80, 1.00, -1.15); E(0.3, 0.89, 1.38, -1.3); E(1.0, 0.97, 1.62, -1.5); E(2.0, 1.0, 1.72, -1.6); }
  else E(0, 1.0, 1.72, -1.6);
  st.push({ z: -L, r: ring(1.0, 1.72, -1.6) });
  const P = (r, i, side, z) => [HW * r[i][0] * side, r[i][1], cz + z];
  for (let k = 0; k < st.length - 1; k++) {
    const a = st[k], b = st[k + 1];
    for (let i = 0; i < 6; i++) {
      // +x 側(外向きは +x 方向)と -x 側
      m.quad(P(a.r, i, 1, a.z), P(b.r, i, 1, b.z), P(b.r, i + 1, 1, b.z), P(a.r, i + 1, 1, a.z), cols[i]);
      m.quad(P(a.r, i + 1, -1, a.z), P(b.r, i + 1, -1, b.z), P(b.r, i, -1, b.z), P(a.r, i, -1, a.z), cols[i]);
    }
  }
  // 底
  const f0 = st[0].r, fe = st[st.length - 1].r;
  // 前面(または連結側の妻面)
  const cap = (s, z, front) => {
    const r = s.r, sg = front ? 1 : -1;
    const Q = (i, side) => [HW * r[i][0] * side, r[i][1], cz + z];
    const quadF = (a, b, c, d, col) => (front ? m.quad(a, b, c, d, col) : m.quad(d, c, b, a, col));
    // 前から見て右が -x。front 時 反時計回り = (+x 側が左)
    if (!front) {   // 連結側は幌でふさぐ(1枚の多角形)
      const o = [Q(0, -1), Q(0, 1), Q(1, 1), Q(2, 1), Q(3, 1), Q(4, 1), Q(5, 1), Q(6, 1), Q(5, -1), Q(4, -1), Q(3, -1), Q(2, -1), Q(1, -1)];
      m.poly(o.reverse(), Y.gang);
      return sg;
    }
    quadF(Q(0, -1), Q(0, 1), Q(1, 1), Q(1, -1), Y.dark);                     // 下の黒い部分
    quadF(Q(1, -1), Q(1, 1), Q(3, 1), Q(3, -1), Y.red);
    {
      // 大きな前面ガラス(黒)。帯の上から屋根の端まで
      m.poly([Q(3, -1), Q(3, 1), Q(4, 1), Q(5, 1), Q(6, 1), Q(5, -1), Q(4, -1)], Y.wind);
    }
    return sg;
  };
  void f0; void fe;
  // 先端(前面) と 連結側(後ろの妻面)
  cap(st[0], st[0].z, true);
  cap(st[st.length - 1], -L, false);
  // 屋根の上の機器
  m.box(0, 1.8, cz - 0.5, 1.5, 0.16, 6.0, Y.roof);
  // ---- 側面の窓とドア(両側)
  for (const sd of [1, -1]) {
    const x = sd * (HW + 0.012);
    const wy0 = 0.2, wy1 = 1.0;
    const winZ = [[-6.3, -4.25], [-2.65, -0.3], [0.15, 1.75], [3.05, 4.4]];
    const doorZ = [[-4.15, -2.75], [1.85, 3.0]];
    const q = (z0, z1, y0, y1, col) => {
      const a = [x, y0, cz + z0], b = [x, y0, cz + z1], c = [x, y1, cz + z1], d = [x, y1, cz + z0];
      sd > 0 ? m.quad(b, a, d, c, col) : m.quad(a, b, c, d, col);
    };
    for (const [z0, z1] of winZ) q(z0, z1, wy0, wy1, Y.glass);
    for (const [z0, z1] of doorZ) { q(z0, z1, -0.6, 1.2, Y.door); q(z0 + 0.15, z1 - 0.15, 0.2, 1.0, Y.glass); }
  }
  // 前面の細部(ヘッドライト・行先表示)
  if (nose) {
    const z = cz + st[0].z + 0.02;
    m.box(HW * 0.55, -0.5, z, 0.3, 0.14, 0.05, Y.lamp);
    m.box(-HW * 0.55, -0.5, z, 0.3, 0.14, 0.05, Y.lamp);
    // 行先表示(ガラス上部・橙)
    m.box(0, 0.78, z - 0.02, 1.3, 0.2, 0.04, Y.disp);
    // 車体前面の赤い帯の上に小さな会社マーク(白)
    m.box(0, -0.4, z, 0.45, 0.12, 0.05, Y.white);
  }
  void zr; void tail;
}

function buildTrainGeometry() {
  const m = new Mesher();
  addCar(m, 7.2, true, false);          // 先頭車(+z 端が前面)
  m.mirror = false;
  addCar(m, 7.2, true, true);          // 後ろの車両(-z 端が前面)
  m.mirror = false;
  // 車両の間の幌
  m.box(0, 0.35, 0, 2.5, 2.7, 1.04, Y.gang);
  return m.geometry();
}

let trainGeo = null;
/** ゆいレールの車両(2両編成。座席は前寄りの車両の中ほど z=+7.2) */
export function makeYuiTrain() {
  trainGeo ??= buildTrainGeometry();
  const mesh = new THREE.Mesh(trainGeo, VMAT);
  mesh.castShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

// ================================================================ バス
// 沖縄バス: 写真(Mapillary 那覇BT前)では白い車体に青い帯・斜めの青い線、前面は青。
// 東陽バス: 写真(Commons)ではクリーム色の車体に橙と緑の帯。
const LIVERY = {
  oki: { body: 0xeef0f2, a: 0x1a5fb4, b: 0x1a5fb4, front: 0x1a5fb4 },
  toyo: { body: 0xf1ead6, a: 0xe8601c, b: 0x2e9a47, front: 0xf1ead6 },
};
const B = { glass: 0x32424f, wind: 0x1e2a34, dark: 0x4a4e52, tire: 0x17191a, hub: 0xb4b8bc, lamp: 0xfff1bd, tail: 0xc02020, disp: 0xffa030, door: 0x2c3a44 };

function buildBusGeometry(L) {
  const m = new Mesher();
  const W = 1.25, LEN = 10.5 / 2, z0 = -LEN, z1 = LEN;
  // 断面: 下端 → 肩 → 屋根の端 → 中央
  const ring = [[1.1, 0.42], [W, 0.55], [W, 2.78], [1.08, 3.08], [0, 3.1]];
  const side = (i) => [[W, 0, 0], [W, 0, 0]][0] && 0;   // 未使用
  void side;
  const cs = [L.a, L.body, L.body, L.body];           // 下の帯(橙/青)は後で上に貼る。ここは地色
  const P = (i, s, z) => [ring[i][0] * s, ring[i][1], z];
  for (let i = 0; i < 4; i++) {
    m.quad(P(i, 1, z1), P(i, 1, z0), P(i + 1, 1, z0), P(i + 1, 1, z1), L.body);
    m.quad(P(i + 1, -1, z1), P(i + 1, -1, z0), P(i, -1, z0), P(i, -1, z1), L.body);
  }
  void cs;
  // 底
  m.quad([-1.1, 0.42, z0], [1.1, 0.42, z0], [1.1, 0.42, z1], [-1.1, 0.42, z1], B.dark);
  // 前面(少し傾いた大きなフロントガラス)・後面
  const fr = (z, front) => {
    const qf = (a, b, c, d, col) => (front ? m.quad(a, b, c, d, col) : m.quad(d, c, b, a, col));
    qf([-1.1, 0.42, z], [1.1, 0.42, z], [W, 0.55, z], [-W, 0.55, z], B.dark);
    qf([-W, 0.55, z], [W, 0.55, z], [W, 1.0, z], [-W, 1.0, z], front ? L.front : L.body);   // バンパー〜下
    qf([-W, 1.0, z], [W, 1.0, z], [W, 2.55, z], [-W, 2.55, z], front ? B.wind : B.glass);   // 窓
    qf([-W, 2.55, z], [W, 2.55, z], [W, 2.78, z], [-W, 2.78, z], front ? L.front : L.body); // 行先表示の枠
    qf([-W, 2.78, z], [W, 2.78, z], [1.08, 3.08, z], [-1.08, 3.08, z], L.body);
    (front ? m.tri : (a, b, c, col) => m.tri(c, b, a, col)).call(m, [-1.08, 3.08, z], [1.08, 3.08, z], [0, 3.1, z], L.body);
  };
  fr(z1, true); fr(z0, false);
  // 前面の細部
  m.box(0, 2.67, z1 + 0.02, 1.9, 0.17, 0.04, B.dark);        // 行先表示の窓
  m.box(0, 2.67, z1 + 0.04, 1.5, 0.09, 0.02, B.disp);        // 橙の文字
  m.box(-0.9, 0.78, z1 + 0.02, 0.32, 0.18, 0.04, B.lamp);
  m.box(0.9, 0.78, z1 + 0.02, 0.32, 0.18, 0.04, B.lamp);
  m.box(-0.95, 0.78, z0 - 0.02, 0.3, 0.16, 0.04, B.tail);
  m.box(0.95, 0.78, z0 - 0.02, 0.3, 0.16, 0.04, B.tail);
  // 側面(左側=ドア側が +x。日本は左側通行)
  for (const sd of [1, -1]) {
    const x = sd * (W + 0.012);
    const q = (za, zb, y0, y1, col) => {
      const a = [x, y0, za], b = [x, y0, zb], c = [x, y1, zb], d = [x, y1, za];
      sd > 0 ? m.quad(b, a, d, c, col) : m.quad(a, b, c, d, col);
    };
    // 下の帯(橙+緑 / 青)と窓の下の線
    q(z0 + 0.3, z1 - 0.3, 0.75, 1.0, L.a);
    if (L.b !== L.a) q(z0 + 0.3, z1 - 0.3, 0.6, 0.75, L.b);
    else q(z0 + 0.3, z1 - 0.3, 2.62, 2.78, L.a);                 // 沖縄バスは上にも青い縁
    // 沖縄バス風の斜めの帯(後ろ寄り)
    if (L === LIVERY.oki) {
      const t = (za, zb) => {
        const a = [x, 0.55, za], b = [x, 0.55, zb], c = [x, 1.0, zb - 0.5], d = [x, 1.0, za - 0.5];
        sd > 0 ? m.quad(b, a, d, c, L.a) : m.quad(a, b, c, d, L.a);
      };
      t(-3.6, -3.2); t(-4.3, -3.9);
    }
    // 窓(ドアと柱で区切る)
    const ys = [1.15, 2.5];
    const wins = sd > 0
      ? [[3.3, 4.0], [-0.4, -0.2], [0.1, 1.0], [-3.7, -1.9], [-1.8, -0.5]]   // +x 側はドアがあるぶん欠ける
      : [[-4.9, -3.4], [-3.3, -1.8], [-1.7, -0.2], [-0.1, 1.4], [1.5, 3.0], [3.1, 4.7]];
    for (const [za, zb] of wins) q(za, zb, ys[0], ys[1], B.glass);
    if (sd > 0) {
      // 前ドア(前降り)と中ドア。折戸のガラス
      q(4.05, 5.0, 0.62, 2.5, B.door); q(4.18, 4.9, 1.0, 2.45, B.glass);
      q(1.15, 2.1, 0.62, 2.5, B.door); q(1.28, 2.0, 1.0, 2.45, B.glass);
      // ドアの間の窓
      q(2.2, 3.2, ys[0], ys[1], B.glass);
      q(-0.4, 1.0, ys[0], ys[1], B.glass);
    } else {
      // 右側(運転席側)の細工は無し
    }
    // ホイールアーチ(暗い半円)と車輪
    for (const wz of [3.3, -2.7]) {
      const pts = [];
      for (let k = 0; k <= 6; k++) { const a = Math.PI * k / 6; pts.push([x + sd * 0.001, 0.52 + Math.sin(a) * 0.66, wz + Math.cos(a) * 0.66]); }
      sd > 0 ? m.poly(pts.slice().reverse(), B.dark) : m.poly(pts, B.dark);
      m.wheel(sd * 1.2, 0.52, wz, 0.52, 0.34, B.tire, B.hub);
    }
  }
  // 屋根の上のクーラー
  m.box(0, 3.18, -1.5, 1.6, 0.16, 3.0, 0xc8cbce);
  return m.geometry();
}

const busGeo = {};
/** 路線バス(会社ごとの色)。東陽バスは橙と緑のクリーム色、ほかは沖縄バス(青) */
export function makeLiveBus(op = '') {
  const key = op.includes('東陽') ? 'toyo' : 'oki';
  busGeo[key] ??= buildBusGeometry(LIVERY[key]);
  const mesh = new THREE.Mesh(busGeo[key], VMAT);
  mesh.castShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

/** 三角形の数(確認用) */
export function transitTriCounts() {
  trainGeo ??= buildTrainGeometry();
  for (const [k, v] of Object.entries(LIVERY)) busGeo[k] ??= buildBusGeometry(v);
  return { train: trainGeo.userData.tris, busOki: busGeo.oki.userData.tris, busToyo: busGeo.toyo.userData.tris };
}
