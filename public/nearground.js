// 足元の高精細な路面。
//
// 地面テクスチャはタイル 1km を 1024〜2048px で焼いているので 1〜2px/m しかなく、
// 歩く目線では車道と歩道の境もぼやける。プレイヤーのまわり(PC 200m・スマホ 160m)
// だけを 8〜10px/m で別の canvas に描き直し、地形のシェーダで上から重ねる。
//
// 描くのは「道だけ」(透明の上に): アスファルト、縁石、歩道の平板ブロック、
// 中央線・車線境界、横断歩道。敷地や緑は元の地面テクスチャのまま。
// 画素ループは使わず canvas のベクタ描画だけなので、描き直しは数十 ms で済む。
import * as THREE from './lib/three.module.js';
import { WET_U, WET_PARS, WET_ALBEDO, WET_SHEEN } from './wet.js';

/** 地形マテリアルが共有する uniform。uNearBox = (minx, minz, size, on) */
export const NEAR_U = {
  uNear: { value: null },
  uNearBox: { value: new THREE.Vector4(0, 0, 1, 0) },
};

// 地形のシェーダの「細かいノイズを掛ける行」の直前に差し込む。
// 重ねた路面にもノイズが掛かり、近くで見てものっぺりしない
const MARK = 'diffuseColor.rgb *= texture2D(detailMap';
/** 地形マテリアルの onBeforeCompile の中、detailMap を差し込んだ後に呼ぶ。 */
export function patchNearGround(sh) {
  sh.uniforms.uNear = NEAR_U.uNear;
  sh.uniforms.uNearBox = NEAR_U.uNearBox;
  sh.uniforms.uWet = WET_U.uWet;   // 雨のぬれ具合(wet.js)
  sh.uniforms.uPud = WET_U.uPud;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vNearW;')
    .replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvNearW = (modelMatrix * vec4(transformed, 1.0)).xz;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>',
      '#include <common>\nuniform sampler2D uNear;\nuniform vec4 uNearBox;\nvarying vec2 vNearW;' + WET_PARS)
    .replace(MARK, `
      if (uNearBox.w > 0.5) {
        vec2 nuv = (vNearW - uNearBox.xy) / uNearBox.z;
        if (nuv.x > 0.0 && nuv.x < 1.0 && nuv.y > 0.0 && nuv.y < 1.0) {
          vec4 nc = texture2D(uNear, vec2(nuv.x, 1.0 - nuv.y));
          // 窓の縁で切り替わりが見えないよう、外周 12% でなじませる
          vec2 e = min(nuv, 1.0 - nuv);
          float fade = smoothstep(0.0, 0.12, min(e.x, e.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, nc.rgb, nc.a * fade);
        }
      }
      ${MARK}`)
    // 雨: 色が決まった後に暗くし、出力の直前に空の色を足す(wet.js)
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + WET_ALBEDO)
    .replace('#include <opaque_fragment>', WET_SHEEN + '\n#include <opaque_fragment>');
}

// ---------------------------------------------------------------- 模様
function patternCanvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return c;
}
let rnd = 12345;
const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);

/** アスファルト: 骨材の粒と、ところどころの補修跡。1枚 = 4m 四方 */
function asphalt(g, n) {
  g.fillStyle = '#5f6064'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < n * n / 6; i++) {
    const v = 70 + rand() * 60 | 0;
    g.fillStyle = `rgba(${v},${v},${v + 3},0.55)`;
    g.fillRect(rand() * n, rand() * n, 1 + rand() * 1.5, 1 + rand() * 1.5);
  }
  g.fillStyle = 'rgba(40,40,44,0.18)';
  g.fillRect(rand() * n * 0.6, rand() * n * 0.6, n * 0.4, n * 0.25);
}
/** 歩道の平板ブロック(30cm 角を少しずらして)。1枚 = 2.4m 四方 */
function paving(g, n) {
  g.fillStyle = '#b4afa5'; g.fillRect(0, 0, n, n);
  const k = n / 8;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const v = 165 + rand() * 25 | 0;
      g.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
      g.fillRect(c * k + 0.8, r * k + 0.8, k - 1.6, k - 1.6);
    }
  }
  // 視覚障害者誘導用ブロック(黄色)の列を1本
  g.fillStyle = '#d8b23a';
  g.fillRect(k * 3, 0, k, n);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < n; y += k / 3) g.fillRect(k * 3 + 2, y, k - 4, 1);
}

export function createNearGround(ctx) {
  const { touch, rstore, tiles, onRoad } = ctx;
  const SIZE = touch ? 160 : 200;            // 窓の一辺(m)
  const W = touch ? 1280 : 2048;             // 画素(8〜10px/m)
  const s = W / SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = W;
  const g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = ctx.maxAniso ?? 4;
  NEAR_U.uNear.value = tex;

  const asp = g.createPattern(patternCanvas(64, asphalt), 'repeat');
  const pav = g.createPattern(patternCanvas(48, paving), 'repeat');
  // 模様の 1 枚の実寸を合わせる(asphalt 4m・paving 2.4m)
  // 模様の 1 枚の実寸を合わせ、世界に貼り付ける(窓が動いても模様が泳がない)
  const mod = (a, b) => ((a % b) + b) % b;
  const anchor = (p, metres, px) => p.setTransform(new DOMMatrix()
    .translate(-mod(minx, metres) * s, -mod(minz, metres) * s).scale(metres * s / px));

  let cx = Infinity, cz = Infinity, minx = 0, minz = 0;

  function redraw(px, pz) {
    // 窓の位置は 10m 刻みに揃える(少し歩くたびに模様が泳がないように)
    cx = Math.round(px / 10) * 10; cz = Math.round(pz / 10) * 10;
    minx = cx - SIZE / 2; minz = cz - SIZE / 2;
    const X = (x) => (x - minx) * s, Z = (z) => (z - minz) * s;
    const inBox = (r) => !(r.maxx < minx || r.minx > minx + SIZE || r.maxz < minz || r.minz > minz + SIZE);
    g.clearRect(0, 0, W, W);
    anchor(asp, 4, 64); anchor(pav, 2.4, 48);

    // 1. 車道(PLATEAU の道路面)
    g.save();
    g.beginPath();
    for (const r of rstore) {
      if (!inBox(r)) continue;
      const ring = r.ring;
      g.moveTo(X(ring[0].x), Z(ring[0].y));
      for (let i = 1; i < ring.length; i++) g.lineTo(X(ring[i].x), Z(ring[i].y));
      g.closePath();
    }
    g.fillStyle = asp; g.fill();
    // 路肩の縁(白線 15cm を内側に。縁取りを太く引いて車道の中だけに残す)
    g.clip();
    g.lineWidth = 0.45 * s; g.strokeStyle = 'rgba(236,234,226,0.85)'; g.stroke();
    g.lineWidth = 0.15 * s; g.strokeStyle = '#5f6064'; g.stroke();

    // 2. 中央線・車線(OSM の中心線)。車道の中だけに描く(clip 中)
    g.lineCap = 'butt';
    for (const t of tiles()) {
      for (const L of t.data.roadLines ?? []) {
        if (L.k >= 3) continue;                       // 生活道路には線を引かない
        g.beginPath();
        for (let i = 0; i < L.f.length; i += 2) {
          const x = X(t.X(L.f[i])), z = Z(t.Z(L.f[i + 1]));
          i ? g.lineTo(x, z) : g.moveTo(x, z);
        }
        if (L.k === 0 && !L.ow) {
          // 幹線: 黄色の実線(はみ出し禁止)を2本
          g.setLineDash([]);
          g.strokeStyle = '#e0b43c'; g.lineWidth = 0.15 * s;
          g.stroke();
        } else {
          g.setLineDash([5 * s, 5 * s]);              // 白の破線 5m おき
          g.strokeStyle = 'rgba(240,238,230,0.9)'; g.lineWidth = 0.15 * s;
          g.stroke();
        }
      }
    }
    g.setLineDash([]);
    g.restore();

    // 3. 歩道: 縁石(コンクリの帯) → 平板ブロック
    g.lineCap = 'round'; g.lineJoin = 'round';
    const ways = (kinds, w, style) => {
      g.beginPath();
      for (const t of tiles()) {
        for (const f of t.data.footways ?? []) {
          if (!kinds.includes(f.k)) continue;
          for (let i = 0; i < f.f.length; i += 2) {
            const x = X(t.X(f.f[i])), z = Z(t.Z(f.f[i + 1]));
            i ? g.lineTo(x, z) : g.moveTo(x, z);
          }
        }
      }
      g.lineWidth = w * s; g.strokeStyle = style; g.stroke();
    };
    ways(['sidewalk'], 2.9, '#cfcbc2');               // 縁石
    ways(['sidewalk'], 2.5, pav);                     // 平板
    ways(['path'], 1.8, '#a9a294');                   // 小道(洗い出し)
    // 階段: 段鼻の線
    g.lineCap = 'butt';
    ways(['steps'], 2.0, '#9c978d');
    g.setLineDash([0.08 * s, 0.32 * s]);
    ways(['steps'], 2.0, 'rgba(60,58,54,0.6)');
    g.setLineDash([]);

    // 4. 横断歩道(幅 45cm の白い縞を 45cm おき)
    g.strokeStyle = 'rgba(244,243,238,0.95)';
    g.lineWidth = 0.45 * s;
    for (const t of tiles()) {
      for (const f of t.data.footways ?? []) {
        if (f.k !== 'crossing') continue;
        for (let i = 0; i + 3 < f.f.length; i += 2) {
          const ax = t.X(f.f[i]), az = t.Z(f.f[i + 1]);
          const bx = t.X(f.f[i + 2]), bz = t.Z(f.f[i + 3]);
          let dx = bx - ax, dz = bz - az;
          const L = Math.hypot(dx, dz) || 1;
          if (ax < minx - L || ax > minx + SIZE + L || az < minz - L || az > minz + SIZE + L) continue;
          dx /= L; dz /= L;
          const nx = dz, nz = -dx;
          g.beginPath();
          for (let o = -1.8; o <= 1.8; o += 0.9) {
            g.moveTo(X(ax + nx * o), Z(az + nz * o));
            g.lineTo(X(bx + nx * o), Z(bz + nz * o));
          }
          g.stroke();
          // 停止線(手前 2m に横一文字)
          g.save();
          g.lineWidth = 0.3 * s;
          for (const [px, pz, sgn] of [[ax, az, -1], [bx, bz, 1]]) {
            const qx = px + dx * sgn * 2, qz = pz + dz * sgn * 2;
            if (!onRoad(qx, qz)) continue;
            g.beginPath();
            g.moveTo(X(qx + nx * 3.5), Z(qz + nz * 3.5));
            g.lineTo(X(qx - nx * 3.5), Z(qz - nz * 3.5));
            g.stroke();
          }
          g.restore();
        }
      }
    }

    tex.needsUpdate = true;
    NEAR_U.uNearBox.value.set(minx, minz, SIZE, 1);
  }

  let pending = false;
  return {
    /** 毎フレーム呼ぶ。窓の中心から 1/4 以上離れたら描き直す */
    step(px, pz) {
      if (pending) return;
      if (Math.abs(px - cx) < SIZE / 4 && Math.abs(pz - cz) < SIZE / 4) return;
      pending = true;
      // 歩いている最中に固まらないよう、次のアイドルで描く
      const run = () => { pending = false; redraw(px, pz); };
      (window.requestIdleCallback ?? ((f) => setTimeout(f, 0)))(run, { timeout: 300 });
    },
    /** タイルが増減したときに呼ぶ(道路が増えたので描き直す) */
    invalidate() { cx = Infinity; },
  };
}
