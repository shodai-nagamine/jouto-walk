// ボクセルの街の海(美ら海・波上宮など sea: true の場所)。
// 水面はシェーダーで描く。作りは MengTo/Skills の「3d-ultra-realistic-water」を軽くしたもの:
//   - ゲルストナー波を足し合わせ、法線はピクセルごとに解析的に求める(遠くの細かい波は画素の大きさで消す)
//   - 空の映り込み(フレネル, 水の F0=0.02)、太陽のきらめき、波頭の下から透ける光
//   - 岸からの距離で色を変える(浅瀬はエメラルド、沖は濃い青)。浅瀬は透けて白砂の海底が見える
//   - 波打ち際の白波、霧は空と同じ色へ
// スマホ向けに波は 6 本、格子は 4m 前後(最大 220×220)に抑えている。
import * as THREE from './lib/three.module.js';

// 波: 波長 L(m)・振幅 A(m)・風向きからの角度(度)・とがり Q(合計 < 1)
const WAVES = [
  [21, 0.22, 0, 0.16], [13.2, 0.13, 23, 0.14], [8.3, 0.08, -17, 0.12],
  [5.2, 0.045, 38, 0.1], [3.3, 0.025, -31, 0.08], [2.1, 0.014, 12, 0.06],
];
const WIND = 2.3;   // 風向き(ラジアン)。北西の季節風で北の外洋から寄せる波

const WAVE_GLSL = /* glsl */`
  uniform vec4 uW[6];      // (kx, kz, A, Q)
  uniform float uPh[6];    // 位相(CPU で 2π に丸める)
  uniform sampler2D uShore; uniform vec4 uGrid;
  // (岸からの距離 0..1, 海なら 1)。格子の外は沖
  vec2 shoreAt(vec2 p) {
    vec2 uv = (p - uGrid.xy) / uGrid.zw;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec2(1.0);
    return texture2D(uShore, uv).rg;
  }
  // 波を足し合わせる。fp = その点の画素(頂点)の大きさ。小さい波はそれより細かいと消す
  vec3 waveDisp(vec2 p, float fp, float amp, out vec3 dX, out vec3 dZ) {
    vec3 d = vec3(0.0); dX = vec3(1.0, 0.0, 0.0); dZ = vec3(0.0, 0.0, 1.0);
    for (int n = 0; n < 6; n++) {
      vec4 w = uW[n];
      float k = length(w.xy), L = 6.2831853 / k;
      float fade = (1.0 - smoothstep(0.18 * L, 0.5 * L, fp)) * amp;
      float a = w.z * fade, q = w.w * fade;
      vec2 dir = w.xy / k;
      float th = dot(w.xy, p) - uPh[n], s = sin(th), c = cos(th);
      d += vec3(dir.x * q / k * c, a * s, dir.y * q / k * c);
      // 偏微分(x と z 方向)
      dX += vec3(-dir.x * dir.x * q * s, a * w.x * c, -dir.x * dir.y * q * s);
      dZ += vec3(-dir.x * dir.y * q * s, a * w.y * c, -dir.y * dir.y * q * s);
    }
    return d;
  }
`;

const SKY_GLSL = /* glsl */`
  uniform vec3 uSunDir, uSkyTop, uSkyHor, uSunCol;
  vec3 skyColor(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(uSkyHor, uSkyTop, pow(h, 0.45));
    float s = max(dot(d, uSunDir), 0.0);
    c += uSunCol * (pow(s, 8.0) * 0.05 + pow(s, 200.0) * 0.6);
    return c;
  }
`;

/** 空(大きな球の内側)。海と同じ skyColor で塗るので、水平線で海と空がつながる */
export function createSky({ scene, sunDir, skyTop, skyHor, sunCol }) {
  const uniforms = { uSunDir: { value: sunDir }, uSkyTop: { value: skyTop }, uSkyHor: { value: skyHor }, uSunCol: { value: sunCol } };
  const mat = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: SKY_GLSL + /* glsl */`
      varying vec3 vDir;
      void main() {
        gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  scene.add(mesh);
  return { mesh, uniforms, update(camera) { mesh.position.copy(camera.position); } };
}

/**
 * 海の水面を作る。grid = place.seaGrid()(岸からの距離 shore[m])
 * @returns {{ mesh, update(t:number, camera) }}
 */
export function createSea({ scene, grid, sky }) {
  const { x0, z0, nx, nz, VC, cls, shore, mask } = grid;
  // 岸からの距離を 0..1 にしたテクスチャ(R)と、海かどうか(G)
  const data = new Uint8Array(nx * nz * 4);
  let a = Infinity, b = -Infinity, e = Infinity, f = -Infinity;
  for (let c = 0; c < nx * nz; c++) {
    const sea = cls[c] === 4, out = !mask[c];   // 箱庭の外も海にする(沖)
    data[c * 4] = out ? 255 : Math.min(255, Math.round(Math.sqrt(Math.min(shore[c], 400) / 400) * 255));
    data[c * 4 + 1] = sea || out ? 255 : 0;
    if (sea) {
      const i = c % nx, k = (c - i) / nx;
      a = Math.min(a, i); b = Math.max(b, i); e = Math.min(e, k); f = Math.max(f, k);
    }
  }
  const tex = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  if (a > b) return null;

  // 水面の格子: 海のある範囲だけ。1 マス 4m 前後、最大 220×220
  const W = (b - a + 1) * VC, D = (f - e + 1) * VC;
  const sx = Math.min(220, Math.ceil(W / 4)), sz = Math.min(220, Math.ceil(D / 4));
  const geo = new THREE.PlaneGeometry(W, D, sx, sz);
  geo.rotateX(-Math.PI / 2);
  geo.translate(x0 + a * VC + W / 2, 0, z0 + e * VC + D / 2);

  const wv = [], ph = [];
  for (const [L, A, deg, Q] of WAVES) {
    const k = 2 * Math.PI / L, h = WIND + deg * Math.PI / 180;
    wv.push(new THREE.Vector4(Math.cos(h) * k, Math.sin(h) * k, A, Q));
    ph.push(0);
  }
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uW: { value: wv }, uPh: { value: ph },
    uShore: { value: tex }, uGrid: { value: new THREE.Vector4(x0, z0, nx * VC, nz * VC) },
    uSeg: { value: Math.max(W / sx, D / sz) },
  }]);
  uniforms.uW.value = wv; uniforms.uPh.value = ph; uniforms.uShore.value = tex;
  Object.assign(uniforms, sky.uniforms);   // 空と同じ値を共有する

  const makeMat = (outer) => new THREE.ShaderMaterial({
    uniforms, transparent: true, defines: outer ? { OUTER: 1 } : {}, fog: true, depthWrite: false,
    extensions: { derivatives: true },
    vertexShader: WAVE_GLSL + /* glsl */`
      #include <fog_pars_vertex>
      uniform float uSeg;
      varying vec3 vPos; varying float vH; varying vec2 vS;
      void main() {
        vec2 p = position.xz;
        vec2 s = shoreAt(p);
        float amp = 0.25 + 0.75 * smoothstep(0.05, 0.45, s.r);   // 浅瀬(礁の内側)は波が小さい
        vec3 dX, dZ;
        vec3 d = waveDisp(p, uSeg * 1.2, amp, dX, dZ);
        vec3 wp = vec3(p.x, 0.0, p.y) + d;
        vH = d.y; vS = s; vPos = wp;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: WAVE_GLSL + SKY_GLSL + /* glsl */`
      #include <fog_pars_fragment>
      uniform float uTime;
      varying vec3 vPos; varying float vH; varying vec2 vS;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      // 泡の模様(セル状)
      float cells(vec2 p) {
        vec2 i = floor(p), f = fract(p); float m = 1.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(x, y), o = vec2(hash(i + g), hash(i + g + 17.0));
          o = 0.5 + 0.5 * sin(uTime * 0.6 + 6.2831 * o);
          m = min(m, length(g + o - f));
        }
        return m;
      }
      void main() {
        vec2 uv = (vPos.xz - uGrid.xy) / uGrid.zw;
        #ifdef OUTER
          if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) discard;   // 中は内側の水面が描く
        #endif
        vec2 s = shoreAt(vPos.xz);
        if (s.g < 0.5) discard;
        float sh = s.r;                                   // 0=岸 … 1=沖 400m
        float fp = 2.0 * (abs(dFdx(vPos.x)) + abs(dFdy(vPos.x)) + abs(dFdx(vPos.z)) + abs(dFdy(vPos.z)));
        float amp = 0.25 + 0.75 * smoothstep(0.05, 0.45, sh);
        vec3 dX, dZ;
        waveDisp(vPos.xz, fp, amp, dX, dZ);
        vec3 N = normalize(cross(dZ, dX));
        float dist = length(cameraPosition - vPos);
        N = normalize(mix(N, vec3(0.0, 1.0, 0.0), smoothstep(150.0, 1500.0, dist) * 0.8));   // 遠くは縞にならないよう穏やかに
        float jac = dX.x * dZ.z - dX.z * dZ.x;            // 1 より小さいほど波頭がとがる
        vec3 V = normalize(cameraPosition - vPos);
        float NV = max(dot(N, V), 0.0);
        float fres = 0.02 + 0.98 * pow(1.0 - NV, 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.002;   // 下向きの反射は空の上半分を見る
        vec3 refl = skyColor(normalize(R));
        // 水の色(リニア): 浅瀬のエメラルド → 礁の外の青 → 沖の濃紺
        vec3 shallow = vec3(0.02, 0.5, 0.42), mid = vec3(0.02, 0.28, 0.42), deep = vec3(0.012, 0.12, 0.27);
        vec3 body = mix(shallow, mid, smoothstep(0.08, 0.45, sh));
        body = mix(body, deep, smoothstep(0.45, 0.95, sh));
        // 太陽の光が波頭を透ける
        float toward = max(dot(-V, uSunDir), 0.0);
        body += vec3(0.035, 0.30, 0.27) * clamp(vH * 3.0, 0.0, 1.0) * (0.3 + toward * toward) * 0.6;
        body *= 0.55 + 0.45 * max(dot(N, uSunDir), 0.0);
        vec3 col = mix(body, refl * mix(0.5, 0.75, smoothstep(0.05, 0.4, sh)), fres);
        // 太陽のきらめき
        float rl = max(dot(normalize(R), uSunDir), 0.0);
        col += uSunCol * (pow(rl, 90.0) * 1.2 + pow(rl, 900.0) * 12.0 + pow(rl, 12.0) * 0.04);
        // 白波: 波打ち際の帯と、とがった波頭
        float c1 = cells(vPos.xz / 2.4 + vec2(uTime * 0.05, 0.0)), c2 = cells(vPos.xz / 0.9 - uTime * 0.04);
        float pat = 1.0 - c1 * 0.6 - c2 * 0.4;
        float edge = 1.0 - smoothstep(0.0, 0.07, sh);
        float surf = 0.5 + 0.5 * sin(sh * 90.0 - uTime * 1.4);
        float m = edge * (0.55 + 0.45 * surf) + smoothstep(0.75, 0.45, jac) * 0.8;
        float foam = smoothstep(1.0 - m, 1.2 - m, pat * 0.88 + m * 0.22);
        col = mix(col, vec3(0.92, 0.95, 0.96), foam * 0.85);
        // 浅瀬は透けて海底が見える
        float alpha = mix(0.5, 1.0, smoothstep(0.0, 0.35, sh));
        alpha = max(alpha, fres);
        alpha = max(alpha, foam);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, makeMat(false));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  // 箱庭の外の沖: 粗い大きな板(水平線まで)
  const og = new THREE.PlaneGeometry(9000, 9000, 48, 48);
  og.rotateX(-Math.PI / 2);
  og.translate(x0 + nx * VC / 2, 0, z0 + nz * VC / 2);
  const outer = new THREE.Mesh(og, makeMat(true));
  outer.frustumCulled = false; outer.renderOrder = 1;
  scene.add(mesh, outer);
  const om = wv.map((w) => Math.sqrt(9.81 * Math.hypot(w.x, w.y)));   // 深い水の分散 ω = √(g k)
  return {
    mesh, outer,
    update(t) {
      uniforms.uTime.value = t % 1000;
      for (let n = 0; n < om.length; n++) ph[n] = (om[n] * t) % (2 * Math.PI);
    },
  };
}
