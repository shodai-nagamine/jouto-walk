// ボクセル化の道具。こどもの国を「細かい箱の積み重ね」で描くために使う。
//
// - voxelizeAnimal(group): agy の動物(球・円柱・カプセルの組み合わせ)を、同じ parts
//   (脚・頭・尾の回転の付け根)を保ったまま、箱の集まりに置き換える。
// - VoxelBuilder: 箱を積んで、外から見える面だけの 1 枚のジオメトリにする。
// - 色は箱ごとにわずかに揺らして、手で積んだような風合いにする。
import * as THREE from './lib/three.module.js';

/** 整数の座標から決まる 0..1 の値(箱ごとの色の揺らぎ用) */
export function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const FACES = [
  // 法線, 隣の向き, 4 頂点(単位立方体の角)
  [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
  [[-1, 0, 0], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
  [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
  [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [[0, 0, 1], [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]],
  [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
];
// 面の向きごとの明るさ(光が弱くても箱の形が読めるように、少しだけ焼き込む)
const SHADE = [0.9, 0.86, 1.0, 0.62, 0.94, 0.8];

/** 箱を積んで面だけのジオメトリを作る。key = 整数座標、値 = 0xRRGGBB */
export class VoxelBuilder {
  constructor(size, origin = [0, 0, 0]) {
    this.s = size; this.o = origin;
    this.map = new Map();
  }
  static key(x, y, z) { return `${x},${y},${z}`; }
  set(x, y, z, rgb) { this.map.set(VoxelBuilder.key(x, y, z), [x, y, z, rgb]); }
  has(x, y, z) { return this.map.has(VoxelBuilder.key(x, y, z)); }
  get size() { return this.map.size; }
  /** @param jitter 色の揺らぎ(0..1) */
  build(jitter = 0.07) {
    const pos = [], nor = [], col = [], idx = [];
    const c = new THREE.Color();
    const { s, o } = this;
    for (const [x, y, z, rgb] of this.map.values()) {
      c.setHex(rgb);
      const j = 1 + (hash3(x, y, z) - 0.5) * 2 * jitter;
      FACES.forEach(([n, quad], f) => {
        if (this.has(x + n[0], y + n[1], z + n[2])) return;
        const base = pos.length / 3;
        const k = j * SHADE[f];
        for (const [qx, qy, qz] of quad) {
          pos.push(o[0] + (x + qx) * s, o[1] + (y + qy) * s, o[2] + (z + qz) * s);
          nor.push(n[0], n[1], n[2]);
          col.push(c.r * k, c.g * k, c.b * k);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** 頂点色で塗る共通の材質 */
export const voxelMat = new THREE.MeshLambertMaterial({ vertexColors: true });

// ------------------------------------------------ 立体の中か(メッシュの local 座標で)
function insideGeo(geo, x, y, z) {
  const p = geo.parameters ?? {};
  switch (geo.type) {
    case 'BoxGeometry':
      return Math.abs(x) <= p.width / 2 && Math.abs(y) <= p.height / 2 && Math.abs(z) <= p.depth / 2;
    case 'SphereGeometry': {
      const r = Math.hypot(x, y, z);
      if (r > p.radius) return false;
      const t0 = p.thetaStart ?? 0, tl = p.thetaLength ?? Math.PI;
      if (tl < Math.PI - 1e-3 || t0 > 1e-3) {
        const th = Math.acos(Math.max(-1, Math.min(1, y / (r || 1))));
        if (th < t0 || th > t0 + tl) return false;
      }
      return true;
    }
    case 'CylinderGeometry':
    case 'ConeGeometry': {
      const h = p.height;
      if (Math.abs(y) > h / 2) return false;
      const rt = geo.type === 'ConeGeometry' ? 0 : p.radiusTop, rb = geo.type === 'ConeGeometry' ? p.radius : p.radiusBottom;
      const t = (y + h / 2) / h;
      return Math.hypot(x, z) <= rb + (rt - rb) * t;
    }
    case 'CapsuleGeometry': {
      const L = (p.height ?? p.length ?? 0) / 2;
      const cy = Math.max(-L, Math.min(L, y));
      return Math.hypot(x, y - cy, z) <= p.radius;
    }
    case 'TorusGeometry': {
      const a = Math.atan2(y, x), arc = p.arc ?? Math.PI * 2;
      if ((a < 0 ? a + Math.PI * 2 : a) > arc) return false;
      return Math.hypot(Math.hypot(x, y) - p.radius, z) <= p.tube;
    }
    default: {
      geo.boundingBox ?? geo.computeBoundingBox();
      return geo.boundingBox.containsPoint(new THREE.Vector3(x, y, z));
    }
  }
}

/**
 * 動物の Group を同じ形の箱の集まりに置き換える(元の Group をそのまま書き換えて返す)。
 * 原点=足の裏・parts の付け根の位置は変えないので、歩かせ方はそのまま使える。
 * @param per 体高を何個の箱で積むか
 */
export function voxelizeAnimal(group, per = 34) {
  group.updateMatrixWorld(true);
  const parts = group.userData.parts ?? {};
  const pivots = new Set(Object.values(parts).filter(Boolean));
  const meshes = [];
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.boundingBox ?? o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(tmp);
    let owner = o.parent;
    while (owner && owner !== group && !pivots.has(owner)) owner = owner.parent;
    const sz = tmp.getSize(new THREE.Vector3());
    meshes.push({
      o, owner: owner ?? group, inv: o.matrixWorld.clone().invert(), bb: tmp.clone(),
      vol: sz.x * sz.y * sz.z, small: Math.min(sz.x, sz.y, sz.z),
      rgb: o.material?.color?.getHex() ?? 0x888888,
    });
  });
  const H = box.max.y - box.min.y;
  const s = Math.max(H / per, 0.012);
  const lo = box.min, hi = box.max;
  const i0 = Math.floor(lo.x / s), i1 = Math.ceil(hi.x / s);
  const j0 = Math.floor(lo.y / s), j1 = Math.ceil(hi.y / s);
  const k0 = Math.floor(lo.z / s), k1 = Math.ceil(hi.z / s);
  const builders = new Map();
  const v = new THREE.Vector3();
  const offs = [[0, 0, 0], [-1, -1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1]];
  for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) for (let k = k0; k < k1; k++) {
    const cx = (i + 0.5) * s, cy = (j + 0.5) * s, cz = (k + 0.5) * s;
    let best = null;
    for (const m of meshes) {
      if (best && m.vol >= best.vol) continue;
      const pad = s * 0.5;
      if (cx < m.bb.min.x - pad || cx > m.bb.max.x + pad || cy < m.bb.min.y - pad || cy > m.bb.max.y + pad ||
        cz < m.bb.min.z - pad || cz > m.bb.max.z + pad) continue;
      // 細い部品(目・角・斑点)は箱の角も見て、取りこぼさない
      const n = m.small < s * 1.6 ? offs.length : 1;
      for (let q = 0; q < n; q++) {
        const [a, b, c] = offs[q];
        v.set(cx + a * s * 0.35, cy + b * s * 0.35, cz + c * s * 0.35).applyMatrix4(m.inv);
        if (insideGeo(m.o.geometry, v.x, v.y, v.z)) { best = m; break; }
      }
    }
    if (!best) continue;
    if (cy < 0) continue;                // 足の裏より下は削る
    let b = builders.get(best.owner);
    if (!b) builders.set(best.owner, (b = new VoxelBuilder(s)));
    b.set(i, j, k, best.rgb);
  }
  // 元のメッシュを外し、持ち主(付け根)ごとに箱のメッシュを付ける
  for (const m of meshes) m.o.parent.remove(m.o);
  for (const [owner, b] of builders) {
    const mesh = new THREE.Mesh(b.build(0.08), voxelMat);
    // ジオメトリは group の座標で作ったので、付け根の座標に戻す
    owner.updateMatrixWorld(true);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(owner.matrixWorld).invert();
    mesh.castShadow = true; mesh.receiveShadow = true;
    owner.add(mesh);
  }
  group.userData.voxel = s;
  return group;
}

/** 木を 1 本、箱で組む(幹+いくつかの球を合わせた樹冠) */
export function voxelTree(seed, s = 0.4) {
  const b = new VoxelBuilder(s);
  const rnd = (n) => hash3(seed, n, 7);
  const th = Math.round(2.6 / s + rnd(1) * 3);
  for (let y = 0; y < th; y++) for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1]]) b.set(x, y, z, 0x6e5038);
  const blobs = [[0.5, th * s + 1.6, 0.5, 2.3]];
  for (let n = 0; n < 4; n++) {
    const a = rnd(n + 2) * 6.28;
    blobs.push([0.5 + Math.cos(a) * 1.5, th * s + 0.9 + rnd(n + 9) * 1.4, 0.5 + Math.sin(a) * 1.5, 1.3 + rnd(n + 5) * 0.6]);
  }
  const hue = 0.25 + rnd(20) * 0.08, base = new THREE.Color();
  for (const [bx, by, bz, r] of blobs) {
    const R = Math.ceil(r / s);
    const ci = Math.round(bx / s), cj = Math.round(by / s), ck = Math.round(bz / s);
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) {
      const d = Math.hypot(i, j * 1.15, k) * s;
      if (d > r - hash3(i + ci, j + cj, k + ck) * s * 1.2) continue;
      // 上ほど明るく(光が当たる側)
      const l = 0.22 + 0.14 * Math.max(0, Math.min(1, (j / R + 1) / 2)) + hash3(i, j, k + seed) * 0.05;
      b.set(ci + i, cj + j, ck + k, base.setHSL(hue, 0.5, l).getHex());
    }
  }
  return b.build(0.05);
}
