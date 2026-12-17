import * as THREE from './lib/three.module.js';

function paint(geo, rgb) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (geo.index) geo.dispose();
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = rgb[0]; arr[i * 3 + 1] = rgb[1]; arr[i * 3 + 2] = rgb[2]; }
  g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  return g;
}

function merge(geos) {
  let total = 0;
  for (const g of geos) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), nrm = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let off = 0;
  for (const g of geos) {
    const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array;
    pos.set(p, off); nrm.set(n, off); col.set(c, off);
    off += p.length;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

function box(w, h, d, x, y, z, rgb) {
  return paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), rgb);
}

// 下面 (y0) と上面 (y1) で X/Z 範囲が異なる 8 頂点台形プリズム
function frustum(bX0, bX1, bZ0, bZ1, tX0, tX1, tZ0, tZ1, y0, y1, rgb) {
  const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const top = p.getY(i) > 0, rx = p.getX(i) > 0, rz = p.getZ(i) > 0;
    p.setXYZ(i, top ? (rx ? tX1 : tX0) : (rx ? bX1 : bX0), top ? y1 : y0, top ? (rz ? tZ1 : tZ0) : (rz ? bZ1 : bZ0));
  }
  const out = paint(g, rgb);
  out.computeVertexNormals();
  return out;
}

function buildBody() {
  const W = [1, 1, 1], DK = [0.27, 0.28, 0.31], GR = [0.15, 0.16, 0.18], BZ = [0.21, 0.22, 0.25];
  const s = new THREE.Shape(), R = 0.405;
  s.moveTo(1.99, -0.30); s.lineTo(2.04, -0.08); s.lineTo(1.98, 0.11);
  s.lineTo(0.84, 0.26); s.lineTo(-1.26, 0.27); s.lineTo(-1.97, 0.20);
  s.lineTo(-2.04, -0.05); s.lineTo(-1.99, -0.30);
  for (const cz of [-1.30, 1.30]) {
    for (let i = 6; i >= 0; i--) {
      const a = (i / 6) * Math.PI;
      s.lineTo(cz + Math.cos(a) * R, -0.31 + Math.sin(a) * R);
    }
  }
  const shell = new THREE.ExtrudeGeometry(s, { depth: 1.66, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 1, curveSegments: 1 });
  shell.translate(0, 0, -0.83).rotateY(-Math.PI / 2);
  const p = shell.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y > 0.12) x *= 1 - (y - 0.12) * 0.26;
    if (Math.abs(z) > 1.72) { const t = (Math.abs(z) - 1.72) / 0.36; x *= 1 - t * t * 0.09; }
    p.setX(i, x);
  }
  const parts = [paint(shell, W)];
  parts[0].computeVertexNormals();
  // アンダーボディ（タイヤハウス内壁）& 前後バンパー（台形）& ナンバー
  parts.push(box(1.30, 0.36, 3.60, 0, -0.19, 0, [0.13, 0.14, 0.16]));
  parts.push(frustum(-0.82, 0.82, 1.94, 2.13, -0.80, 0.80, 1.94, 2.10, -0.35, -0.13, DK));
  parts.push(frustum(-0.82, 0.82, -2.13, -1.94, -0.80, 0.80, -2.10, -1.94, -0.34, -0.10, DK));
  parts.push(box(0.34, 0.15, 0.025, 0, -0.22, 2.13, [0.90, 0.91, 0.88]));
  parts.push(box(0.34, 0.15, 0.025, 0, -0.18, -2.13, [0.90, 0.91, 0.88]));
  // フロントグリル & ルーバー
  parts.push(box(0.76, 0.16, 0.08, 0, -0.02, 2.04, GR));
  parts.push(box(0.70, 0.028, 0.095, 0, -0.01, 2.045, [0.62, 0.64, 0.68]));
  // ヘッドライト・テールランプ（暗いベゼル＋明るいレンズ）・サイドミラー
  for (const side of [-1, 1]) {
    parts.push(box(0.33, 0.145, 0.11, side * 0.57, 0.01, 1.99, BZ));
    parts.push(box(0.28, 0.105, 0.125, side * 0.57, 0.01, 2.00, [0.98, 0.97, 0.88]));
    parts.push(box(0.35, 0.15, 0.10, side * 0.58, 0.08, -2.00, [0.20, 0.15, 0.16]));
    parts.push(box(0.30, 0.11, 0.115, side * 0.58, 0.08, -2.01, [0.95, 0.16, 0.12]));
    parts.push(box(0.15, 0.09, 0.11, side * 0.90, 0.33, 0.56, W));
    parts.push(box(0.10, 0.04, 0.05, side * 0.81, 0.31, 0.56, BZ));
  }
  return merge(parts);
}

function buildCabin() {
  const W = [1, 1, 1], GLASS = [0.20, 0.25, 0.30];
  const parts = [
    frustum(-0.74, 0.74, -1.26, 0.82, -0.60, 0.60, -0.82, 0.26, -0.28, 0.26, GLASS),
    frustum(-0.635, 0.635, -0.86, 0.30, -0.56, 0.56, -0.78, 0.22, 0.25, 0.31, W),
  ];
  const pillars = [
    [0.725, 0.80, 0.59, 0.26, 0.035, 0.045],   // A ピラー
    [0.73, -0.18, 0.595, -0.22, 0.03, 0.055],  // B ピラー
    [0.725, -1.16, 0.59, -0.76, 0.035, 0.12],  // C ピラー
  ];
  for (const side of [-1, 1]) {
    for (const [bx, bz, tx, tz, hx, hz] of pillars) {
      parts.push(frustum(side * bx - hx, side * bx + hx, bz - hz, bz + hz, side * tx - hx, side * tx + hx, tz - hz, tz + hz, -0.28, 0.26, W));
    }
  }
  return merge(parts);
}

function buildWheel() {
  const tire = paint(new THREE.CylinderGeometry(0.31, 0.31, 0.20, 12).rotateZ(Math.PI / 2), [0.14, 0.14, 0.16]);
  const rim = paint(new THREE.CylinderGeometry(0.19, 0.19, 0.208, 8).rotateZ(Math.PI / 2), [0.78, 0.80, 0.84]);
  const p = rim.attributes.position, c = rim.attributes.color;
  for (let i = 0; i < p.count; i++) {
    if (Math.hypot(p.getY(i), p.getZ(i)) < 0.01) c.setXYZ(i, 0.42, 0.44, 0.48);
  }
  return merge([tire, rim]);
}

function buildLamp() {
  const s = new THREE.Shape();
  s.moveTo(-0.15, -0.015); s.lineTo(-0.14, 0.03); s.lineTo(-0.08, 0.07);
  s.lineTo(0.08, 0.07); s.lineTo(0.14, 0.03); s.lineTo(0.15, -0.015);
  const dome = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.015, bevelSegments: 1, curveSegments: 1 });
  dome.translate(0, 0, -0.045);
  const base = box(0.26, 0.025, 0.14, 0, -0.03, 0, [0.22, 0.23, 0.26]);
  const band = box(0.34, 0.022, 0.148, 0, 0.005, 0, [0.92, 0.35, 0.15]);
  return merge([base, paint(dome, [1, 0.98, 0.90]), band]);
}

/** @returns {{ body: THREE.BufferGeometry, cabin: THREE.BufferGeometry, wheel: THREE.BufferGeometry, lamp: THREE.BufferGeometry }} */
export function makeCarGeometries() {
  return { body: buildBody(), cabin: buildCabin(), wheel: buildWheel(), lamp: buildLamp() };
}
