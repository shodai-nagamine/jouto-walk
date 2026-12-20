// 雨で濡れた路面(ぬれ具合 uWet を全マテリアルで共有)
//
// 仕組み: 地形マテリアルの onBeforeCompile(nearground.js の patchNearGround)が
// このファイルの GLSL を差し込む。反射用のレンダーターゲットや追加ライトは使わず、
//   ・濡れると地面の色が暗くなる(アスファルト・平板だけ。緑の草地は少しだけ)
//   ・水たまり: ワールド座標の値ノイズで、ところどころ「水面」にする(暗く、空の色を映す)
//   ・空の色(霧の色)をフレネルで足して、斜めから見るほど艶っぽく見せる
// だけの疑似表現。フレームあたりの追加コストは、地形の画素シェーダの数十命令。
import * as THREE from './lib/three.module.js';

/** 全マテリアル共有の uniform。uWet 0..1(濡れ具合)、uPud 0|1(水たまりを描くか。最低画質で 0) */
export const WET_U = {
  uWet: { value: 0 },
  uPud: { value: 1 },
};

// ?wx=rain / ?wx=storm で開いたときは、最初から濡れた路面で見せる(共有・確認用)
if (/[?&]wx=(rain|storm)\b/.test(location.search)) WET_U.uWet.value = 1;

const WET_IN_SEC = 20;    // 降りだしてから濡れきるまで
const WET_OUT_SEC = 50;   // 止んでから乾くまで(濡れるより乾くほうがゆっくり)

/** 毎フレーム: 雨の強さ rain(0..1)から目標のぬれ具合を決め、ゆっくり近づける */
export function stepWet(dt, rain) {
  const target = rain > 0 ? Math.min(1, 0.55 + rain * 0.45) : 0;
  const w = WET_U.uWet;
  if (w.value < target) w.value = Math.min(target, w.value + dt / WET_IN_SEC);
  else if (w.value > target) w.value = Math.max(target, w.value - dt / WET_OUT_SEC);
}

/** 水たまりを描くかどうか(quality.js から) */
export function setPuddles(on) { WET_U.uPud.value = on ? 1 : 0; }

export const WET_PARS = `
uniform float uWet;
uniform float uPud;
float wetHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wetNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wetHash(i), wetHash(i + vec2(1.0, 0.0)), f.x),
             mix(wetHash(i + vec2(0.0, 1.0)), wetHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

/** 色(diffuseColor)が決まった後に入れる: 暗くする + 水たまりの量 wetPud を求める */
export const WET_ALBEDO = `
float wetPud = 0.0;
float wetRoad = 0.0;
if (uWet > 0.001) {
  float wmx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
  float wmn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  // 彩度が低い所 = アスファルト・コンクリート・平板とみなす(草地・土は除く)
  wetRoad = 1.0 - smoothstep(0.07, 0.2, (wmx - wmn) / max(wmx, 0.04));
  diffuseColor.rgb *= 1.0 - uWet * (0.28 + 0.27 * wetRoad);
  if (uPud > 0.5 && wetRoad > 0.01) {
    float wn = wetNoise(vNearW * 0.21) * 0.65 + wetNoise(vNearW * 0.67 + 17.0) * 0.35;
    // 濡れが進むほど水たまりが広がる(乾くときは縮む)
    wetPud = smoothstep(0.68 - uWet * 0.14, 0.76 - uWet * 0.14, wn) * smoothstep(0.35, 0.9, uWet) * wetRoad;
    diffuseColor.rgb *= 1.0 - wetPud * 0.35;
  }
}
`;

/** 出力の直前に入れる: 空の色(霧色)をフレネルで足す。濡れた面ほど、水たまりは特に強く映す */
export const WET_SHEEN = `
if (uWet > 0.001) {
  float wf = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
  float wk = uWet * wetRoad * (0.02 + 0.07 * wf) + wetPud * (0.1 + 0.3 * wf);
  outgoingLight = mix(outgoingLight, fogColor * 0.55, min(wk, 0.35));
}
`;
