// 空ドーム(太陽の円盤・ハロ・夕焼けの暖色つき)
// テクスチャなし。数回の算術だけで描く。
// ドームは毎フレームプレイヤーへ動くので、方向はワールドではなく
// ドーム内のローカル座標から取る(main.js の tick で sky.position を動かす)。
import * as THREE from './lib/three.module.js';

/**
 * @param {{top:THREE.Color, bot:THREE.Color, sunDir:THREE.Vector3, sunColor:THREE.Color}} o
 *   top/bot/sunDir/sunColor は realnaha.js が書き換えるのと同じ実体を渡す(uniformが参照するだけ)
 * @returns {{mesh:THREE.Mesh, fx:{sunVis:{value:number}, warm:{value:number}, cloud:{value:number}}}}
 */
export function createSky({ top, bot, sunDir, sunColor }) {
  // fx: realnaha が毎フレーム書く(sunCol は太陽ライトの color 実体に差し替える)。sunVis=太陽の見え(地平線下で0) warm=夕焼けの強さ cloud=雲量
  const fx = { sunCol: { value: sunColor }, sunVis: { value: 1 }, warm: { value: 0 }, cloud: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: top }, bot: { value: bot },
      sunDir: { value: sunDir }, sunCol: fx.sunCol,
      sunVis: fx.sunVis, warm: fx.warm, cloud: fx.cloud,
    },
    vertexShader: `varying vec3 dir;
      void main(){ dir = position;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 bot; uniform vec3 sunDir; uniform vec3 sunCol;
      uniform float sunVis; uniform float warm; uniform float cloud; varying vec3 dir;
      void main(){
        vec3 d = normalize(dir);
        float h = d.y;
        // 地平線の色は霧(bot)と同じ。下半球も bot のまま
        vec3 c = mix(bot, top, clamp(h*1.5+0.08, 0.0, 1.0));
        float sd = max(dot(d, normalize(sunDir)), 0.0);
        float vis = sunVis * (1.0 - cloud*0.85);
        float up = smoothstep(-0.06, 0.08, h);                 // 地平線の下には出さない
        // 低い太陽のまわりの地平線をオレンジに(太陽側だけ)
        float band = exp(-abs(h)*7.0) * pow(sd, 3.0);
        c = mix(c, vec3(1.0, 0.52, 0.22), clamp(band*warm*(1.0-cloud*0.6), 0.0, 0.85));
        // 広いハロ + 小さな円盤
        float halo = pow(sd, 18.0)*0.30 + pow(sd, 5.0)*0.10;
        float disk = smoothstep(0.99965, 0.99985, sd);
        c += sunCol * halo * vis * up;
        c = mix(c, mix(sunCol, vec3(1.0), 0.6)*1.4, disk * vis * up);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2000, 24, 16), mat);
  return { mesh, fx };
}
