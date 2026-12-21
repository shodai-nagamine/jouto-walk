// 竜とたまごの森の新キャラ(管理番号 R01〜R07)。デザイン画は docs/characters/(agy 製)、色は その README.md の 16 進。
// 前は -Z、足元が y=0。座標は「単位の箱」で書き、fineBuilder の k 倍に細かく積む。
// userData.parts に動かす付け根、userData.anim(t, talk) で動く。
import * as THREE from './lib/three.module.js';
import { voxelMat } from './voxel.js';
import { ell, box, dot, fineBuilder, makeDragon } from './fantasy_dragon.js';

function rig(s, k = 1) {
  const g = new THREE.Group();
  const part = (parent, P, fill, jitter = 0.06) => {
    const piv = new THREE.Group(); piv.position.set(P[0] * s, P[1] * s, P[2] * s); (parent ?? g).add(piv);
    const b = fineBuilder(s, k, [-P[0] * s, -P[1] * s, -P[2] * s]); fill(b);
    const m = new THREE.Mesh(b.build(jitter), voxelMat); m.castShadow = true; piv.add(m);
    return piv;
  };
  return { g, part };
}
const rnd = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

/** R01 シーサーの「マモル」(座った高さ約 1.2m)。parts.head はうなずき、parts.jaw は話すとき開く */
export function makeMamoru() {
  const C = { body: 0xd4653e, dark: 0xa63d2b, mane: 0xe8925c, belly: 0xf0c69a, white: 0xfff5e4, mouth: 0xb83232, eye: 0x2d1e1b };
  const { g, part } = rig(0.06, 1);
  const body = part(null, [0, 0, 0], (b) => {
    ell(b, 0, 6, 2, 5, 5.5, 5.5, (x, y, z) => (z > 4 && y > 7 ? C.dark : C.body));    // 胴(座り)
    ell(b, 0, 5, -1.5, 3.2, 4, 2.2, C.belly);                                          // 胸
    for (const sx of [-1, 1]) {
      box(b, sx * 3 - 1, sx * 3 + 1, 0, 7, -4, -2, C.body);                            // 前足
      box(b, sx * 3 - 1.5, sx * 3 + 1.5, 0, 1.5, -5, -2, C.belly);                     // 足先
      ell(b, sx * 4, 2.5, 4, 2.5, 2.5, 3, C.body);                                     // 後ろ足
    }
    // 立ち上がった巻き毛のしっぽ
    for (let i = 0; i < 6; i++) ell(b, 0, 6 + i * 1.6, 7.5 + Math.sin(i) * 0.6, 2 - i * 0.1, 1.4, 1.4, C.mane);
    for (let i = 0; i < 5; i++) ell(b, (i - 2) * 0.9, 15.5 + rnd(i) * 1.5, 7.5, 1.2, 1.4, 1.2, C.mane);
  });
  const head = part(body, [0, 11, -1], (b) => {
    ell(b, 0, 15, -1, 5.5, 5, 4.6, C.body);
    // 巻き毛のたてがみ(頭のまわりの輪と眉)
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2;
      ell(b, Math.cos(a) * 5.6, 15 + Math.sin(a) * 5, 0.8 + rnd(i) * 0.8, 1.7, 1.7, 1.8, i % 3 ? C.mane : C.dark);
    }
    for (const sx of [-1, 1]) {
      box(b, sx * 4.5 - 1.5, sx * 4.5 + 1.5, 19, 22, -1, 1, C.dark);                  // 耳
      box(b, sx * 2.2 - 1.6, sx * 2.2 + 1.6, 17.5, 18.5, -6, -5, C.mane);              // 眉
      box(b, sx * 2.2 - 1.2, sx * 2.2 + 1.2, 15.5, 17.5, -6, -5, C.white);             // 目
      box(b, sx * 2.2 - 0.6, sx * 2.2 + 0.6, 15.5, 16.8, -6.5, -5.5, C.eye);
    }
    box(b, -2, 2, 13.5, 15.5, -7, -5, C.body); box(b, -1, 1, 14.5, 15.5, -7.5, -6.5, C.eye);   // 鼻
    box(b, -3.5, 3.5, 12.5, 13.5, -6.5, -4, C.white);                                  // 上の歯
    box(b, -3, 3, 11, 12.5, -6, -4, C.mouth);
  });
  const jaw = part(head, [0, 11.5, -3], (b) => {
    box(b, -3.5, 3.5, 9, 11, -6.5, -2, C.body);
    box(b, -3, 3, 10.5, 11, -6, -3, C.mouth);
    for (const x of [-3, 2]) box(b, x, x + 1, 11, 12, -6.5, -5.5, C.white);            // 下の牙
  });
  g.userData.parts = { head, jaw };
  g.userData.anim = (t, talk) => {
    jaw.rotation.x = talk ? (Math.sin(t * 14) * 0.5 + 0.5) * 0.35 : 0;
    head.rotation.x = Math.sin(t * 0.9) * 0.04 + (talk ? Math.sin(t * 3) * 0.05 : 0);
  };
  return g;
}

/** R02 キジムナーの「ガジュ」(高さ約 0.8m)。手足を振って跳ねる */
export function makeGaju() {
  const C = { hair: 0xd93628, hair2: 0x9e1f1b, skin: 0xb87042, skin2: 0x8e502c, leaf: 0x4a9e42, leaf2: 0x7cc957, belt: 0x6b472a, eye: 0x2b1b14 };
  const { g, part } = rig(0.05, 1);
  const torso = part(null, [0, 0, 0], (b) => {
    box(b, -2.5, 2.5, 4, 8.5, -1.5, 1.5, C.skin);
    box(b, -3, 3, 3, 8, -2, 2, (x, y, z) => (y === 5 ? C.belt : (x + y + z) & 1 ? C.leaf : C.leaf2));   // 葉っぱの服
    for (let x = -3; x < 3; x++) if (rnd(x) > 0.4) dot(b, x, 2, -2, C.leaf);           // すそのぎざぎざ
    ell(b, 0, 11.5, 0, 3.4, 3.2, 3.2, C.skin);                                          // 頭
    for (const sx of [-1, 1]) { box(b, sx * 1.3 - 0.5, sx * 1.3 + 0.5, 11, 12.5, -3.4, -2.8, C.eye); dot(b, sx * 1.3 - 0.5, 12, -3.5, 0xffffff); }
    box(b, -1, 1, 9.5, 10, -3.3, -2.9, C.hair2);                                        // にっこり口
    // 逆立った髪のとげ房
    for (let i = 0; i < 26; i++) {
      const a = rnd(i) * Math.PI * 2, e = rnd(i + 50) * 1.2 - 0.1;
      const L = 2.2 + rnd(i + 9) * 2.2, dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e) + 0.25, dz = Math.sin(a) * Math.cos(e);
      if (dz < -0.55 && dy < 0.6) continue;   // 顔の前はあける
      for (let t = 0; t < L; t += 0.5) ell(b, dx * (3 + t), 12.5 + dy * (2.6 + t), dz * (3 + t), 1.1 - t * 0.18, 1.1 - t * 0.18, 1.1 - t * 0.18, t < 1 ? C.hair2 : C.hair);
    }
  });
  const limb = (x, y, fill) => part(torso, [x, y, 0], fill);
  const legL = limb(-1, 3, (b) => box(b, -2, 0, 0, 3, -1, 1, (x, y) => (y < 1 ? C.skin2 : C.skin)));
  const legR = limb(1, 3, (b) => box(b, 0, 2, 0, 3, -1, 1, (x, y) => (y < 1 ? C.skin2 : C.skin)));
  const armL = limb(-3, 8, (b) => box(b, -4, -3, 4.5, 8, -0.5, 0.5, C.skin));
  const armR = limb(3, 8, (b) => box(b, 3, 4, 4.5, 8, -0.5, 0.5, C.skin));
  g.userData.parts = { legL, legR, armL, armR, torso };
  g.userData.anim = (t, talk) => {
    const w = Math.sin(t * 9) * 0.6;
    legL.rotation.x = w; legR.rotation.x = -w; armL.rotation.x = -w; armR.rotation.x = w;
    torso.position.y = Math.abs(Math.sin(t * 9)) * 0.06 + (talk ? Math.abs(Math.sin(t * 6)) * 0.15 : 0);
    if (talk) { armL.rotation.z = -2.4; armR.rotation.z = 2.4; } else armL.rotation.z = armR.rotation.z = 0;
  };
  return g;
}

/** R03 フクロウ博士「ホーホー」(高さ約 0.7m)。図鑑を抱えて、話すとき翼を広げる */
export function makeHoho() {
  const C = { f: 0x7a563c, f2: 0x4e3424, face: 0xede0c8, gold: 0xe2a83b, cap: 0x2c365e, book: 0x8c3839, page: 0xf4d35e, eye: 0x241a12 };
  const { g, part } = rig(0.05, 1);
  const body = part(null, [0, 0, 0], (b) => {
    ell(b, 0, 7, 0, 5.2, 6.6, 4.6, (x, y, z) => (z < -1 && y < 8 && Math.abs(x) < 3.5 ? C.face : y < 2 && z > 2 ? C.f2 : C.f));
    for (const sx of [-1, 1]) {
      ell(b, sx * 2.2, 10.2, -3.8, 2.1, 2.1, 0.8, C.face);                              // 顔盤
      box(b, sx * 2.2 - 1, sx * 2.2 + 1, 9.5, 11.5, -4.8, -4.2, C.eye);                  // 目
      for (let a = 0; a < 12; a++) dot(b, Math.round(sx * 2.2 + Math.cos(a / 12 * 6.28) * 1.8 - 0.5), Math.round(10.2 + Math.sin(a / 12 * 6.28) * 1.8), -5, C.gold);   // 丸めがね
      box(b, sx * 3.5 - 1, sx * 3.5 + 1, 12.5, 15, -1, 1, C.f2);                       // 羽耳
      box(b, sx * 1.5 - 1, sx * 1.5 + 1, 0, 1, -3, -1, C.gold);                        // 足
    }
    box(b, -0.5, 0.5, 8.3, 9.8, -5.2, -4.2, C.gold);                                     // くちばし
    for (let y = 2; y < 7; y += 2) for (let x = -2; x <= 2; x += 2) dot(b, x, y, -4.5, 0xc9b89a);   // 胸の模様
    box(b, -4, 4, 13.5, 14, -4, 4, C.cap); box(b, -2, 2, 12, 13.5, -2, 2, C.cap);       // 学者帽
    box(b, 3.5, 4, 10, 13.5, 3.5, 4, C.page);                                            // ふさ
    box(b, 2, 4, 2, 7, -5.5, -3.5, C.book); box(b, 2.2, 3.8, 2.2, 6.8, -5.7, -5.5, C.page);   // 図鑑
  });
  const wing = (sx) => part(body, [sx * 4.6, 9, 0], (b) => ell(b, sx * 5.2, 6, 0.5, 1.2, 4.2, 3.2, (x, y) => (y < 4 ? C.f2 : C.f)));
  const wL = wing(-1), wR = wing(1);
  g.userData.parts = { body, wL, wR };
  g.userData.anim = (t, talk) => {
    const a = talk ? 0.5 + Math.sin(t * 12) * 0.4 : 0;
    wL.rotation.z = -a; wR.rotation.z = a;
    body.rotation.z = Math.sin(t * 1.2) * 0.04;
  };
  return g;
}

/** R04 カゲコウモリ(翼を広げて約 1m)。parts.wL / wR が羽ばたく */
export function makeBat() {
  const C = { body: 0x3a2a52, bone: 0x1e1428, mem: 0x5a2a4a, belly: 0x6a4a78, eye: 0xff3a2a, fang: 0xf0ead6 };
  const { g, part } = rig(0.05, 2);
  const body = part(null, [0, 0, 0], (b) => {
    ell(b, 0, 5, 0, 3.6, 3.8, 3.2, (x, y, z) => (z < -1 && y < 5 ? C.belly : C.body));
    for (const sx of [-1, 1]) {
      for (let j = 0; j < 4; j++) box(b, sx * 2.2 - 1 + (sx > 0 ? -j * 0.2 : j * 0.2), sx * 2.2 + 1 - (sx > 0 ? 0 : 0), 8 + j, 9 + j, -0.5, 0.5, j > 1 ? C.mem : C.body);   // 三角の耳
      box(b, sx * 1.4 - 0.8, sx * 1.4 + 0.8, 5.5, 7, -3.4, -2.8, C.eye);                // 赤い目
    }
    box(b, -1.2, -0.5, 3.5, 4.3, -3.2, -2.8, C.fang); box(b, 0.5, 1.2, 3.5, 4.3, -3.2, -2.8, C.fang);   // 八重歯
    box(b, -1, 1, 1, 2, -1, 1, C.bone);
  });
  const wing = (sx) => part(body, [sx * 3, 5.5, 0], (b) => {
    for (let u = 0; u < 10; u += 0.5) {
      const top = 2.6 - u * 0.12, bot = -2.5 + Math.abs(Math.sin(u * Math.PI / 3.3)) * 2.2 + u * 0.1;
      for (let y = bot; y < top; y += 0.5) box(b, sx * (3 + u) - (sx < 0 ? 0.5 : 0), sx * (3 + u) + (sx > 0 ? 0.5 : 0), 5.5 + y, 6 + y, -0.2, 0.3, y > top - 0.6 || Math.floor(u) % 3 === 2 ? C.bone : C.mem);
    }
  });
  const wL = wing(-1), wR = wing(1);
  g.userData.parts = { body, wL, wR };
  g.userData.anim = (t) => { const a = Math.sin(t * 16) * 0.8; wL.rotation.z = -a; wR.rotation.z = a; body.position.y = -Math.sin(t * 16) * 0.04; };
  return g;
}

/** R05 いたずらマジムン「ヌスットン」(高さ約 1.4m)。大きな袋を背負って歩く */
export function makeNusutton() {
  const C = { body: 0x6e7d73, dark: 0x49574f, belly: 0x98a89c, eye: 0xf4d24a, pupil: 0x2a2422, sack: 0xc29b6a, rope: 0x8a4e32 };
  const { g, part } = rig(0.064, 1);
  const body = part(null, [0, 0, 0], (b) => {
    ell(b, 0, 10, 0, 7, 8.5, 6, (x, y, z) => (z < -2 && y < 10 && Math.abs(x) < 4.5 ? C.belly : z > 2 && rnd(x * 7 + y * 3) > 0.8 ? C.dark : C.body));
    ell(b, 0, 16, -0.5, 5.6, 4.6, 5, C.body);                                           // 頭
    for (const [sx, r, oy] of [[-1, 2.1, 0], [1, 1.8, 0.5]]) {                           // 左右ずれたぎょろ目
      ell(b, sx * 2.4, 17 + oy, -4.6, r, r, 1, C.eye);
      box(b, sx * 2.4 - 0.5, sx * 2.4 + 0.5, 16.6 + oy, 17.6 + oy, -5.8, -5.2, C.pupil);
    }
    for (let x = -3; x <= 3; x++) dot(b, x, 13 + (x > 1 ? 1 : 0) + (x === -3 ? 1 : 0), -5.6, C.pupil);   // ニヤリ口
    for (const sx of [-1, 1]) {
      box(b, sx * 3 - 0.5, sx * 3 + 0.5, 20, 22.5, 0, 1, C.pupil);                      // 小さなツノ
      box(b, sx * 6.5 - 1, sx * 6.5 + 1, 17, 19, 0, 1, C.body);                          // とがった耳
      box(b, sx * 3 - 1.5, sx * 3 + 1.5, 0, 3, -1.5, 1.5, C.dark);                       // 脚
    }
    for (let t = -6; t <= 6; t += 0.5) dot(b, Math.round(t * 0.9), Math.round(12 + t * 0.7), Math.round(-Math.sqrt(Math.max(0, 1 - (t / 7) ** 2)) * 6.2) - 1, C.rope);   // 胸の斜め縄
  });
  const sack = part(body, [0, 15, 5], (b) => {
    ell(b, 0, 11, 9, 5.2, 6, 4.2, (x, y, z) => (z > 11 && Math.abs(x - 1) < 2 && Math.abs(y - 10) < 2 ? C.rope : C.sack));
    box(b, -1.5, 1.5, 16.5, 18.5, 8, 10, C.rope); ell(b, 0, 19.5, 9, 2, 1.2, 2, C.sack);
  });
  const arm = (sx) => part(body, [sx * 6.5, 12, 0], (b) => box(b, sx * 6.5 - 1, sx * 6.5 + 1, 6, 12, -1, 1, (x, y) => (y < 8 ? C.dark : C.body)));
  const aL = arm(-1), aR = arm(1);
  g.userData.parts = { body, sack, aL, aR };
  g.userData.anim = (t, walk) => {
    const w = walk ? Math.sin(t * 7) : 0;
    body.rotation.z = w * 0.08; aL.rotation.x = w * 0.6; aR.rotation.x = -w * 0.6;
    sack.rotation.x = Math.sin(t * 7) * 0.05 * (walk ? 1 : 0.3);
    body.position.y = Math.abs(w) * 0.05;
  };
  return g;
}

/** R06 6 色の子竜(体長約 1.5m)。type = fire | water | forest | star | sand | cloud */
export const KODORA = {
  fire: { name: '火の子竜', body: 0xc8462e, mark: 0x262228, belly: 0xd89a78, glow: 0xff7824 },
  water: { name: '水の子竜', body: 0x3a9ae8, mark: 0xffffff, belly: 0xbfe2ff },
  forest: { name: '森の子竜', body: 0x4ac86a, mark: 0x2a5a3a, belly: 0xd4f0b0 },
  star: { name: '星の子竜', body: 0x4e4396, mark: 0x9ad8f2, belly: 0xdce6f2 },
  sand: { name: '砂の子竜', body: 0xffb43a, mark: 0x8a3a1a, belly: 0xffe2a8 },
  cloud: { name: '雲の子竜', body: 0xf2f2f2, mark: 0x5ad0e8, belly: 0xffffff },
};
export function makeKodoragon(type) {
  const K = KODORA[type];
  const { g, part } = rig(0.06, 1);
  const body = part(null, [0, 0, 0], (b) => {
    ell(b, 0, 5.5, 1, 3.6, 3.6, 4.6, (x, y, z) => (z < -1 && y < 6 ? K.belly : K.body));
    for (const [x, z] of [[-2.5, -2], [1.5, -2], [-2.5, 3], [1.5, 3]]) box(b, x, x + 1.5, 0, 3, z, z + 1.5, K.body);
    // 頭(大きめ)
    ell(b, 0, 10.5, -3, 4, 3.6, 3.6, K.body);
    ell(b, 0, 9.4, -6.2, 2.2, 1.6, 1.6, K.belly);                                         // 鼻先
    for (const sx of [-1, 1]) {
      box(b, sx * 1.8 - 0.8, sx * 1.8 + 0.8, 10.5, 12.5, -6.5, -6, 0x1a1830);           // 大きな瞳
      dot(b, sx * 1.8 - 0.5, 12, -6.8, 0xffffff);
    }
    // 角(属性ごと)
    for (const sx of [-1, 1]) {
      const x0 = sx * 2.2;
      if (type === 'fire') for (let t = 0; t < 4; t++) box(b, x0 - 0.6 + sx * t * 0.3, x0 + 0.6 + sx * t * 0.3, 13 + t, 14 + t, -2 + t * 0.5, -1 + t * 0.5, K.mark);
      else if (type === 'water') for (let t = 0; t < 5; t++) box(b, x0 - 0.4, x0 + 0.4, 13 + t * 0.4, 14 + t * 0.4, -2 + t, -1 + t, K.mark);
      else if (type === 'forest') { for (let t = 0; t < 4; t++) dot(b, x0, 13 + t, -2, 0x6a4a2a); dot(b, x0 + sx, 15, -2, 0x6a4a2a); dot(b, x0 + sx, 16, -2, K.mark); }
      else if (type === 'star') for (let t = 0; t < 4; t++) box(b, x0 - 0.7 + t * 0.15, x0 + 0.7 - t * 0.15, 13 + t, 14 + t, -2, -1, K.mark);
      else if (type === 'sand') for (let t = 0; t < 7; t++) { const a = t / 7 * Math.PI * 1.6; dot(b, Math.round(x0 + sx * (1 + Math.cos(a) * 1.4)), Math.round(13 + Math.sin(a) * 1.4), -1, K.mark); }
      else ell(b, x0, 13.6, -1.5, 1.4, 1.1, 1.2, K.mark);
    }
    // 背中の模様
    for (let z = -2; z <= 4; z += 2) dot(b, -0.5, 9, z, type === 'fire' ? K.mark : K.mark);
    if (type === 'star') for (const [x, y, z] of [[2, 7, 2], [3, 5, 0], [-3, 6, 3], [-2, 8, -1]]) dot(b, x, y, z, K.mark);
    // くるんとしたしっぽ
    for (let t = 0; t < 10; t++) { const a = t / 10 * Math.PI; ell(b, 0, 4 + Math.sin(a) * 3.5 + t * 0.2, 5 + t * 0.7, 1.4 - t * 0.08, 1.4 - t * 0.08, 1, K.body); }
    const tip = [0, 6.5, 12];
    if (type === 'fire') { ell(b, ...tip, 1.6, 1.6, 1.6, K.mark); dot(b, 0, 7, 12, K.glow); dot(b, 1, 6, 13, K.glow); }
    else if (type === 'water') for (let t = 0; t < 3; t++) box(b, -2.5 + t * 0.5, 2.5 - t * 0.5, 6 + t, 7 + t, 12 + t, 13 + t, K.mark);
    else if (type === 'forest') ell(b, ...tip, 1.6, 0.6, 2.4, 0x7cc957);
    else if (type === 'star') { box(b, -0.5, 0.5, 6, 9.5, 11.5, 12.5, K.mark); box(b, -1.5, 1.5, 7, 8, 11.5, 12.5, K.mark); }
    else if (type === 'sand') ell(b, ...tip, 1.8, 1.8, 1.8, K.mark);
    else ell(b, ...tip, 2, 1.6, 2, 0xffffff);
  });
  const wing = (sx) => part(body, [sx * 3, 8, 0], (b) => {
    for (let u = 0; u < 4; u++) box(b, sx * (3 + u) - (sx < 0 ? 1 : 0), sx * (3 + u) + (sx > 0 ? 1 : 0), 8, 8.5, -1 + u * 0.3, 2.5 - u * 0.5, u === 0 ? K.body : K.mark === 0xffffff ? 0xdff0ff : K.mark);
  });
  const wL = wing(-1), wR = wing(1);
  g.userData.parts = { body, wL, wR };
  g.userData.anim = (t, fly) => { const a = fly ? Math.sin(t * 12) * 0.7 : Math.sin(t * 2) * 0.1 + 0.2; wL.rotation.z = -a; wR.rotation.z = a; };
  return g;
}

/** R07 ヤミドラの正体(光に戻った姿)。形はヤミドラと同じで色だけ夜明けに */
export function makeYamidoraLight(s = 0.34) {
  return makeDragon({ body: 0x2c3e7a, body2: 0x1e2b5c, belly: 0xf7dc94, wing: 0xe8a86c, bone: 0xffd24c, horn: 0xfff4d2, eye: 0xffe45e }, s);
}

/** R08 ヤンバルクイナの「クイナ隊長」(高さ約 0.5m)。かぶとと伝令の巻物。走るとき脚を速く動かす */
export function makeKuina() {
  const C = { olive: 0x6e6a3e, black: 0x2b2828, white: 0xf5f2e8, red: 0xd93b2b, helm: 0x3a4658, gold: 0xe6b33e, strap: 0x8c583a };
  const { g, part } = rig(0.03, 1);
  const body = part(null, [0, 0, 0], (b) => {
    ell(b, 0, 9, 1, 4.6, 4.4, 5.6, (x, y, z) => (z < 0 || (z < 2 && y < 8) ? (y % 2 ? C.white : C.black) : C.olive));   // 腹は黒と白のしま
    ell(b, 0, 9, 6.5, 2.4, 1.6, 2.2, C.olive);                                          // 短い尾
    ell(b, 0, 15, -2, 3.4, 3.2, 3.4, (x, y, z) => (y === 14 && z > -3 ? C.white : C.black));   // 頭(目の後ろの白い線)
    for (const sx of [-1, 1]) dot(b, sx * 2.6 - (sx < 0 ? 1 : 0), 15, -4, C.red);       // 赤い目
    box(b, -1, 1, 13.5, 15, -8, -4.5, C.red);                                           // 赤いくちばし
    ell(b, 0, 17.4, -1.6, 3.8, 1.4, 3.8, C.helm);                                       // かぶと
    for (const sx of [-1, 1]) for (let t = 0; t < 3; t++) dot(b, sx * (1 + t) - (sx < 0 ? 1 : 0), 19 + t, -4 + (t > 1 ? 0 : 0), C.gold);   // 前立て
    for (let t = -3; t <= 3; t++) box(b, t, t + 1, 10 + t * 0.4, 11.5 + t * 0.4, 5, 7, t === 0 ? C.gold : C.white);   // 背中の巻物
    for (let t = -4; t <= 4; t++) dot(b, t, 10 - Math.abs(t) * 0.5 + 2, -4.6, C.strap);   // 肩ひも
  });
  const leg = (sx) => part(null, [sx * 1.6, 6, 0], (b) => { box(b, sx * 1.6 - 0.5, sx * 1.6 + 0.5, 0, 6, -0.5, 0.5, C.red); box(b, sx * 1.6 - 1, sx * 1.6 + 1, 0, 0.5, -2, 1, C.red); });
  const lL = leg(-1), lR = leg(1);
  g.userData.parts = { body, lL, lR };
  g.userData.anim = (t, run) => {
    const w = run ? Math.sin(t * 22) * 0.9 : 0;
    lL.rotation.x = w; lR.rotation.x = -w;
    body.rotation.x = run ? -0.25 : Math.sin(t * 3) * 0.05;   // 走るときは前のめり
  };
  return g;
}

/** R09 カンムリワシの「ワシノスケ」(翼を広げて約 1.6m)。冠羽の先が水色に光る */
export function makeWashi() {
  const C = { body: 0x6b4a33, dark: 0x3e2a1e, spot: 0xf5f2e8, crest: 0x262324, skin: 0xf2c438, beak: 0x4b525c, glow: 0x7ce6f2 };
  const { g, part } = rig(0.05, 1);
  const body = part(null, [0, 0, 0], (b) => {
    ell(b, 0, 8, 0.5, 3.4, 5, 3.2, (x, y, z) => (rnd(x * 5 + y * 3 + z) > 0.82 ? C.spot : C.body));
    box(b, -2, 2, 2, 4, 3, 8, (x, y, z) => (z === 5 ? C.spot : C.dark));                 // 尾(白い帯)
    ell(b, 0, 14, -1, 2.6, 2.6, 2.8, C.body);
    for (const sx of [-1, 1]) { box(b, sx * 1.6 - 0.8, sx * 1.6 + 0.8, 13.5, 15, -3.8, -2.6, C.skin); dot(b, sx * 1.6 - 0.5, 14, -4, 0x1a1a1a); }   // 黄色い顔と目
    box(b, -0.6, 0.6, 12.6, 14, -5.4, -3.6, C.beak); dot(b, -0.5, 12.2, -5.4, C.beak);   // かぎ形のくちばし
    for (let i = 0; i < 7; i++) { const x = i - 3; const h = 2 + (i % 3); box(b, x, x + 1, 16, 16 + h, 0, 2, C.crest); dot(b, x, 16 + h, 1, C.glow); }   // 冠羽
    for (const sx of [-1, 1]) box(b, sx * 1.4 - 0.6, sx * 1.4 + 0.6, 0, 3.5, -1, 0.5, C.skin);   // 脚
  });
  const wing = (sx) => part(body, [sx * 3, 10, 0], (b) => {
    for (let u = 0; u < 12; u++) {
      const z0 = -2 + u * 0.1, len = 7 - u * 0.25;
      for (let k = 0; k < len; k++) dot(b, sx * (3 + u) - (sx < 0 ? 1 : 0), 10, Math.round(z0 + k), k > len - 2 ? C.dark : rnd(u * 9 + k) > 0.85 || (u > 6 && k === 3) ? C.spot : C.body);
    }
  });
  const wL = wing(-1), wR = wing(1);
  g.userData.parts = { body, wL, wR };
  g.userData.anim = (t, fly) => {
    const a = fly ? Math.sin(t * 6) * 0.6 : -1.25;   // とまっているときは翼をたたむ
    wL.rotation.z = -a; wR.rotation.z = a;
  };
  return g;
}

/** R10 イリオモテヤマネコの「ヤマネ」(体長約 0.6m)。額の縦じま、耳の後ろの白い斑、首に忍びの布 */
export function makeYamane() {
  const C = { fur: 0x73665a, dark: 0x2e2825, light: 0xc8beb0, white: 0xf5f2e8, eye: 0xe8b838, scarf: 0x2e4259, edge: 0xa8463a };
  const { g, part } = rig(0.03, 1);
  const body = part(null, [0, 0, 0], (b) => {
    ell(b, 0, 7, 1, 3.2, 3.2, 7, (x, y, z) => (y < 5 ? C.light : rnd(x * 7 + y * 13 + z * 3) > 0.72 ? C.dark : C.fur));
    ell(b, 0, 11, -7, 3.4, 3.1, 3, (x, y, z) => (z < -9 && y < 10.5 ? C.light : y > 12 && (x === -1 || x === 1) ? C.dark : C.fur));   // 頭(額の縦じま)
    for (const sx of [-1, 1]) {
      box(b, sx * 1.4 - 0.6, sx * 1.4 + 0.6, 11, 12, -10.2, -9.6, C.eye);
      box(b, sx * 2.2 - 1, sx * 2.2 + 1, 13.5, 16, -7.5, -6.5, C.fur);                  // 耳
      box(b, sx * 2.2 - 0.8, sx * 2.2 + 0.8, 14, 15.5, -6.5, -6, C.white);              // 耳の後ろの白い斑
    }
    dot(b, -0.5, 10, -10.5, 0x3a2a2a);                                                    // 鼻
    for (let a = 0; a < 16; a++) { const an = a / 16 * Math.PI * 2; dot(b, Math.round(Math.cos(an) * 3.2), Math.round(8.5 + Math.sin(an) * 2.6), -4.5, a % 4 ? C.scarf : C.edge); }   // 首の布
  });
  const leg = (x, z) => part(body, [x, 4, z], (b) => box(b, x - 0.8, x + 0.8, 0, 4, z - 0.8, z + 0.8, (i, j) => (j < 1 ? C.light : C.fur)));
  const legs = [leg(-1.8, -4), leg(1.8, -4), leg(-1.8, 5), leg(1.8, 5)];
  const tail = part(body, [0, 8, 7.5], (b) => { for (let t = 0; t < 8; t++) ell(b, 0, 8 + t * 0.35, 7.5 + t, 1.2, 1.2, 0.8, t % 2 ? C.dark : C.fur); });
  g.userData.parts = { body, legs, tail };
  g.userData.anim = (t, walk) => {
    const w = walk ? Math.sin(t * 10) * 0.6 : 0;
    legs.at(0).rotation.x = w; legs.at(3).rotation.x = w; legs.at(1).rotation.x = -w; legs.at(2).rotation.x = -w;
    tail.rotation.y = Math.sin(t * 2) * 0.3;
  };
  return g;
}
