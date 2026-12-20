// ボクセルの街: 首里城公園・国際通りを「細かい箱の積み重ね」で組む(place-voxel.html 用)。
//
// こどもの国のボクセル版(kodomo.js の voxel モード)と同じ作り方で、データは
// 城東小あるきの那覇タイル(public/data/tiles)をそのまま使う。
//   - 地形: タイルの 5m 標高(PLATEAU DEM)を 2m×0.5m の箱にする
//   - 道路・池・公園: タイルの roads / water / parks の多角形を地面の色にする
//   - 建物: PLATEAU の輪郭と高さを 1m の箱で積む(窓・店先・屋上タンク)
//   - 首里城: 正殿・奉神門などはタイルの castle、石垣は OSM(data/shuri_walls.json)
//
// 共通部品は voxel.js(VoxelBuilder / voxelTree)だけを使い、kodomo.js には触らない。
import * as THREE from './lib/three.module.js';
import { VoxelBuilder, voxelMat, voxelTree, hash3 } from './voxel.js';
import { LANDMARKS, tsuboyaSites } from './place_landmarks.js?v=6';

const TILE = 1000, HALF = TILE / 2;
const VC = 2, VH = 0.5;            // 地形の箱: 横 2m・高さ 0.5m

export const PLACES = {
  shuri: {
    title: 'ボクセル首里城公園',
    box: [-1650, 320, -1000, 885],
    mode: 'green',
    walls: './data/shuri_walls.json',
    start: 'seiden',
    spots: [
      { id: 'seiden', name: '正殿', x: -1290, z: 692, dist: 75, note: '琉球王国の政治と儀式の中心。赤瓦の二重屋根と、正面の唐破風が目印' },
      { id: 'shureimon', name: '守礼門', x: -1529, z: 574, dist: 45, note: '「守禮之邦」の扁額がかかる門。二千円札の絵柄にもなっている' },
      { id: 'kankaimon', name: '歓会門', x: -1453, z: 598, dist: 50, note: '首里城の正門。石のアーチの上に木の櫓がのる' },
      { id: 'una', name: '御庭', x: -1318, z: 694, dist: 55, note: '正殿の前の広場。赤と白の縞模様は儀式で並ぶ位置の目印' },
      { id: 'ryutan', name: '龍潭', x: -1480, z: 420, dist: 120, note: '1427年に造られた池。お城の北側に広がる' },
      { id: 'kinjo', name: '金城町', x: -1560, z: 790, dist: 100, note: '真珠道(まだまみち)の石畳が残る坂の町' },
    ],
  },
  churaumi: {
    title: 'ボクセル美ら海',
    box: [14150, -53200, 15000, -51480],
    mode: 'green',
    data: './data/place_churaumi.json',    // tools/fetch_place_osm.py(OSM + 国土地理院)
    sea: true,
    start: 'aquarium',
    spots: [
      { id: 'aquarium', name: '美ら海水族館', x: 14553, z: -52437, dist: 130, note: 'ジンベエザメの泳ぐ大水槽「黒潮の海」がある水族館' },
      { id: 'kame', name: 'ウミガメ館', x: 14440, z: -52480, dist: 60, note: 'ウミガメ館とマナティー館。水族館の海側にある' },
      { id: 'emerald', name: 'エメラルドビーチ', x: 14545, z: -52950, dist: 140, note: '公園の北の砂浜。遠浅で水がエメラルド色' },
      { id: 'gate', name: '中央ゲート', x: 14671, z: -52059, dist: 90, note: '公園のまん中の入口。ここから海へ下っていく' },
      { id: 'promenade', name: '海岸遊歩道', x: 14250, z: -52200, dist: 110, note: '海ぞいの遊歩道。夕日がきれい' },
      { id: 'dream', name: '熱帯ドリームセンター', x: 14370, z: -51560, dist: 120, note: '洋ランや熱帯の植物の温室' },
    ],
  },
  kokusai: {
    title: 'ボクセル国際通り',
    box: [-5370, 520, -3830, 1230],
    mode: 'city',
    // 国際通りの中心線(県庁北口 → 安里)。ここから strip m の帯だけを作る
    line: [[-5310, 1115], [-4760, 905], [-4420, 770], [-4260, 730], [-3980, 625], [-3870, 585]],
    strip: 175,
    start: 'tenbusu',
    spots: [
      { id: 'kencho', name: '県庁北口', x: -5200, z: 1075, dist: 110, note: '国際通りの西の入口。ここから安里まで約1.6km' },
      { id: 'mutsumi', name: 'むつみ橋', x: -4411, z: 788, dist: 80, note: '市場本通りや平和通りのアーケードへの入口' },
      { id: 'ichiba', name: '公設市場', x: -4385, z: 960, dist: 80, note: '第一牧志公設市場。那覇の台所で、買った魚を2階で料理してもらえる' },
      { id: 'tenbusu', name: 'てんぶす那覇', x: -4296, z: 770, dist: 100, note: '国際通りのまん中あたり。伝統工芸館と広場がある' },
      { id: 'sakurazaka', name: '桜坂', x: -4202, z: 940, dist: 80, note: '桜坂劇場のまわりは、昔ながらの飲み屋街' },
      { id: 'asato', name: '安里', x: -3930, z: 610, dist: 110, note: '国際通りの東の端。ゆいレール牧志駅がすぐそば' },
    ],
  },
  naminoue: {
    title: 'ボクセル波上宮',
    box: [-6250, 150, -5900, 500],
    mode: 'city',
    sea: true,
    extra: './data/place_naminoue_x.json',   // tools/fetch_place_extra.py(OSM の砂浜・境内の建物)
    // 作り直す建物(PLATEAU の箱は積まない): 拝殿・本殿・手水舎・鳥居・護国寺・天尊廟
    clear: [[-6102, 287, 22], [-6106, 322, 5], [-6104, 334, 5], [-6110, 306, 5], [-6080, 305, 12], [-6055, 364, 16], [-6013, 410, 7], [-6038, 429, 6]],
    start: 'honden',
    spots: [
      { id: 'honden', name: '波上宮', x: -6100, z: 295, dist: 70, note: '海に突き出た崖の上の神社。琉球八社のひとつで「なんみんさん」と呼ばれる' },
      { id: 'beach', name: '波の上ビーチ', x: -6010, z: 233, dist: 90, note: '那覇の街なかにある砂浜。波上宮の崖を見上げられる' },
      { id: 'gokokuji', name: '護国寺', x: -6049, z: 358, dist: 60, note: '琉球で最も古い真言宗のお寺のひとつ' },
      { id: 'tenson', name: '天尊廟', x: -6013, z: 411, dist: 50, note: '久米の人たちがまつった中国風の廟。赤い門が目印' },
      { id: 'bridge', name: '波の上橋', x: -6180, z: 250, dist: 110, note: '海の上を通る臨港道路。ビーチの西側をまたぐ' },
      { id: 'tsushimamaru', name: '対馬丸記念館', x: -5933, z: 354, dist: 60, note: '1944年に沈められた学童疎開船・対馬丸の記念館' },
    ],
  },
  shikinaen: {
    title: 'ボクセル識名園',
    box: [-1880, 1990, -1410, 2280],
    mode: 'green',
    extra: './data/place_shikinaen_x.json',
    clear: [[-1682, 2100, 22], [-1658, 2149, 6], [-1678, 2124, 12], [-1666, 2112, 10]],   // 御殿・六角堂は作り直す
    start: 'pond',
    spots: [
      { id: 'pond', name: '心字池', x: -1673, z: 2155, dist: 90, note: '「心」の字をかたどった池。石橋と六角堂がうかぶ琉球王家の別邸の庭' },
      { id: 'gate', name: '正門', x: -1741, z: 2010, dist: 60, note: '識名園の入口。ここから石畳の園路をくだっていく' },
    ],
  },
  fukushuen: {
    title: 'ボクセル福州園',
    box: [-5720, 520, -5510, 720],
    mode: 'green',
    extra: './data/place_fukushuen_x.json',
    clear: [[-5634.7, 576, 7], [-5655, 608, 6], [-5635, 599, 10], [-5566, 670, 6], [-5575, 660, 6], [-5593, 673, 10]],   // 門・楼閣・広間・滝の池は作り直す
    start: 'pond',
    spots: [
      { id: 'pond', name: '池と楼閣', x: -5655, z: 595, dist: 60, note: '那覇市と福州市の友好でつくられた中国式の庭園。池のまわりに楼閣が建つ' },
      { id: 'falls', name: '滝の池', x: -5585, z: 656, dist: 50, note: '園の東側の池。岩山から滝が落ちる' },
      { id: 'gate', name: '入口', x: -5632, z: 574, dist: 45, note: '白い壁と黒い瓦の門から入る。屋根の端が反りあがっている' },
    ],
  },
  tsuboya: {
    title: 'ボクセル壺屋やちむん通り',
    box: [-4240, 990, -3840, 1300],
    mode: 'city',
    extra: './data/place_tsuboya_x.json',
    // 店・登り窯・うふシーサーを置く所は、PLATEAU の建物を積まない(中心が半径内)
    get clear() { return [...tsuboyaSites().map((s) => [s.x, s.z, 6.5]), [-3903, 1192, 12], [-4050, 1172, 10], [-4196, 1115, 5]]; },
    // 壺屋やちむん通り(ひめゆり通り → 壺屋の東)。石畳の坂道に焼き物の店が並ぶ
    line: [[-4180, 1053], [-4140, 1089], [-4131, 1117], [-4119, 1128], [-4062, 1142], [-4006, 1169], [-3986, 1196], [-3957, 1218], [-3909, 1240], [-3876, 1256]],
    strip: 70,
    lane: true,       // 国際通りのような車道の歩道・街灯は付けない(石畳の細い道)
    start: 'street',
    spots: [
      { id: 'street', name: 'やちむん通り', x: -4070, z: 1140, dist: 70, note: '琉球石灰岩の石畳に、壺屋焼の窯元や店が約400m並ぶ' },
      { id: 'museum', name: '壺屋焼物博物館', x: -4129, z: 1047, dist: 60, note: '壺屋焼の歴史がわかる博物館' },
      { id: 'shisa', name: 'うふシーサー', x: -4196, z: 1115, dist: 40, note: 'ひめゆり通りの入口に座る大きなシーサー' },
      { id: 'agarinunobori', name: '東ヌ窯', x: -3903, z: 1192, dist: 50, note: '斜面に沿って焼き物を焼く登り窯。赤瓦の屋根がかかる' },
    ],
  },
  ichiba: {
    title: 'ボクセル公設市場',
    box: [-4520, 770, -4250, 1100],
    mode: 'city',
    extra: './data/place_ichiba_x.json',
    // 新しい市場の建物と、通りの両側の店は作り直す(アーケードごと 1 つの細長い箱になっていた PLATEAU の建物は積まない)
    clear: [[-4386, 975, 27], [-4404, 841, 2], [-4396, 840, 2], [-4381, 910, 2], [-4370, 904, 2], [-4355, 1006, 2], [-4346, 1010, 2], [-4341, 818, 2], [-4314, 1052, 2], [-4285, 1083, 2]],
    start: 'ichiba',
    spots: [
      { id: 'ichiba', name: '第一牧志公設市場', x: -4381, z: 966, dist: 70, note: '「那覇の台所」。2023年に建て替え。1階で買った魚を2階で料理してもらえる' },
      { id: 'hondori', name: '市場本通り', x: -4400, z: 860, dist: 60, note: '国際通りから市場へ続くアーケード街' },
      { id: 'heiwa', name: '平和通り', x: -4330, z: 880, dist: 60, note: 'お土産や服の店が並ぶアーケード' },
      { id: 'kogeikan', name: '伝統工芸館', x: -4281, z: 792, dist: 60, note: 'てんぶす那覇の中。紅型や漆器の体験ができる' },
    ],
  },
  onoyama: {
    title: 'ボクセル奥武山公園',
    box: [-6100, 1950, -5460, 2520],
    mode: 'green',
    extra: './data/place_onoyama_x.json',
    // 野球場のスタンド・武道館・世持神社は作り直す(PLATEAU の大きな箱は積まない)
    clear: [[-5922, 2148, 14], [-5986, 2097, 5], [-5855, 2066, 30], [-5787, 2062, 25], [-5760, 2160, 7], [-5646, 2162, 4]],
    start: 'stadium',
    spots: [
      { id: 'stadium', name: 'セルラースタジアム', x: -5906, z: 2202, dist: 140, note: '沖縄セルラースタジアム那覇。プロ野球の試合も開かれる球場' },
      { id: 'budokan', name: '県立武道館', x: -5800, z: 2064, dist: 90, note: '屋根が反りあがった形の武道館' },
      { id: 'track', name: '陸上競技場', x: -5587, z: 2088, dist: 140, note: '奥武山陸上競技場。サッカーの試合にも使う' },
      { id: 'yomochi', name: '世持神社', x: -5760, z: 2160, dist: 50, note: '産業の神様をまつる神社' },
      { id: 'pool', name: '水泳プール', x: -5511, z: 2247, dist: 80, note: '奥武山水泳プール' },
      { id: 'station', name: '奥武山公園駅', x: -5714, z: 2494, dist: 80, note: 'ゆいレールの駅。公園の南東の入口' },
    ],
  },
};

function inPoly(pts, x, z) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}
function polyArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return Math.abs(a) / 2;
}
const segDistX = (...a) => segDist(...a);
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
function lineDist(line, x, z) {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) d = Math.min(d, segDist(x, z, ...line[i - 1], ...line[i]));
  return d;
}
/** 輪郭の主軸: 中心・長辺の向き a(x 軸から z 軸へ)・長さ w・幅 d */
function frameOf(pts) {
  const n = pts.length;
  let cx = 0, cz = 0;
  for (const [x, z] of pts) { cx += x; cz += z; }
  cx /= n; cz /= n;
  let sxx = 0, szz = 0, sxz = 0;
  for (const [x, z] of pts) { sxx += (x - cx) ** 2; szz += (z - cz) ** 2; sxz += (x - cx) * (z - cz); }
  const a = 0.5 * Math.atan2(2 * sxz, sxx - szz), c = Math.cos(a), s = Math.sin(a);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of pts) {
    const u = (x - cx) * c + (z - cz) * s, v = -(x - cx) * s + (z - cz) * c;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
  return { cx: cx + uc * c - vc * s, cz: cz + uc * s + vc * c, a, w: u1 - u0, d: v1 - v0 };
}

// ------------------------------------------------ 面だけのジオメトリを足していく道具
class Mesher {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  quad(a, b, c, d, n, r, g, bl) {
    const base = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c, ...d);
    for (let t = 0; t < 4; t++) { this.nor.push(...n); this.col.push(r, g, bl); }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  get empty() { return this.idx.length === 0; }
  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(new THREE.Uint32BufferAttribute(this.idx, 1));
    geo.computeBoundingSphere();
    return geo;
  }
}
const SIDES = [[1, 0, [1, 0, 0], 0.84], [-1, 0, [-1, 0, 0], 0.8], [0, 1, [0, 0, 1], 0.92], [0, -1, [0, 0, -1], 0.7]];
/** 側面 1 枚(セル (xa..xb, za..zb) の dx/dz 側、高さ y0..y1) */
function sideQuad(M, dx, dz, xa, xb, za, zb, y0, y1, n, r, g, b) {
  if (dx === 1) M.quad([xb, y0, zb], [xb, y0, za], [xb, y1, za], [xb, y1, zb], n, r, g, b);
  else if (dx === -1) M.quad([xa, y0, za], [xa, y0, zb], [xa, y1, zb], [xa, y1, za], n, r, g, b);
  else if (dz === 1) M.quad([xa, y0, zb], [xb, y0, zb], [xb, y1, zb], [xa, y1, zb], n, r, g, b);
  else M.quad([xb, y0, za], [xa, y0, za], [xa, y1, za], [xb, y1, za], n, r, g, b);
}

// 建物の色
const WALLS_CITY = [0xf1ece0, 0xe9e2d0, 0xded7c9, 0xf3e6d3, 0xe6d9c9, 0xd9dcdc, 0xefe0e0, 0xdfe6e0, 0xcfc6b8, 0xf5f1e6];
const SIGNS = [0xd8463a, 0xe8b23a, 0x2f7fc1, 0x3c9a5f, 0xe67b2e, 0xc2407c, 0x26a3a8, 0xf0d84a];
// 沖縄の屋上は防水塗装の灰・白・薄緑が多い
const ROOFS_CITY = [0xb8b3a8, 0xc9c6bd, 0x9fb3a0, 0xaab9a5, 0xd6d2c8, 0x8fa39a, 0xbfb6a6];
const WALLS_HOUSE = [0xeee9dc, 0xe6e0d2, 0xf2eee4, 0xdcd6c8, 0xe9e1cf];

export function createPlace(ctx) {
  const P = PLACES[ctx.place] ?? PLACES.shuri;
  const scene = ctx.scene;
  const CITY = P.mode === 'city';
  const group = new THREE.Group();
  scene.add(group);
  const tiles = new Map();
  let vg = null;            // 地形の箱 { x0, z0, nx, nz, top, cls, mask }
  let castleRings = [], plaza = null;
  const walk = [], parkRings = [];   // 人が歩く線(歩道・園路)と、名前のある公園の輪郭
  const [bx0, bz0, bx1, bz1] = P.box;
  const masked = (x, z) => x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1 && (!P.line || lineDist(P.line, x, z) <= P.strip);

  // ------------------------------------------------ タイル
  async function loadTiles() {
    if (P.data) {   // 那覇タイルの外: 1 枚の大きなタイルとして読む
      const d = await (await fetch(P.data)).json();
      const [offX, offZ] = d.meta.offset;
      tiles.set('data', { d, offX, offZ, n: d.meta.n, cell: d.meta.cell, terrain: d.terrain });
      return;
    }
    const jobs = [];
    for (let tx = Math.round(bx0 / TILE); tx <= Math.round(bx1 / TILE); tx++) {
      for (let tz = Math.round(bz0 / TILE); tz <= Math.round(bz1 / TILE); tz++) {
        jobs.push(fetch(`./data/tiles/t_${tx}_${tz}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => {
          if (!d) return;
          const [offX, offZ] = d.meta.offset;
          tiles.set(`${tx},${tz}`, { d, offX, offZ, n: d.meta.n, cell: d.meta.cell, terrain: d.terrain });
        }));
      }
    }
    await Promise.all(jobs);
    if (P.extra) {   // タイルに無い OSM の細かいもの(世界座標のまま)。tools/fetch_place_extra.py
      try {
        const d = await (await fetch(P.extra)).json();
        tiles.set('extra', { d, offX: HALF, offZ: HALF, n: 0, cell: 5, terrain: null });
      } catch { /* 無くても街はできる */ }
    }
  }
  function demAt(x, z) {
    const t = tiles.get(`${Math.round(x / TILE)},${Math.round(z / TILE)}`) ?? tiles.values().next().value;
    if (!t) return 0;
    const { terrain, n, cell } = t;
    const fx = Math.min(n - 1.001, Math.max(0, (x - t.offX + HALF) / cell));
    const fz = Math.min(n - 1.001, Math.max(0, (z - t.offZ + HALF) / cell));
    const i = fx | 0, j = fz | 0, sx = fx - i, sz = fz - j;
    const a = terrain[i * n + j], b = terrain[(i + 1) * n + j];
    const c = terrain[i * n + j + 1], d = terrain[(i + 1) * n + j + 1];
    return (a * (1 - sx) + b * sx) * (1 - sz) + (c * (1 - sx) + d * sx) * sz;
  }
  /** タイルの要素を集める(タイルの重なりで同じものが 2 回来るので先頭の点で重複を除く) */
  function gather(key) {
    const out = [], seen = new Set();
    for (const t of tiles.values()) {
      for (const e of t.d[key] ?? []) {
        if (!e.f || e.f.length < 4) continue;
        const pts = [];
        for (let i = 0; i + 1 < e.f.length; i += 2) pts.push([e.f[i] - HALF + t.offX, e.f[i + 1] - HALF + t.offZ]);
        const k = `${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)},${pts.length}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ ...e, pts });
      }
    }
    return out;
  }

  // ------------------------------------------------ 地形
  // cls: 0=地面 1=道路 2=歩道・石畳 3=緑地 4=水 5=御庭 6=国際通りの歩道 7=砂浜 8=芝のグラウンド 9=トラック 10=土のグラウンド 11=石畳
  const GROUND = CITY ? 0xcbc4b4 : 0x6f9c49;
  const CLS_RGB = [GROUND, 0x5b5e63, CITY ? 0xb9ae9a : 0xd9ccaa, 0x6f9c49, P.sea ? 0x35a6b5 : 0x4e8aa0, 0, 0xb0ada3, 0xefe4c6, 0x7fb84f, 0xb5553c, 0xc9a874, 0xd8cdb4];
  function buildGround() {
    const x0 = bx0, z0 = bz0, nx = Math.ceil((bx1 - bx0) / VC), nz = Math.ceil((bz1 - bz0) / VC);
    const top = new Float32Array(nx * nz), cls = new Uint8Array(nx * nz), mask = new Uint8Array(nx * nz);
    const waterY = new Float32Array(nx * nz).fill(NaN);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * VC, z = z0 + (k + 0.5) * VC;
      mask[k * nx + i] = masked(x, z) ? 1 : 0;
      top[k * nx + i] = Math.floor(demAt(x, z) / VH) * VH;
    }
    const paint = (pts, c, fn) => {
      let a = Infinity, b = -Infinity, e = Infinity, f = -Infinity;
      for (const [x, z] of pts) { a = Math.min(a, x); b = Math.max(b, x); e = Math.min(e, z); f = Math.max(f, z); }
      const i0 = Math.max(0, Math.floor((a - x0) / VC)), i1 = Math.min(nx - 1, Math.floor((b - x0) / VC));
      const k0 = Math.max(0, Math.floor((e - z0) / VC)), k1 = Math.min(nz - 1, Math.floor((f - z0) / VC));
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
        if (!inPoly(pts, x0 + (i + 0.5) * VC, z0 + (k + 0.5) * VC)) continue;
        if (c >= cls[k * nx + i] || c === 1) { cls[k * nx + i] = c; fn?.(k * nx + i); }
      }
    };
    for (const p of gather('parks')) { paint(p.pts, 3); if (p.name) parkRings.push(p.pts); }
    for (const r of gather('sand')) paint(r.pts, 7);
    for (const r of gather('pitches')) paint(r.pts, r.k === 'track' ? 9 : (r.surface === 'dirt' || r.surface === 'sand' ? 10 : 8));
    for (const r of gather('roads')) paint(r.pts, 1);
    // 歩道・園路(線)は幅 2m で塗る
    for (const w of gather('footways')) {
      walk.push({ k: w.k ?? 'footway', pts: w.pts });
      for (let n = 1; n < w.pts.length; n++) {
        const [ax, az] = w.pts[n - 1], [bx, bz] = w.pts[n], L = Math.hypot(bx - ax, bz - az);
        for (let s = 0; s <= L; s += 0.7) {
          const i = Math.floor((ax + (bx - ax) * s / L - x0) / VC), k = Math.floor((az + (bz - az) * s / L - z0) / VC);
          if (i >= 0 && k >= 0 && i < nx && k < nz && cls[k * nx + i] !== 1) cls[k * nx + i] = 2;
        }
      }
    }
    for (const w of gather('water')) {
      paint(w.pts, 4, (c) => {
        let y = w.y;
        if (y == null) { y = Infinity; for (const [x, z] of w.pts) y = Math.min(y, demAt(x, z)); }
        waterY[c] = y;
      });
    }
    // 国際通りの歩道(中心線から 6〜12m の道路以外)はタイル敷きの色にする
    if (P.line && !P.lane) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const c = k * nx + i;
      if (cls[c] === 1 || cls[c] === 4) continue;
      const d = lineDist(P.line, x0 + (i + 0.5) * VC, z0 + (k + 0.5) * VC);
      if (d >= 5 && d <= 12) cls[c] = 6;
    }
    // やちむん通り: 幅 5m ほどの石畳(写真では琉球石灰岩の白っぽい石)
    if (P.lane) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const c = k * nx + i;
      if (lineDist(P.line, x0 + (i + 0.5) * VC, z0 + (k + 0.5) * VC) <= 3) cls[c] = 11;
    }
    // 海: 標高が 0.3m 未満の所(国土地理院のタイルが無い海は -2m になっている)
    if (P.sea) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const c = k * nx + i;
      if (demAt(x0 + (i + 0.5) * VC, z0 + (k + 0.5) * VC) < 0.3) { cls[c] = 4; waterY[c] = 0.4; }
    }
    for (let c = 0; c < nx * nz; c++) if (cls[c] === 4) top[c] = Math.floor(waterY[c] / VH) * VH - VH;
    // 海: 岸からの距離(m)を測り、海底を沖ほど深くする。水面は place_sea.js のシェーダーで描く
    let shore = null;
    if (P.sea) {
      shore = new Float32Array(nx * nz).fill(1e9);
      const q = new Int32Array(nx * nz); let qh = 0, qt = 0;
      for (let c = 0; c < nx * nz; c++) if (cls[c] !== 4) { shore[c] = 0; q[qt++] = c; }
      while (qh < qt) {
        const c = q[qh++], i = c % nx, k = (c - i) / nx, d = shore[c] + VC;
        for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ii = i + di, kk = k + dk;
          if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
          const n = kk * nx + ii;
          if (shore[n] > d) { shore[n] = d; q[qt++] = n; }
        }
      }
      for (let c = 0; c < nx * nz; c++) if (cls[c] === 4) {
        const depth = Math.min(6, 0.5 + shore[c] * 0.035 + hash3(c % nx, 7, (c / nx) | 0) * 0.4);
        top[c] = -VH - Math.floor(depth / VH) * VH;
      }
    }
    vg = { x0, z0, nx, nz, top, cls, mask, shore };
  }

  /** 首里城の御庭(奉神門と正殿の間)を赤白の縞にして平らにする */
  function paintPlaza() {
    if (!plaza) return;
    const { x0, z0, nx, nz, top, cls } = vg;
    const { cx, cz, ux, uz, L, W, y } = plaza;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * VC - cx, z = z0 + (k + 0.5) * VC - cz;
      const u = x * ux + z * uz, v = -x * uz + z * ux;
      if (Math.abs(u) > L / 2 || Math.abs(v) > W / 2) continue;
      cls[k * nx + i] = 5; top[k * nx + i] = y;
    }
  }

  function meshGround() {
    const { x0, z0, nx, nz, top, cls, mask } = vg;
    let lo = Infinity;
    for (let c = 0; c < nx * nz; c++) if (mask[c]) lo = Math.min(lo, top[c]);
    const base = Math.floor(lo) - 3;
    const CH = 32, tc = new THREE.Color(), side = new THREE.Color();
    for (let ck = 0; ck < nz; ck += CH) for (let ci = 0; ci < nx; ci += CH) {
      const M = new Mesher();
      for (let k = ck; k < Math.min(nz, ck + CH); k++) for (let i = ci; i < Math.min(nx, ci + CH); i++) {
        const c = k * nx + i;
        if (!mask[c]) continue;
        const h = top[c], xa = x0 + i * VC, xb = xa + VC, za = z0 + k * VC, zb = za + VC;
        const j = 1 + (hash3(i, k, 3) - 0.5) * 0.12;
        if (cls[c] === 5) {
          // 御庭: 主軸に沿った縞(浮道は白)
          const u = (xa + 1 - plaza.cx) * plaza.ux + (za + 1 - plaza.cz) * plaza.uz;
          const v = -(xa + 1 - plaza.cx) * plaza.uz + (za + 1 - plaza.cz) * plaza.ux;
          tc.setHex(Math.abs(v) < 2.5 ? 0xe9e1d0 : (Math.floor((v + 100) / 2) % 2 ? 0xb4523c : 0xe4d9c6));
          void u;
        } else if (cls[c] === 6) tc.setHex((i + k) % 2 ? 0xb9b5ab : 0xa7a399);   // 歩道(写真では灰色の舗装)
        else if (cls[c] === 11) tc.setHex(hash3(i, k, 11) < 0.5 ? 0xd8cdb4 : (hash3(i, k, 12) < 0.5 ? 0xcabd9f : 0xe2d8c2));
        else if (cls[c] === 4 && vg.shore) tc.setHex(0xe3d6ae).lerp(side.setHex(0x3f6f72), Math.min(1, vg.shore[c] / 160));   // 海底: 浅い所は白砂、沖は藻の色
        else tc.setHex(CLS_RGB[cls[c]]);
        M.quad([xa, h, zb], [xb, h, zb], [xb, h, za], [xa, h, za], [0, 1, 0], tc.r * j, tc.g * j, tc.b * j);
        for (const [dx, dz, n, f] of SIDES) {
          const ii = i + dx, kk = k + dz;
          const out = ii < 0 || kk < 0 || ii >= nx || kk >= nz || !mask[kk * nx + ii];
          const hn = out ? base : top[kk * nx + ii];
          if (hn >= h) continue;
          for (let y = h; y > hn + 1e-3; y -= VH) {
            const y1 = Math.max(hn, y - VH);
            if (y === h) side.copy(tc).multiplyScalar(f * j);
            else side.setHex(cls[c] === 4 ? 0x7f7564 : 0x8a6a48).multiplyScalar(f * (0.9 + hash3(i, Math.round(y * 2), k) * 0.2));
            sideQuad(M, dx, dz, xa, xb, za, zb, y1, y, n, side.r, side.g, side.b);
          }
        }
      }
      if (M.empty) continue;
      const m = new THREE.Mesh(M.build(), voxelMat); m.receiveShadow = true;
      group.add(m);
    }
  }

  // ------------------------------------------------ 建物(PLATEAU を 1m の箱で)
  let bgrid = null;   // { x0, z0, nx, nz, top, id }
  const blds = [];
  function buildBuildings() {
    const x0 = bx0, z0 = bz0, nx = Math.ceil(bx1 - bx0), nz = Math.ceil(bz1 - bz0);
    const top = new Float32Array(nx * nz).fill(-Infinity), id = new Int32Array(nx * nz).fill(-1);
    for (const b of gather('buildings')) {
      const f = frameOf(b.pts);
      if (!masked(f.cx, f.cz)) continue;
      if (castleRings.some((r) => inPoly(r, f.cx, f.cz))) continue;
      const inCastle = castleCenter && Math.hypot(f.cx - castleCenter.cx, f.cz - castleCenter.cz) < 95;
      // 長方形に近いものは殿舎に、L 字などはそのままの輪郭で赤瓦・白壁に
      if (inCastle && f.w * f.d > 40 && polyArea(b.pts) > f.w * f.d * 0.75) { castleHalls.push(f); continue; }
      if (plaza && Math.abs((f.cx - plaza.cx) * plaza.ux + (f.cz - plaza.cz) * plaza.uz) < plaza.L / 2 + 4 &&
          Math.abs(-(f.cx - plaza.cx) * plaza.uz + (f.cz - plaza.cz) * plaza.ux) < plaza.W / 2 + 4) continue;
      if (skipNear.some(([x, z, r]) => Math.hypot(f.cx - x, f.cz - z) < r)) continue;
      let lo = Infinity;
      for (const [x, z] of b.pts) lo = Math.min(lo, demAt(x, z));
      lo = Math.floor(Math.min(lo, demAt(f.cx, f.cz))) - 1;
      const hgt = Math.max(3, Math.round(b.h ?? 6));
      const roof = Math.max(lo + 3, Math.round(Math.max(b.b ?? lo, lo + 1) + hgt));
      const bi = blds.length;
      const r = hash3(bi, 7, 1);
      blds.push({ lo, roof, h: roof - lo, area: b.a ?? f.w * f.d, f, r,
        wall: CITY ? WALLS_CITY[Math.floor(r * WALLS_CITY.length)] : WALLS_HOUSE[Math.floor(r * WALLS_HOUSE.length)],
        sign: SIGNS[Math.floor(hash3(bi, 3, 9) * SIGNS.length)],
        roofc: ROOFS_CITY[Math.floor(hash3(bi, 9, 2) * ROOFS_CITY.length)],
        street: !!P.line && lineDist(P.line, f.cx, f.cz) < f.w / 2 + 14,
        sign2: SIGNS[Math.floor(hash3(bi, 4, 4) * SIGNS.length)],
        po: Math.floor(hash3(bi, 6, 1) * 14), ph: 3 + Math.floor(hash3(bi, 6, 2) * 5),
        tile: !CITY && (inCastle || (roof - lo <= 7 && hash3(bi, 5, 5) < 0.4)) });
      if (inCastle) blds[bi].wall = PLASTER;
      let a = Infinity, bb = -Infinity, e = Infinity, g = -Infinity;
      for (const [x, z] of b.pts) { a = Math.min(a, x); bb = Math.max(bb, x); e = Math.min(e, z); g = Math.max(g, z); }
      const i0 = Math.max(0, Math.floor(a - x0)), i1 = Math.min(nx - 1, Math.floor(bb - x0));
      const k0 = Math.max(0, Math.floor(e - z0)), k1 = Math.min(nz - 1, Math.floor(g - z0));
      // 美ら海水族館: 写真(Mapillary)では斜面に沿って段々に下り、灰色の緩い切妻屋根が並ぶ
      const aq = (b.name ?? '').includes('水族館');
      if (aq) Object.assign(blds[bi], { wall: 0xd9d3c5, roofTop: 0x9ea4a8 });
      const ca = Math.cos(f.a), sa = Math.sin(f.a);
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
        const x = x0 + i + 0.5, z = z0 + k + 0.5;
        if (!inPoly(b.pts, x, z) || !masked(x, z)) continue;
        const c = k * nx + i;
        let r = roof;
        if (aq) {
          const v = -(x - f.cx) * sa + (z - f.cz) * ca;
          r = Math.floor(demAt(x, z) / 3) * 3 + 11 + Math.round(3 * (1 - Math.abs(((v + 1000) % 22) - 11) / 11));
          r = Math.max(r, lo + 4);
        }
        if (r > top[c]) { top[c] = r; id[c] = bi; }
      }
      if (aq) blds[bi].h = 99;   // 高さはセルごとに違うので、壁の模様は窓の段だけにする
    }
    bgrid = { x0, z0, nx, nz, top, id };
  }
  /** 建物の壁の色(下から j 段目、along = 壁に沿った位置) */
  function facade(B, j, along) {
    const H = B.h;
    if (j >= H - 1) return CITY ? shade(B.wall, 0.9) : B.wall;          // 屋上のふち
    if (CITY && H >= 6) {
      if (j <= 1) return along % 5 === 0 ? shade(B.wall, 0.85) : (j === 0 ? 0x3a4248 : 0x55636b);   // 店先のガラス
      if (j === 2 || j === 3) return B.sign;                         // 看板・ひさし
      if (B.street) {
        // 写真(Mapillary, むつみ橋)では上の階の壁が大きな看板でおおわれている
        const a = (along + B.po) % 14;
        if (j >= 4 && j < Math.min(H - 1, 4 + B.ph) && a < 9) return j === 5 + (B.ph >> 1) && a > 1 && a < 8 ? 0xf6f3ea : B.sign2;
        if (along % 11 === 4 && j < Math.min(H - 2, 14)) return B.sign;   // 縦の袖看板
      }
      const fl = (j - 4) % 3;
      return fl === 1 && along % 3 !== 0 ? 0x7d9bb0 : B.wall;
    }
    return j % 3 === 1 && along % 3 === 1 ? 0x7d9bb0 : B.wall;
  }
  const shade = (hex, k) => {
    const c = new THREE.Color(hex).multiplyScalar(k); return c.getHex();
  };
  function meshBuildings() {
    const { x0, z0, nx, nz, top, id } = bgrid;
    const CH = 64, tc = new THREE.Color();
    for (let ck = 0; ck < nz; ck += CH) for (let ci = 0; ci < nx; ci += CH) {
      const M = new Mesher();
      for (let k = ck; k < Math.min(nz, ck + CH); k++) for (let i = ci; i < Math.min(nx, ci + CH); i++) {
        const c = k * nx + i;
        if (id[c] < 0) continue;
        const B = blds[id[c]], h = top[c], xa = x0 + i, xb = xa + 1, za = z0 + k, zb = za + 1;
        const j0 = 1 + (hash3(i, k, 11) - 0.5) * 0.08;
        // 屋上: 平らなコンクリ、首里の低い家は赤瓦
        tc.setHex(B.roofTop ?? (B.tile ? ((i + k) % 2 ? 0xb6533a : 0xa8482f) : (CITY ? B.roofc : 0xc4beb2)));
        M.quad([xa, h, zb], [xb, h, zb], [xb, h, za], [xa, h, za], [0, 1, 0], tc.r * j0, tc.g * j0, tc.b * j0);
        for (const [dx, dz, n, f] of SIDES) {
          const ii = i + dx, kk = k + dz;
          const hn = ii < 0 || kk < 0 || ii >= nx || kk >= nz || id[kk * nx + ii] < 0 ? B.lo : Math.max(B.lo, top[kk * nx + ii]);
          if (hn >= h) continue;
          const along = dx ? k : i;
          // 同じ色の段はまとめて 1 枚に
          let y = hn, run = facade(B, y - B.lo, along);
          for (let yy = hn + 1; yy <= h; yy++) {
            const nc = yy < h ? facade(B, yy - B.lo, along) : -1;
            if (nc !== run) {
              tc.setHex(run).multiplyScalar(f * j0);
              sideQuad(M, dx, dz, xa, xb, za, zb, y, yy, n, tc.r, tc.g, tc.b);
              y = yy; run = nc;
            }
          }
        }
      }
      if (M.empty) continue;
      const m = new THREE.Mesh(M.build(), voxelMat); m.castShadow = m.receiveShadow = true;
      group.add(m);
    }
    roofTanks();
  }
  /** 沖縄の屋上の貯水タンク(銀の円筒に脚) */
  function roofTanks() {
    const s = 0.2, vb = new VoxelBuilder(s, [-0.6, 0, -0.6]);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) {
      const r = Math.hypot(i - 2.5, k - 2.5);
      if ((i === 0 || i === 5) && (k === 0 || k === 5)) for (let j = 0; j < 2; j++) vb.set(i, j, k, 0x6d7276);
      if (r > 2.9) continue;
      for (let j = 2; j < 8; j++) vb.set(i, j, k, j === 7 ? 0xc7ccd0 : 0xe2e6e8);
    }
    const geo = vb.build(0.05);
    const picks = [];
    blds.forEach((B, bi) => {
      if (B.tile || B.area < 30 || B.h > 30 || hash3(bi, 1, 2) > (CITY ? 0.35 : 0.5)) return;
      const n = B.area > 300 ? 2 : 1;
      for (let t = 0; t < n; t++) {
        const ox = (hash3(bi, t, 4) - 0.5) * Math.min(B.f.w, 8) * 0.5, oz = (hash3(bi, t, 6) - 0.5) * Math.min(B.f.d, 8) * 0.5;
        const x = B.f.cx + ox, z = B.f.cz + oz;
        const i = Math.floor(x - bgrid.x0), k = Math.floor(z - bgrid.z0);
        if (i < 0 || k < 0 || i >= bgrid.nx || k >= bgrid.nz || bgrid.id[k * bgrid.nx + i] !== bi) continue;
        picks.push([x, bgrid.top[k * bgrid.nx + i], z]);
      }
    });
    const im = new THREE.InstancedMesh(geo, voxelMat, Math.max(1, picks.length));
    const m4 = new THREE.Matrix4();
    picks.forEach(([x, y, z], n) => im.setMatrixAt(n, m4.makeTranslation(x, y, z)));
    im.count = picks.length; im.castShadow = true;
    group.add(im);
  }
  const buildingAt = (x, z) => {
    if (!bgrid) return -Infinity;
    const i = Math.floor(x - bgrid.x0), k = Math.floor(z - bgrid.z0);
    if (i < 0 || k < 0 || i >= bgrid.nx || k >= bgrid.nz) return -Infinity;
    return bgrid.top[k * bgrid.nx + i];
  };

  // ------------------------------------------------ 首里城
  const RED = 0xb03a26, RED_D = 0x8a2a1b, TILE_A = 0xb6533a, TILE_B = 0xa3472f, PLASTER = 0xece4d2, STONE = 0xcdc3a8, GOLD = 0xd6a53a;
  /** 0.5m の箱で、寄棟の赤瓦屋根。ins0 から 1 段ごとに step セル内へ、stop まで */
  function hipRoof(vb, W, D, y0, ins0, step, stopIns = Infinity) {
    let y = y0;
    for (let ins = ins0; ; ins += step, y++) {
      const i0 = Math.round(ins), i1 = W - 1 - Math.round(ins), k0 = Math.round(ins), k1 = D - 1 - Math.round(ins);
      if (k1 < k0 || ins > stopIns) break;
      const ridge = k1 - k0 <= 1, last = ins + step > stopIns;
      const band = Math.max(1, Math.round(ins + step) - Math.round(ins));
      for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
        // 次の段との間にすき間ができないよう、step 分の帯を敷く(上から見て穴が無いように)
        const e = Math.min(i - i0, i1 - i, k - k0, k1 - k);
        if (e >= band && !ridge) continue;
        // 赤瓦: 瓦の列ごとに白い漆喰の線が入る(縦の筋)
        const ln = Math.min(i - i0, i1 - i) < Math.min(k - k0, k1 - k) ? k : i;
        vb.set(i, y, k, ridge ? PLASTER : (ln % 4 === 0 ? 0xd49d88 : ((i + y) % 2 ? TILE_A : TILE_B)));
      }
      if (ridge || last) return y;
    }
    return y - 1;
  }
  function box(vb, i0, i1, k0, k1, y0, y1, col) {
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) for (let y = y0; y <= y1; y++) {
      if (i > i0 && i < i1 && k > k0 && k < k1 && y > y0 && y < y1) continue;   // 中は空洞
      vb.set(i, y, k, typeof col === 'function' ? col(i, y, k) : col);
    }
  }
  const pillarWall = (i0, k0, body) => (i, y, k) => ((i - i0) % 4 === 0 && (k - k0) % 4 === 0 ? RED_D : ((i - i0) % 4 === 0 || (k - k0) % 4 === 0 ? RED_D : body));
  /** 正殿(w=29m 前面・d=17m 奥行き。前は -z) */
  function makeSeiden() {
    const W = 58, D = 34, vb = new VoxelBuilder(0.5, [-W / 4, 0, -D / 4]);
    box(vb, -2, W + 1, -2, D + 1, 0, 2, STONE);                       // 基壇
    box(vb, 2, W - 3, 2, D - 3, 3, 11, pillarWall(2, 2, RED));        // 一階
    hipRoof(vb, W, D, 12, -2, 2, 6);                                   // 一重目の屋根(裳階)
    box(vb, 8, W - 9, 8, D - 9, 16, 25, (i, y, k) => (y >= 24 ? GOLD : pillarWall(8, 8, RED)(i, y, k)));   // 二階(軒下に金の帯)
    const ry = hipRoof(vb, W, D, 26, 6, 1.4);                          // 大屋根
    for (const i of [Math.round(6 + (ry - 26) * 1.4) + 1, W - 2 - Math.round(6 + (ry - 26) * 1.4)]) {
      for (let y = ry + 1; y <= ry + 3; y++) vb.set(i, y, D / 2, GOLD), vb.set(i, y, D / 2 - 1, GOLD);   // 龍頭棟飾
    }
    // 正面の唐破風(中央に張り出す切妻)
    const c = W / 2, hw = 10;
    box(vb, c - hw + 2, c + hw - 3, -5, 2, 3, 11, pillarWall(c - hw + 2, -5, RED));
    for (let r = 0; r < hw; r++) {
      for (let k = -8; k <= 4; k++) {
        vb.set(c - hw + r, 12 + r, k, (k + r) % 2 ? TILE_A : TILE_B);
        vb.set(c + hw - 1 - r, 12 + r, k, (k + r) % 2 ? TILE_A : TILE_B);
      }
      for (let i = c - hw + r + 1; i < c + hw - 1 - r; i++) vb.set(i, 12 + r, -8, r === hw - 1 ? GOLD : RED);  // 破風の妻
    }
    // 正面の階段と大龍柱
    for (let st = 0; st < 3; st++) for (let i = c - 5; i < c + 5; i++) for (let k = -14 + st * 2; k < -12 + st * 2; k++) for (let y = 0; y <= st; y++) vb.set(i, y, k, STONE);
    for (const i of [c - 8, c + 7]) for (let y = 0; y < 10; y++) vb.set(i, y, -14, 0xe0d8c4), vb.set(i, y, -13, 0xe0d8c4);
    return vb.build(0.05);
  }
  /** ふつうの殿舎・門(寄棟の赤瓦一重) */
  function makeHall(w, d, body, bodyH = 8) {
    const W = Math.max(6, Math.round(w / 0.5)), D = Math.max(6, Math.round(d / 0.5)), vb = new VoxelBuilder(0.5, [-W / 4, 0, -D / 4]);
    box(vb, -1, W, -1, D, 0, 1, STONE);
    box(vb, 2, W - 3, 2, D - 3, 2, 1 + bodyH, body === RED ? pillarWall(2, 2, RED) : (i, y, k) => ((i - 2) % 5 === 0 || (k - 2) % 5 === 0 ? 0x8b6a48 : body));
    // 大きな殿舎でも屋根が塔にならないよう、およそ 8 段(4m)で棟に届く勾配にする
    hipRoof(vb, W, D, 2 + bodyH, -1, Math.max(1.4, (D / 2 + 1) / 8));
    return vb.build(0.05);
  }
  /** 守礼門: 写真(Commons)に合わせ、朱の柱 4 本を 1 列に並べ、根元を石の控え柱で前後から支える。
   *  屋根は二重で、下の屋根が大きく張り出し、上の屋根の中央に「守禮之邦」の扁額。 */
  function makeShureimon() {
    const W = 20, D = 10, vb = new VoxelBuilder(0.5, [-W / 4, 0, -D / 4]);
    const kc = 5;                                                        // 柱の列(奥行きの中央)
    for (const i of [2, 7, 12, 17]) {
      for (let y = 0; y < 11; y++) vb.set(i, y, kc, RED);
      // 石の控え柱(前後に斜めに寄せた白い石)
      for (let y = 0; y < 4; y++) { vb.set(i, y, kc - 2 + (y > 2 ? 1 : 0), 0xd9d4c6); vb.set(i, y, kc + 2 - (y > 2 ? 1 : 0), 0xd9d4c6); }
      vb.set(i, 0, kc - 3, 0xd9d4c6); vb.set(i, 0, kc + 3, 0xd9d4c6);
    }
    box(vb, 2, 17, kc - 1, kc + 1, 11, 11, RED);                        // 貫
    for (let i = 2; i <= 17; i++) vb.set(i, 12, kc, 0xe8e0d0);           // 白い組物の帯
    hipRoof(vb, W, D, 13, -3, 1, 1);                                     // 下の屋根(大きく張り出す)
    box(vb, 5, 14, kc - 1, kc + 1, 16, 18, RED);                        // 上の段
    for (let i = 7; i <= 12; i++) for (const y of [16, 17]) vb.set(i, y, kc - 2, y === 17 && i % 2 ? GOLD : 0x2c2a28);   // 扁額
    hipRoof(vb, W, D, 19, 1, 1);                                         // 上の屋根
    return vb.build(0.06);
  }
  /** 歓会門: 石のアーチと櫓 */
  function makeKankaimon() {
    const W = 26, D = 14, vb = new VoxelBuilder(0.5, [-W / 4, 0, -D / 4]);
    for (let i = 0; i < W; i++) for (let k = 0; k < D; k++) for (let y = 0; y < 13; y++) {
      const arch = Math.abs(i - (W - 1) / 2) <= 3 && (y < 7 || (y < 8 && Math.abs(i - (W - 1) / 2) <= 2) || (y < 9 && Math.abs(i - (W - 1) / 2) <= 1));
      if (arch) continue;
      const inner = i > 0 && i < W - 1 && k > 0 && k < D - 1 && y > 0 && y < 12;
      if (inner) continue;
      vb.set(i, y, k, hash3(i, y, k) < 0.5 ? 0x8e8a80 : (hash3(i, k, y) < 0.5 ? 0x9e998d : 0x7d796f));
    }
    // 櫓は写真では灰色がかった板壁に、黒っぽい格子窓
    box(vb, 7, W - 8, 4, D - 5, 13, 17, (i, y, k) => ((i - 7) % 3 === 0 ? 0x5e5448 : (y === 15 && (i - 7) % 3 === 1 ? 0x3a342e : 0x8f8576)));
    hipRoof(vb, W, D, 18, 4, 1.2);
    return vb.build(0.08);
  }
  const solids = [];   // 歩くときの当たり(殿舎など、向きのある長方形)
  function addSolid(cx, cz, w, d, yaw, top) { solids.push({ cx, cz, hw: w / 2, hd: d / 2, c: Math.cos(yaw), s: Math.sin(yaw), top }); }
  function placeModel(geo, x, z, yaw, y = demAt(x, z)) {
    const m = new THREE.Mesh(geo, voxelMat);
    m.position.set(x, y, z); m.rotation.y = yaw;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  }
  const skipNear = [];
  let castleCenter = null;
  const castleHalls = [];   // 城内の PLATEAU 建物(書院・黄金御殿など)は赤瓦の殿舎に置き換える
  function prepCastle() {
    for (const c of P.clear ?? []) skipNear.push(c);
    if (CITY) return;
    const list = gather('castle');
    const by = Object.fromEntries(list.map((c) => [c.name, c]));
    castleRings = list.map((c) => c.pts);
    const S = by['正殿'], G = by['奉神門'], N = by['北殿'], Sd = by['南殿・番所'];
    if (S && G) {
      const fs = frameOf(S.pts), fg = frameOf(G.pts);
      const dx = fs.cx - fg.cx, dz = fs.cz - fg.cz, L = Math.hypot(dx, dz);
      const W = N && Sd ? Math.hypot(frameOf(N.pts).cx - frameOf(Sd.pts).cx, frameOf(N.pts).cz - frameOf(Sd.pts).cz) - 14 : 36;
      plaza = { cx: (fs.cx + fg.cx) / 2, cz: (fs.cz + fg.cz) / 2, ux: dx / L, uz: dz / L, L: L - 16, W, y: 0 };
      plaza.y = Math.round(demAt(plaza.cx, plaza.cz) / VH) * VH;
      castleCenter = fs;
    }
    if (P === PLACES.shuri) skipNear.push([-1529, 574, 9], [-1453, 598, 10]);
  }
  function buildCastle() {
    if (CITY) return;
    const list = gather('castle');
    const G = list.find((c) => c.name === '奉神門');
    const fg = G && frameOf(G.pts);
    for (const c of list) {
      const f = frameOf(c.pts);
      const y = plaza && Math.hypot(f.cx - plaza.cx, f.cz - plaza.cz) < 45 ? plaza.y : Math.round(demAt(f.cx, f.cz) / VH) * VH;
      if (c.name === '正殿') {
        // 正面(-z)を奉神門へ向ける。寸法は復元設計の数字(OSM の輪郭は広い)
        const yaw = fg ? Math.atan2(-(fg.cx - f.cx), -(fg.cz - f.cz)) : -f.a;
        const back = 2;   // 輪郭の中心より少し奥に
        placeModel(makeSeiden(), f.cx + Math.sin(yaw) * back, f.cz + Math.cos(yaw) * back, yaw, y);
        addSolid(f.cx + Math.sin(yaw) * back, f.cz + Math.cos(yaw) * back, 27, 15, yaw, y + 16);
      } else {
        const body = c.name.includes('南殿') ? PLASTER : RED;
        placeModel(makeHall(f.w, f.d, body, c.name.includes('門') ? 6 : 8), f.cx, f.cz, -f.a, y);
        // 門は通り抜けられるよう、当たりは両わきの壁の分だけ(真ん中 4m をあける)
        if (c.name.includes('門')) for (const sd of [-1, 1]) addSolid(f.cx + Math.cos(f.a) * sd * (f.w / 4 + 1), f.cz + Math.sin(f.a) * sd * (f.w / 4 + 1), Math.max(0, f.w / 2 - 2), f.d - 1, -f.a, y + 5);
        else addSolid(f.cx, f.cz, f.w - 1, f.d - 1, -f.a, y + 6);
      }
    }
    for (const f of castleHalls) {
      const y = Math.round(demAt(f.cx, f.cz) / VH) * VH;
      placeModel(makeHall(f.w, f.d, hash3(Math.round(f.cx), Math.round(f.cz), 1) < 0.5 ? PLASTER : RED, 6), f.cx, f.cz, -f.a, y);
      addSolid(f.cx, f.cz, f.w - 1, f.d - 1, -f.a, y + 5);
    }
    if (P !== PLACES.shuri) return;
    // 守礼門・歓会門(綾門大道は東西なので、通り抜ける向きを東西に)
    placeModel(makeShureimon(), -1529, 574, Math.PI / 2 + 0.12);
    placeModel(makeKankaimon(), -1453, 598, Math.PI / 2 + 0.35);
    // 歓会門はアーチ(幅 3m)だけ通れる
    const ky = Math.PI / 2 + 0.35, kc = Math.cos(ky), ks = Math.sin(ky), ky0 = demAt(-1453, 598);
    for (const sd of [-1, 1]) addSolid(-1453 + kc * sd * 3.9, 598 - ks * sd * 3.9, 4.8, 7, ky, ky0 + 6);
  }

  // ------------------------------------------------ 石垣・塀(線を 0.5m の柱の並びにする)
  async function buildWalls() {
    if (CITY) return;
    let ways = [];
    try {
      const js = await (await fetch(P.walls)).json();
      ways = js.walls.map((w) => {
        const pts = [];
        for (let i = 0; i + 1 < w.f.length; i += 2) pts.push([w.f[i], w.f[i + 1]]);
        return { k: w.k, pts };
      });
    } catch { ways = gather('walls').map((w) => ({ k: 'wall', pts: w.pts })); }
    const S = 0.5, cells = new Map();   // key -> [i, k, bot, top]
    const seiden = castleCenter;
    for (const w of ways) {
      let c0x = 0, c0z = 0;
      for (const [x, z] of w.pts) { c0x += x; c0z += z; }
      c0x /= w.pts.length; c0z /= w.pts.length;
      // 城郭(正殿から 260m 以内の石垣)は高く厚く、町なかの塀は低く薄く
      // (OSM では城郭の石垣も retaining_wall なので、種類ではなく場所で分ける)
      const castle = seiden && Math.hypot(c0x - seiden.cx, c0z - seiden.cz) < 260;
      const probe = castle ? 9 : 3, lip = castle ? 2.2 : (w.k === 'retain' ? 0.3 : 1.1), T = castle ? 2.4 : 0.8, maxH = castle ? 15 : 4;
      for (let n = 1; n < w.pts.length; n++) {
        const [ax, az] = w.pts[n - 1], [bx, bz] = w.pts[n], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.01) continue;
        const nx = -(bz - az) / L, nz = (bx - ax) / L;
        for (let s = 0; s <= L; s += 0.35) {
          const x = ax + (bx - ax) * s / L, z = az + (bz - az) * s / L;
          if (!masked(x, z)) continue;
          const g0 = demAt(x, z), gl = demAt(x + nx * probe, z + nz * probe), gr = demAt(x - nx * probe, z - nz * probe);
          const hi = Math.max(g0, gl, gr), low = Math.min(g0, gl, gr);
          const topY = Math.min(hi + lip, low + maxH), bot = low - 1;
          const R = Math.ceil(T / 2 / S);
          for (let di = -R; di <= R; di++) for (let dk = -R; dk <= R; dk++) {
            if (Math.hypot(di, dk) * S > T / 2 + 0.1) continue;
            const i = Math.floor(x / S) + di, k = Math.floor(z / S) + dk, key = i * 100003 + k;
            const e = cells.get(key);
            if (e) { e[2] = Math.min(e[2], bot); e[3] = Math.max(e[3], topY); } else cells.set(key, [i, k, bot, topY]);
          }
        }
      }
    }
    const M = new Mesher(), tc = new THREE.Color();
    const get = (i, k) => cells.get(i * 100003 + k);
    for (const [i, k, bot, t] of cells.values()) {
      const tp = Math.round(t / S) * S, xa = i * S, xb = xa + S, za = k * S, zb = za + S;
      tc.setHex(0x8f8b80).multiplyScalar(0.92 + hash3(i, k, 1) * 0.12);
      M.quad([xa, tp, zb], [xb, tp, zb], [xb, tp, za], [xa, tp, za], [0, 1, 0], tc.r, tc.g, tc.b);
      for (const [dx, dz, n, f] of SIDES) {
        const nb = get(i + dx, k + dz);
        const hn = nb ? Math.round(nb[3] / S) * S : Math.round(bot / S) * S;
        for (let y = Math.max(hn, Math.round(bot / S) * S); y < tp - 1e-3; y += S) {
          // 相方積み: 石ごとに色を揺らし、ときどき目地の影
          const h = hash3(i * 3 + dx, Math.round(y * 2), k * 3 + dz);
          // 写真の石垣は風化した灰色の琉球石灰岩(黒ずみ・苔まじり)
          tc.setHex(h < 0.12 ? 0x6d6a62 : (h < 0.5 ? 0x98938a : (h < 0.85 ? 0x8a867b : 0x7f8574))).multiplyScalar(f);
          sideQuad(M, dx, dz, xa, xb, za, zb, y, y + S, n, tc.r, tc.g, tc.b);
        }
      }
    }
    if (M.empty) return;
    const m = new THREE.Mesh(M.build(), voxelMat); m.castShadow = m.receiveShadow = true;
    group.add(m);
    wallCells = cells;
  }
  let wallCells = null;

  // ------------------------------------------------ 名所の建物(place_landmarks.js)
  // 名所ごとの造形は place_landmarks.js の LANDMARKS[place](api)。PLATEAU の建物と重なる所は
  // P.clear([x, z, 半径])で建物を積まないようにしておく。
  function buildLandmarks() {
    const fn = LANDMARKS[ctx.place];
    if (!fn) return;
    const named = gather('named'), footways = gather('footways'), water = gather('water');
    fn({ THREE, group, P, VoxelBuilder, voxelMat, hash3, Mesher, SIDES, sideQuad,
      demAt, groundAt, surfaceAt, buildingAt, placeModel, addSolid, frameOf, inPoly,
      named, footways, water, find: (name) => named.find((e) => e.name === name) });
  }
  const wallAt = (x, z) => {
    const e = wallCells?.get(Math.floor(x / 0.5) * 100003 + Math.floor(z / 0.5));
    return e ? e[3] : -Infinity;
  };

  // ------------------------------------------------ 木・ヤシ・草
  function makePalm(seed) {
    const s = 0.25, vb = new VoxelBuilder(s);
    const H = 22 + Math.floor(hash3(seed, 1, 1) * 8), lean = (hash3(seed, 2, 2) - 0.5) * 0.25;
    for (let y = 0; y < H; y++) {
      const ox = Math.round(y * lean);
      vb.set(ox, y, 0, y % 3 ? 0x8a7458 : 0x6f5c45); vb.set(ox + 1, y, 0, 0x8a7458);
      vb.set(ox, y, 1, 0x8a7458); vb.set(ox + 1, y, 1, 0x7c684f);
    }
    const tx = Math.round(H * lean);
    for (let a = 0; a < 8; a++) {
      const ang = a / 8 * Math.PI * 2 + hash3(seed, a, 3) * 0.4;
      for (let r = 0; r < 14; r++) {
        const x = tx + 0.5 + Math.cos(ang) * r, z = 0.5 + Math.sin(ang) * r, y = H + 2 - (r * r) / 22;
        const col = r < 3 ? 0x5d8a35 : (r % 2 ? 0x4f7d2e : 0x6b9a3c);
        vb.set(Math.round(x), Math.round(y), Math.round(z), col);
        vb.set(Math.round(x + Math.sin(ang) * 0.8), Math.round(y), Math.round(z - Math.cos(ang) * 0.8), col);
      }
    }
    return vb.build(0.06);
  }
  function plant() {
    const { x0, z0, nx, nz, top, cls, mask } = vg;
    const free = (x, z, pad) => buildingAt(x, z) === -Infinity && buildingAt(x + pad, z) === -Infinity && buildingAt(x - pad, z) === -Infinity &&
      buildingAt(x, z + pad) === -Infinity && buildingAt(x, z - pad) === -Infinity && wallAt(x, z) === -Infinity;
    const kinds = Array.from({ length: 6 }, (_, n) => voxelTree(n + 21));
    const spots = kinds.map(() => []);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const c = k * nx + i;
      if (!mask[c]) continue;
      const green = cls[c] === 3 || (!CITY && cls[c] === 0);
      if (!green) continue;
      const p = cls[c] === 3 ? (CITY ? 0.07 : 0.11) : 0.05;
      if (hash3(i, k, 77) > p) continue;
      const x = x0 + (i + 0.2 + hash3(i, k, 78) * 0.6) * VC, z = z0 + (k + 0.2 + hash3(i, k, 79) * 0.6) * VC;
      if (!free(x, z, 2.5)) continue;
      if (castleRings.some((r) => inPoly(r, x, z))) continue;
      // 道・園路のすぐ脇と、門のまわりには植えない(写真のように道が見通せるように)
      let nearWay = false;
      for (let dk = -1; dk <= 1 && !nearWay; dk++) for (let di = -1; di <= 1; di++) {
        const q = (k + dk) * nx + i + di;
        if (q >= 0 && q < nx * nz && (cls[q] === 1 || cls[q] === 2 || cls[q] === 5)) { nearWay = true; break; }
      }
      if (nearWay || skipNear.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 16)) continue;
      spots[Math.floor(hash3(i, k, 80) * kinds.length)].push([x, top[c], z, 0.8 + hash3(i, k, 81) * 0.5]);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3();
    if (P.sea) {   // 海洋博公園はヤシが多い(写真)。木の 3 割をヤシにする
      const pg = [makePalm(4), makePalm(5)], pl = [[], []];
      spots.forEach((L) => { for (let j = L.length - 1; j >= 0; j -= 3) pl[j % 2].push(L.splice(j, 1)[0]); });
      pg.forEach((geo, n) => {
        if (!pl[n].length) return;
        const im = new THREE.InstancedMesh(geo, voxelMat, pl[n].length);
        pl[n].forEach(([x, y, z], j) => im.setMatrixAt(j, m4.makeTranslation(x, y, z)));
        im.castShadow = true; group.add(im);
      });
    }
    kinds.forEach((geo, n) => {
      const L = spots[n];
      if (!L.length) return;
      const im = new THREE.InstancedMesh(geo, voxelMat, L.length);
      L.forEach(([x, y, z, s], j) => {
        q.setFromAxisAngle(Y, Math.floor(hash3(j, n, 5) * 4) * Math.PI / 2);
        im.setMatrixAt(j, m4.compose(new THREE.Vector3(x, y, z), q, sc.set(s, s, s)));
      });
      im.castShadow = true; im.receiveShadow = true;
      group.add(im);
    });
    // 国際通りのヤシ(通りの両わき、36m おき。写真ではまばら)
    if (P.line && CITY && !P.lane) {
      const palms = [makePalm(1), makePalm(2), makePalm(3)], at = palms.map(() => []);
      let acc = 0;
      for (let n = 1; n < P.line.length; n++) {
        const [ax, az] = P.line[n - 1], [bx, bz] = P.line[n], L = Math.hypot(bx - ax, bz - az);
        const ux = (bx - ax) / L, uz = (bz - az) / L;
        for (; acc < L; acc += 36) {
          for (const side of [-1, 1]) {
            const x = ax + ux * acc - uz * 8 * side, z = az + uz * acc + ux * 8 * side;
            if (!free(x, z, 1)) continue;
            at[Math.floor(hash3(Math.round(x), Math.round(z), 1) * 3)].push([x, groundAt(x, z), z]);
          }
        }
        acc -= L;
      }
      palms.forEach((geo, n) => {
        if (!at[n].length) return;
        const im = new THREE.InstancedMesh(geo, voxelMat, at[n].length);
        at[n].forEach(([x, y, z], j) => im.setMatrixAt(j, m4.makeTranslation(x, y, z)));
        im.castShadow = true; group.add(im);
      });
    }
    if (P.line && CITY && !P.lane) streetKit();
    tufts();
  }
  /** 国際通りの道具立て: 街灯・センターラインの破線・屋上の看板(写真に合わせて) */
  function streetKit() {
    const M = new Mesher(), tc = new THREE.Color();
    const boxQ = (x, y, z, sx, sy, sz, hex) => {   // 軸そろえの箱(6 面)
      tc.setHex(hex);
      const a = [x - sx, y, z - sz], b = [x + sx, y + sy * 2, z + sz];
      const X0 = a[0], X1 = b[0], Y0 = a[1], Y1 = b[1], Z0 = a[2], Z1 = b[2];
      M.quad([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], [0, 1, 0], tc.r, tc.g, tc.b);
      for (const [dx, dz, n, f] of SIDES) sideQuad(M, dx, dz, X0, X1, Z0, Z1, Y0, Y1, n, tc.r * f, tc.g * f, tc.b * f);
    };
    let acc = 0;
    for (let n = 1; n < P.line.length; n++) {
      const [ax, az] = P.line[n - 1], [bx, bz] = P.line[n], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      for (let t = 0; t < L; t += 6) {   // センターラインの破線(3m)
        const x = ax + ux * t, z = az + uz * t, y = groundAt(x, z) + 0.03;
        tc.setHex(0xf2f0e8);
        const px = -uz * 0.12, pz = ux * 0.12, ex = ux * 3, ez = uz * 3;
        M.quad([x - px, y, z - pz], [x + px, y, z + pz], [x + px + ex, y, z + pz + ez], [x - px + ex, y, z - pz + ez], [0, 1, 0], tc.r, tc.g, tc.b);
      }
      for (; acc < L; acc += 25) {       // 街灯
        for (const side of [-1, 1]) {
          const x = ax + ux * acc - uz * 6.8 * side, z = az + uz * acc + ux * 6.8 * side;
          if (buildingAt(x, z) !== -Infinity) continue;
          const y = groundAt(x, z);
          boxQ(x, y, z, 0.12, 4.2, 0.12, 0x9ea3a6);
          boxQ(x + uz * 0.6 * side, y + 8.2, z - ux * 0.6 * side, 0.5, 0.12, 0.5, 0x6d7276);
          boxQ(x + uz * 0.6 * side, y + 8.0, z - ux * 0.6 * side, 0.35, 0.1, 0.35, 0xfff0c0);
        }
      }
      acc -= L;
    }
    // 屋上の看板: 通りに面した建物の 4 割に、通りへ向けた板を立てる
    const cols = [0xd8463a, 0xf4f4f0, 0x3c9a5f, 0x2f7fc1, 0xe8b23a];
    blds.forEach((B, bi) => {
      if (!B.street || B.h > 25 || hash3(bi, 8, 8) > 0.4) return;
      // 通りの向き(いちばん近い区間)
      let best = Infinity, ux = 1, uz = 0;
      for (let n = 1; n < P.line.length; n++) {
        const [ax, az] = P.line[n - 1], [bx, bz] = P.line[n], d = segDistX(B.f.cx, B.f.cz, ax, az, bx, bz);
        if (d < best) { best = d; const L = Math.hypot(bx - ax, bz - az); ux = (bx - ax) / L; uz = (bz - az) / L; }
      }
      const w = Math.min(7, Math.max(3, B.f.w * 0.5)), hgt = 2 + hash3(bi, 8, 9) * 2.5, y = B.roof + 0.8;
      const col = cols[Math.floor(hash3(bi, 9, 9) * cols.length)];
      for (let t = -w / 2; t < w / 2; t += 0.5) {    // 板を 0.5m の箱の並びで
        const x = B.f.cx + ux * t, z = B.f.cz + uz * t;
        if (buildingAt(x, z) < B.roof - 0.5) continue;
        boxQ(x, y, z, 0.26, hgt / 2, 0.26, Math.abs(t) < w / 2 - 0.6 && hash3(Math.round(t * 2), bi, 3) < 0.25 ? 0xffffff : col);
        if (Math.abs(Math.abs(t) - w / 2 + 0.75) < 0.3) boxQ(x, B.roof, z, 0.1, 0.4, 0.1, 0x55595c);
      }
    });
    const m = new THREE.Mesh(M.build(), voxelMat); m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
  /** 草むら・花を緑地に散らす */
  function tufts() {
    const { x0, z0, nx, nz, top, cls, mask } = vg;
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
    const T_ = [
      [tuft(1, [0x5f8f3c, 0x76a848, 0x8fbf55]), 6000],
      [tuft(2, [0x5f8f3c, 0xf3eedc, 0xf3eedc]), 900],
      [tuft(3, [0x5f8f3c, 0xe8c53a, 0xe8c53a]), 900],
      [tuft(4, [0x5f8f3c, 0xd9667a, 0xd9667a]), 700],
    ];
    const greens = [];
    for (let c = 0; c < nx * nz; c++) if (mask[c] && (cls[c] === 3 || (!CITY && cls[c] === 0))) greens.push(c);
    if (!greens.length) return;
    const m4 = new THREE.Matrix4();
    T_.forEach(([geo, n], t) => {
      const im = new THREE.InstancedMesh(geo, voxelMat, n);
      let cnt = 0;
      for (let j = 0; j < n * 3 && cnt < n; j++) {
        const c = greens[Math.floor(hash3(j, t, 31) * greens.length)];
        const i = c % nx, k = (c / nx) | 0;
        const x = x0 + (i + hash3(j, t, 32)) * VC, z = z0 + (k + hash3(j, t, 33)) * VC;
        if (buildingAt(x, z) !== -Infinity) continue;
        im.setMatrixAt(cnt++, m4.makeTranslation(x, top[c], z));
      }
      im.count = cnt; group.add(im);
    });
  }

  // ------------------------------------------------ 外向き
  function groundAt(x, z) {
    if (!vg) return demAt(x, z);
    const i = Math.floor((x - vg.x0) / VC), k = Math.floor((z - vg.z0) / VC);
    if (i < 0 || k < 0 || i >= vg.nx || k >= vg.nz) return demAt(x, z);
    return vg.top[k * vg.nx + i];
  }
  /** 地面・建物・石垣のいちばん上(歩く機能や視点の高さ用) */
  function surfaceAt(x, z) {
    return Math.max(groundAt(x, z), buildingAt(x, z), wallAt(x, z));
  }

  return {
    place: P,
    group,
    groundAt,
    surfaceAt,
    bounds: () => ({ minx: bx0, maxx: bx1, minz: bz0, maxz: bz1 }),
    masked,
    solids,
    isWater(x, z) {
      if (!vg) return false;
      const i = Math.floor((x - vg.x0) / VC), k = Math.floor((z - vg.z0) / VC);
      return i >= 0 && k >= 0 && i < vg.nx && k < vg.nz && vg.cls[k * vg.nx + i] === 4;
    },
    /** 海の格子(place_sea.js 用): 岸からの距離 shore[m] と cls */
    seaGrid: () => (vg && vg.shore ? { x0: vg.x0, z0: vg.z0, nx: vg.nx, nz: vg.nz, VC, cls: vg.cls, shore: vg.shore, mask: vg.mask } : null),
    walkLines: () => walk,
    parkRings: () => parkRings,
    plaza: () => plaza,
    async load(onStep = () => {}) {
      onStep('地図を読み込み中…');
      await loadTiles();
      onStep('地形を組み立て中…');
      prepCastle();
      buildGround();
      paintPlaza();
      meshGround();
      onStep('建物を積み上げ中…');
      buildBuildings();
      meshBuildings();
      buildCastle();
      await buildWalls();
      buildLandmarks();
      onStep('木を植えています…');
      plant();
    },
  };
}
