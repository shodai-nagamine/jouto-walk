// 夜の窓あかり(ビルのファサード用)
//
// 以前は「4層×8窓」の灯りの絵を1枚貼っていたので、どのビルも同じ並びで点いていた。
// いまは絵を「窓の形のマスク」にして、点くかどうか・色・明るさを画素シェーダで
// 建物の重心 × 階 × 窓の位置 から決める(追加のライト・テクスチャ・頂点属性は無し):
//   ・同じ建物・同じ窓は、いつ戻ってきても同じ(乱数は座標のハッシュ)
//   ・点灯の割合 uLit は夜の時刻で変わる。宵は多く、深夜1〜4時はまばら。
//     ハッシュのしきい値で決めるので、割合が動くと窓が1つずつ点いたり消えたりする
//   ・色は電球色・昼白色・蛍光灯の白・テレビの青白 を混ぜる
//   ・1階(店舗)はやや明るく、点いている割合も高い
import * as THREE from './lib/three.module.js';

/** 窓の形だけ(白)。ファサード 4層×8窓の割り付けと合わせる */
export function windowMaskTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  const CW = 32, CH = 64;
  g.fillStyle = '#fff';
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 8; k++) g.fillRect(k * CW + 7, row * CH + 15, CW - 14, CH - 34);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** 点灯する窓の割合(那覇の時刻 h = 0..24)。夜でなければ使われない */
const LIT_KEYS = [[0, 0.34], [1, 0.18], [2, 0.11], [3, 0.08], [4, 0.1], [5, 0.2], [6, 0.3],
  [17, 0.4], [18, 0.58], [19, 0.7], [21, 0.66], [23, 0.46], [24, 0.34]];
export function litFraction(h) {
  let i = 0;
  while (i < LIT_KEYS.length - 2 && h > LIT_KEYS[i + 1][0]) i++;
  const [h0, a] = LIT_KEYS[i], [h1, b] = LIT_KEYS[i + 1];
  return a + (b - a) * THREE.MathUtils.clamp((h - h0) / (h1 - h0), 0, 1);
}
/** いまの那覇(JST)の時刻(時) */
export function jstHours(d = new Date()) {
  return ((d.getUTCHours() + 9) % 24) + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
}

export const WIN_U = { uLit: { value: 0.5 } };

const GLSL = `
float winH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
`;
const FRAG = `
#ifdef USE_EMISSIVEMAP
  {
    float wMask = texture2D(emissiveMap, vEmissiveMapUv).r;
    // 窓の位置: 絵は 4層×8窓。v=0 が建物の地面(main.js の側面UV)
    vec2 wc = floor(vEmissiveMapUv * vec2(8.0, 4.0));
    vec2 wid = fract(vCtrF * 0.0173) * 91.0;                       // 建物ごとの種
    float wf = winH(vec3(wid, wc.x * 7.0 + wc.y * 131.0));      // この窓が点くか(0..1)
    float wb = winH(vec3(wid + 3.7, 5.0));                      // この建物の「夜型」度
    float wcol = winH(vec3(wid + 1.3, wc.x * 3.0 + wc.y * 17.0 + 9.0));
    float wlv = winH(vec3(wid + 8.1, wc.x * 5.0 + wc.y * 29.0 + 2.0));
    float shop = 1.0 - step(0.5, wc.y);                            // 1階(店舗)
    float p = uLit * mix(0.45, 1.5, wb);
    p = shop > 0.5 ? min(1.0, p * 1.35 + 0.12) : p;
    float on = step(wf, p) * wMask;
    vec3 wcl = wcol < 0.5 ? vec3(1.0, 0.78, 0.46)                  // 電球色
             : wcol < 0.75 ? vec3(1.0, 0.9, 0.7)                   // 昼白色
             : wcol < 0.93 ? vec3(0.82, 0.92, 1.0)                 // 蛍光灯の白
             : vec3(0.55, 0.72, 1.0);                              // テレビの青白
    float wbr = (0.55 + 0.6 * wlv) * (shop > 0.5 ? 1.3 : 1.0);
    totalEmissiveRadiance *= wcl * wbr * on;
  }
#endif
`;

/** 建物(ファサード)マテリアルに窓あかりのシェーダを足す。patchBuildingMaterial の後に呼ぶ(vCtr を使う) */
export function patchWindowGlow(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uLit = WIN_U.uLit;
    // 重心は flat で渡す(補間すると誤差がハッシュで増幅され、窓の中がザラザラになる)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nflat varying vec2 vCtrF;')
      .replace('void main() {', 'void main() {\n  vCtrF = ctr;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLit;\nflat varying vec2 vCtrF;\n' + GLSL)
      .replace('#include <emissivemap_fragment>', FRAG);
  };
  mat.customProgramCacheKey = () => 'dio-bldg-win';   // 他の建物マテリアルとプログラムを取り違えない
}
