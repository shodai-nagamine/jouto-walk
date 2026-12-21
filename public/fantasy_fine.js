// 足元の地形だけ細かい箱にする(竜とたまごの森 用)。
// こどもの国の箱の地形は横 2m・高さ 0.5m。主人公(または竜)のまわり R m の四角だけ、
// 横 1m・高さ 0.25m の箱で組み直し、その四角の中の粗い地形はシェーダーで描かない(穴をあける)。
// 色は地面の絵(0.5m/画素)から取るので、園路のふちも 2m 刻みより細かく出る。
// 主人公が 12m 動くたびに作り直す(1 回 1 万数千本の柱、スマホでも数十 ms)。
import * as THREE from './lib/three.module.js';
import { hash3 } from './voxel.js';

export function createFineGround({ kodomo, scene, R = 56 }) {
  const G = kodomo.voxelGrid(), B = kodomo.bounds();
  if (!G) return { update() {}, groundAt: () => null };
  const FC = 1, FH = 0.25, PX = 2;   // 地面の絵は 1m に 2 画素
  const mc = kodomo.mapImage(), W = mc.width, HH = mc.height;
  const img = mc.getContext('2d').getImageData(0, 0, W, HH).data;
  const pond = G.pond;

  // 粗い地形に穴をあける材質
  const hole = { value: new THREE.Vector4(0, 0, 0, 0) };
  const coarseMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  coarseMat.onBeforeCompile = (sh) => {
    sh.uniforms.uHole = hole;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWxz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWxz = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWxz;\nuniform vec4 uHole;')
      .replace('void main() {', 'void main() {\n  if (vWxz.x > uHole.x && vWxz.x < uHole.z && vWxz.y > uHole.y && vWxz.y < uHole.w) discard;');
  };
  for (const m of G.meshes) m.material = coarseMat;

  const fineMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  let mesh = null, cur = null;   // cur = { x0, z0, n, m, h:Float32Array }

  function height(x, z) {
    const q = ((x - pond.cx) / (pond.rx * 1.08)) ** 2 + ((z - pond.cz) / (pond.rz * 1.08)) ** 2;
    if (q < 1) return Math.floor(pond.level / FH) * FH;
    return Math.round(kodomo.smoothGround(x, z) / FH) * FH;
  }
  function color(x, z) {
    const q = ((x - pond.cx) / (pond.rx * 1.08)) ** 2 + ((z - pond.cz) / (pond.rz * 1.08)) ** 2;
    if (q < 1) return 0x4e8aa0;
    const px = Math.min(W - 1, Math.max(0, Math.round((x - G.x0) * PX))), pz = Math.min(HH - 1, Math.max(0, Math.round((z - G.z0) * PX)));
    const o = (pz * W + px) * 4;
    return (img[o] << 16) | (img[o + 1] << 8) | img[o + 2];
  }

  function build(cx, cz) {
    // 2m の格子にそろえた四角(粗い地形の箱の境目と合わせる)
    const x0 = Math.max(G.x0, G.x0 + Math.floor((cx - R - G.x0) / 2) * 2), z0 = Math.max(G.z0, G.z0 + Math.floor((cz - R - G.z0) / 2) * 2);
    const x1 = Math.min(G.x0 + G.nx * 2, x0 + R * 2), z1 = Math.min(G.z0 + G.nz * 2, z0 + R * 2);
    const n = Math.round((x1 - x0) / FC), m = Math.round((z1 - z0) / FC);
    // 1 まわり外まで高さを持つ(側面を出すか決めるため)
    const h = new Float32Array((n + 2) * (m + 2)), rgb = new Uint32Array(n * m);
    for (let k = -1; k <= m; k++) for (let i = -1; i <= n; i++) {
      const x = x0 + (i + 0.5) * FC, z = z0 + (k + 0.5) * FC;
      h[(k + 1) * (n + 2) + i + 1] = height(x, z);
      if (i >= 0 && k >= 0 && i < n && k < m) rgb[k * n + i] = color(x, z);
    }
    const cells = n * m;
    const pos = [], nor = [], col = [], idx = [];
    const c = new THREE.Color(), side = new THREE.Color();
    const quad = (ax, ay, az, bx, by, bz, cx_, cy_, cz_, dx, dy, dz, nx, ny, nz, r, g, b) => {
      const base = pos.length / 3;
      pos.push(ax, ay, az, bx, by, bz, cx_, cy_, cz_, dx, dy, dz);
      for (let t = 0; t < 4; t++) { nor.push(nx, ny, nz); col.push(r, g, b); }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) {
      const y = h[(k + 1) * (n + 2) + i + 1];
      const xa = x0 + i * FC, xb = xa + FC, za = z0 + k * FC, zb = za + FC;
      const gi = Math.round(xa), gk = Math.round(za);
      const j = 1 + (hash3(gi, gk, 7) - 0.5) * 0.14;
      c.setHex(rgb[k * n + i]);
      quad(xa, y, zb, xb, y, zb, xb, y, za, xa, y, za, 0, 1, 0, c.r * j, c.g * j, c.b * j);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const hn = h[(k + 1 + dz) * (n + 2) + i + 1 + dx];
        if (hn >= y) continue;
        const f = dx ? 0.82 : 0.7;
        for (let yy = y; yy > hn + 1e-3; yy -= FH) {
          const y1 = Math.max(hn, yy - FH);
          if (yy === y) side.copy(c).multiplyScalar(f * j);
          else side.setHex(0x8a6a48).multiplyScalar(f * (0.9 + hash3(gi, Math.round(yy * 4), gk) * 0.2));
          if (dx === 1) quad(xb, y1, zb, xb, y1, za, xb, yy, za, xb, yy, zb, 1, 0, 0, side.r, side.g, side.b);
          else if (dx === -1) quad(xa, y1, za, xa, y1, zb, xa, yy, zb, xa, yy, za, -1, 0, 0, side.r, side.g, side.b);
          else if (dz === 1) quad(xa, y1, zb, xb, y1, zb, xb, yy, zb, xa, yy, zb, 0, 0, 1, side.r, side.g, side.b);
          else quad(xb, y1, za, xa, y1, za, xa, yy, za, xb, yy, za, 0, 0, -1, side.r, side.g, side.b);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
    mesh = new THREE.Mesh(geo, fineMat); mesh.receiveShadow = true;
    scene.add(mesh);
    cur = { x0, z0, n, m, h, cx, cz, cells };
    hole.value.set(x0 + 0.01, z0 + 0.01, x1 - 0.01, z1 - 0.01);
  }

  return {
    /** 中心が 12m 以上ずれたら作り直す */
    update(x, z) {
      if (x < B.minx || x > B.maxx || z < B.minz || z > B.maxz) return;
      if (!cur || Math.abs(x - cur.cx) > 12 || Math.abs(z - cur.cz) > 12) build(x, z);
    },
    /** 細かい地形の上面(四角の外は null) */
    groundAt(x, z) {
      if (!cur) return null;
      const i = Math.floor((x - cur.x0) / FC), k = Math.floor((z - cur.z0) / FC);
      if (i < 0 || k < 0 || i >= cur.n || k >= cur.m) return null;
      return cur.h[(k + 1) * (cur.n + 2) + i + 1];
    },
  };
}
