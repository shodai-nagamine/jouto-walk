// 沖縄こどもの国(沖縄市)。那覇の世界とは離れた「別エリア」として作る。
//
// 地形 = 国土地理院 標高タイル(dem5a、欠けは dem10b)を 5m 格子にしたもの、
// 園の輪郭・園路・建物・林 = OpenStreetMap。どちらも tools/fetch_kodomo.py が
// public/data/kodomo.json に、那覇の世界と同じ座標(原点=城東小、x=東・z=南)で書き出す。
//
// OSM には動物舎やゾーンの境が入っていないので、ゾーンの配置は実際の園の構成
// (琉球弧・ライオン・草食獣・ハンター・里山 など)を地形に合わせて置いた案。
// docs/kodomo_plan.png の上で決めた位置を、world 座標に直して ZONES に書いてある。
import * as THREE from './lib/three.module.js';
import { makeAnimalMesh, signLabel, stepAnimal } from './zoo.js';
import { VoxelBuilder, voxelMat, voxelizeAnimal, voxelTree, hash3 } from './voxel.js';

// ゾーン(world 座標の矩形 x0,z0,x1,z1)。pens = 柵の中の動物
const ZONES = [
  { id: 'gate', name: '入口・ワンダーミュージアム', box: [7082, -11686, 7220, -11599], ground: null, pens: [] },
  { id: 'farm', name: 'チルドレンズファーム', box: [7220, -11655, 7332, -11567], ground: '#b9c98a',
    pens: [{ animals: [['goat', 3], ['rabbit', 4]] }] },
  { id: 'pond', name: '池と広場', box: [7195, -11542, 7320, -11461], ground: null, pens: [] },
  { id: 'ryukyu', name: '琉球弧エリア', box: [7226, -11455, 7339, -11374], ground: '#a9c37c',
    pens: [{ animals: [['horse', 2]] }, { animals: [['agu', 3]] }, { animals: [['goat', 2]] },
      { animals: [['kuina', 2], ['eagle', 1]] }] },
  { id: 'savanna', name: '草食獣のあしびなー', box: [7357, -11467, 7489, -11330], ground: '#cdb98a',
    pens: [{ animals: [['elephant', 2]] }, { animals: [['giraffe', 3]] }, { animals: [['hippo', 2]], pool: true }] },
  { id: 'lion', name: 'ライオンフィールド', box: [7195, -11367, 7332, -11292], ground: '#c9b07a',
    pens: [{ animals: [['lion', 2], ['whitelion', 2]] }] },
  { id: 'hunter', name: 'ハンターの潜む秘境', box: [7095, -11517, 7195, -11392], ground: '#8fae6a',
    pens: [{ animals: [['jaguar', 1]] }, { animals: [['croc', 2]], pool: true }, { animals: [['otter', 3]], pool: true },
      { animals: [['anteater', 1]] }] },
  { id: 'satoyama', name: '里山の迷宮', box: [7020, -11417, 7120, -11292], ground: '#7f9e5c',
    pens: [{ animals: [['bear', 2]] }, { animals: [['yamaneko', 2]] }] },
];

// 種ごとの名前・紹介・歩く速さ(m/s)・脚の振り
const SPECIES = {
  goat: ['ヤギ（ヒージャー）', '沖縄で昔から家で飼われてきたヤギ。島ヤギとも呼ばれる', 0.6, 7],
  rabbit: ['ウサギ', 'ふれあい広場の人気者。耳で体の熱を逃がしている', 1.2, 0],
  horse: ['ヨナグニウマ', '与那国島の在来馬。体高 120cm ほどの小さな馬', 0.9, 5],
  agu: ['島ウヮー（在来豚）', '琉球の頃から飼われてきた黒い豚。アグーとも呼ばれる', 0.5, 8],
  kuina: ['ヤンバルクイナ', 'やんばるだけにすむ飛べない鳥。国の天然記念物', 0.8, 10],
  eagle: ['カンムリワシ', '石垣島・西表島にすむワシ。国の特別天然記念物', 0.0, 0],
  elephant: ['インドゾウ', '鼻は筋肉のかたまりで、水も草も器用につかむ', 0.6, 3],
  giraffe: ['アミメキリン', '首の骨の数は人と同じ 7 個。網目の模様は一頭ずつ違う', 0.9, 3],
  hippo: ['カバ', '昼は水の中、夜に陸へ上がって草を食べる', 0.4, 5],
  lion: ['ライオン', 'たてがみがあるのはオスだけ。一日の大半を寝て過ごす', 0.7, 5],
  whitelion: ['ホワイトライオン', '色が白いのは生まれつきの体質。こどもの国の人気者', 0.7, 5],
  jaguar: ['ジャガー', '中南米の森の王者。泳ぎも木登りも得意', 0.9, 6],
  croc: ['ワニ', '体温を上げるため、口を開けてじっと日なたぼっこする', 0.2, 6],
  otter: ['コツメカワウソ', '手先が器用で、小石でよく遊ぶ', 1.0, 12],
  anteater: ['オオアリクイ', '60cm もある舌で 1 日 3 万匹のアリを食べる', 0.5, 5],
  bear: ['ツキノワグマ', '胸の白い三日月模様が名前の由来', 0.6, 5],
  yamaneko: ['ツシマヤマネコ', '長崎県対馬だけにすむ野生のネコ。100 頭ほどしかいない', 0.7, 8],
};

export function createKodomo(ctx) {
  const { scene, addSolid, say, getPlayer, maxAniso } = ctx;
  // voxel: true なら、地形・木・建物・柵・動物を細かい箱で組む(kodomo-voxel.html 用)
  const VOX = !!ctx.voxel;
  // 別ページ(りゅうたま等)向け: skip に 'museum' / 'kaizoku' を入れると建物の見た目だけ建てない(当たりは残す)。
  // signs で看板の文字を差し替えられる。建物の位置と形は buildings() で受け取れる。どちらも省けば今まで通り
  const SKIP = new Set(ctx.skip ?? []), SIGNS = ctx.signs ?? {};
  const BLD = {};
  const VC = 2, VH = 0.5;        // 地形の箱: 横 2m・高さ 0.5m 刻み
  let D = null;                 // kodomo.json
  let T = null;                 // { x0, z0, cell, nx, nz, h:Float32Array }
  let B = null;                 // 範囲 { minx, maxx, minz, maxz }
  let loading = null;
  let mapCanvas = null;          // 地面の絵(ミニマップにも貼る)
  const group = new THREE.Group();
  const animals = [];
  const met = new Set(JSON.parse(localStorage.getItem('jouto-walk:kodomo') ?? '[]'));
  const ALL = new Set(ZONES.flatMap((z) => z.pens.flatMap((p) => p.animals.map(([k]) => k))));

  // ------------------------------------------------ 地形
  function rawGround(x, z) {
    if (VOX && vgrid) {
      const i = Math.floor((x - vgrid.x0) / VC), k = Math.floor((z - vgrid.z0) / VC);
      if (i >= 0 && k >= 0 && i < vgrid.nx && k < vgrid.nz) return vgrid.top[k * vgrid.nx + i];
    }
    return smoothGround(x, z);
  }
  let vgrid = null;              // 箱の地形の上面(VOX のとき)
  function smoothGround(x, z) {
    const fx = Math.min(T.nx - 1.001, Math.max(0, (x - T.x0) / T.cell));
    const fz = Math.min(T.nz - 1.001, Math.max(0, (z - T.z0) / T.cell));
    const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
    const h = T.h, n = T.nx, i = iz * n + ix;
    return (h[i] * (1 - u) + h[i + 1] * u) * (1 - v) + (h[i + n] * (1 - u) + h[i + n + 1] * u) * v;
  }
  /** こどもの国の範囲なら地表の標高、外なら null(那覇のタイルに任せる) */
  function groundAt(x, z) {
    if (!T || x < B.minx || x > B.maxx || z < B.minz || z > B.maxz) return null;
    return rawGround(x, z);
  }
  const contains = (x, z) => !!B && x > B.minx && x < B.maxx && z > B.minz && z < B.maxz;

  /** 池: 中心(cx,cz)・半径 r の地面を水面の下まで掘り、水面の高さを返す */
  function digPond(cx, cz, rx, rz) {
    let lo = Infinity;
    for (let a = 0; a < 16; a++) {
      lo = Math.min(lo, rawGround(cx + Math.cos(a / 16 * 6.28) * rx, cz + Math.sin(a / 16 * 6.28) * rz));
    }
    const water = lo - 0.3;
    for (let iz = 0; iz < T.nz; iz++) {
      for (let ix = 0; ix < T.nx; ix++) {
        const x = T.x0 + ix * T.cell, z = T.z0 + iz * T.cell;
        const q = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
        const i = iz * T.nx + ix;
        if (q < 1) T.h[i] = Math.min(T.h[i], water - 1.2 * (1 - q) - 0.2);
        else if (q < 1.6) T.h[i] = Math.min(T.h[i], THREE.MathUtils.lerp(water + 0.15, T.h[i], (q - 1) / 0.6));
      }
    }
    return water;
  }

  /** ボクセル版: ミュージアムの敷地と前の広場を平らにする(切り土・盛り土) */
  // ボクセル版は写真(Mapillary)と OSM で場所を合わせた: 円い建物(way 1341932533)がワンダーミュージアム、
  // 駐車場の東の三角の建物(way 1341932528)が海族工房(サーモンピンクの 3 階建て)。
  const MUSEUM_OSM = 1341932533, KAIZOKU_OSM = 1341932528, MUSEUM_R = 14.5;
  const museumAt = () => (VOX ? { x: 7154.6, z: -11622.6 } : { x: ZONES[0].box[0] + 30, z: ZONES[0].box[1] + 30 });
  function flattenMuseum() {
    const { x: cx, z: cz } = museumAt();
    const y0 = smoothGround(cx, cz);
    for (let iz = 0; iz < T.nz; iz++) for (let ix = 0; ix < T.nx; ix++) {
      const x = T.x0 + ix * T.cell, z = T.z0 + iz * T.cell, d = Math.hypot(x - cx, (z - cz) * (z > cz ? 0.75 : 1));
      const i = iz * T.nx + ix;
      if (d < 21) T.h[i] = y0;
      else if (d < 31) T.h[i] = THREE.MathUtils.lerp(y0, T.h[i], (d - 21) / 10);
    }
  }

  // ------------------------------------------------ 地面の絵(2px/m)
  function groundTexture(pond) {
    const S = 2, W = Math.round((T.nx - 1) * T.cell * S), H = Math.round((T.nz - 1) * T.cell * S);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const X = (x) => (x - T.x0) * S, Z = (z) => (z - T.z0) * S;
    g.fillStyle = '#8fae62'; g.fillRect(0, 0, W, H);
    // ざらつき
    for (let i = 0; i < W * H / 40; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '40,70,20' : '200,210,150'},0.12)`;
      g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
    }
    const poly = (pts, fill) => {
      g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
      g.closePath(); g.fillStyle = fill; g.fill();
    };
    for (const a of D.areas) {
      const col = { wood: '#5f8a45', grass: '#9cbf68', parking: VOX ? '#7f8083' : '#9a9a96' }[a.kind];
      if (col) poly(a.pts, col);
    }
    // ゾーンの地面(土の放飼場など)
    for (const zn of ZONES) {
      if (!zn.ground) continue;
      const [x0, z0, x1, z1] = zn.box;
      g.fillStyle = zn.ground; g.globalAlpha = 0.55;
      g.beginPath(); g.roundRect(X(x0 + 4), Z(z0 + 4), (x1 - x0 - 8) * S, (z1 - z0 - 8) * S, 24); g.fill();
      g.globalAlpha = 1;
    }
    // ボクセル版: ミュージアムの前の広場(赤茶の舗装と、建物まわりの明るいタイル)
    if (VOX) {
      const { x: cx, z: cz } = museumAt();
      g.fillStyle = '#8e7064'; g.beginPath(); g.ellipse(X(cx), Z(cz + 3), 20 * S, 23 * S, 0, 0, 7); g.fill();
      g.fillStyle = '#d6ccbb'; g.beginPath(); g.arc(X(cx), Z(cz), 17 * S, 0, 7); g.fill();
    }
    // 池
    g.fillStyle = '#5b8fa3';
    g.beginPath(); g.ellipse(X(pond.cx), Z(pond.cz), pond.rx * S * 1.08, pond.rz * S * 1.08, 0, 0, 7); g.fill();
    // 園路
    g.lineCap = 'round'; g.lineJoin = 'round';
    const W_ = { tertiary: [7, '#6d6e72'], unclassified: [5.5, '#76777a'], residential: [5, '#76777a'],
      service: [4, '#cfc8b6'], pedestrian: [4.5, '#d8d0bc'], footway: [2.6, '#d6c9a8'], steps: [2.4, '#b9b2a2'] };
    for (const p of D.paths) {
      const [w, col] = W_[p.kind] ?? [3, '#d6c9a8'];
      g.beginPath(); p.pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
      g.lineWidth = (w + 0.8) * S; g.strokeStyle = 'rgba(60,50,30,0.25)'; g.stroke();
      g.lineWidth = w * S; g.strokeStyle = col; g.stroke();
    }
    mapCanvas = c;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso ?? 4;
    return t;
  }

  function buildTerrain(tex) {
    const { nx, nz, cell, x0, z0, h } = T;
    const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const i = iz * nx + ix;
        pos.set([x0 + ix * cell, h[i], z0 + iz * cell], i * 3);
        uv.set([ix / (nx - 1), 1 - iz / (nz - 1)], i * 2);
      }
    }
    const idx = [];
    for (let iz = 0; iz < nz - 1; iz++) {
      for (let ix = 0; ix < nx - 1; ix++) {
        const a = iz * nx + ix, b = a + 1, c = a + nx, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex }));
    m.receiveShadow = true;
    group.add(m);
  }

  // ------------------------------------------------ 箱の地形(地面の絵の色を 2m 角の柱に写す)
  function buildVoxelTerrain(pond) {
    const S = 2, cg = mapCanvas.getContext('2d');
    const img = cg.getImageData(0, 0, mapCanvas.width, mapCanvas.height).data, W = mapCanvas.width;
    const x0 = B.minx, z0 = B.minz;
    const nx = Math.floor((B.maxx - x0) / VC), nz = Math.floor((B.maxz - z0) / VC);
    const top = new Float32Array(nx * nz), rgb = new Uint32Array(nx * nz);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * VC, z = z0 + (k + 0.5) * VC;
      let h = Math.round(smoothGround(x, z) / VH) * VH;
      const q = ((x - pond.cx) / (pond.rx * 1.08)) ** 2 + ((z - pond.cz) / (pond.rz * 1.08)) ** 2;
      const px = Math.min(W - 1, Math.round((x - T.x0) * S)), pz = Math.min(mapCanvas.height - 1, Math.round((z - T.z0) * S));
      const o = (pz * W + px) * 4;
      let c = (img[o] << 16) | (img[o + 1] << 8) | img[o + 2];
      if (q < 1) { h = Math.floor(pond.level / VH) * VH; c = 0x4e8aa0; }
      top[k * nx + i] = h; rgb[k * nx + i] = c;
    }
    vgrid = { x0, z0, nx, nz, top, rgb, pond, meshes: [] };   // rgb・pond・meshes は足元を細かくするページ(fantasy_fine.js)用
    // 64m ごとの塊に分けて、見えない塊は描かない
    const CH = 32, side = new THREE.Color(), tc = new THREE.Color();
    for (let ck = 0; ck < nz; ck += CH) for (let ci = 0; ci < nx; ci += CH) {
      const pos = [], nor = [], col = [], idx = [];
      const quad = (a, b, c, d, n, r, g, bl) => {
        const base = pos.length / 3;
        pos.push(...a, ...b, ...c, ...d);
        for (let t = 0; t < 4; t++) { nor.push(...n); col.push(r, g, bl); }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      };
      for (let k = ck; k < Math.min(nz, ck + CH); k++) for (let i = ci; i < Math.min(nx, ci + CH); i++) {
        const h = top[k * nx + i], xa = x0 + i * VC, xb = xa + VC, za = z0 + k * VC, zb = za + VC;
        const j = 1 + (hash3(i, k, 3) - 0.5) * 0.12;
        tc.setHex(rgb[k * nx + i]);
        quad([xa, h, zb], [xb, h, zb], [xb, h, za], [xa, h, za], [0, 1, 0], tc.r * j, tc.g * j, tc.b * j);
        // 側面: 上の 0.5m は表面の色、その下は土の色
        const nb = [[1, 0, [1, 0, 0]], [-1, 0, [-1, 0, 0]], [0, 1, [0, 0, 1]], [0, -1, [0, 0, -1]]];
        for (const [dx, dz, n] of nb) {
          const ii = i + dx, kk = k + dz;
          const hn = ii < 0 || kk < 0 || ii >= nx || kk >= nz ? h - 3 : top[kk * nx + ii];
          if (hn >= h) continue;
          const f = dx ? 0.82 : 0.7;
          for (let y = h; y > hn + 1e-3; y -= VH) {
            const y1 = Math.max(hn, y - VH);
            if (y === h) side.copy(tc).multiplyScalar(f * j); else side.setHex(0x8a6a48).multiplyScalar(f * (0.9 + hash3(i, Math.round(y * 2), k) * 0.2));
            let a, b, c, d;
            if (dx === 1) { a = [xb, y1, zb]; b = [xb, y1, za]; c = [xb, y, za]; d = [xb, y, zb]; }
            else if (dx === -1) { a = [xa, y1, za]; b = [xa, y1, zb]; c = [xa, y, zb]; d = [xa, y, za]; }
            else if (dz === 1) { a = [xa, y1, zb]; b = [xb, y1, zb]; c = [xb, y, zb]; d = [xa, y, zb]; }
            else { a = [xb, y1, za]; b = [xa, y1, za]; c = [xa, y, za]; d = [xb, y, za]; }
            quad(a, b, c, d, n, side.r, side.g, side.b);
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, voxelMat); m.receiveShadow = true;
      group.add(m); vgrid.meshes.push(m);
    }
    voxelDecor(nx, nz, rgb);
  }

  /** 草むら・花・低木・小石を地面に散らす(細かさを出す) */
  function voxelDecor(nx, nz, rgb) {
    const s = 0.16;
    const tuft = (seed, cols) => {
      const b = new VoxelBuilder(s, [-s * 2, 0, -s * 2]);
      for (let n = 0; n < 7; n++) {
        const i = Math.floor(hash3(seed, n, 1) * 5), k = Math.floor(hash3(seed, n, 2) * 5);
        const h = 1 + Math.floor(hash3(seed, n, 3) * 3);
        for (let j = 0; j < h; j++) b.set(i, j, k, cols[Math.min(cols.length - 1, j)]);
      }
      return b.build(0.1);
    };
    const bush = (seed) => {
      const b = new VoxelBuilder(0.25, [-0.5, 0, -0.5]);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) {
        if (Math.hypot(i - 1.5, j - 0.8, k - 1.5) > 1.9 - hash3(i + seed, j, k) * 0.6) continue;
        b.set(i, j, k, j > 1 ? 0x4f8a3a : 0x3f7330);
      }
      return b.build(0.12);
    };
    const T_ = [
      { geo: tuft(1, [0x5f8f3c, 0x76a848, 0x8fbf55]), test: 'green', n: 9000 },
      { geo: tuft(2, [0x5f8f3c, 0xf3eedc, 0xf3eedc]), test: 'green', n: 1500 },   // 白い花
      { geo: tuft(3, [0x5f8f3c, 0xe8c53a, 0xe8c53a]), test: 'green', n: 1500 },   // 黄色い花
      { geo: tuft(4, [0x5f8f3c, 0xd9667a, 0xd9667a]), test: 'green', n: 900 },    // 赤い花
      { geo: bush(5), test: 'green', n: 900 },
      { geo: tuft(6, [0x9b8f78, 0xb0a58c]), test: 'dirt', n: 1200 },              // 小石・枯れ草
    ];
    const zring = D.zoo.rings[0];
    const zb = { minx: Math.min(...zring.map((p) => p[0])), maxx: Math.max(...zring.map((p) => p[0])),
      minz: Math.min(...zring.map((p) => p[1])), maxz: Math.max(...zring.map((p) => p[1])) };
    const isGreen = (c) => ((c >> 8) & 255) > ((c >> 16) & 255) + 12;
    const isDirt = (c) => !isGreen(c) && ((c >> 16) & 255) > 160 && (c & 255) < 150;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    for (const t of T_) {
      const im = new THREE.InstancedMesh(t.geo, voxelMat, t.n);
      let c = 0;
      for (let tries = 0; tries < t.n * 8 && c < t.n; tries++) {
        // 8 割は園の中(見る所)に寄せる
        let i, k;
        if (Math.random() < 0.8) {
          const x = zb.minx + Math.random() * (zb.maxx - zb.minx), z = zb.minz + Math.random() * (zb.maxz - zb.minz);
          if (!inPoly(zring, x, z)) continue;
          i = Math.floor((x - vgrid.x0) / VC); k = Math.floor((z - vgrid.z0) / VC);
          if (i < 0 || k < 0 || i >= nx || k >= nz) continue;
        } else { i = Math.floor(Math.random() * nx); k = Math.floor(Math.random() * nz); }
        const col = rgb[k * nx + i];
        const ok = t.test === 'green' ? isGreen(col) || (isDirt(col) && Math.random() < 0.35) : isDirt(col);
        if (!ok) continue;
        const x = vgrid.x0 + (i + 0.1 + Math.random() * 0.8) * VC, z = vgrid.z0 + (k + 0.1 + Math.random() * 0.8) * VC;
        q.setFromAxisAngle(Y, Math.floor(Math.random() * 4) * Math.PI / 2);
        m4.compose(new THREE.Vector3(x, vgrid.top[k * nx + i], z), q, one);
        im.setMatrixAt(c++, m4);
      }
      im.count = c; group.add(im);
    }
    pathProps(zring);
  }

  /** 園路わきの街灯とベンチ(園の中だけ、12m おき) */
  function pathProps(zring) {
    const lamp = new VoxelBuilder(0.15, [-0.15, 0, -0.15]);
    for (let j = 0; j < 22; j++) lamp.set(0, j, 0, 0x3a3f44), lamp.set(1, j, 0, 0x3a3f44), lamp.set(0, j, 1, 0x3a3f44), lamp.set(1, j, 1, 0x3a3f44);
    for (let i = -1; i <= 2; i++) for (let k = -1; k <= 2; k++) { lamp.set(i, 22, k, 0x2c3034); lamp.set(i, 23, k, 0xfff0b8); lamp.set(i, 24, k, 0x2c3034); }
    const bench = new VoxelBuilder(0.15, [-0.75, 0, -0.3]);
    for (let i = 0; i < 10; i++) {
      for (let k = 0; k < 3; k++) bench.set(i, 3, k, 0x9a6a3e);
      for (let j = 4; j < 7; j++) bench.set(i, j, 3, 0x9a6a3e);
      if (i === 1 || i === 8) for (let j = 0; j < 3; j++) bench.set(i, j, 1, 0x3a3f44);
    }
    const lg = lamp.build(0.03), bg = bench.build(0.08);
    const spots = [], park = D.areas.find((a) => a.kind === 'parking')?.pts;   // 駐車場の中には置かない
    for (const p of D.paths) {
      if (!['footway', 'pedestrian', 'service'].includes(p.kind)) continue;
      let acc = 6;
      for (let n = 1; n < p.pts.length; n++) {
        const [ax, az] = p.pts[n - 1], [bx, bz] = p.pts[n], L = Math.hypot(bx - ax, bz - az);
        for (; acc < L; acc += 12) {
          const t = acc / L, nxv = -(bz - az) / L, nzv = (bx - ax) / L, side = spots.length % 2 ? 1 : -1;
          const x = ax + (bx - ax) * t + nxv * 2.2 * side, z = az + (bz - az) * t + nzv * 2.2 * side;
          if (inPoly(zring, x, z) && !(park && inPoly(park, x, z))) spots.push([x, z, Math.atan2(nxv * side, nzv * side), spots.length % 3 === 0]);
        }
        acc -= L;
      }
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    for (const [geo, want] of [[lg, false], [bg, true]]) {
      const mine = spots.filter((p) => p[3] === want);
      const im = new THREE.InstancedMesh(geo, voxelMat, mine.length);
      mine.forEach(([x, z, yaw], i) => {
        q.setFromAxisAngle(Y, Math.round(yaw / (Math.PI / 2)) * Math.PI / 2);
        m4.compose(new THREE.Vector3(x, rawGround(x, z), z), q, one); im.setMatrixAt(i, m4);
      });
      im.castShadow = true; group.add(im);
    }
  }

  // ------------------------------------------------ 木(林の中と園の縁)
  function inPoly(pts, x, z) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[j];
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
    }
    return inside;
  }
  const inZone = (x, z, pad = 0) => ZONES.some(({ box: [x0, z0, x1, z1] }) =>
    x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad);
  function nearPath(x, z, r) {
    for (const p of D.paths) {
      for (let i = 1; i < p.pts.length; i++) {
        const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i];
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r) return true;
      }
    }
    return false;
  }
  function buildTrees() {
    const spots = [];
    const woods = D.areas.filter((a) => a.kind === 'wood').map((a) => a.pts);
    const zoo = D.zoo.rings[0];
    for (let i = 0; i < 9000 && spots.length < 900; i++) {
      const x = B.minx + Math.random() * (B.maxx - B.minx), z = B.minz + Math.random() * (B.maxz - B.minz);
      const inWood = woods.some((w) => inPoly(w, x, z));
      const inZoo = inPoly(zoo, x, z);
      // 林は密に、園内は展示場と園路を避けてまばらに
      if (!(inWood || (inZoo && Math.random() < 0.35))) continue;
      if (inZone(x, z, -2) && !inWood) continue;
      if (nearPath(x, z, 4)) continue;
      spots.push([x, z, 0.7 + Math.random() * 0.8]);
    }
    if (VOX) {
      // 箱の木を 6 種作って、それぞれ InstancedMesh で並べる(向きは 90° 刻み)
      const kinds = Array.from({ length: 6 }, (_, n) => voxelTree(n + 1));
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
      kinds.forEach((geo, n) => {
        const mine = spots.filter((_, i) => i % kinds.length === n);
        const im = new THREE.InstancedMesh(geo, voxelMat, mine.length);
        mine.forEach(([x, z, s], i) => {
          q.setFromAxisAngle(Y, Math.floor(Math.random() * 4) * Math.PI / 2);
          m4.compose(new THREE.Vector3(x, rawGround(x, z), z), q, new THREE.Vector3(s, s, s));
          im.setMatrixAt(i, m4);
        });
        im.castShadow = true; group.add(im);
      });
      return;
    }
    const trunk = new THREE.CylinderGeometry(0.18, 0.26, 3, 6); trunk.translate(0, 1.5, 0);
    const crown = new THREE.IcosahedronGeometry(2.4, 0); crown.translate(0, 4.6, 0);
    const tm = new THREE.InstancedMesh(trunk, new THREE.MeshLambertMaterial({ color: 0x6e5038 }), spots.length);
    const cm = new THREE.InstancedMesh(crown, new THREE.MeshLambertMaterial({ color: 0x4f7f3a }), spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    spots.forEach(([x, z, s], i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28);
      m4.compose(new THREE.Vector3(x, rawGround(x, z) - 0.1, z), q, new THREE.Vector3(s, s, s));
      tm.setMatrixAt(i, m4); cm.setMatrixAt(i, m4);
      cm.setColorAt(i, col.setHSL(0.27 + Math.random() * 0.06, 0.45, 0.28 + Math.random() * 0.1));
    });
    cm.castShadow = true;
    group.add(tm, cm);
  }

  // ------------------------------------------------ 建物(OSM の輪郭を押し出す)
  function buildBuildings() {
    const mat = new THREE.MeshLambertMaterial({ color: 0xe8e2d4 });
    for (const b of D.buildings) {
      const pts = b.pts;
      const lo = Math.min(...pts.map(([x, z]) => rawGround(x, z)));
      if (VOX) {
        if (b.id === MUSEUM_OSM) continue;                          // buildGate で円いミュージアムとして建てる
        if (b.id === KAIZOKU_OSM) { voxelKaizoku(pts, lo); continue; }
        voxelBuilding(pts, lo, 6, b); continue;
      }
      const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2); geo.translate(0, lo, 0);
      const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true;
      group.add(m);
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
        addSolid((ax + bx) / 2, (az + bz) / 2, 0.3, Math.hypot(bx - ax, bz - az),
          Math.atan2(bx - ax, bz - az), lo + 6, 'kodomo');
      }
    }
  }

  /** 輪郭 pts を 1m の箱で積む建物(白い壁・窓の列・赤瓦の屋根) */
  function voxelBuilding(pts, lo, hgt, b) {
    const s = 1, xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    const vb = new VoxelBuilder(s, [0, lo, 0]);
    const ny = Math.round(hgt / s);
    for (let i = Math.floor(Math.min(...xs)); i <= Math.ceil(Math.max(...xs)); i++) {
      for (let k = Math.floor(Math.min(...zs)); k <= Math.ceil(Math.max(...zs)); k++) {
        if (!inPoly(pts, i + 0.5, k + 0.5)) continue;
        for (let j = 0; j < ny; j++) {
          const win = j > 0 && j < ny - 1 && j % 2 === 1 && (i + k) % 3 === 0;
          vb.set(i, j, k, win ? 0x5d7f95 : (j === 0 ? 0xbdb6a6 : 0xf1ece0));
        }
        vb.set(i, ny, k, (i + k) % 2 ? 0xb6533a : 0xa8482f);   // 赤瓦
      }
    }
    const m = new THREE.Mesh(vb.build(0.06), voxelMat);
    m.castShadow = m.receiveShadow = true; group.add(m);
    if (b) b.lo = lo;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      addSolid((ax + bx) / 2, (az + bz) / 2, 0.3, Math.hypot(bx - ax, bz - az), Math.atan2(bx - ax, bz - az), lo + hgt, 'kodomo');
    }
  }

  /** 水場: 0.5m の箱で楕円にくぼませ、ふちに石を並べる */
  function voxelPool(cx, cz, r) {
    const s = 0.5, vb = new VoxelBuilder(s), R = Math.ceil(r / s) + 1;
    const y0 = rawGround(cx, cz);
    for (let i = -R; i <= R; i++) for (let k = -R; k <= R; k++) {
      const q = Math.hypot(i / (r / s), k / (r * 0.75 / s));
      const wob = (hash3(i, 5, k) - 0.5) * 0.12;
      if (q < 1 + wob) vb.set(i, 0, k, hash3(i, 1, k) < 0.1 ? 0x6fa6b8 : 0x4e8aa0);
      else if (q < 1.18 + wob) { vb.set(i, 0, k, 0x9c968a); if (hash3(i, 2, k) < 0.35) vb.set(i, 1, k, 0xb0aa9c); }
    }
    const m = new THREE.Mesh(vb.build(0.06), voxelMat);
    m.position.set(cx, y0 - s * 0.9, cz); m.receiveShadow = true; group.add(m);
  }

  /** 放飼場の中: 木陰の木・倒木・岩を少し */
  let penTrees = null;
  function penDecor(x0, z0, x1, z1, k, pool) {
    penTrees ??= [voxelTree(11), voxelTree(12), voxelTree(13)];
    for (let n = 0; n < 2; n++) {
      const x = x0 + 2 + hash3(k, n, x0 | 0) * (x1 - x0 - 4), z = z0 + 2 + hash3(n, k, z0 | 0) * (z1 - z0 - 4) * 0.4;
      const t = new THREE.Mesh(penTrees[(k + n) % 3], voxelMat);
      t.position.set(x, rawGround(x, z), z); t.castShadow = true; group.add(t);
    }
    if (pool) return;   // 水場の柵は木だけ
    // 倒木
    const lx = x0 + (x1 - x0) * 0.3, lz = z0 + (z1 - z0) * 0.6;
    const lb = new VoxelBuilder(0.2);
    for (let i = 0; i < 16; i++) for (const [j, kk] of [[0, 0], [1, 0], [0, 1], [1, 1]]) lb.set(i, j, kk, i === 0 || i === 15 ? 0xb89a70 : 0x6e5038);
    const log = new THREE.Mesh(lb.build(0.1), voxelMat);
    log.position.set(lx, rawGround(lx, lz), lz); log.rotation.y = hash3(k, 9, 9) * 3; log.castShadow = true; group.add(log);
    voxelRock(x1 - 3, z1 - 3, 1.0);
  }

  /**
   * ワンダーミュージアム(写真から起こした形)。灰色のコンクリートの円筒で、入口側(+z)からは
   * 平屋に見える。1 階はぐるりと深いひさしと細い柱、上は少し引っ込んだ太鼓形の壁と薄い屋根。
   * 中は大きな螺旋階段で斜面の下へ 3 層あるので、下り斜面側には下の階の窓の帯が出る。
   */
  function voxelMuseum(cx, cz, y0, R = 17) {
    BLD.museum = { cx, cz, y0, R };
    if (SKIP.has('museum')) { museumSolids(cx, cz, y0, R); return; }
    const s = 0.25, vb = new VoxelBuilder(s, [cx, y0, cz]);
    const N = Math.ceil((R + 2) / s);
    let lowest = y0;
    for (let a = 0; a < 24; a++) lowest = Math.min(lowest, rawGround(cx + Math.cos(a / 24 * 6.28) * R, cz + Math.sin(a / 24 * 6.28) * R));
    const jb = Math.floor((lowest - y0 - 0.5) / s);           // 基礎の下端(斜面の下まで)
    const J1 = Math.round(3.5 / s), J2 = Math.round(4.0 / s), J3 = Math.round(7.0 / s), J4 = Math.round(7.4 / s);
    const C = { wall: 0x9b9a93, dark: 0x6f6e69, band: 0x5d5c58, glass: 0x3e5868, frame: 0xd8d6cf, roof: 0xb3b1a9, slab: 0xa8a69e, col: 0xc9c7c0 };
    for (let i = -N; i <= N; i++) for (let k = -N; k <= N; k++) {
      const x = (i + 0.5) * s, z = (k + 0.5) * s, d = Math.hypot(x, z);
      const ang = Math.atan2(x, z);                           // 0 = 入口側(+z)
      const front = Math.abs(ang) < 0.42;
      if (d <= R + 1.6) {
        // ひさし(1 階の上をぐるり)
        if (d >= R - 1.5) for (let j = J1; j < J2; j++) vb.set(i, j, k, j === J1 ? C.dark : C.slab);
        // 細い柱(12° おき、ひさしの外寄り)
        const t = ((ang / (Math.PI * 2 / 30)) % 1 + 1) % 1;
        if (d > R + 0.9 && d < R + 1.3 && (t < 0.05 || t > 0.95)) for (let j = 0; j < J1; j++) vb.set(i, j, k, C.col);
      }
      // 1 階の壁(ひさしの下に引っ込む)。入口側はガラス
      if (d >= R - 1.9 && d < R - 1.5) {
        for (let j = 0; j < J1; j++) {
          const mul = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 90);
          const glass = (front || (Math.abs(ang) > 2.4 && j > 2)) && j < J1 - 1 && mul % 4 !== 0;
          vb.set(i, j, k, glass ? C.glass : (front ? C.frame : C.wall));
        }
      }
      // 上の太鼓形の壁と細い横の溝
      if (d >= R - 0.9 && d < R - 0.5) {
        for (let j = J2; j < J3; j++) vb.set(i, j, k, j === J2 + 5 || j === J2 + 6 ? C.band : C.wall);
      }
      // 薄い屋根(少し張り出す)とパラペット
      if (d < R - 0.2) {
        vb.set(i, J3, k, d > R - 1.6 ? C.roof : (hash3(i, 4, k) < 0.5 ? 0x7d955a : 0x8ba468));   // 屋上は緑化
        if (d > R - 0.7) for (let j = J3 + 1; j < J4; j++) vb.set(i, j, k, C.slab);
      }
      // 1 階の床(中を隠す)
      if (d < R - 1.5) vb.set(i, -1, k, C.dark);
      // 地面の下の 2 層: 斜面に出る所だけ壁と窓の帯
      if (d >= R - 1.9 && d < R - 1.5) {
        for (let j = jb; j < -1; j++) {
          const wy = y0 + (j + 1) * s;
          if (wy < rawGround(cx + x * 1.15, cz + z * 1.15) - 0.25) continue;   // 土に埋まっている所は描かない
          const lvl = ((-j) % Math.round(3.5 / s));
          vb.set(i, j, k, lvl > 3 && lvl < 9 ? C.glass : C.wall);
        }
      }
    }
    // 屋上の設備と細いポール
    for (const [ox, oz, w, d2, h] of [[-4, -3, 3, 2, 1.2], [3, -6, 2, 2, 1.6], [6, 2, 2.5, 1.5, 1.0]]) {
      for (let i = Math.round(ox / s); i < Math.round((ox + w) / s); i++) for (let k = Math.round(oz / s); k < Math.round((oz + d2) / s); k++)
        for (let j = J3 + 1; j < J3 + 1 + Math.round(h / s); j++) vb.set(i, j, k, 0x8c8a84);
    }
    for (const a of [-0.9, -0.35, 0.35, 0.9]) {
      const i = Math.round(Math.sin(a) * (R - 1.2) / s), k = Math.round(Math.cos(a) * (R - 1.2) / s);
      for (let j = J4; j < J4 + Math.round(3.5 / s); j++) vb.set(i, j, k, 0xd0d0cc);
    }
    const m = new THREE.Mesh(vb.build(0.05), voxelMat);
    m.castShadow = m.receiveShadow = true; group.add(m);
    // 「ワンダーミュージアム / Wonder Museum」の青い文字(太鼓の正面)
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
    const g = cv.getContext('2d');
    g.fillStyle = '#2f5d9e'; g.textAlign = 'center';
    g.font = 'bold 46px sans-serif'; g.fillText('ワンダーミュージアム', 256, 64);
    g.font = 'bold 46px sans-serif'; g.fillText('Wonder Museum', 256, 128);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    sign.position.set(cx, y0 + 5.6, cz + R - 0.45); group.add(sign);
    museumSolids(cx, cz, y0, R);
  }
  /** 当たり判定: 円を 20 枚の板で囲む */
  function museumSolids(cx, cz, y0, R) {
    for (let a = 0; a < 20; a++) {
      const t = (a + 0.5) / 20 * Math.PI * 2, r = R - 1.5;
      addSolid(cx + Math.sin(t) * r, cz + Math.cos(t) * r, r * Math.PI * 2 / 20 + 0.3, 0.6, t + Math.PI / 2, y0 + 7.4, 'kodomo');
    }
  }

  /** 看板の板(canvas の文字) */
  function textPlane(lines, w, h, fg, bg) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
    const g = cv.getContext('2d');
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach(([t, px], i) => { g.font = `bold ${px}px sans-serif`; g.fillText(t, 256, cv.height * (i + 0.5) / lines.length, 480); });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: !bg }));
  }

  /**
   * 海族工房(写真から起こした形)。駐車場の東にあるサーモンピンクの 3 階建てで、横長の窓の帯、
   * 屋上の手すりとピンクの骨組み、壁の大きな看板。西の角には太い丸柱と弧を描くひさしの玄関がある。
   */
  function voxelKaizoku(pts, lo) {
    BLD.kaizoku = { pts, lo };
    if (SKIP.has('kaizoku')) {
      for (let i = 0; i < pts.length; i++) {
        const [px, pz] = pts[i], [qx, qz] = pts[(i + 1) % pts.length];
        addSolid((px + qx) / 2, (pz + qz) / 2, 0.3, Math.hypot(qx - px, qz - pz), Math.atan2(qx - px, qz - pz), lo + 10.5, 'kodomo');
      }
      return;
    }
    const s = 0.5, vb = new VoxelBuilder(s, [0, lo, 0]);
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    const FL = 7, NF = 3, top = FL * NF;   // 1 階 3.5m × 3
    const C = { wall: 0xecc7ab, band: 0xd99c8c, win: 0x51697a, base: 0xb9a594, roof: 0xc9c1b4, rail: 0xf2eee6 };
    const edge = (x, z) => [[s, 0], [-s, 0], [0, s], [0, -s]].some(([a, b]) => !inPoly(pts, x + a, z + b));
    for (let i = Math.floor(Math.min(...xs) / s); i <= Math.ceil(Math.max(...xs) / s); i++) {
      for (let k = Math.floor(Math.min(...zs) / s); k <= Math.ceil(Math.max(...zs) / s); k++) {
        const x = (i + 0.5) * s, z = (k + 0.5) * s;
        if (!inPoly(pts, x, z)) continue;
        const e = edge(x, z);
        for (let j = 0; j < top; j++) {
          if (!e && j < top - 1) continue;                 // 中は詰めない(見えない)
          const f = j % FL;
          let c = j < 2 ? C.base : C.wall;
          if (j >= 2 && f >= 3 && f <= 4 && ((i + k) % 5 + 5) % 5 > 1) c = C.win;   // 窓の帯(柱で区切る)
          if (f === 6) c = C.band;                          // 階の境の帯
          vb.set(i, j, k, c);
        }
        vb.set(i, top - 1, k, e ? C.band : C.roof);
        if (e) vb.set(i, top, k, C.rail), vb.set(i, top + 1, k, C.rail);   // 屋上の手すり
      }
    }
    // 屋上のピンクの骨組み(北の角)と塔屋
    const [nx, nz] = pts[0];
    const ci = Math.round((nx - 3) / s), ck = Math.round((nz - 5) / s);
    for (let j = top; j < top + 10; j++) for (const [a, b] of [[0, 0], [8, 0], [0, 8], [8, 8]]) vb.set(ci + a, j, ck + b, C.band);
    for (let a = 0; a <= 8; a++) for (const b of [0, 8]) { vb.set(ci + a, top + 9, ck + b, C.band); vb.set(ci + b, top + 9, ck + a, C.band); }
    const cx = xs.reduce((a, b) => a + b) / xs.length, cz = zs.reduce((a, b) => a + b) / zs.length;
    for (let i = -4; i < 4; i++) for (let k = -3; k < 3; k++) for (let j = top; j < top + 5; j++) vb.set(Math.round(cx / s) + i, j, Math.round(cz / s) + k, C.wall);
    // 西の角の玄関: 太い丸柱と、弧を描く 2 段のひさし
    const [wx, wz] = pts[1];
    const ox = wx - 3.2, oz = wz + 0.6;
    for (let i = -10; i <= 10; i++) for (let k = -10; k <= 10; k++) {
      const x = ox + i * s, z = oz + k * s, d = Math.hypot(i, k) * s;
      if (d < 0.8) for (let j = 0; j < FL * 2 - 1; j++) vb.set(Math.round(x / s), j, Math.round(z / s), 0xe7a89b);
      if (d < 4.6 && (x - ox) * 0.7 + (z - oz) * -0.2 < 1.5) {
        vb.set(Math.round(x / s), FL, Math.round(z / s), 0xf1ece2);
        if (d < 3.4) vb.set(Math.round(x / s), FL * 2 - 1, Math.round(z / s), 0xf1ece2);
      }
    }
    const m = new THREE.Mesh(vb.build(0.04), voxelMat);
    m.castShadow = m.receiveShadow = true; group.add(m);
    // 看板: 駐車場(西)にいちばん向いた長い面
    let ax, az, bx, bz, nxv, nzv, bestDot = -Infinity;
    for (let n = 0; n < pts.length - 1; n++) {
      const [px, pz] = pts[n], [qx, qz] = pts[n + 1], L = Math.hypot(qx - px, qz - pz);
      if (L < 15) continue;
      const fl = ((qz - pz) * ((px + qx) / 2 - cx) - (qx - px) * ((pz + qz) / 2 - cz)) < 0 ? -1 : 1;
      const ux = fl * (qz - pz) / L, uz = -fl * (qx - px) / L;      // 外向きの法線
      if (-ux > bestDot) { bestDot = -ux; [ax, az, bx, bz, nxv, nzv] = [px, pz, qx, qz, ux, uz]; }
    }
    const sign = textPlane([['海族工房', 120]], 11, 2.6, '#c2356b', '#fbeef2');
    sign.position.set((ax + bx) / 2 + nxv * 0.3, lo + FL * s * 2 + 1.6, (az + bz) / 2 + nzv * 0.3);
    sign.rotation.y = Math.atan2(nxv, nzv);
    group.add(sign);
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i], [qx, qz] = pts[(i + 1) % pts.length];
      addSolid((px + qx) / 2, (pz + qz) / 2, 0.3, Math.hypot(qx - px, qz - pz), Math.atan2(qx - px, qz - pz), lo + top * s, 'kodomo');
    }
    addSolid(ox, oz, 1.6, 1.6, 0, lo + 7, 'kodomo');
  }

  /** 駐車場: 白線・止まっている車・太陽光パネルの白い屋根・青いコーン(写真に合わせて) */
  function voxelParking() {
    const P = D.areas.find((a) => a.kind === 'parking')?.pts;
    if (!P) return;
    const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]);
    const SW = 2.5, SD = 5, AISLE = 6.5;
    const stalls = [];      // [x, z, row, col]
    let row = 0;
    for (let z = Math.min(...zs) + 3; z < Math.max(...zs) - 3; z += SD + (row % 2 ? AISLE : 0), row++) {
      let col = 0;
      for (let x = Math.min(...xs) + 3; x < Math.max(...xs) - 3; x += SW, col++) {
        const ok = [[0, 0], [SW, 0], [0, SD], [SW, SD]].every(([a, b]) => inPoly(P, x + a, z + b));
        const cxs = x + SW / 2, czs = z + SD / 2;
        if (!ok || nearPath(cxs, czs, 3.6)) continue;
        if (Math.hypot(cxs - museumAt().x, czs - museumAt().z) < MUSEUM_R + 6) continue;
        stalls.push([cxs, czs, row, col]);
      }
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    // 白線(0.15m 角の箱を 32 個並べた細い線を、地面に少し沈めて置く)
    const lb = new VoxelBuilder(0.15, [-0.075, -0.12, -2.4]);
    for (let k = 0; k < 32; k++) lb.set(0, 0, k, 0xf2f2ee);
    const lines = new THREE.InstancedMesh(lb.build(0.02), voxelMat, stalls.length);
    stalls.forEach(([x, z], n) => { m4.compose(new THREE.Vector3(x - SW / 2, rawGround(x, z), z), q.identity(), one); lines.setMatrixAt(n, m4); });
    lines.receiveShadow = true; group.add(lines);
    // 車: 色違い 5 種を作って、6 割の区画に止める(前後の向きは区画の列で変える)
    const car = (body) => {
      const b = new VoxelBuilder(0.25, [-0.875, 0, -2.125]);
      for (let i = 0; i < 7; i++) for (let k = 0; k < 17; k++) {
        for (let j = 1; j < 4; j++) b.set(i, j, k, body);
        const cab = k > 3 && k < 13 && i > 0 && i < 6;
        if (cab) for (let j = 4; j < 6; j++) b.set(i, j, k, (k === 4 || k === 12 || i === 1 || i === 5) && j === 4 ? 0x2b3a46 : (j === 5 ? body : 0x2b3a46));
      }
      for (const [i, k] of [[0, 3], [6, 3], [0, 13], [6, 13]]) b.set(i, 0, k, 0x1d1d1f);
      b.set(1, 2, -1, 0xf4f0d8); b.set(5, 2, -1, 0xf4f0d8); b.set(1, 2, 17, 0xc8382f); b.set(5, 2, 17, 0xc8382f);
      return b.build(0.05);
    };
    const bodies = [0xf4f4f2, 0x26272b, 0xb92f34, 0xb9bcc0, 0x3a5d8c];
    const parked = stalls.filter((_, n) => hash3(n, 3, 7) < 0.6);
    bodies.forEach((c, t) => {
      const mine = parked.filter((_, n) => n % bodies.length === t);
      const im = new THREE.InstancedMesh(car(c), voxelMat, mine.length);
      mine.forEach(([x, z, r], n) => {
        q.setFromAxisAngle(Y, r % 2 ? 0 : Math.PI);
        m4.compose(new THREE.Vector3(x, rawGround(x, z), z), q, one); im.setMatrixAt(n, m4);
      });
      im.castShadow = true; group.add(im);
    });
    for (const [x, z] of parked) addSolid(x, z, 1.8, 4.3, 0, rawGround(x, z) + 1.5, 'kodomo');
    // 太陽光パネルの屋根: 長く続く区画の列 2 本の上に
    const runs = new Map();
    for (const st of stalls) { const k = st[2]; if (!runs.has(k)) runs.set(k, []); runs.get(k).push(st); }
    const best = [...runs.values()].sort((a, b) => b.length - a.length).slice(0, 2);
    for (const r of best) {
      const x0 = Math.min(...r.map((p) => p[0])) - SW / 2, x1 = Math.max(...r.map((p) => p[0])) + SW / 2, z = r[0][1];
      const y = Math.min(...r.map((p) => rawGround(p[0], p[1])));
      const s = 0.25, cb = new VoxelBuilder(s, [x0, y, z]);
      const ni = Math.round((x1 - x0) / s);
      for (let i = 0; i < ni; i++) {
        for (let k = -11; k <= 11; k++) {
          const j = 10 + Math.round(-k * 0.12);           // 少し傾いた屋根
          cb.set(i, j, k, k === -11 || k === 11 || i % 13 === 0 ? 0xeeeeea : 0x2c3e5a);
        }
        if (i % 20 === 2) for (let j = 0; j < 10; j++) { cb.set(i, j, 0, 0xeeeeea); cb.set(i + 1, j, 0, 0xeeeeea); }
      }
      const cm = new THREE.Mesh(cb.build(0.03), voxelMat); cm.castShadow = true; group.add(cm);
    }
    // 青いコーン
    const cone = new VoxelBuilder(0.1, [-0.15, 0, -0.15]);
    for (let j = 0; j < 7; j++) { const r = j < 1 ? 2 : j < 4 ? 1 : 0; for (let i = 1 - r; i <= 1 + r; i++) for (let k = 1 - r; k <= 1 + r; k++) cone.set(i, j, k, j === 4 ? 0xf2f2ee : 0x1f4fb8); }
    const spots = stalls.filter((_, n) => hash3(n, 9, 2) < 0.12);
    const ci = new THREE.InstancedMesh(cone.build(0.05), voxelMat, spots.length);
    spots.forEach(([x, z], n) => { m4.compose(new THREE.Vector3(x - SW / 2, rawGround(x, z), z + SD / 2 + 0.6), q.identity(), one); ci.setMatrixAt(n, m4); });
    group.add(ci);
  }

  /**
   * 入口のアーチ「沖縄こどもの国」(Mapillary と Wikimedia Commons の写真から)。
   * 両側とも根元の広がった彫刻の幹の柱(朱がかった茶色)で、赤茶の梁の上に動物の像がずらりと並ぶ。
   */
  function voxelArch() {
    const ax = 7030.5, az = -11642.2, bx = 7044.0, bz = -11632.6;     // 車の入口の道(OSM)
    const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
    const cx = ax + dx * 5, cz = az + dz * 5, y0 = rawGround(cx, cz);
    const s = 0.2, vb = new VoxelBuilder(s, [-7, 0, -0.6]);
    const W = Math.round(14 / s), H = Math.round(5.6 / s);
    for (let i = 0; i < W; i++) for (let j = H - 6; j < H; j++) for (let k = 0; k < 6; k++)
      vb.set(i, j, k, j === H - 1 || j === H - 6 ? 0x8e3f22 : (hash3(i, j, k) < 0.5 ? 0xb5532c : 0xa94a26));   // 梁
    // 両側: 彫った幹の柱(根元が根のように広がり、上は梁を抱える)
    for (const ci of [7, W - 8]) {
      for (let j = 0; j < H + 3; j++) {
        const r = 4.5 + Math.max(0, 7 - j) * 0.9 + Math.sin(j * 0.7 + ci) * 0.9 + (j > H - 8 ? (j - H + 8) * 0.5 : 0);
        for (let i = -11; i <= 11; i++) for (let k = -11; k <= 11; k++) {
          if (Math.hypot(i, k) > r - hash3(i + ci, j, k) * 1.4) continue;
          vb.set(ci + i, j, 3 + k, hash3(i + 3, j, k + ci) < 0.3 ? 0x9a4a24 : (hash3(i, j + 7, k) < 0.5 ? 0xc8693a : 0xbb5e31));
        }
      }
    }
    const m = new THREE.Mesh(vb.build(0.06), voxelMat);
    m.castShadow = true;
    const g = new THREE.Group(); g.add(m);
    // 看板の文字(両面)
    for (const side of [1, -1]) {
      const t = textPlane(SIGNS.arch ?? [['沖縄こどもの国', 40], ['Okinawa Zoo & Museum', 28]], 8, 1.0, '#fff1d6');
      t.position.set(0, H * s - 0.6, side * 0.62); t.rotation.y = side > 0 ? 0 : Math.PI; g.add(t);
    }
    // 梁の上の動物の像(ゾウ・キリン・ライオン・ウサギ・ワシ。実物より小さく)
    const figs = [['elephant', -4.6, 0.42], ['giraffe', -1.9, 0.42], ['whitelion', 0.6, 0.6], ['rabbit', 2.4, 1.6], ['eagle', 4.4, 1.3]];
    for (const [k, x, sc] of figs) {
      const a = voxelAnimal(k); a.scale.setScalar(sc); a.position.set(x, H * s, 0.1); a.rotation.y = hash3(x * 10 | 0, 1, 1) < 0.5 ? 0.4 : -0.4; g.add(a);
    }
    g.position.set(cx, y0, cz);
    g.rotation.y = Math.atan2(dx, dz);      // 梁(local x)が道を横切る向き
    group.add(g);
    for (const off of [-5.6, 5.6]) addSolid(cx + dz * off, cz - dx * off, 2, 2, 0, y0 + 6.2, 'kodomo');
  }

  /**
   * 入園ゲートの建物(写真から)。白い壁の上が大きな弧になった正面に「沖縄こどもの国」のロゴ、
   * 下にアーチ形の入口が 3 つ。駐車場からの歩道が階段を上った先(OSM の steps の東)に置く。
   */
  function voxelGateHouse() {
    const gx = 7108, gz = -11610, y0 = rawGround(gx, gz);
    const s = 0.25, vb = new VoxelBuilder(s, [gx, y0, gz]);
    const HW = Math.round(10 / s), D = Math.round(6 / s), HT = Math.round(8 / s);
    for (let k = -HW; k <= HW; k++) {
      const t = k / HW, top = Math.round(HT * (0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - t * t))));   // 弧の屋根
      for (let i = 0; i < D; i++) for (let j = 0; j < top; j++) {
        const face = i === 0;
        // 正面(西)のアーチ 3 つ(通り抜けられる)
        const ak = [-HW * 0.5, 0, HW * 0.5].find((c) => Math.abs(k - c) < HW * 0.16);
        if (ak !== undefined) {
          const w = HW * 0.16, r = Math.hypot((k - ak) / w, Math.max(0, j - 9) / 6);
          if (j < 9 || r < 1) { if (face && r > 0.86) vb.set(i, j, k, 0x8c8a84); continue; }
        }
        const edge = face || i === D - 1 || j === top - 1 || Math.abs(k) === HW;
        if (!edge) continue;
        vb.set(i, j, k, j === top - 1 ? 0xd9dcdf : (j < 2 ? 0xb9b6ae : 0xeef0f1));
      }
    }
    const m = new THREE.Mesh(vb.build(0.03), voxelMat);
    m.castShadow = m.receiveShadow = true; group.add(m);
    const logo = textPlane(SIGNS.gatehouse ?? [['OKINAWA ZOO & MUSEUM', 30], ['沖縄こどもの国', 64]], 9, 2.4, '#55606a');
    logo.position.set(gx - 0.05, y0 + 4.6, gz); logo.rotation.y = -Math.PI / 2; group.add(logo);
    // 壁(アーチの間の柱)だけ当たり判定
    for (const k of [-0.75, -0.25, 0.25, 0.75].map((f) => f * 10)) addSolid(gx + 3, gz + k, 6, 2.2, 0, y0 + 8, 'kodomo');
  }

  /** ハンターの潜む秘境の放飼場: 写真のような彫刻の擬岩の壁(見学側は低い石垣) */
  function rockWall(vb, ax, az, bx, bz, h) {
    const s = 0.5, L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / (s * 0.7));
    for (let t = 0; t <= n; t++) {
      const x = ax + (bx - ax) * t / n, z = az + (bz - az) * t / n;
      const i = Math.round(x / s), k = Math.round(z / s), g = Math.floor(rawGround(x, z) / s) - 1;
      const top = g + Math.round(h / s) + (hash3(i, 2, k) < 0.3 ? 1 : 0);
      for (let j = g; j < top; j++) vb.set(i, j, k, hash3(i, j, k) < 0.25 ? 0x8a7862 : (j % 3 === 0 ? 0xa18e74 : 0xb4a286));
    }
    addSolid((ax + bx) / 2, (az + bz) / 2, 0.6, L, Math.atan2(bx - ax, bz - az), Math.max(rawGround(ax, az), rawGround(bx, bz)) + h, 'kodomo');
  }

  /** 岩(箱の塊) */
  function voxelRock(x, z, r) {
    const s = 0.25, vb = new VoxelBuilder(s), R = Math.ceil(r / s);
    for (let i = -R; i <= R; i++) for (let j = 0; j <= R; j++) for (let k = -R; k <= R; k++) {
      if (Math.hypot(i, j * 1.6, k * 1.3) * s > r - hash3(i, j, k) * s * 1.5) continue;
      vb.set(i, j, k, j > R * 0.5 ? 0xaaa496 : 0x8f897d);
    }
    const m = new THREE.Mesh(vb.build(0.1), voxelMat);
    m.position.set(x, rawGround(x, z), z); m.castShadow = true; group.add(m);
  }

  // ------------------------------------------------ 展示場
  const wood = new THREE.MeshLambertMaterial({ color: 0x8b6a45 });
  const rock = new THREE.MeshLambertMaterial({ color: 0x9c968a });
  const waterMat = new THREE.MeshLambertMaterial({ color: 0x4e8aa0, transparent: true, opacity: 0.85 });

  /** 地形に沿う柵(杭 2m おき・横木 2 段)。当たり判定も入れる */
  function fence(ax, az, bx, bz) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2));
    const yaw = Math.atan2(bx - ax, bz - az);
    const post = new THREE.BoxGeometry(0.14, 1.3, 0.14);
    let px = ax, pz = az, py = rawGround(ax, az);
    for (let i = 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, y = rawGround(x, z);
      const p = new THREE.Mesh(post, wood); p.position.set(x, y + 0.65, z); group.add(p);
      const seg = Math.hypot(x - px, z - pz), mx = (x + px) / 2, mz = (z + pz) / 2, my = (y + py) / 2;
      for (const hh of [0.55, 1.1]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, Math.hypot(seg, y - py)), wood);
        r.position.set(mx, my + hh, mz);
        r.rotation.set(-Math.atan2(y - py, seg), yaw, 0, 'YXZ');
        group.add(r);
      }
      addSolid(mx, mz, 0.25, seg, yaw, Math.max(y, py) + 1.2, 'kodomo');
      px = x; pz = z; py = y;
    }
  }

  function buildZone(zn) {
    const [x0, z0, x1, z1] = zn.box;
    // ゾーンの看板(中心に近い園路わき)
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const sign = signLabel(zn.name, 6, 1.1);
    sign.position.set(cx, rawGround(cx, z1 - 2) + 3.4, z1 - 2);
    group.add(sign);
    const n = zn.pens.length;
    if (!n) return;
    // 柵: ゾーンを横に n 等分(外周 5m は園路と植え込みに残す)
    const W = (x1 - x0 - 10), gap = 3, pw = (W - gap * (n - 1)) / n;
    zn.pens.forEach((pen, k) => {
      let px0 = x0 + 5 + k * (pw + gap), px1 = px0 + pw, pz0 = z0 + 5, pz1 = z1 - 7;
      if (VOX) {
        // 箱庭では動物が点にならないよう、柵を区画の手前寄りに小さく張る
        const cxp = (px0 + px1) / 2, half = Math.min(pw / 2, 16), d = Math.min(pz1 - pz0, 26);
        px0 = cxp - half; px1 = cxp + half; pz0 = pz1 - d;
      }
      if (VOX && zn.id === 'hunter') {
        const rv = new VoxelBuilder(0.5);
        rockWall(rv, px0, pz0, px1, pz0, 3.5); rockWall(rv, px1, pz0, px1, pz1, 3.0);
        rockWall(rv, px0, pz1, px0, pz0, 3.0); rockWall(rv, px1, pz1, px0, pz1, 1.0);
        const rm = new THREE.Mesh(rv.build(0.08), voxelMat); rm.castShadow = rm.receiveShadow = true; group.add(rm);
      } else { fence(px0, pz0, px1, pz0); fence(px1, pz0, px1, pz1); fence(px1, pz1, px0, pz1); fence(px0, pz1, px0, pz0); }
      // 岩と、水場(カバ・ワニ・カワウソ)
      const rx = px0 + pw * 0.75, rz = pz0 + 3;
      if (VOX) voxelRock(rx, rz, 1.8);
      else {
        const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6, 0), rock);
        r.position.set(rx, rawGround(rx, rz) + 0.6, rz); r.scale.set(1.4, 0.8, 1); group.add(r);
      }
      if (pen.pool) {
        const wx = (px0 + px1) / 2, wz = (pz0 + pz1) / 2 + 2;
        const wr = Math.min(pw, pz1 - pz0) * 0.28;
        const w = new THREE.Mesh(new THREE.CircleGeometry(wr, 20), waterMat);
        if (VOX) voxelPool(wx, wz, wr);
        else { w.rotation.x = -Math.PI / 2; w.position.set(wx, rawGround(wx, wz) + 0.08, wz); group.add(w); }
      }
      if (VOX) penDecor(px0, pz0, px1, pz1, k, pen.pool);
      // 柵の看板(手前)
      const names = pen.animals.map(([k]) => SPECIES[k][0].replace(/（.*）/, '')).join('・');
      const lab = signLabel(names, Math.min(pw * 0.9, 1.0 + names.length * 0.55), 0.8);
      lab.position.set((px0 + px1) / 2, rawGround((px0 + px1) / 2, pz1) + 1.9, pz1 + 0.5);
      group.add(lab);
      for (const [kind, cnt] of pen.animals) {
        const [name, note, spd, gait] = SPECIES[kind];
        for (let i = 0; i < cnt; i++) {
          const g = VOX ? voxelAnimal(kind) : makeAnimalMesh(kind);
          g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
          const a = {
            g, P: { kind, name, note, spd, gait }, parts: g.userData.parts ?? {},
            box: [px0 + 1.5, pz0 + 1.5, px1 - 1.5, pz1 - 1.5],
            x: 0, z: 0, tx: 0, tz: 0, yaw: Math.random() * 6.28, ph: Math.random() * 6, wait: Math.random() * 3, graze: 0,
          };
          a.x = a.tx = a.box[0] + Math.random() * (a.box[2] - a.box[0]);
          a.z = a.tz = a.box[1] + Math.random() * (a.box[3] - a.box[1]);
          if (kind === 'eagle') { a.x = rx; a.z = rz; a.P.spd = 0; }   // 岩の上に止まっている
          group.add(g);
          animals.push(a);
        }
      }
    });
  }

  // 種ごとに 1 度だけ箱にして、あとは複製する(ジオメトリは共有)
  const voxCache = new Map();
  function voxelAnimal(kind) {
    if (!voxCache.has(kind)) {
      const t = voxelizeAnimal(makeAnimalMesh(kind));
      const names = new Map(Object.entries(t.userData.parts ?? {}).filter(([, v]) => v).map(([k, v]) => [v, k]));
      t.traverse((o) => { if (names.has(o)) o.userData.partName = names.get(o); });
      voxCache.set(kind, t);
    }
    const g = voxCache.get(kind).clone();
    const parts = {};
    g.traverse((o) => { if (o.userData.partName) parts[o.userData.partName] = o; });
    for (const k of ['legFL', 'legFR', 'legBL', 'legBR', 'head', 'tail', 'legL', 'legR']) parts[k] ??= null;
    g.userData.parts = parts;
    return g;
  }

  function buildGate() {
    const zn = ZONES[0];
    const [x0, z0, x1, z1] = zn.box;
    // ワンダーミュージアム(OSM に無いので箱で)
    const mx = x0 + 30, mz = z0 + 30, my = rawGround(mx, mz);
    if (VOX) { const m = museumAt(); voxelMuseum(m.x, m.z, rawGround(m.x, m.z), MUSEUM_R); voxelParking(); voxelArch(); voxelGateHouse(); }
    else {
      const mus = new THREE.Mesh(new THREE.BoxGeometry(34, 10, 22), new THREE.MeshLambertMaterial({ color: 0xf1ece0 }));
      mus.position.set(mx, my + 4.5, mz); mus.castShadow = true; group.add(mus);
      addSolid(mx, mz, 34, 22, 0, my + 10, 'kodomo');
    }
    if (!VOX) { const ms = signLabel('ワンダーミュージアム', 9, 1.3); ms.position.set(mx, my + 11.5, mz + 11.5); group.add(ms); }
    if (VOX) { const m = museumAt(); zn.gate = { x: m.x - 6, z: m.z + MUSEUM_R + 9 }; return; }
    // 入口のアーチ
    const gx = (x0 + x1) / 2 + 20, gz = z1 - 6, gy = rawGround(gx, gz);
    for (const sx of [-3.5, 3.5]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4, 0.5), wood);
      p.position.set(gx + sx, gy + 2, gz); group.add(p);
    }
    const g = signLabel('沖縄こどもの国', 8, 1.5); g.position.set(gx, gy + 4.6, gz); group.add(g);
    zn.gate = { x: gx, z: gz + 8 };
  }

  // ------------------------------------------------ 読み込みと組み立て
  async function load() {
    if (T) return;
    if (loading) return loading;
    loading = (async () => {
      D = await (await fetch('./data/kodomo.json')).json();
      const t = D.terrain;
      T = { x0: t.x0, z0: t.z0, cell: t.cell, nx: t.n[0], nz: t.n[1], h: Float32Array.from(t.h) };
      B = { minx: T.x0, maxx: T.x0 + (T.nx - 1) * T.cell, minz: T.z0, maxz: T.z0 + (T.nz - 1) * T.cell };
      // 池: 「池と広場」ゾーンの中ほど
      const [px0, pz0, px1, pz1] = ZONES[2].box;
      const pond = { cx: (px0 + px1) / 2, cz: (pz0 + pz1) / 2, rx: (px1 - px0) * 0.3, rz: (pz1 - pz0) * 0.28 };
      pond.level = digPond(pond.cx, pond.cz, pond.rx, pond.rz);
      if (VOX) flattenMuseum();
      const tex = groundTexture(pond);
      if (VOX) buildVoxelTerrain(pond); else buildTerrain(tex);
      const w = new THREE.Mesh(new THREE.CircleGeometry(1, 40), waterMat);
      w.rotation.x = -Math.PI / 2; w.scale.set(pond.rx * 1.08, pond.rz * 1.08, 1);
      w.position.set(pond.cx, pond.level, pond.cz); group.add(w);
      ctx.onPond?.(pond);
      buildBuildings();
      buildGate();
      for (const zn of ZONES) buildZone(zn);
      buildTrees();
      scene.add(group);
      console.log(`沖縄こどもの国 動物 ${animals.length} 頭・${ALL.size} 種`);
    })();
    return loading;
  }

  function step(dt, now, always = false) {
    if (!T || !animals.length) return;
    const player = getPlayer();
    if (!always && !contains(player.x, player.z)) return;
    for (const a of animals) {
      const pd = stepAnimal(a, dt, now, player, rawGround);
      if (pd < 5 && !met.has(a.P.kind)) {
        met.add(a.P.kind);
        localStorage.setItem('jouto-walk:kodomo', JSON.stringify([...met]));
        say(`${a.P.name}（${met.size}/${ALL.size} 種）— ${a.P.note}`);
      }
    }
  }

  return {
    load, groundAt, contains, step, group, zones: ZONES, buildings: () => BLD, animals: () => animals, museum: () => museumAt(),
    bounds: () => B,
    mapImage: () => mapCanvas,
    entrance: () => ZONES[0].gate ?? null,
    voxelGrid: () => vgrid, smoothGround: (x, z) => smoothGround(x, z),
  };
}
