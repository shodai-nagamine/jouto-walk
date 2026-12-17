import * as THREE from './lib/three.module.js';

function buildGeom(pos, col, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function merge(geoms) {
  const pos = [], norm = [], col = [], idx = [];
  let off = 0;
  for (const g of geoms) {
    const p = g.getAttribute('position').array;
    const n = g.getAttribute('normal').array;
    const c = g.getAttribute('color').array;
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); norm.push(n[i]); col.push(c[i]); }
    const gi = g.getIndex().array;
    for (let i = 0; i < gi.length; i++) idx.push(gi[i] + off);
    off += p.length / 3;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setIndex(idx);
  return out;
}

function loft(rings, segs, bot, top, phase = 0) {
  const pos = [], col = [], idx = [];
  const push = (x, y, z, c) => {
    pos.push(x, y, z);
    Array.isArray(c) ? col.push(c[0], c[1], c[2]) : col.push(c, c, c);
    return pos.length / 3 - 1;
  };
  for (const r of rings) {
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2 + phase;
      const p = r.fn ? r.fn(a, r) : [Math.sin(a) * r.rx, r.y, Math.cos(a) * r.rz + (r.z || 0), r.c ?? 1];
      push(p[0], p[1], p[2], p[3]);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    const o0 = r * segs, o1 = o0 + segs;
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      idx.push(o0 + i, o0 + j, o1 + j, o0 + i, o1 + j, o1 + i);
    }
  }
  if (bot) {
    const bi = push(bot.x || 0, bot.y, bot.z || 0, bot.c ?? 1);
    for (let i = 0; i < segs; i++) idx.push(bi, (i + 1) % segs, i);
  }
  if (top) {
    const ti = push(top.x || 0, top.y, top.z || 0, top.c ?? 1);
    const o = (rings.length - 1) * segs;
    for (let i = 0; i < segs; i++) idx.push(ti, o + i, o + ((i + 1) % segs));
  }
  return buildGeom(pos, col, idx);
}

/** @returns {{ torso: THREE.BufferGeometry, head: THREE.BufferGeometry, hair: THREE.BufferGeometry, limb: THREE.BufferGeometry }} */
export function makePersonGeometries() {
  const torso = loft([
    { y: -0.265, rx: 0.148, rz: 0.092, c: 0.84 },
    { y: -0.090, rx: 0.138, rz: 0.086, z: 0.002, c: 0.93 },
    { y: 0.135, rx: 0.190, rz: 0.104, z: 0.005, c: 1.0 },
    { y: 0.218, rx: 0.146, rz: 0.084, z: 0.002, c: 0.98 },
    { y: 0.244, rx: 0.082, rz: 0.072, c: 0.76 },
    { fn: (a) => { const f = Math.cos(a) > 0.7; return [Math.sin(a) * 0.068, f ? 0.248 : 0.270, Math.cos(a) * 0.062, f ? 0.80 : 0.88]; } },
  ], 8, { y: -0.270, c: 0.72 }, { y: 0.252, c: 0.65 });

  const skull = loft([
    { y: -0.118, rx: 0.080, rz: 0.096, z: 0.014, c: 0.90 },
    { y: -0.055, rx: 0.122, rz: 0.130, z: 0.008, c: 0.97 },
    { y: 0.015, rx: 0.134, rz: 0.140, c: 1.0 },
    { y: 0.088, rx: 0.124, rz: 0.130, z: -0.004, c: 1.0 },
    { y: 0.135, rx: 0.072, rz: 0.076, z: -0.004, c: 0.98 },
  ], 10, { y: -0.150, z: 0.012, c: 0.82 }, { y: 0.152, z: -0.004, c: 0.98 });
  const neck = loft([
    { y: -0.230, rx: 0.058, rz: 0.056, z: -0.008, c: 0.84 },
    { y: -0.115, rx: 0.050, rz: 0.050, z: -0.006, c: 0.80 },
  ], 6);
  const nose = buildGeom(
    [0, -0.022, 0.172, 0, 0.024, 0.134, -0.021, -0.032, 0.128, 0.021, -0.032, 0.128],
    [1, 1, 1, 0.98, 0.98, 0.98, 0.84, 0.84, 0.84, 0.84, 0.84, 0.84],
    [0, 1, 2, 0, 3, 1, 0, 2, 3],
  );
  const makeEye = (s) => {
    const cx = s * 0.048, cy = 0.015, cz = 0.130, cs = Math.cos(0.34 * s), sn = Math.sin(0.34 * s), ec = [0.09, 0.09, 0.11];
    return loft([{ fn: (a) => {
      const lx = Math.sin(a) * 0.023, lz = Math.cos(a) * 0.013;
      return [cx + lx * cs + lz * sn, cy, cz - lx * sn + lz * cs, ec];
    } }], 4, { x: cx, y: cy - 0.013, z: cz, c: ec }, { x: cx, y: cy + 0.013, z: cz, c: ec }, Math.PI / 4);
  };
  const head = merge([skull, neck, nose, makeEye(-1), makeEye(1)]);

  const hairPt = (a, t, c) => {
    const ca = Math.cos(a), bang = ca > 0.6 ? 0.13 * (ca - 0.5) * 2 : 0;
    const phi = (1.22 + 1.22 * (1 - ca) * 0.5 + bang) * t, sp = Math.sin(phi) ** 0.78;
    return [Math.sin(a) * 0.155 * sp, 0.015 + Math.cos(phi) * 0.154, ca * 0.160 * sp - 0.004, c];
  };
  const hair = loft([
    { fn: (a) => hairPt(a, 1.00, 0.76) },
    { fn: (a) => hairPt(a, 0.72, 0.88) },
    { fn: (a) => hairPt(a, 0.44, 0.96) },
    { fn: (a) => hairPt(a, 0.20, 1.0) },
  ], 10, null, { y: 0.169, z: -0.004, c: 1.0 });

  const limb = loft([
    { y: -1.00, rx: 0.40, rz: 0.50, z: 0.15, c: 0.82 },
    { y: -0.87, rx: 0.35, rz: 0.36, c: 0.90 },
    { y: -0.50, rx: 0.48, rz: 0.46, c: 0.96 },
    { y: -0.06, rx: 0.54, rz: 0.50, c: 1.0 },
  ], 6, { y: -1.00, z: 0.15, c: 0.78 }, { y: 0.0, c: 0.95 }, Math.PI / 6);

  return { torso, head, hair, limb };
}
