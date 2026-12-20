// ボクセル那覇空港: data/naha_airport.json(tools/build_naha_airport.py が OSM から作る)を
// 箱の積み重ねで組む。地面は 3m 角のセル、建物は 2m の箱。
//   - 地面: 陸 = 高さ 3m・海 = 0m の 2 段。滑走路の白線・誘導路の黄線もセルの色
//   - 建物: ターミナル(ガラスと白い屋根)・立体駐車場・格納庫・管制塔(高さは推定)
// 共通部品は voxel.js(VoxelBuilder / voxelMat / hash3)だけを使い、place_voxel.js には触らない。
import * as THREE from './lib/three.module.js';
import { VoxelBuilder, voxelMat, hash3 } from './voxel.js';

export const LAND_Y = 3;          // 埋立地の高さ(m)
const VB = 2;                     // 建物の箱(m)

// セルの種類(build_naha_airport.py と同じ並び)
const SEA = 0, SHALLOW = 1, GRASS = 2, APRON = 3, RWY = 4, TWY = 5, ROAD = 6, WHITE = 7, YELLOW = 8,
  SAND = 9, WOOD = 10, TOWN = 11, PARK = 12;
const COL = [0x23699a, 0x48b8c2, 0x7fae5a, 0xc9c8c1, 0x4a4b50, 0x5d5e62, 0x6e6e70, 0xf4f4f0, 0xf0c536,
  0xe6d8ae, 0x4e8a44, 0xc8beac, 0x6fa85a];
// 細かく区切って色を揺らす種類(芝・街・森)。舗装と海は長くつなげて軽くする
const CHUNK = [0, 0, 5, 9, 0, 0, 0, 0, 0, 4, 3, 4, 4];

export const SPOTS = [
  { id: 'terminal', name: 'ターミナル', x: -8300, z: 1650, dist: 420, note: '国内線・国際線がつながった旅客ターミナル。白い屋根とガラスの壁' },
  { id: 'rwy36r', name: '出発の滑走路', x: -8640, z: 4450, dist: 320, note: 'A滑走路(18L/36R、3000m)。北向きの風の日は南の端から北へ飛び立つ' },
  { id: 'rwy36l', name: '到着の滑走路', x: -9900, z: 4500, dist: 340, note: '第2滑走路(18R/36L、2700m)。2020年に海を埋め立てて完成した' },
  { id: 'tower', name: '管制塔', x: -9368, z: 2777, dist: 200, note: '飛行機に「離陸してよい」「着陸してよい」を伝える塔(高さはこの模型では推定)' },
  { id: 'all', name: '空港ぜんぶ', x: -9100, z: 3100, dist: 5200, note: '滑走路 2 本のあいだは海。第2滑走路は沖合に造られた' },
];

export function createAirport({ scene }) {
  const group = new THREE.Group();
  scene.add(group);
  let D = null, grid = null, nx = 0, nz = 0, x0 = 0, z0 = 0, cell = 3;

  function clsAt(x, z) {
    const i = Math.floor((x - x0) / cell), k = Math.floor((z - z0) / cell);
    if (!grid || i < 0 || k < 0 || i >= nx || k >= nz) return SEA;
    return grid[k * nx + i];
  }
  const isLand = (c) => c !== SEA && c !== SHALLOW;
  function groundAt(x, z) { return isLand(clsAt(x, z)) ? LAND_Y : 0; }

  // ------------------------------------------------ 地面
  function buildGround() {
    const m = D.meta;
    nx = m.nx; nz = m.nz; x0 = m.x0; z0 = m.z0; cell = m.cell;
    grid = new Uint8Array(nx * nz);
    D.grid.forEach((row, k) => {
      let i = 0;
      for (let n = 0; n < row.length; n += 2) { grid.fill(row[n], k * nx + i, k * nx + i + row[n + 1]); i += row[n + 1]; }
    });
    const pos = [], col = [], nor = [], idx = [];
    const c = new THREE.Color();
    function quad(a, b, cc, d, n, hex, j) {
      const base = pos.length / 3;
      pos.push(...a, ...b, ...cc, ...d);
      c.setHex(hex).multiplyScalar(j);
      for (let t = 0; t < 4; t++) { nor.push(...n); col.push(c.r, c.g, c.b); }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    for (let k = 0; k < nz; k++) {
      const za = z0 + k * cell, zb = za + cell;
      let i = 0;
      while (i < nx) {
        const v = grid[k * nx + i];
        let j = i + 1;
        const lim = CHUNK[v] ? i + 1 + Math.floor(hash3(i, k, v) * CHUNK[v]) : nx;
        while (j < nx && j < lim && grid[k * nx + j] === v) j++;
        if (v !== SEA) {
          const y = isLand(v) ? LAND_Y : 0.6;
          const xa = x0 + i * cell, xb = x0 + j * cell;
          const jit = CHUNK[v] ? 0.92 + hash3(i, k, 3) * 0.16 : 0.97 + hash3(i, k, 3) * 0.06;
          quad([xa, y, zb], [xb, y, zb], [xb, y, za], [xa, y, za], [0, 1, 0], COL[v], jit);
        }
        i = j;
      }
    }
    // 岸の壁(陸のセルの隣が海なら、0 → 3m の側面)
    const SIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      if (!isLand(grid[k * nx + i])) continue;
      for (const [dx, dz] of SIDE) {
        const ii = i + dx, kk = k + dz;
        if (ii >= 0 && kk >= 0 && ii < nx && kk < nz && isLand(grid[kk * nx + ii])) continue;
        const xa = x0 + i * cell, xb = xa + cell, za = z0 + k * cell, zb = za + cell;
        const j = 0.75 + hash3(i, k, 9) * 0.15, hex = 0xd9cfb4;
        if (dx === 1) quad([xb, 0, zb], [xb, 0, za], [xb, LAND_Y, za], [xb, LAND_Y, zb], [1, 0, 0], hex, j);
        else if (dx === -1) quad([xa, 0, za], [xa, 0, zb], [xa, LAND_Y, zb], [xa, LAND_Y, za], [-1, 0, 0], hex, j);
        else if (dz === 1) quad([xa, 0, zb], [xb, 0, zb], [xb, LAND_Y, zb], [xa, LAND_Y, zb], [0, 0, 1], hex, j);
        else quad([xb, 0, za], [xa, 0, za], [xa, LAND_Y, za], [xb, LAND_Y, za], [0, 0, -1], hex, j);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, voxelMat);
    mesh.receiveShadow = true;
    group.add(mesh);
    // 外の海(遠くまで)
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: COL[SEA] }));
    sea.position.set(-9000, -0.6, 3000);
    sea.receiveShadow = true;
    group.add(sea);
    // 範囲の東は那覇の街が続くので、街の色の平らな陸でふさぐ(霧の向こうまで)
    const east = new THREE.Mesh(new THREE.PlaneGeometry(6000, nz * cell).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0xb9b09f }));
    east.position.set(x0 + nx * cell + 3000, LAND_Y - 0.3, z0 + nz * cell / 2);
    east.receiveShadow = true;
    group.add(east);
  }

  // ------------------------------------------------ 建物
  function inRings(rings, x, z) {
    let inside = false;
    for (const pts of rings) for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[j];
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
    }
    return inside;
  }
  const WALLS = [0xf1ece0, 0xe9e2d0, 0xded7c9, 0xf3e6d3, 0xd9dcdc, 0xefe0e0, 0xdfe6e0];
  function buildBuildings() {
    const vb = new VoxelBuilder(VB, [0, LAND_Y, 0]);
    const y0 = 0;   // 箱の y は LAND_Y から上
    for (const [n, b] of D.bld.entries()) {
      const rings = [b.p, ...(b.holes ?? [])];
      let mx0 = Infinity, mz0 = Infinity, mx1 = -Infinity, mz1 = -Infinity;
      for (const [x, z] of b.p) { mx0 = Math.min(mx0, x); mz0 = Math.min(mz0, z); mx1 = Math.max(mx1, x); mz1 = Math.max(mz1, z); }
      const i0 = Math.floor(mx0 / VB), i1 = Math.ceil(mx1 / VB), k0 = Math.floor(mz0 / VB), k1 = Math.ceil(mz1 / VB);
      const H = Math.max(2, Math.round(b.h / VB));
      const cells = new Set();
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) if (inRings(rings, (i + 0.5) * VB, (k + 0.5) * VB)) cells.add(i + ',' + k);
      const wall = WALLS[n % WALLS.length];
      for (const key of cells) {
        const [i, k] = key.split(',').map(Number);
        const edge = !cells.has(`${i + 1},${k}`) || !cells.has(`${i - 1},${k}`) || !cells.has(`${i},${k + 1}`) || !cells.has(`${i},${k - 1}`);
        // 中身の詰まった建物にせず、外周の壁と屋根だけを積む(箱の数を減らす)
        if (edge) for (let y = 0; y < H; y++) vb.set(i, y0 + y, k, wallColor(b, y, H, i, k, wall));
        vb.set(i, y0 + H, k, roofColor(b, i, k, edge));
      }
      if (b.k === 'tower') tower(vb, b);
    }
    // 搭乗橋: ターミナルから伸びる通路(高さ 4〜8m)と、先の丸い柱
    for (const line of D.bridges ?? []) {
      for (let s = 1; s < line.length; s++) {
        const [ax, az] = line[s - 1], [bx, bz] = line[s];
        const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (VB * 0.5));
        for (let t = 0; t <= n; t++) {
          const i = Math.round((ax + (bx - ax) * t / n) / VB), k = Math.round((az + (bz - az) * t / n) / VB);
          vb.set(i, 2, k, 0xd8dade); vb.set(i, 3, k, t % 4 ? 0xc9ccd1 : 0x8f969d);
        }
      }
      const [ex, ez] = line.reduce((m, p) => (p[0] < m[0] ? p : m));
      vb.set(Math.round(ex / VB), 0, Math.round(ez / VB), 0x55585c); vb.set(Math.round(ex / VB), 1, Math.round(ez / VB), 0x55585c);
    }
    const mesh = new THREE.Mesh(vb.build(0.05), voxelMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }
  function wallColor(b, y, H, i, k, wall) {
    switch (b.k) {
      case 'terminal':
        // 1 階は石張り(ベージュ)、その上はガラスの壁と白い柱
        if (y === 0) return 0xd8cdb8;
        if (y >= H - 1) return 0xf4f4f2;
        return (i + k) % 5 === 0 ? 0xf0f0ee : 0x6f9fb8;
      case 'parking':
        return y % 2 ? 0x55585c : 0xc4c1b9;    // 開いた階と床の縁
      case 'hangar':
        return y < H - 2 && (i + k) % 9 < 7 ? 0xd2d7db : 0xb4bcc2;
      case 'station':
        return y % 3 === 1 ? 0x6f8fa8 : 0xe4e0d6;
      default:
        return y % 2 === 1 && (i + k) % 3 ? 0x7d95a3 : wall;
    }
  }
  function roofColor(b, i, k, edge) {
    if (b.k === 'terminal') return edge ? 0xe6e6e2 : 0xf6f6f2;
    if (b.k === 'hangar') return 0x8aa2b4;
    if (b.k === 'parking') return 0x8e8c86;
    return [0xb8b3a8, 0xc9c6bd, 0x9fb3a0, 0xd6d2c8][Math.floor(hash3(i >> 3, k >> 3, 1) * 4)];
  }
  // 管制塔: 庁舎の上に細い塔と、ガラスの運用室(高さ約 60m は推定)
  function tower(vb, b) {
    let cx = 0, cz = 0;
    for (const [x, z] of b.p) { cx += x; cz += z; }
    const ci = Math.round(cx / b.p.length / VB), ck = Math.round(cz / b.p.length / VB);
    const top = 27, base = Math.round(b.h / VB);
    for (let y = base; y < top; y++) for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) {
      if (Math.abs(i) + Math.abs(k) === 2 && y % 4) continue;
      vb.set(ci + i, y, ck + k, 0xe8e6e0);
    }
    for (let y = top; y < top + 4; y++) for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) {
      if (Math.abs(i) + Math.abs(k) > 5) continue;
      const rim = Math.abs(i) === 3 || Math.abs(k) === 3 || Math.abs(i) + Math.abs(k) === 5;
      if (!rim && y > top) continue;
      vb.set(ci + i, y, ck + k, y === top ? 0xd0d0cc : 0x3c6680);
    }
    for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) if (Math.abs(i) + Math.abs(k) <= 5) vb.set(ci + i, top + 4, ck + k, 0xf2f2ee);
    vb.set(ci, top + 5, ck, 0xd8463a); vb.set(ci, top + 6, ck, 0xd8463a);
  }

  // ------------------------------------------------ 木(森のセルに、間引いて植える)
  function plant() {
    const vb = new VoxelBuilder(VB, [0, LAND_Y, 0]);
    let n = 0;
    for (let k = 0; k < nz; k += 3) for (let i = 0; i < nx; i += 3) {
      const v = grid[k * nx + i];
      if ((v !== WOOD && v !== PARK) || hash3(i, k, 5) > (v === WOOD ? 0.55 : 0.2)) continue;
      const bx = Math.round((x0 + i * cell) / VB), bz = Math.round((z0 + k * cell) / VB);
      const h = 2 + Math.floor(hash3(i, k, 6) * 2), g = [0x4d8a3f, 0x356b33, 0x5a9446][Math.floor(hash3(i, k, 7) * 3)];
      vb.set(bx, 0, bz, 0x6e5038);
      for (let y = 1; y <= h; y++) for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) {
        if (y === h && Math.abs(a) + Math.abs(c) === 2) continue;
        vb.set(bx + a, y, bz + c, hash3(bx + a, y, bz + c) < 0.5 ? 0x3f7f3a : g);
      }
      n++;
    }
    if (!n) return;
    const mesh = new THREE.Mesh(vb.build(0.08), voxelMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }

  return {
    group,
    groundAt,
    clsAt,
    spots: SPOTS,
    data: () => D,
    bounds: () => ({ minx: x0, maxx: x0 + nx * cell, minz: z0, maxz: z0 + nz * cell }),
    async load(onStep = () => {}) {
      onStep('地図を読み込み中…');
      D = await (await fetch('./data/naha_airport.json?v=1')).json();
      onStep('地面を並べています…');
      buildGround();
      onStep('ターミナルを積み上げ中…');
      buildBuildings();
      plant();
    },
  };
}
