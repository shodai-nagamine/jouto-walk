// ボクセルの街: 名所ごとの建物(place_voxel.js の buildLandmarks から呼ぶ)。
// LANDMARKS[place](api) で、api は place_voxel.js の道具一式(placeModel / addSolid / demAt …)。
//
// 作り方は首里城の正殿・守礼門と同じ。VoxelBuilder に 0.25〜0.5m の箱を積んで、
// 1 つの建物を 1 枚のジオメトリ(placeModel)にする。歩くときの当たりは addSolid。
// 屋根は「高さ場」で作る(寄棟・切妻・反りあがり屋根をひとつの関数でまかなう)。

// ------------------------------------------------ 色(写真から)
const TILE_A = 0xb6533a, TILE_B = 0xa3472f, TILE_L = 0xd49d88;   // 赤瓦と、瓦の列の漆喰
const PLASTER = 0xece4d2, WHITE = 0xf1ece2, VERM = 0xc4382a, VERM_D = 0x8f2a1c;
const LIME = 0xc9c3b3, LIME_D = 0x9c978b, ROCK = [0x8f8b82, 0x9d988c, 0x7f7b72, 0xa8a398];   // 琉球石灰岩
const BLACK_T = 0x4b4e53, BLACK_L = 0x6a6d72;                       // 黒っぽい瓦(福州園)
const GOLD = 0xd6a53a, WOOD = 0x6e5038, GREEN = 0x6f9c49;

/** 建物づくりの小道具(api の VoxelBuilder / hash3 を使う) */
function kit(api) {
  const { VoxelBuilder, hash3, placeModel, addSolid, demAt, THREE } = api;
  const K = {};
  const pick = (c, i, y, k) => (typeof c === 'function' ? c(i, y, k) : c);
  /** 中身の詰まった箱(i0..i1 × y0..y1 × k0..k1 を両端ふくめて) */
  K.box = (vb, i0, i1, y0, y1, k0, k1, c) => {
    for (let i = i0; i <= i1; i++) for (let y = y0; y <= y1; y++) for (let k = k0; k <= k1; k++) vb.set(i, y, k, pick(c, i, y, k));
  };
  /** 壁: 外周の色で、中まで詰める(中は見えないので、内側の面(三角形)を作らない)。高さ y0..y1 */
  K.ring = (vb, i0, i1, y0, y1, k0, k1, c) => {
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const outer = !(i > i0 && i < i1 && k > k0 && k < k1);
      for (let y = y0; y <= y1; y++) vb.set(i, y, k, outer ? pick(c, i, y, k) : 0x8a8478);
    }
  };
  /** 屋根(高さ場)。hf(dx, dz, i, k) = 軒から dx, dz 箱だけ内側での高さ(箱の数)。瓦は 2 枚の厚み */
  K.roof = (vb, i0, i1, k0, k1, y0, hf, o = {}) => {
    const A = o.a ?? TILE_A, B = o.b ?? TILE_B, L = o.l ?? TILE_L, ridgeC = o.ridge ?? PLASTER;
    let top = -Infinity;
    const cells = [];
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const dx = Math.min(i - i0, i1 - i), dz = Math.min(k - k0, k1 - k);
      const h = hf(dx, dz, i, k);
      if (h == null || h < 0) continue;
      cells.push([i, k, dx, dz, h]);
      top = Math.max(top, h);
    }
    for (const [i, k, dx, dz, h] of cells) {
      const y = y0 + Math.round(h);
      const alongZ = o.alongZ ?? dz <= dx;           // 軒が z 側なら、瓦の列は x 方向に並ぶ
      const stripe = (alongZ ? i : k) % 4 === 0;
      const ridge = h >= top - 0.3 && !o.noRidge;
      const c = ridge ? ridgeC : (stripe ? L : ((i + k + y) % 2 ? A : B));
      // 軒の出(over 箱)より内側は、屋根の下まで詰める(裏の面を作らない)
      const deep = Math.min(dx, dz) >= (o.over ?? 3) ? y - y0 + 1 : (o.thick ?? 2);
      for (let t = 0; t < deep; t++) vb.set(i, y - t, k, t < 2 ? c : 0x7a5a48);
    }
    return top;
  };
  /** 寄棟(四方に傾く)。sx, sz = 1 箱ぶん内側へ進むごとに上がる高さ */
  K.hip = (vb, i0, i1, k0, k1, y0, sx, sz, o) => K.roof(vb, i0, i1, k0, k1, y0, (dx, dz) => Math.min(dx * sx, dz * sz), o);
  /** 切妻(棟が x 方向、z 側へ傾く) */
  K.gableX = (vb, i0, i1, k0, k1, y0, sz, o) => K.roof(vb, i0, i1, k0, k1, y0, (dx, dz) => dz * sz, { ...o, alongZ: true });
  /** 切妻(棟が z 方向、x 側へ傾く) */
  K.gableZ = (vb, i0, i1, k0, k1, y0, sx, o) => K.roof(vb, i0, i1, k0, k1, y0, (dx) => dx * sx, { ...o, alongZ: false });
  /** 中心を合わせた VoxelBuilder(W×D 箱、s m) */
  K.vb = (W, D, s = 0.5) => new VoxelBuilder(s, [-W * s / 2, 0, -D * s / 2]);
  /** 柱の並び(x 方向) */
  K.pillarsX = (vb, i0, i1, k, y0, y1, step, c) => {
    for (let i = i0; i <= i1; i += step) for (let y = y0; y <= y1; y++) vb.set(i, y, k, c);
  };
  /** 箱を f 倍の大きさにまとめる(f×f×f の中に半分以上詰まっていれば 1 つの箱)。大きな建物の三角形を減らす */
  K.coarsen = (vb, f) => {
    if (f <= 1) return vb;
    const out = new VoxelBuilder(vb.s * f, vb.o), cnt = new Map();
    for (const [x, y, z, rgb] of vb.map.values()) {
      const key = `${Math.floor(x / f)},${Math.floor(y / f)},${Math.floor(z / f)}`;
      let e = cnt.get(key);
      if (!e) cnt.set(key, (e = { n: 0, top: -Infinity, rgb, x: Math.floor(x / f), y: Math.floor(y / f), z: Math.floor(z / f) }));
      e.n++;
      if (y >= e.top) { e.top = y; e.rgb = rgb; }
    }
    for (const e of cnt.values()) if (e.n >= f * f * f * 0.45) out.set(e.x, e.y, e.z, e.rgb);
    return out;
  };
  /** 建物を置く(yaw: 正面(+z)を向ける向き = atan2(dx, dz))。f > 1 なら箱を粗くする */
  K.put = (vb, x, z, yaw, jit = 0.05, dy = 0, f = 1) => placeModel(K.coarsen(vb, f).build(jit), x, z, yaw, demAt(x, z) + dy);
  K.solid = (x, z, w, d, yaw, h, dy = 0) => addSolid(x, z, w, d, yaw, demAt(x, z) + dy + h);
  K.face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  /** 鳥居(朱塗り、柱 2 本+笠木+貫)。幅 w m・高さ h m。向きは x 方向に開く */
  K.torii = (x, z, yaw, w = 5, h = 5, base = demAt(x, z)) => {
    const s = 0.25, W = Math.round(w / s), H = Math.round(h / s), vb = new VoxelBuilder(s, [-W * s / 2, 0, -2 * s]);
    for (const i of [2, W - 3]) for (let y = 0; y < H; y++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) vb.set(i + a, y, b, VERM);
    for (const i of [2, W - 3]) for (let y = 0; y < 2; y++) for (let a = -1; a < 3; a++) for (let b = -1; b < 3; b++) vb.set(i + a, y - 0, b, 0x4a4a4a);
    for (let i = 3; i <= W - 4; i++) for (let y = H - 8; y < H - 6; y++) for (let b = 0; b < 2; b++) vb.set(i, y, b, VERM);   // 貫
    for (let i = -2; i <= W + 1; i++) {                                                                                    // 笠木(両端が反る)
      const up = i < 3 || i > W - 4 ? 1 : 0;
      for (let y = H; y < H + 2; y++) for (let b = -1; b < 3; b++) vb.set(i, y + up, b, y === H + 1 && up === 0 ? 0x2c2a28 : VERM_D);
    }
    for (let i = 4; i <= W - 5; i++) for (let y = H - 4; y < H; y++) vb.set(i, y, 0, VERM_D);        // 島木
    placeModel(vb.build(0.04), x, z, yaw, base);
  };
  K.hash = hash3;
  K.THREE = THREE;
  return K;
}

/** 崖の面を灰色の岩にする(2m の地面の段差のうち、落差が大きい面にだけ石の貼り紙を重ねる) */
function cliffRock(api, x0, z0, x1, z1, minDrop = 0.9, maxDrop = 14, topDrop = 1.4) {
  const { THREE, Mesher, voxelMat, hash3, groundAt, group, SIDES, sideQuad } = api;
  const M = new Mesher(), c = new THREE.Color();
  for (let z = z0; z < z1; z += 2) for (let x = x0; x < x1; x += 2) {
    const h = groundAt(x + 1, z + 1);
    let steep = 0;
    for (const [dx, dz] of SIDES) steep = Math.max(steep, h - groundAt(x + 1 + dx * 2, z + 1 + dz * 2));
    if (steep >= topDrop && h > 2.5) {   // 斜面の上面も岩に(草の段々を隠す)
      const r = hash3(x, z, 91);
      c.setHex(ROCK[Math.floor(r * ROCK.length) % ROCK.length]);
      const k = 0.95 + hash3(x, z, 92) * 0.12;
      M.quad([x, h + 0.04, z + 2], [x + 2, h + 0.04, z + 2], [x + 2, h + 0.04, z], [x, h + 0.04, z], [0, 1, 0], c.r * k, c.g * k, c.b * k);
    }
    for (const [dx, dz, n] of SIDES) {
      const nh = groundAt(x + 1 + dx * 2, z + 1 + dz * 2);
      if (h - nh < minDrop || h - nh > maxDrop) continue;
      // 1m × 0.5m の石のブロックに分けて、色を揺らす
      for (let u = 0; u < 2; u++) for (let y = nh; y < h - 0.01; y += 0.5) {
        let xa = dx ? x : x + u, xb = dx ? x + 2 : xa + 1, za = dx ? z + u : z, zb = dx ? za + 1 : z + 2;
        const o = 0.05;
        xa += dx * o; xb += dx * o; za += dz * o; zb += dz * o;
        const r = hash3(Math.floor(xa * 2), Math.floor(y * 2), Math.floor(za * 2));
        c.setHex(ROCK[Math.floor(r * ROCK.length) % ROCK.length]);
        const k = 0.88 + hash3(Math.floor(xa * 3), Math.floor(y * 3), Math.floor(za * 3)) * 0.2;
        sideQuad(M, dx, dz, xa, xb, za, zb, y, Math.min(h, y + 0.5), n, c.r * k, c.g * k, c.b * k);
      }
    }
  }
  if (M.empty) return;
  const mesh = new THREE.Mesh(M.build(), voxelMat);
  mesh.receiveShadow = true;
  group.add(mesh);
}

export const LANDMARKS = {};

/** やちむん通りの店の置き場所: 中心線 line に沿って step m おき、両側に off m だけ離して。正面は道のほう */
export function shopSites(line, step = 10, off = 7.4, skip = () => false) {
  const out = [];
  let acc = step * 0.6;
  for (let e = 1; e < line.length; e++) {
    const [ax, az] = line[e - 1], [bx, bz] = line[e], L = Math.hypot(bx - ax, bz - az);
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    for (; acc < L; acc += step) {
      for (const sd of [-1, 1]) {
        const nx = -tz * sd, nz = tx * sd;               // 道の左右のどちらか
        const x = ax + tx * acc + nx * off, z = az + tz * acc + nz * off;
        if (skip(x, z)) continue;
        out.push({ x, z, yaw: Math.atan2(-nx, -nz), sd, n: out.length });
      }
    }
    acc -= L;
  }
  return out;
}

// ================================================= 波上宮
// 海に突き出た崖の上(標高 12.5m の平らな台地)に、南向きの拝殿と本殿。赤瓦の屋根・白い壁・朱の柱。
LANDMARKS.naminoue = (api) => {
  const K = kit(api);
  // 崖(ビーチ側=北・東・西の落ち込み)を灰色の岩肌に
  cliffRock(api, -6140, 246, -6050, 350, 0.9);

  /** 拝殿・本殿どちらも使う、白壁に朱の柱の殿舎。W×D は 0.5m の箱の数 */
  const hall = (W, D, wallH, plinth, rise) => {
    const vb = K.vb(W, D);
    K.box(vb, 0, W - 1, 0, plinth - 1, 0, D - 1, (i, y, k) => ((i + k) % 5 ? LIME : 0xd9d4c6));         // 石の基壇
    const y0 = plinth, y1 = plinth + wallH - 1;
    K.ring(vb, 3, W - 4, y0, y1, 3, D - 4, (i, y, k) => {
      const edge = k === 3 || k === D - 4 || i === 3 || i === W - 4;
      if (edge && ((i - 3) % 5 === 0 || (k - 3) % 5 === 0)) return VERM;                                  // 朱の柱
      return y >= y1 - 1 ? VERM_D : WHITE;                                                              // 上に朱の長押
    });
    // 正面(+z)に朱の柱の縁側
    for (let i = 3; i <= W - 4; i += 5) for (let y = y0; y <= y1; y++) vb.set(i, y, D - 2, VERM);
    for (let i = 3; i <= W - 4; i++) vb.set(i, y1, D - 2, VERM_D);
    const top = K.hip(vb, -2, W + 1, -2, D + 1, y1 + 1, 0.36, 0.46);
    return { vb, top: y1 + 1 + top };
  };
  // 拝殿(手前)
  {
    const W = 44, D = 26, { vb } = hall(W, D, 10, 2, 0);
    // 正面の唐破風の張り出し
    K.box(vb, 17, 26, D - 1, D + 4, 2, 2, LIME);
    K.ring(vb, 18, 25, D - 1, D + 3, 3, 8, (i, y, k) => ((i === 18 || i === 25) && (k === D + 3 || k === D - 1) ? VERM : WHITE));
    K.roof(vb, 16, 27, D - 3, D + 6, 11, (dx) => dx * 0.9 + 0.5, { alongZ: false });
    K.put(vb, -6101.5, 292, 0);
    K.solid(-6101.5, 292, 20, 12, 0, 9, 1);
  }
  // 本殿(奥。やや高い土台、屋根も少し高い)
  {
    const W = 30, D = 24, { vb } = hall(W, D, 10, 4, 0);
    K.put(vb, -6102.5, 277.5, 0);
    K.solid(-6102.5, 277.5, 14, 11, 0, 9, 1);
  }
  // 手水舎(四本柱の小さな屋根)
  {
    const W = 12, D = 12, vb = K.vb(W, D);
    K.box(vb, 1, W - 2, 0, 1, 1, D - 2, LIME);
    for (const i of [2, W - 3]) for (const k of [2, D - 3]) for (let y = 2; y <= 9; y++) vb.set(i, y, k, VERM);
    K.box(vb, 4, W - 5, 2, 3, 4, D - 5, 0x8aa6b2);                                                       // 水盤
    K.hip(vb, -1, W, -1, D, 10, 0.6, 0.6);
    K.put(vb, -6105.5, 323.4, 0);
  }
  // 神門の鳥居(朱塗り)
  K.torii(-6104, 335, 0, 5.5, 5.2);
  K.torii(-6104, 348, 0, 6, 5.6, api.demAt(-6104, 348));

  // 社務所(長い二階建て。白壁に赤瓦)
  {
    const W = 100, D = 38, vb = K.vb(W, D);
    K.box(vb, 0, W - 1, 0, 1, 0, D - 1, LIME);
    K.ring(vb, 3, W - 4, 2, 13, 3, D - 4, (i, y, k) => (y === 7 ? LIME : ((y === 4 || y === 10) && i % 4 < 2 ? 0x6f8794 : WHITE)));
    K.hip(vb, -2, W + 1, -2, D + 1, 14, 0.4, 0.5);
    K.put(vb, -6080.6, 304.6, -1.5, 0.05, 0, 2);
    K.solid(-6080.6, 304.6, 50, 18, -1.5, 14, 0);
  }
  // 護国寺(本堂: 朱の壁・二重の赤瓦屋根)
  {
    const W = 46, D = 32, vb = K.vb(W, D);
    K.box(vb, 0, W - 1, 0, 1, 0, D - 1, LIME);
    K.ring(vb, 4, W - 5, 2, 11, 4, D - 5, (i, y, k) => ((i - 4) % 5 === 0 || (k - 4) % 5 === 0 ? VERM_D : (y > 8 ? VERM_D : 0xd9c8a8)));
    K.hip(vb, -1, W, -1, D, 12, 0.7, 0.9, { thick: 2 });                                                 // 下の屋根(裳階)
    K.ring(vb, 10, W - 11, 14, 19, 8, D - 9, (i, y, k) => ((i - 10) % 4 === 0 ? VERM_D : VERM));
    K.hip(vb, 6, W - 7, 5, D - 6, 20, 0.5, 0.7);
    K.put(vb, -6053, 361, 0.54, 0.05, 0, 2);
    K.solid(-6053, 361, 22, 16, 0.54, 11, 0);
  }
  // 天尊廟(久米の中国風の廟: 朱の壁・反りの強い灰緑の瓦)
  const chinese = (W, D, h) => {
    const vb = K.vb(W, D);
    K.box(vb, 0, W - 1, 0, 1, 0, D - 1, LIME);
    K.ring(vb, 3, W - 4, 2, 2 + h, 3, D - 4, (i, y, k) => ((i - 3) % 6 === 0 || (k - 3) % 6 === 0 ? VERM_D : VERM));
    const roofOpt = { a: 0x5c6b65, b: 0x4d5a55, l: 0x7e8c86, ridge: 0x8d9a93 };
    // 軒先の四隅が反りあがる
    K.roof(vb, -2, W + 1, -2, D + 1, 3 + h, (dx, dz) => {
      const e = Math.min(dx, dz);
      return Math.min(dx * 0.9, dz * 1.1) + (e < 2 ? (2 - e) * 0.9 : 0);
    }, roofOpt);
    return vb;
  };
  {
    const vb = chinese(24, 18, 8);
    K.put(vb, -6013, 410.8, -0.93);
    K.solid(-6013, 410.8, 11, 8, -0.93, 10, 0);
  }
  {
    const W = 16, D = 8, vb = K.vb(W, D);
    K.box(vb, 0, W - 1, 0, 1, 0, D - 1, LIME);
    K.box(vb, 1, W - 2, 2, 10, 2, D - 3, (i, y, k) => ((i === 1 || i === W - 2 || i === 7 || i === 8) ? VERM_D : (i < 5 || i > W - 6 ? VERM : (y < 8 && i >= 5 && i <= W - 6 ? 0x2c2a28 : VERM))));
    K.roof(vb, -2, W + 1, -2, D + 1, 11, (dx, dz) => Math.min(dx * 1.0, dz * 1.5) + (Math.min(dx, dz) < 2 ? (2 - Math.min(dx, dz)) * 0.8 : 0), { a: 0x5c6b65, b: 0x4d5a55, l: 0x7e8c86, ridge: 0x8d9a93 });
    K.put(vb, -6037.6, 429.3, -0.94);
    for (const sd of [-1, 1]) K.solid(-6037.6 + Math.cos(-0.94) * sd * 2.6, 429.3 - Math.sin(-0.94) * sd * 2.6, 2.4, 3.4, -0.94, 5, 0);
  }
};

// ------------------------------------------------ 石のアーチ橋(0.25m の箱)。a → b へかかる。
// 写真(識名園・福州園)のように、石灰岩の欄干と、真ん中がふくらんだ橋げた。
function archBridge(api, K, ax, az, bx, bz, { w = 2.4, rise = 1.4, y = 0, pier = 2, col = LIME, rail = LIME_D } = {}) {
  const { VoxelBuilder, hash3, placeModel } = api;
  const s = 0.25, L = Math.hypot(bx - ax, bz - az), N = Math.round(L / s), Wd = Math.round(w / s);
  const vb = new VoxelBuilder(s, [0, 0, -w / 2]);
  const R = Math.round(rise / s);
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N * 2 - 1, deck = Math.round(R * (1 - t * t)) + 4;   // 橋の上面の高さ(箱の数)
    for (let k = 0; k < Wd; k++) {
      const edge = k < 2 || k >= Wd - 2;
      for (let yy = Math.max(deck - 3, 0); yy <= deck; yy++) vb.set(i, yy, k, col);
      if (edge) for (let yy = deck + 1; yy <= deck + 3; yy++) vb.set(i, yy, k, i % 8 < 7 ? rail : col);   // 欄干
    }
    if (i < pier * 4 || i >= N - pier * 4) for (let k = 0; k < Wd; k++) for (let yy = -4; yy < deck - 3; yy++) vb.set(i, yy, k, col);   // 橋台
  }
  const yaw = -Math.atan2(bz - az, bx - ax);
  placeModel(vb.build(0.06), ax, az, yaw, y);
}

// ================================================= 識名園
// 琉球王家の別邸。御殿(赤瓦・木の柱・低い軒)が北にあり、心字池の南に六角堂が浮かぶ。石橋が 2 つ。
LANDMARKS.shikinaen = (api) => {
  const K = kit(api), { groundAt, hash3 } = api;
  const WATER = groundAt(-1690, 2170);          // 池の水面の高さ(水のセルの上面)
  // 御殿: 低い土台に木の柱と白い障子、大きな赤瓦の寄棟。南(池)向き
  {
    const W = 68, D = 36, vb = K.vb(W, D);
    K.box(vb, 0, W - 1, -3, 1, 0, D - 1, LIME);                                                          // 石積みの土台
    const wall = (i, y, k) => {
      const edge = k === 4 || k === D - 5 || i === 4 || i === W - 5;
      if (edge && (i - 4) % 6 === 0) return 0x6b4a30;                                                   // 木の柱
      if (y >= 7) return 0x6b4a30;
      return y < 5 ? 0xe9e0c8 : 0xd8cdb0;                                                               // 障子・壁
    };
    K.ring(vb, 4, W - 5, 2, 7, 4, D - 5, wall);
    // 南の縁側(木の床と細い柱)
    K.box(vb, 4, W - 5, 2, 2, D - 4, D - 2, 0x8a6a48);
    for (let i = 4; i <= W - 5; i += 6) for (let y = 3; y <= 7; y++) vb.set(i, y, D - 2, 0x6b4a30);
    K.hip(vb, -3, W + 2, -3, D + 2, 8, 0.4, 0.5);
    // 屋根の南側に、さらに低い庇の屋根(御殿は 3 つの棟がつながる)
    K.put(vb, -1682, 2100, 0.16, 0.05);
    K.solid(-1682, 2100, 33, 16, 0.16, 7, 0);
  }
  // 六角堂(池の島)。島 → 六角堂 → 石橋 2 本
  const IX = -1658, IZ = 2149;
  {
    // 石積みの島(円形、0.5m の箱)
    const iv = new api.VoxelBuilder(0.5, [0, 0, 0]);
    for (let i = -17; i <= 17; i++) for (let k = -17; k <= 17; k++) {
      const r = Math.hypot(i, k);
      if (r > 14 + hash3(i, k, 5) * 0.8) continue;
      for (let y = -4; y <= 0; y++) iv.set(i, y, k, r > 12 ? (hash3(i, y, k) < 0.5 ? LIME : LIME_D) : (hash3(i, k, 6) < 0.3 ? 0xa59f8e : 0xd3c9b0));
    }
    api.placeModel(iv.build(0.05), IX, IZ, 0, WATER);
    const vb = new api.VoxelBuilder(0.25, [0, 0, 0]);
    // 六角形: 辺心距離 ap(箱) で壁・柱・屋根
    const hexD = (x, z) => Math.max(...[0, 1, 2, 3, 4, 5].map((n) => x * Math.cos(n * Math.PI / 3 + Math.PI / 6) + z * Math.sin(n * Math.PI / 3 + Math.PI / 6)));
    const ap = 11;
    for (let i = -14; i <= 14; i++) for (let k = -14; k <= 14; k++) {
      const d = hexD(i, k);
      if (d <= ap + 1) for (let y = 2; y <= 3; y++) vb.set(i, y, k, 0xd3c9b0);                         // 床(島の上面は y=0.5m)
      if (d <= ap && d > ap - 2) for (let y = 4; y <= 16; y++) vb.set(i, y, k, y > 14 ? 0x6b4a30 : (hash3(i, y, k) < 0.15 ? 0x6b4a30 : 0xece4d2));
    }
    // 角の柱(焦げ茶)
    for (let n = 0; n < 6; n++) {
      const a = n * Math.PI / 3, cx = Math.round(Math.cos(a) * ap / Math.cos(Math.PI / 6)), cz = Math.round(Math.sin(a) * ap / Math.cos(Math.PI / 6));
      for (let y = 4; y <= 16; y++) vb.set(cx, y, cz, 0x6b4a30);
    }
    // 六角錐の赤瓦屋根(軒は少し反る)
    for (let i = -20; i <= 20; i++) for (let k = -20; k <= 20; k++) {
      const d = hexD(i, k);
      if (d > ap + 6) continue;
      const h = Math.max(0, (ap + 6 - d) * 0.95) + (d > ap + 3 ? (d - ap - 3) * 0.5 : 0);
      const y = 17 + Math.round(h), ang = Math.atan2(k, i);
      const c = Math.round((ang + 4) * 10) % 4 === 0 ? TILE_L : ((i + k + y) % 2 ? TILE_A : TILE_B);
      vb.set(i, y, k, c); vb.set(i, y - 1, k, c);
    }
    for (let y = 17 + Math.round((ap + 6) * 0.95); y < 17 + Math.round((ap + 6) * 0.95) + 5; y++) vb.set(0, y, 0, GOLD);   // 宝珠
    api.placeModel(vb.build(0.05), IX, IZ, 0, WATER + 0.5);
    K.solid(IX, IZ, 7, 7, 0, 6, WATER - api.demAt(IX, IZ));
    // 石橋: 北の岸へアーチ橋、東の岸へ平らな橋
    archBridge(api, K, IX - 1, IZ - 6.5, IX - 14, IZ - 24, { w: 2.6, rise: 1.6, y: WATER + 0.5 });
    archBridge(api, K, IX + 6.5, IZ + 0.5, IX + 22, IZ - 2, { w: 2.2, rise: 0.5, y: WATER + 0.5 });
  }
};

/** 向きをそろえて四角形を足す(out = 外向きの法線。逆巻きなら頂点順を入れ替える) */
function quadOut(M, a, b, c, d, out, r, g, bl) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const f = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
  const L = Math.hypot(...out) || 1;
  M.quad(a, f ? d : b, c, f ? b : d, [out[0] / L, out[1] / L, out[2] / L], r, g, bl);
}
/** 塀(多角形の辺に沿った白壁+黒っぽい瓦の笠)。2〜3m ごとに地面の高さに合わせて立てる */
function wallAlong(api, pts, { closed = true, h = 2.6, t = 0.5, body = 0xf0ede4, cap = 0x4b4e53, skip = () => false } = {}) {
  const { THREE, Mesher, voxelMat, groundAt, hash3, group } = api;
  const M = new Mesher(), cb = new THREE.Color(), cc = new THREE.Color(cap);
  const n = closed ? pts.length : pts.length - 1;
  for (let e = 0; e < n; e++) {
    const [ax, az] = pts[e], [bx, bz] = pts[(e + 1) % pts.length];
    const L = Math.hypot(bx - ax, bz - az), N = Math.max(1, Math.round(L / 2.5));
    const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx;
    for (let q = 0; q < N; q++) {
      const x0 = ax + (bx - ax) * q / N, z0 = az + (bz - az) * q / N, x1 = ax + (bx - ax) * (q + 1) / N, z1 = az + (bz - az) * (q + 1) / N;
      if (skip((x0 + x1) / 2, (z0 + z1) / 2)) continue;
      const y0 = Math.min(groundAt(x0, z0), groundAt(x1, z1), groundAt((x0 + x1) / 2, (z0 + z1) / 2)) - 0.5;
      const yt = y0 + 0.5 + h, yc = yt + 0.4, tt = t / 2, tc = tt + 0.12;
      cb.setHex(body);
      const k = 0.96 + hash3(Math.floor(x0), Math.floor(z0), 7) * 0.08;
      const P = (x, z, y, w) => [x + nx * w, y, z + nz * w];
      for (const sd of [-1, 1]) {   // 両面の壁
        quadOut(M, P(x0, z0, y0, sd * tt), P(x1, z1, y0, sd * tt), P(x1, z1, yt, sd * tt), P(x0, z0, yt, sd * tt), [nx * sd, 0, nz * sd], cb.r * k, cb.g * k, cb.b * k);
        quadOut(M, P(x0, z0, yt, sd * tc), P(x1, z1, yt, sd * tc), P(x1, z1, yc, sd * tc), P(x0, z0, yc, sd * tc), [nx * sd, 0, nz * sd], cc.r * k, cc.g * k, cc.b * k);
        quadOut(M, P(x0, z0, yt, sd * tt), P(x1, z1, yt, sd * tt), P(x1, z1, yt, sd * tc), P(x0, z0, yt, sd * tc), [0, -1, 0], cc.r * 0.6, cc.g * 0.6, cc.b * 0.6);
      }
      quadOut(M, P(x0, z0, yc, -tc), P(x1, z1, yc, -tc), P(x1, z1, yc, tc), P(x0, z0, yc, tc), [0, 1, 0], cc.r * 1.1 * k, cc.g * 1.1 * k, cc.b * 1.1 * k);
    }
  }
  if (M.empty) return;
  const mesh = new THREE.Mesh(M.build(), voxelMat);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

// ================================================= 福州園
// 那覇市と福州市の友好でつくられた中国式庭園。白い塀に黒っぽい瓦の笠、池のほとりの楼閣、岩山の滝、アーチ橋。
LANDMARKS.fukushuen = (api) => {
  const K = kit(api), { groundAt, hash3 } = api;
  const garden = [[-5639, 559], [-5650, 561], [-5662, 546], [-5680, 552], [-5688, 555], [-5690, 563], [-5691, 567], [-5687, 585], [-5692, 617], [-5682, 628],
    [-5640, 615], [-5629, 631], [-5619, 633], [-5612, 636], [-5608, 638], [-5605, 642], [-5604, 649], [-5604, 662], [-5606, 669], [-5606, 675], [-5602, 682],
    [-5597, 689], [-5588, 688], [-5543, 669], [-5624, 576], [-5629, 578], [-5632, 575], [-5635, 571], [-5634, 565]];
  // 門の前は塀を切る
  wallAlong(api, garden, { skip: (x, z) => Math.hypot(x + 5633, z - 574) < 6 });
  const dark = { a: BLACK_T, b: 0x3c3f44, l: BLACK_L, ridge: 0x7b7e83 };
  /** 黒瓦の屋根(軒先の四隅が大きく反る) */
  const cRoof = (vb, i0, i1, k0, k1, y0, sx, sz, up = 1.0) => K.roof(vb, i0, i1, k0, k1, y0, (dx, dz) => {
    const e = Math.min(dx, dz);
    return Math.min(dx * sx, dz * sz) + (e < 3 ? (3 - e) * up : 0);
  }, dark);

  // 入口の門(白壁に黒瓦・赤い提灯)。写真(Mapillary)のとおり、庭の北東の角にあり、北東の道に向かって建つ
  {
    const W = 24, D = 12, vb = K.vb(W, D);
    K.box(vb, 0, W - 1, 0, 1, 0, D - 1, LIME_D);
    K.box(vb, 2, W - 3, 2, 9, 3, D - 4, (i, y, k) => (i >= 8 && i <= 15 && y < 8 ? 0x2c2a28 : ((i - 2) % 12 < 2 ? VERM : WHITE)));
    for (const i of [8, 15]) for (let y = 2; y <= 9; y++) for (let k = 3; k <= D - 4; k++) vb.set(i, y, k, VERM_D);
    const top = K.roof(vb, -1, W, 0, D - 1, 10, (dx, dz) => dz * 1.3 + (dx < 3 ? (3 - dx) * 1.0 : 0), { ...dark, alongZ: true });
    // 棟の両端に立ちあがる角のような飾り(写真のとおり、内側へ巻く)
    for (const [i, dir] of [[1, 1], [W - 2, -1]]) for (let t = 0; t < 8; t++) vb.set(i + (t > 4 ? dir * (t - 4) : 0), 10 + Math.round(top) + t, D >> 1, t > 6 ? 0x7b7e83 : BLACK_T);
    // 正面の石段と、両わきの白壁の窓(透かし)
    K.box(vb, 8, 15, 0, 1, D, D + 2, LIME);
    for (const [a0, a1] of [[0, 5], [W - 6, W - 1]]) for (let i = a0 + 1; i <= a1 - 1; i++) for (let y = 4; y <= 6; y++) vb.set(i, y, D - 3, 0x3a3a3a);
    for (const i of [9, 14]) for (let y = 6; y <= 7; y++) vb.set(i, y, D - 3, 0xd8352a);   // 赤い提灯
    K.put(vb, -5634.7, 576, 2.37);
    K.solid(-5634.7, 576, 10, 4, 2.37, 5, 0);
  }
  // 池のほとりの楼閣(二階建て。赤い柱・白壁・黒瓦の反り屋根)
  {
    const W = 24, D = 24, vb = K.vb(W, D);
    K.box(vb, 0, W - 1, 0, 2, 0, D - 1, LIME);
    K.ring(vb, 3, W - 4, 3, 10, 3, D - 4, (i, y, k) => (((i - 3) % 6 === 0 || (k - 3) % 6 === 0) ? VERM : (y >= 6 && y <= 8 ? 0x3a3a3a : WHITE)));
    cRoof(vb, -2, W + 1, -2, D + 1, 11, 0.7, 0.7, 1.0);
    K.ring(vb, 6, W - 7, 14, 20, 6, D - 7, (i, y, k) => (((i - 6) % 4 === 0 || (k - 6) % 4 === 0) ? VERM : 0xd9d0b8));
    cRoof(vb, 2, W - 3, 2, D - 3, 21, 0.8, 0.8, 1.0);
    K.put(vb, -5655, 608, 0.15);
    K.solid(-5655, 608, 8, 8, 0.15, 10, 0);
  }
  // 池の南の広間(長い切妻。両端の破風が反りあがる)
  {
    const W = 46, D = 26, vb = K.vb(W, D);
    K.box(vb, 0, W - 1, 0, 1, 0, D - 1, LIME);
    K.ring(vb, 4, W - 5, 2, 9, 4, D - 5, (i, y, k) => (((i - 4) % 7 === 0 || (k - 4) % 7 === 0) ? VERM : (y > 6 ? 0x3a3a3a : WHITE)));
    K.roof(vb, -2, W + 1, -2, D + 1, 10, (dx, dz) => Math.min(dz * 0.9, 9) + (dx < 3 ? (3 - dx) * 1.0 : 0) + (dz < 2 ? (2 - dz) * 0.8 : 0), { ...dark, alongZ: true });
    K.put(vb, -5635, 599, -0.97, 0.05, 0, 2);
    K.solid(-5635, 599, 21, 12, -0.97, 8, 0);
  }
  // 東の池の岩山と滝・楼閣
  {
    const R = 17, vb = new api.VoxelBuilder(0.5, [-R * 0.5, 0, -R * 0.5]);
    for (let i = 0; i < 2 * R; i++) for (let k = 0; k < 2 * R; k++) {
      const r = Math.hypot(i - R, k - R) / R;
      if (r > 1) continue;
      const hh = Math.round((1 - r) ** 1.1 * 15 + hash3(i, 3, k) * 2 - 1);
      for (let y = -3; y <= hh; y++) {
        const moss = y < 3 && hash3(i, y, k) < 0.35;
        vb.set(i, y, k, moss ? 0x6a7a55 : ROCK[Math.floor(hash3(i, y, k + 9) * ROCK.length) % ROCK.length]);
      }
    }
    // 滝(東の面を白い水が落ちる)
    for (let k = R - 2; k <= R + 1; k++) for (let y = -1; y <= 12; y++) {
      for (let i = R + 1; i < 2 * R; i++) {
        if (vb.has(i, y, k) && !vb.has(i + 1, y, k)) { vb.set(i, y, k, hash3(i, y, k) < 0.5 ? 0xdff0f6 : 0xbfe0ec); break; }
      }
    }
    K.put(vb, -5593, 673, 0, 0.06);
    K.solid(-5593, 673, 8, 8, 0, 6, 0);
  }
  {
    const W = 16, D = 16, vb = K.vb(W, D);
    K.box(vb, 0, W - 1, 0, 2, 0, D - 1, LIME);
    for (const i of [2, W - 3]) for (const k of [2, D - 3]) for (let y = 3; y <= 10; y++) vb.set(i, y, k, VERM);
    cRoof(vb, -2, W + 1, -2, D + 1, 11, 0.8, 0.8, 1.1);
    K.put(vb, -5566, 670, 0.2);
    K.solid(-5566, 670, 6, 6, 0.2, 6, 0);
  }
  // 西の池のアーチ橋
  const WATER = groundAt(-5659, 590);
  archBridge(api, K, -5668, 584, -5648, 584, { w: 2.2, rise: 1.8, y: WATER + 0.5 });
};

// ================================================= 壺屋やちむん通り
// 石畳の細い坂道の両側に、赤瓦の焼き物の店。軒先に壺を積む。斜面の東ヌ窯(登り窯)と、入口のうふシーサー。
const TSUBOYA_LINE = [[-4180, 1053], [-4140, 1089], [-4131, 1117], [-4119, 1128], [-4062, 1142], [-4006, 1169], [-3986, 1196], [-3957, 1218], [-3909, 1240], [-3876, 1256]];
const TSUBOYA_SKIP = ([x, z]) => Math.hypot(x + 4196, z - 1115) < 14 || Math.hypot(x + 3903, z - 1192) < 18 || Math.hypot(x + 4050, z - 1172) < 14;
export const tsuboyaSites = () => shopSites(TSUBOYA_LINE, 17, 7.6, (x, z) => TSUBOYA_SKIP([x, z]) || z < 1085 && x < -4150);
/** 壺 1 つ(0.25m の箱)。膨らんだ胴と細い口 */
function jar(vb, cx, cz, y0, h, r, c, lid) {
  for (let y = 0; y < h; y++) {
    const t = y / (h - 1), rad = Math.max(1, Math.round(r * (0.45 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.75) * (t > 0.85 ? 0.7 : 1)));
    for (let i = -rad; i <= rad; i++) for (let k = -rad; k <= rad; k++) {
      if (Math.hypot(i, k) > rad + 0.3) continue;
      vb.set(cx + i, y0 + y, cz + k, y === h - 1 ? lid : (y % 5 === 2 ? 0x2c2218 : c));
    }
  }
}
LANDMARKS.tsuboya = (api) => {
  const K = kit(api), { hash3, THREE, VoxelBuilder, placeModel, demAt } = api;
  // 壺の山(3 種類を使いまわす)
  const jarSets = [0, 1, 2].map((v) => {
    const vb = new VoxelBuilder(0.25, [-1.2, 0, -0.5]);
    const cols = [0x7b4a2a, 0x9a5b2e, 0x3f6e4a, 0x2f4a7a, 0xb88a4a, 0x6a3a22];
    jar(vb, 3, 3, 0, 9, 3.5, cols[(v * 2) % 6], 0x4a2f1c);
    jar(vb, 11, 3, 0, 8, 3, cols[(v * 2 + 1) % 6], 0x4a2f1c);
    if (v > 0) jar(vb, 7, 3, 9, 7, 2.6, cols[(v * 2 + 3) % 6], 0x4a2f1c);
    return vb.build(0.05);
  });
  const WALLS = [0xf0e8d6, 0xe3d7bd, 0xd8cfb8, 0xf4efe2, 0xcfc4a8];
  // 店(1m の箱)。W 箱 × D 箱、1〜2 階、赤瓦の寄棟、正面(+z)の軒先に店先の暗がりと看板
  const shopGeo = (w, d, floors, wall, v) => {
    const vb = new VoxelBuilder(1, [-w / 2, 0, -d / 2]);
    for (let i = 0; i < w; i++) for (let k = 0; k < d; k++) vb.set(i, -1, k, LIME_D);
    const H = floors * 3 + 1;
    for (let i = 0; i < w; i++) for (let k = 0; k < d; k++) {
      const inner = i > 0 && i < w - 1 && k > 0 && k < d - 1;
      for (let y = 0; y < H; y++) {
        if (inner) { vb.set(i, y, k, wall); continue; }
        let c = wall;
        if (k === d - 1 && y <= 2 && i > 0 && i < w - 1) c = y === 2 ? 0x5a3b26 : (hash3(i, y, v) < 0.45 ? [0xa0652f, 0x3f6e4a, 0x2f4a7a, 0xb88a4a][Math.floor(hash3(i, y, v + 5) * 4)] : 0x3a2c22);   // 店先
        else if (y < 1) c = LIME;
        else if (y === H - 1) c = VERM_D;
        else if (floors > 1 && y >= 4 && y <= 5 && (i % 2 === 1) && (k === d - 1 || k === 0)) c = 0x4f6b80;
        vb.set(i, y, k, c);
      }
    }
    K.roof(vb, -1, w, -1, d, H, (dx, dz) => Math.min(dx * 0.6, dz * 0.6) + 0.4, { thick: 1, over: 1 });
    return vb.build(0.06);
  };
  const shops = new Map();
  for (const s of tsuboyaSites()) {
    const r = hash3(s.n, 3, 8), floors = r < 0.62 ? 1 : 2;
    const w = 7 + Math.floor(hash3(s.n, 4, 8) * 3), d = 7;
    const key = `${w}|${floors}|${Math.floor(hash3(s.n, 5, 8) * 5)}|${s.n % 3}`;
    if (!shops.has(key)) shops.set(key, shopGeo(w, d, floors, WALLS[Math.floor(hash3(s.n, 5, 8) * 5)], s.n % 3));
    placeModel(shops.get(key), s.x, s.z, s.yaw, demAt(s.x, s.z) + 0.2);
    api.addSolid(s.x, s.z, w - 0.5, d - 0.5, s.yaw, demAt(s.x, s.z) + floors * 3 + 2);
    // 軒先の壺(半分の店)
    if (hash3(s.n, 6, 8) < 0.45) {
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), ox = (hash3(s.n, 7, 8) - 0.5) * (w - 4), px = s.x + fx * (d / 2 + 0.6) + Math.cos(s.yaw) * ox, pz = s.z + fz * (d / 2 + 0.6) - Math.sin(s.yaw) * ox;
      placeModel(jarSets[s.n % 3], px, pz, s.yaw, demAt(px, pz));
    }
  }
  // 登り窯(東ヌ窯 / 南ヌ窯): 斜面に沿って、赤瓦の屋根を持つ焼き室が段々に上がる
  const kiln = (n, x, z, yaw) => {
    const vb = new VoxelBuilder(0.5, [-4, 0, -n * 3.2]);
    for (let c = 0; c < n; c++) {
      const k0 = (n - 1 - c) * 6, y0 = c * 2;
      // 焼き室: 石の壁・奥(上り側)ほど高い。小さな焚き口
      K.ring(vb, 0, 15, y0 - 8, y0 + 4, k0, k0 + 5, (i, y, k) => (y < y0 ? LIME_D : (k === k0 + 5 && i >= 6 && i <= 9 && y <= y0 + 1 ? 0x2a2420 : (y > y0 + 2 ? 0xe9e0c8 : 0xcfc2a2))));
      K.roof(vb, -1, 16, k0 - 1, k0 + 6, y0 + 5, (dx, dz) => Math.min(dz * 0.9, 3.5) + (dx < 1 ? 0 : 0.3), { alongZ: true });
    }
    // 煙突(いちばん上)
    for (let y = 0; y < n * 2 + 8; y++) for (let i = 6; i <= 9; i++) for (let k = -2; k <= 1; k++) if (i > 6 && i < 9 && k > -2 && k < 1 ? y < 0 : true) vb.set(i, y, k, y > n * 2 + 6 ? 0x3a3835 : 0xb0a58e);
    placeModel(vb.build(0.06), x, z, yaw, demAt(x, z));
    api.addSolid(x, z, 8, n * 3.1, yaw, demAt(x, z) + n + 4);
  };
  kiln(6, -3903, 1192, 0);       // 東ヌ窯(斜面は北へ上がる)
  kiln(4, -4050, 1172, 0);       // 南ヌ窯(位置は目安)
  // うふシーサー(入口に座る大きな獅子。0.25m の箱)
  {
    const vb = new VoxelBuilder(0.25, [-1.5, 0, -1.5]), O = 0xc89a55, Od = 0xa87a3a;
    K.box(vb, 0, 11, 0, 3, 0, 11, LIME);                         // 台座
    for (let y = 4; y < 14; y++) for (let i = 3; i <= 8; i++) for (let k = 2; k <= 9; k++) if (Math.hypot(i - 5.5, (k - 7) * 0.8) < 3.4 - (y - 4) * 0.05) vb.set(i, y, k, y % 4 ? O : Od);   // 胴と後ろ脚
    for (const i of [3, 8]) for (let y = 4; y < 12; y++) for (let k = 8; k <= 10; k++) vb.set(i, y, k, Od);                   // 前脚
    for (let y = 12; y < 22; y++) for (let i = 2; i <= 9; i++) for (let k = 5; k <= 11; k++) if (Math.hypot(i - 5.5, y - 17, (k - 8) * 0.9) < 4.6) vb.set(i, y, k, hash3(i, y, k) < 0.3 ? 0x8a5a2a : O);   // 頭とたてがみ
    for (let i = 4; i <= 7; i++) for (let y = 14; y <= 16; y++) vb.set(i, y, 12, 0x3a1a14);                                     // 口の中
    for (const i of [4, 7]) vb.set(i, 19, 12, 0x201810);                                                                           // 目
    for (let i = 4; i <= 7; i++) vb.set(i, 17, 12, 0xf4f0e6);                                                                      // 牙
    placeModel(vb.build(0.05), -4196, 1115, K.face(-4196, 1115, -4140, 1120), demAt(-4196, 1115));
    api.addSolid(-4196, 1115, 3, 3, 0, demAt(-4196, 1115) + 5.5);
  }
};

// ================================================= 第一牧志公設市場とアーケード
// 那覇の台所。2023 年に建て替えられた市場の建物と、市場本通り・平和通りなどの半透明のアーチ屋根(高さ 6〜7m)。
LANDMARKS.ichiba = (api) => {
  const K = kit(api), { THREE, Mesher, groundAt, hash3, group, find, frameOf } = api;
  // ---- アーケード
  // アーケードの通り(OSM の名前つきの歩道。タイルの同じ形の歩道と重なって名前が落ちるので、座標をここに持つ)
  const streets = [
    ['市場本通り', [[-4417, 798], [-4403, 843], [-4400, 853], [-4397, 862], [-4390, 881], [-4382, 901], [-4368, 940]]],
    ['むつみ橋通り', [[-4401, 793], [-4397, 817], [-4392, 836], [-4390, 847], [-4388, 853], [-4384, 866], [-4369, 905], [-4358, 935]]],
    ['市場中央通り', [[-4368, 940], [-4358, 978], [-4357, 982], [-4353, 999], [-4352, 1000], [-4349, 1015], [-4345, 1028], [-4345, 1031], [-4343, 1040], [-4342, 1052], [-4342, 1064], [-4343, 1080], [-4343, 1083]]],
    ['新天地市場本通り', [[-4343, 1083], [-4343, 1085], [-4346, 1102], [-4347, 1119], [-4348, 1133], [-4347, 1138], [-4343, 1152], [-4334, 1172], [-4325, 1191]]],
    ['平和通り', [[-4327, 765], [-4338, 802], [-4348, 834], [-4349, 838], [-4350, 844], [-4350, 856], [-4347, 875], [-4343, 897], [-4337, 927], [-4336, 932], [-4331, 954], [-4327, 970], [-4322, 981], [-4318, 988], [-4316, 992], [-4309, 1002], [-4307, 1003], [-4296, 1010], [-4283, 1019], [-4272, 1029], [-4259, 1038], [-4256, 1040], [-4246, 1048]]],
    ['えびす通り', [[-4332, 1033], [-4296, 1072], [-4275, 1095], [-4272, 1101], [-4270, 1105]]],
  ].map(([name, pts]) => ({ name, pts }));
  const roof = new Mesher(), rib = new Mesher(), paving = new Mesher();
  const HW = 3.3, SL = 8;              // 半幅 3.3m(幅 6.6m)・アーチの分割
  const arc = (u, yb) => yb + 5.4 + 1.7 * (1 - (u / HW) ** 2);   // 脇が 5.4m、まん中が 7.1m
  const col = new THREE.Color();
  for (const st of streets) {
    for (let e = 1; e < st.pts.length; e++) {
      let [ax, az] = st.pts[e - 1], [bx, bz] = st.pts[e];
      const L0 = Math.hypot(bx - ax, bz - az);
      if (L0 < 1) continue;
      const tx = (bx - ax) / L0, tz = (bz - az) / L0, nx = -tz, nz = tx;
      const ext = 0.8;
      ax -= tx * ext; az -= tz * ext; bx += tx * ext; bz += tz * ext;
      const L = L0 + ext * 2, N = Math.max(1, Math.round(L / 3));
      for (let q = 0; q < N; q++) {
        const x0 = ax + (bx - ax) * q / N, z0 = az + (bz - az) * q / N, x1 = ax + (bx - ax) * (q + 1) / N, z1 = az + (bz - az) * (q + 1) / N;
        const yb = groundAt((x0 + x1) / 2, (z0 + z1) / 2);
        for (let j = 0; j < SL; j++) {
          const ua = -HW + 2 * HW * j / SL, ub = -HW + 2 * HW * (j + 1) / SL;
          const A = (x, z, u) => [x + nx * u, arc(u, yb), z + nz * u];
          roof.quad(A(x0, z0, ua), A(x1, z1, ua), A(x1, z1, ub), A(x0, z0, ub), [0, 1, 0], 0.86, 0.9, 0.93);
        }
        // 石畳(明るい灰色の六角タイル風+中央に茶色の線)
        const yp = yb + 0.04, k = (Math.floor(x0 / 3) + Math.floor(z0 / 3)) % 2 ? 0.92 : 1;
        for (const [ua, ub, c] of [[-HW + 0.5, -0.45, 0xdcd8cf], [-0.45, 0.45, 0xb48a52], [0.45, HW - 0.5, 0xd2cec4]]) {
          col.setHex(c);
          quadOut(paving, [x0 + nx * ua, yp, z0 + nz * ua], [x1 + nx * ua, yp, z1 + nz * ua], [x1 + nx * ub, yp, z1 + nz * ub], [x0 + nx * ub, yp, z0 + nz * ub], [0, 1, 0], col.r * k, col.g * k, col.b * k);
        }
      }
      // 骨組み: 6m ごとの黒いアーチ
      for (let s = 0; s < L0; s += 4) {
        const x = ax + tx * (s + ext), z = az + tz * (s + ext), yb = groundAt(x, z), w = 0.3;
        for (let j = 0; j < SL; j++) {
          const ua = -HW + 2 * HW * j / SL, ub = -HW + 2 * HW * (j + 1) / SL;
          const A = (u, d) => [x + nx * u + tx * d, arc(u, yb) + 0.06, z + nz * u + tz * d];
          rib.quad(A(ua, -w), A(ua, w), A(ub, w), A(ub, -w), [0, 1, 0], 0.12, 0.14, 0.16);
        }
      }
    }
  }
  // ---- 通りの両側の店(PLATEAU でアーケードごと 1 つの箱になっていた建物の代わり。1 区画 4m の壁)
  {
    const B = new Mesher(), WALLS = [0xf1ece0, 0xe9e2d0, 0xded7c9, 0xf3e6d3, 0xe6d9c9, 0xd9dcdc, 0xefe0e0, 0xdfe6e0];
    const SIGN = [0xd8463a, 0xe8b23a, 0x2f7fc1, 0x3c9a5f, 0xe67b2e, 0xc2407c, 0x26a3a8];
    const segD = (px, pz, ax, az, bx, bz) => {
      const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
      return Math.hypot(px - ax - dx * t, pz - az - dz * t);
    };
    const axisDist = (x, z, except) => {
      let d = Infinity;
      for (const st of streets) for (let e = 1; e < st.pts.length; e++) if (st !== except) d = Math.min(d, segD(x, z, ...st.pts[e - 1], ...st.pts[e]));
      return d;
    };
    const c = new THREE.Color();
    for (const st of streets) {
      for (let e = 1; e < st.pts.length; e++) {
        const [ax, az] = st.pts[e - 1], [bx, bz] = st.pts[e], L = Math.hypot(bx - ax, bz - az);
        if (L < 4) continue;
        const tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx, N = Math.max(1, Math.round(L / 4)), l = L / N;
        for (let q = 0; q < N; q++) for (const sd of [-1, 1]) {
          const mx = ax + tx * (q + 0.5) * l + nx * sd * (HW + 3.5), mz = az + tz * (q + 0.5) * l + nz * sd * (HW + 3.5);
          if (axisDist(mx, mz, st) < HW + 4.5 || axisDist(mx, mz, null) < HW + 1) continue;
          const r = hash3(Math.round(mx), Math.round(mz), 21), h = 7.5 + Math.floor(hash3(Math.round(mx), Math.round(mz), 22) * 5) * 1.5;
          const y0 = groundAt(mx, mz) - 0.3, y1 = y0 + h, d0 = HW + 0.2, d1 = HW + 6.5;
          const P = (u, w, y) => [ax + tx * ((q + w) * l) + nx * sd * u, y, az + tz * ((q + w) * l) + nz * sd * u];
          c.setHex(WALLS[Math.floor(r * WALLS.length)]);
          const sc = new THREE.Color(SIGN[Math.floor(hash3(Math.round(mx), Math.round(mz), 23) * SIGN.length)]);
          const wallN = [-nx * sd, 0, -nz * sd];
          quadOut(B, P(d0, 0, y0 + 3.2), P(d0, 1, y0 + 3.2), P(d0, 1, y1), P(d0, 0, y1), wallN, c.r, c.g, c.b);            // 上の階
          quadOut(B, P(d0, 0, y0), P(d0, 1, y0), P(d0, 1, y0 + 3.2), P(d0, 0, y0 + 3.2), wallN, sc.r * 0.85, sc.g * 0.85, sc.b * 0.85);   // 店先
          for (const yy of [y0 + 5.0, y0 + 7.4]) if (yy + 1.2 < y1) quadOut(B, P(d0 - 0.03, 0.1, yy), P(d0 - 0.03, 0.9, yy), P(d0 - 0.03, 0.9, yy + 1.2), P(d0 - 0.03, 0.1, yy + 1.2), wallN, 0.34, 0.44, 0.52);   // 窓
          quadOut(B, P(d0 - 0.04, 0, y0 + 3.2), P(d0 - 0.04, 1, y0 + 3.2), P(d0 - 0.04, 1, y0 + 4.1), P(d0 - 0.04, 0, y0 + 4.1), wallN, 0.22, 0.18, 0.15);   // 看板の帯
          quadOut(B, P(d0, 0, y1), P(d0, 1, y1), P(d1, 1, y1), P(d1, 0, y1), [0, 1, 0], c.r * 0.92, c.g * 0.92, c.b * 0.92);   // 屋根
          quadOut(B, P(d0, 0, y0), P(d1, 0, y0), P(d1, 0, y1), P(d0, 0, y1), [tx * -1, 0, tz * -1], c.r * 0.8, c.g * 0.8, c.b * 0.8);   // 仕切り
          quadOut(B, P(d0, 1, y0), P(d1, 1, y0), P(d1, 1, y1), P(d0, 1, y1), [tx, 0, tz], c.r * 0.8, c.g * 0.8, c.b * 0.8);
        }
      }
    }
    if (!B.empty) { const bm = new THREE.Mesh(B.build(), api.voxelMat); bm.castShadow = bm.receiveShadow = true; group.add(bm); }
  }
  if (!roof.empty) {
    const rm = new THREE.Mesh(roof.build(), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    rm.renderOrder = 2; group.add(rm);
    const bm = new THREE.Mesh(rib.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    group.add(bm);
    const pm = new THREE.Mesh(paving.build(), api.voxelMat);
    pm.receiveShadow = true; group.add(pm);
  }

  // ---- 第一牧志公設市場(新館): 3 階建て。1 階は柱の間が大きく開いた売り場、2・3 階はクリーム色の壁に木のルーバー、赤瓦の低い寄棟
  const m = find('第一牧志公設市場');
  const f = m ? frameOf(m.pts) : { cx: -4385, cz: 975, a: -0.37, w: 39, d: 31 };
  const W = Math.round((f.w + 1) / 0.5) & ~1, D = Math.round((f.d + 1) / 0.5) & ~1;
  const vb = K.vb(W, D);
  const CREAM = 0xeee6d2, WOODL = 0x9a7a52;
  K.box(vb, 0, W - 1, 0, 1, 0, D - 1, LIME);
  K.ring(vb, 1, W - 2, 2, 27, 1, D - 2, (i, y, k) => {
    const front = k === D - 2 || k === 1;
    if (y <= 9) {                                              // 1 階: 売り場(間口が大きい)
      if (front && (i - 1) % 12 >= 2 && (i - 1) % 12 <= 9 && i > 2 && i < W - 3 && y >= 3) return 0x2f2a26;   // 開口
      return y === 9 ? WOODL : 0xdad2bd;
    }
    if (y >= 10 && y <= 11) return 0xb8a07a;                    // 軒の庇
    if ((y - 12) % 4 === 0 || (y - 12) % 4 === 1) return (i + k) % 2 ? WOODL : 0xa88960;   // ルーバー(横の木の格子)
    if (y >= 24 && y <= 25) return 0x4d6a80;                    // 3 階の窓の帯
    return CREAM;
  });
  K.hip(vb, -2, W + 1, -2, D + 1, 28, 0.11, 0.14);
  // 屋上の看板(正面の屋根の上に赤い帯)
  K.box(vb, 8, W - 9, 28, 31, D - 3, D - 3, 0xc93b2c);
  K.put(vb, f.cx, f.cz, Math.atan2(-0.36, -0.93), 0.05, 0, 2);
  K.solid(f.cx, f.cz, f.w, f.d, -f.a, 14, 0);
};

// ================================================= 奥武山公園
// 沖縄セルラースタジアム那覇(野球場)・陸上競技場・県立武道館(反りあがった屋根)・世持神社。
// 地面の塗り分けは、地面(2m の箱)の少し上(+0.05m)に薄い板を重ねる。
const segDist = (px, pz, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
};
const polyDist = (pts, x, z) => {
  let d = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) d = Math.min(d, segDist(x, z, pts[j][0], pts[j][1], pts[i][0], pts[i][1]));
  return d;
};
/** 競技場の観客席: 外周 outer の内側で、競技場 field の外側 w m の帯を階段状の高さ場にする(2m の箱) */
function stands(api, outer, field, { w = 20, h0 = 1.5, slope = 0.55, hmax = 12, seat = [0x2f6fb3, 0x4d8fcb], concrete = 0xc9c5bc, base, edge = 1.5, skipFn = () => false } = {}) {
  const { THREE, Mesher, voxelMat, group, inPoly, groundAt } = api;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 = Math.floor(x0 / 2) * 2; z0 = Math.floor(z0 / 2) * 2;
  const nx = Math.ceil((x1 - x0) / 2), nz = Math.ceil((z1 - z0) / 2), H = new Float32Array(nx * nz).fill(-1);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * 2 + 1, z = z0 + k * 2 + 1;
    if (!inPoly(outer, x, z) || inPoly(field, x, z) || skipFn(x, z)) continue;
    const dF = polyDist(field, x, z);
    if (dF > w || polyDist(outer, x, z) < edge) continue;
    H[k * nx + i] = Math.min(hmax, Math.round((h0 + Math.min(dF, w) * slope) * 2) / 2);
  }
  const M = new Mesher(), c = new THREE.Color();
  const at = (i, k) => (i < 0 || k < 0 || i >= nx || k >= nz ? -1 : H[k * nx + i]);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const h = H[k * nx + i];
    if (h < 0) continue;
    const xa = x0 + i * 2, za = z0 + k * 2, y = (base ?? groundAt(xa + 1, za + 1)) + h;
    // 座席の色: 段(高さ)ごとに 2 色の縞
    c.setHex(seat[Math.floor(h * 2) % 2]);
    const j = 0.94 + api.hash3(i, k, 55) * 0.1;
    M.quad([xa, y, za + 2], [xa + 2, y, za + 2], [xa + 2, y, za], [xa, y, za], [0, 1, 0], c.r * j, c.g * j, c.b * j);
    c.setHex(concrete);
    for (const [dx, dz, n, f] of api.SIDES) {
      const nh = at(i + dx, k + dz);
      if (nh >= h) continue;
      api.sideQuad(M, dx, dz, xa, xa + 2, za, za + 2, (base ?? groundAt(xa + 1, za + 1)) + Math.max(nh, 0), y, n, c.r * f, c.g * f, c.b * f);
    }
  }
  if (M.empty) return;
  const mesh = new THREE.Mesh(M.build(), voxelMat);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
/** 地面の少し上にのせる板(多角形の帯・扇)のためのまとめ役 */
function overlay(api) {
  const { THREE, Mesher, voxelMat, group } = api;
  const M = new Mesher(), c = new THREE.Color();
  return {
    /** 内側の輪 pin と外側の輪 pout(同じ点数)のあいだを塗る */
    band(pin, pout, y, hex, shade = 1) {
      c.setHex(hex);
      for (let i = 0; i < pin.length; i++) {
        const j = (i + 1) % pin.length;
        quadOut(M, [pin[i][0], y, pin[i][1]], [pin[j][0], y, pin[j][1]], [pout[j][0], y, pout[j][1]], [pout[i][0], y, pout[i][1]], [0, 1, 0], c.r * shade, c.g * shade, c.b * shade);
      }
    },
    /** 多角形(凸)を、重心からの扇で塗る */
    fan(pts, y, hex, shade = 1) {
      c.setHex(hex);
      let cx = 0, cz = 0;
      for (const [x, z] of pts) { cx += x; cz += z; }
      cx /= pts.length; cz /= pts.length;
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        quadOut(M, [cx, y, cz], [pts[i][0], y, pts[i][1]], [pts[j][0], y, pts[j][1]], [pts[j][0], y, pts[j][1]], [0, 1, 0], c.r * shade, c.g * shade, c.b * shade);
      }
    },
    /** 太さ t の線(a→b) */
    line(ax, az, bx, bz, t, y, hex, shade = 1) {
      const L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L * t / 2, nz = (bx - ax) / L * t / 2;
      c.setHex(hex);
      quadOut(M, [ax + nx, y, az + nz], [bx + nx, y, bz + nz], [bx - nx, y, bz - nz], [ax - nx, y, az - nz], [0, 1, 0], c.r * shade, c.g * shade, c.b * shade);
    },
    done() {
      if (M.empty) return;
      const mesh = new THREE.Mesh(M.build(), voxelMat);
      mesh.receiveShadow = true;
      mesh.renderOrder = 1;
      group.add(mesh);
    },
  };
}
/** 陸上トラック形(両端が半円)の輪の点列。ang = 長軸の向き、h = 直線部の半分、R = 半径 */
function ovalRing(cx, cz, ang, h, R, N = 72) {
  const out = [], ca = Math.cos(ang), sa = Math.sin(ang);
  const P = (u, v) => [cx + u * ca - v * sa, cz + u * sa + v * ca];
  for (let i = 0; i < N / 2; i++) { const t = -Math.PI / 2 + Math.PI * i / (N / 2); out.push(P(h + Math.cos(t) * R, Math.sin(t) * R)); }
  for (let i = 0; i < N / 2; i++) { const t = Math.PI / 2 + Math.PI * i / (N / 2); out.push(P(-h + Math.cos(t) * R, Math.sin(t) * R)); }
  return out;
}

LANDMARKS.onoyama = (api) => {
  const K = kit(api), { groundAt, hash3, find, THREE } = api;
  // ---- 野球場(沖縄セルラースタジアム那覇)
  {
    const outer = [[-5953, 2111], [-5940, 2106], [-5928, 2102], [-5915, 2101], [-5903, 2102], [-5888, 2106], [-5874, 2114], [-5861, 2125], [-5851, 2137], [-5843, 2154], [-5826, 2185], [-5822, 2204], [-5821, 2213], [-5822, 2222], [-5824, 2232], [-5827, 2243], [-5832, 2254], [-5838, 2265], [-5846, 2275], [-5855, 2284], [-5864, 2291], [-5873, 2296], [-5894, 2302], [-5904, 2301], [-5915, 2300], [-5925, 2297], [-5937, 2293], [-5947, 2287], [-5955, 2281], [-5964, 2273], [-5972, 2265], [-5978, 2256], [-5983, 2247], [-5988, 2228], [-5989, 2194], [-5990, 2176], [-5989, 2164], [-5987, 2153], [-5982, 2142], [-5975, 2131], [-5965, 2120]];
    const px = -5905, pz = 2140, y = groundAt(px, pz) + 0.05, O = overlay(api);
    const P = (u, v) => [px + u, pz + v];                       // u: 東、v: 南(外野のほう)
    const rWall = (phi) => 100 + 22 * Math.cos(2 * phi);
    // フェンス(外野)の点列: 左翼ポール → 中堅 → 右翼ポール
    const wall = [];
    for (let a = -46; a <= 46; a += 2) { const phi = a * Math.PI / 180; wall.push(P(Math.sin(phi) * rWall(phi), Math.cos(phi) * rWall(phi))); }
    // 観客席: 競技場(外野フェンスの内側とファウルゾーン)の外側へ
    const field = [P(-12, -12), P(12, -12)];
    for (let a = 52; a >= -52; a -= 4) { const phi = a * Math.PI / 180, r = rWall(phi) + 1; field.push(P(Math.sin(phi) * r, Math.cos(phi) * r)); }
    // field は P(12,-12) → 右翼側(+u) から → 左翼側の順にしておく(多角形になっていれば向きは問わない)
    stands(api, outer, field, { w: 22, h0: 1.6, slope: 0.6, hmax: 13, seat: [0x2e6db4, 0x3f86cf], base: groundAt(px, pz) });
    // 内野の土(ホームの円・マウンドまわりの扇・ベースライン)
    const mound = P(0, 18.4), R1 = 28.7;
    const circle = (cx, cz, r, n = 28, a0 = 0, a1 = Math.PI * 2) => Array.from({ length: n }, (_, i) => { const t = a0 + (a1 - a0) * i / (n - 1); return [cx + Math.cos(t) * r, cz + Math.sin(t) * r]; });
    O.fan(circle(px, pz, 9, 20), y, 0xc08a5a);
    const arcPts = circle(mound[0], mound[1], R1, 30, -Math.PI * 0.18, Math.PI * 1.18);   // 外野側の弧
    O.fan([P(0, 6), ...arcPts, P(0, 6)].slice(0, -1), y, 0xc08a5a);
    // 内野の芝(土の内側のひし形)
    const b1 = P(19.4, 19.4), b2 = P(0, 38.8), b3 = P(-19.4, 19.4);
    O.fan([P(0, 9), P(15, 18), P(0, 31), P(-15, 18)], y + 0.02, 0x6fb04a);
    // ベースラインとファウルライン
    for (const [a, b] of [[P(0, 0), b1], [P(0, 0), b3], [b1, b2], [b3, b2]]) O.line(a[0], a[1], b[0], b[1], 1.6, y + 0.03, 0xc08a5a);
    for (const sd of [-1, 1]) {
      const phi = sd * Math.PI / 4, r = rWall(phi);
      O.line(px, pz, px + Math.sin(phi) * r, pz + Math.cos(phi) * r, 0.18, y + 0.04, 0xffffff);
    }
    O.fan(circle(mound[0], mound[1], 2.6, 14), y + 0.04, 0xb67c4c);
    for (const b of [b1, b2, b3, P(0, 0)]) O.fan([[b[0] - 0.45, b[1] - 0.45], [b[0] + 0.45, b[1] - 0.45], [b[0] + 0.45, b[1] + 0.45], [b[0] - 0.45, b[1] + 0.45]], y + 0.06, 0xffffff);
    O.done();
    // 外野フェンス(緑の壁・上に黄色い線)
    const F = new api.Mesher(), cg = new THREE.Color(0x1f5a3a), cy = new THREE.Color(0xf2d23a);
    for (let i = 1; i < wall.length; i++) {
      const [ax, az] = wall[i - 1], [bx, bz] = wall[i], y0 = groundAt(ax, az), nx = (bz - az), nz = -(bx - ax), L = Math.hypot(nx, nz) || 1;
      for (const s of [1, -1]) {
        quadOut(F, [ax, y0, az], [bx, y0, bz], [bx, y0 + 2.4, bz], [ax, y0 + 2.4, az], [nx / L * s, 0, nz / L * s], cg.r, cg.g, cg.b);
        quadOut(F, [ax, y0 + 2.3, az], [bx, y0 + 2.3, bz], [bx, y0 + 2.5, bz], [ax, y0 + 2.5, az], [nx / L * s, 0, nz / L * s], cy.r, cy.g, cy.b);
      }
      quadOut(F, [ax, y0 + 2.5, az], [bx, y0 + 2.5, bz], [bx + nx / L * 0.4, y0 + 2.5, bz + nz / L * 0.4], [ax + nx / L * 0.4, y0 + 2.5, az + nz / L * 0.4], [0, 1, 0], cy.r, cy.g, cy.b);
    }
    const fm = new THREE.Mesh(F.build(), api.voxelMat); fm.castShadow = true; api.group.add(fm);
    // 照明塔(4 本)
    for (const [lx, lz] of [[-5840, 2140], [-5972, 2140], [-5836, 2250], [-5975, 2250]]) {
      const vb = new api.VoxelBuilder(0.5, [-1, 0, -1]);
      for (let yy = 0; yy < 60; yy++) vb.set(0, yy, 0, 0xb4b8bc);
      for (let i = -4; i <= 4; i++) for (let yy = 60; yy < 66; yy++) vb.set(i, yy, 0, yy % 2 ? 0xf6f3d8 : 0x4a4e52);
      api.placeModel(vb.build(0.03), lx, lz, 0, groundAt(lx, lz));
    }
  }

  // ---- 陸上競技場(奥武山陸上競技場): 赤いトラック・緑のフィールド・両側のスタンド
  {
    const cx = -5592, cz = 2095, ang = 0.663, y = groundAt(cx, cz) + 0.05, O = overlay(api);
    const outer = [[-5689, 2076], [-5690, 2083], [-5689, 2092], [-5687, 2098], [-5683, 2104], [-5586, 2179], [-5577, 2182], [-5565, 2183], [-5555, 2182], [-5546, 2180], [-5531, 2173], [-5521, 2164], [-5514, 2155], [-5509, 2144], [-5506, 2130], [-5487, 2130], [-5484, 2116], [-5491, 2114], [-5490, 2105], [-5491, 2097], [-5496, 2088], [-5502, 2080], [-5603, 2000], [-5612, 1996], [-5621, 1993], [-5629, 1994], [-5631, 2010], [-5645, 2016], [-5656, 2023], [-5663, 2030], [-5670, 2036], [-5678, 2048], [-5685, 2058], [-5688, 2070]];
    const H = 40, R0 = 36.5, LW = 1.22, N = 96;
    const rings = Array.from({ length: 9 }, (_, i) => ovalRing(cx, cz, ang, H, R0 + i * LW, N));
    O.band(rings[0], rings[8], y, 0xb5553c);                          // 赤いトラック
    for (const r of rings) {                                          // レーンの白線
      const rr = r.map(([x, z]) => [x + (x - cx) * 0.0035, z + (z - cz) * 0.0035]);
      O.band(r, rr.map(([x, z], i) => [r[i][0] + (rr[i][0] - r[i][0]) * 1, r[i][1] + (rr[i][1] - r[i][1]) * 1]), y + 0.03, 0xffffff);
    }
    // フィールド(中の芝は濃い緑、ライン)
    O.fan(ovalRing(cx, cz, ang, H, R0 - 0.3, N), y + 0.015, 0x5da63e);
    const ca = Math.cos(ang), sa = Math.sin(ang), Pf = (u, v) => [cx + u * ca - v * sa, cz + u * sa + v * ca];
    const rect = [Pf(-52.5, -34), Pf(52.5, -34), Pf(52.5, 34), Pf(-52.5, 34)];
    for (let i = 0; i < 4; i++) O.line(rect[i][0], rect[i][1], rect[(i + 1) % 4][0], rect[(i + 1) % 4][1], 0.2, y + 0.04, 0xffffff);
    O.line(...Pf(0, -34), ...Pf(0, 34), 0.2, y + 0.04, 0xffffff);
    O.done();
    // スタンド(トラックの外側。長辺は高く、端は低め)
    const field = ovalRing(cx, cz, ang, H, R0 + 8 * LW + 2.5, 48);
    stands(api, outer, field, { w: 20, h0: 1.5, slope: 0.5, hmax: 10, seat: [0x3e8f5a, 0x5aa874], base: groundAt(cx, cz) });
  }
  // ---- 県立武道館: 反りあがった大屋根の 2 つの棟
  const budo = (W, D, wallH, peak, lift) => {
    const vb = K.vb(W, D);
    K.box(vb, 0, W - 1, 0, 1, 0, D - 1, LIME);
    K.ring(vb, 2, W - 3, 2, 1 + wallH, 2, D - 3, (i, y, k) => (y > wallH - 1 ? 0xdedbd2 : ((i % 8 < 4) ? 0xf0ece2 : 0xd9d5c8)));
    // 反りのある屋根: 棟(長手 x)から軒へ流れ、軒先はぐっと反りあがる。両端(妻側)も反る。
    const yTop = 2 + wallH;
    K.roof(vb, -4, W + 3, -4, D + 3, yTop, (dx, dz, i, k) => {
      const t = Math.abs((k - (D - 1) / 2) / ((D + 7) / 2));        // 0=棟 1=軒先
      const s = Math.abs((i - (W - 1) / 2) / ((W + 7) / 2));        // 0=中央 1=妻の端
      return peak * Math.pow(1 - t, 1.7) + lift * Math.pow(t, 5) + lift * 0.8 * Math.pow(s, 5) - 0.5;
    }, { a: 0x6e777c, b: 0x5f686d, l: 0x838c91, ridge: 0xb7bec2, noRidge: false, thick: 2 });
    return vb;
  };
  {
    const f1 = find('県立武道館アリーナ棟'), f2 = find('県立武道館');
    const fa = f1 ? api.frameOf(f1.pts) : { cx: -5855, cz: 2066, a: 0.66 }, fb = f2 ? api.frameOf(f2.pts) : { cx: -5787, cz: 2062, a: -1.0 };
    const A = budo(110, 84, 14, 12, 7);
    K.put(A, fa.cx, fa.cz, -fa.a + 0.0, 0.05, 0, 2);
    K.solid(fa.cx, fa.cz, 52, 38, -fa.a, 14, 0);
    const B = budo(80, 64, 10, 9, 5);
    K.put(B, fb.cx, fb.cz, -fb.a, 0.05, 0, 2);
    K.solid(fb.cx, fb.cz, 36, 28, -fb.a, 10, 0);
  }
  // ---- 世持神社(小さな社)
  {
    const W = 28, D = 24, vb = K.vb(W, D);
    K.box(vb, 0, W - 1, 0, 2, 0, D - 1, LIME);
    K.ring(vb, 4, W - 5, 3, 10, 4, D - 5, (i, y, k) => (((i - 4) % 5 === 0 || (k - 4) % 5 === 0) ? VERM : WHITE));
    K.hip(vb, -2, W + 1, -2, D + 1, 11, 0.5, 0.6);
    K.put(vb, -5760, 2160, 0);
    K.solid(-5760, 2160, 12, 10, 0, 6, 0);
    K.torii(-5760, 2172, 0, 4.5, 4.6);
  }
};

