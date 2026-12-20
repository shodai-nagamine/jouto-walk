// ボクセルの街を歩く(place-voxel.html 用)。こどもの国の歩くモード(kodomo_voxel.js、PR #10/#15)と同じ操作:
//   スマホ: 画面の左下を触るとスティック、右側のドラッグで向き、ピンチで距離、ジャンプボタン
//   PC: WASD/矢印、Shift で走る、スペースでジャンプ、ドラッグで向き、ホイールで距離
// 当たり判定は place の surfaceAt(地面・建物・石垣の高さ)で、0.6m より高い段は上れない
// (跳べば石垣や低い塀の上にも乗れる)。殿舎は place.solids の長方形、水と海には入らない。
import * as THREE from './lib/three.module.js';
import { VoxelBuilder, voxelMat } from './voxel.js';

/** 箱で組んだ子ども(高さ 1.3m、前は -Z)。kodomo_voxel.js と同じ姿 */
function makeKid() {
  const s = 0.065, g = new THREE.Group();
  const part = (y, fill) => {
    const piv = new THREE.Group(); piv.position.y = y; g.add(piv);
    const b = new VoxelBuilder(s, [0, -y, 0]); fill(b);
    const m = new THREE.Mesh(b.build(0.05), voxelMat); m.castShadow = true; piv.add(m);
    return piv;
  };
  const box = (b, x0, x1, y0, y1, z0, z1, c) => {
    for (let i = x0; i < x1; i++) for (let j = y0; j < y1; j++) for (let k = z0; k < z1; k++) b.set(i, j, k, typeof c === 'function' ? c(i, j, k) : c);
  };
  part(0, (b) => {
    box(b, -3, 3, 9, 16, -2, 2, (i, j) => (j < 10 ? 0x34507a : 0xe8503a));
    box(b, -3, 3, 16, 22, -3, 3, 0xf0c8a0);
    box(b, -3, 3, 21, 23, -3, 4, 0x2a1d16); box(b, -3, 3, 17, 21, 2, 4, 0x2a1d16);
    box(b, -3, 3, 16, 22, -4, -3, (i, j) => (j === 19 && (i === -2 || i === 1) ? 0x1a1a1a : 0xf0c8a0));
    box(b, -4, 4, 22, 23, -5, 4, 0xf2d64a);
    box(b, -3, 3, 23, 24, -3, 3, 0xf2d64a);
  });
  const leg = (x) => part(9 * s, (b) => { box(b, x, x + 2, 1, 9, -1, 1, (i, j) => (j < 4 ? 0xf0c8a0 : 0x34507a)); box(b, x, x + 2, 0, 1, -2, 1, 0xf4f4f0); });
  const arm = (x) => part(15 * s, (b) => box(b, x, x + 1, 9, 16, -1, 1, (i, j) => (j < 12 ? 0xf0c8a0 : 0xe8503a)));
  g.userData.parts = { legL: leg(-3), legR: leg(1), armL: arm(-4), armR: arm(3) };
  return g;
}

function el(tag, css, text) {
  const e = document.createElement(tag);
  e.style.cssText = css; if (text) e.textContent = text;
  document.body.append(e);
  return e;
}

export function createWalker({ scene, camera, place, canvas, view, B, onMode }) {
  const me = { x: 0, z: 0, y: 0, vy: 0, air: false, yaw: 0, ph: 0, active: false };
  const walkView = { yaw: 0, pitch: 0.42, dist: 14 };
  const kid = makeKid(); kid.visible = false; scene.add(kid);

  // ボタンとスティック(kodomo-voxel.html と同じ見た目)
  const walkBtn = el('button', 'position:fixed;right:12px;bottom:60px;border:0;border-radius:18px;padding:9px 16px;background:#e8503a;color:#fff;font-size:15px;font-weight:bold;box-shadow:0 2px 6px #0003;', '歩く');
  const jumpBtn = el('button', 'display:none;position:fixed;right:16px;bottom:112px;width:76px;height:76px;border:0;border-radius:50%;background:#2f8fd8;color:#fff;font-size:14px;font-weight:bold;box-shadow:0 2px 6px #0003;touch-action:none;', 'ジャンプ');
  const pad = el('div', 'display:none;position:fixed;left:24px;bottom:64px;width:100px;height:100px;border-radius:50%;background:#fff5;border:2px solid #fff9;pointer-events:none;');
  const knob = document.createElement('div');
  knob.style.cssText = 'position:absolute;left:30px;top:30px;width:40px;height:40px;border-radius:50%;background:#fffd;box-shadow:0 1px 4px #0003;';
  pad.append(knob);

  // ------------------------------------------------ 歩ける所か
  const solids = place.solids ?? [];
  function inSolid(x, z) {
    for (const b of solids) {
      const dx = x - b.cx, dz = z - b.cz;
      const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd && me.y < b.top) return true;
    }
    return false;
  }
  /** (x,z) に立てるなら足元の高さ、立てないなら null */
  function standAt(x, z) {
    if (x < B.minx + 1 || x > B.maxx - 1 || z < B.minz + 1 || z > B.maxz - 1) return null;
    if (place.isWater?.(x, z) || inSolid(x, z)) return null;
    const y = place.surfaceAt(x, z);
    return y <= me.y + 0.6 ? y : null;
  }
  /** 近くの立てる場所を探す(名所へ飛んだとき、建物の中に出ないように) */
  function nearestFree(x, z) {
    me.y = Infinity;
    const ok = (px, pz) => !place.isWater?.(px, pz) && place.surfaceAt(px, pz) - place.groundAt(px, pz) < 0.3;
    for (let r = 0; r < 60; r += 1.5) {
      for (let a = 0; a < 16; a++) {
        const px = x + Math.cos(a / 16 * Math.PI * 2) * r, pz = z + Math.sin(a / 16 * Math.PI * 2) * r;
        if (ok(px, pz)) return [px, pz];
        if (r === 0) break;
      }
    }
    return [x, z];
  }
  function teleport(x, z, yaw = me.yaw) {
    [me.x, me.z] = nearestFree(x, z);
    me.y = place.surfaceAt(me.x, me.z); me.vy = 0; me.air = false;
    me.yaw = yaw; walkView.yaw = yaw;
  }

  function setWalking(on) {
    me.active = on; kid.visible = on;
    walkBtn.textContent = on ? '眺める' : '歩く';
    pad.style.display = on ? 'block' : 'none';
    jumpBtn.style.display = on ? 'block' : 'none';
    if (on) teleport(view.x, view.z, view.yaw);
    onMode?.(on);
  }
  walkBtn.addEventListener('click', () => setWalking(!me.active));
  const jump = () => { if (me.active && !me.air) { me.vy = 5.4; me.air = true; } };
  jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); });

  // ------------------------------------------------ 入力(歩いている間だけ、眺める操作より先に取る)
  const keys = new Set();
  addEventListener('keydown', (e) => { keys.add(e.key.toLowerCase()); if (e.key === ' ' && me.active) { e.preventDefault(); jump(); } });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const ptrs = new Map();
  let last = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!me.active) return;
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.45 && stick.id === null) {
      Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
      Object.assign(pad.style, { left: `${e.clientX - 50}px`, top: `${e.clientY - 50}px`, bottom: 'auto' });
      return;
    }
    ptrs.set(e.pointerId, e); last = null;
  }, true);
  const end = (e) => {
    if (!me.active) return;
    e.stopImmediatePropagation();
    if (e.pointerId === stick.id) {
      stick.id = null; knob.style.transform = '';
      Object.assign(pad.style, { left: '24px', top: 'auto', bottom: '64px' });
      return;
    }
    ptrs.delete(e.pointerId); last = null;
  };
  canvas.addEventListener('pointerup', end, true);
  canvas.addEventListener('pointercancel', end, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!me.active) return;
    e.stopImmediatePropagation();
    if (e.pointerId === stick.id) {
      let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const L = Math.hypot(dx, dy);
      if (L > 40) { dx *= 40 / L; dy *= 40 / L; }
      stick.x = dx / 40; stick.y = dy / 40; knob.style.transform = `translate(${dx}px,${dy}px)`;
      return;
    }
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, e);
    const P = [...ptrs.values()];
    const cx = P.reduce((s, p) => s + p.clientX, 0) / P.length, cy = P.reduce((s, p) => s + p.clientY, 0) / P.length;
    const span = P.length > 1 ? Math.hypot(P[0].clientX - P[1].clientX, P[0].clientY - P[1].clientY) : 0;
    if (last && last.n === P.length) {
      if (P.length > 1) { if (last.span) walkView.dist = Math.min(40, Math.max(3, walkView.dist * last.span / span)); }
      else {
        walkView.yaw -= (cx - last.cx) * 0.006;
        walkView.pitch = Math.min(1.2, Math.max(0.08, walkView.pitch + (cy - last.cy) * 0.004));
      }
    }
    last = { n: P.length, cx, cy, span };
  }, true);
  canvas.addEventListener('wheel', (e) => {
    if (!me.active) return;
    e.preventDefault(); e.stopImmediatePropagation();
    walkView.dist = Math.min(40, Math.max(3, walkView.dist * Math.exp(e.deltaY * 0.001)));
  }, { capture: true, passive: false });

  // ------------------------------------------------ 1 コマ
  function step(dt) {
    let fx = 0, fz = 0;
    if (keys.has('w') || keys.has('arrowup')) fz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) fz += 1;
    if (keys.has('a') || keys.has('arrowleft')) fx -= 1;
    if (keys.has('d') || keys.has('arrowright')) fx += 1;
    if (stick.id !== null) { fx += stick.x; fz += stick.y; }
    const L = Math.hypot(fx, fz), P = kid.userData.parts;
    if (L > 0.1) {
      const k = Math.min(1, L), run = keys.has('shift') || L > 0.95;
      const c = Math.cos(walkView.yaw), sn = Math.sin(walkView.yaw);
      const wx = (fx * c + fz * sn) / L, wz = (-fx * sn + fz * c) / L;
      const v = (run ? 3.4 : 1.7) * k * dt;
      // x と z を別々に試して、壁に沿ってすべるように
      const nx = me.x + wx * v, nz = me.z + wz * v;
      if (standAt(nx, me.z) !== null) me.x = nx;
      if (standAt(me.x, nz) !== null) me.z = nz;
      me.yaw = Math.atan2(-wx, -wz);
      me.ph += v * 3.2;
    } else me.ph *= 0.8;
    const sw = Math.sin(me.ph) * 0.7 * Math.min(1, L);
    P.legL.rotation.x = sw; P.legR.rotation.x = -sw; P.armL.rotation.x = -sw * 0.8; P.armR.rotation.x = sw * 0.8;
    const gy = place.surfaceAt(me.x, me.z);
    if (me.air) {
      me.vy -= 13 * dt; me.y += me.vy * dt;
      if (me.y <= gy && me.vy < 0) { me.y = gy; me.vy = 0; me.air = false; }
      P.legL.rotation.x = 0.5; P.legR.rotation.x = -0.3; P.armL.rotation.x = P.armR.rotation.x = -2.6;
    } else if (gy < me.y - 0.6) { me.air = true; me.vy = 0; }      // 段や石垣から落ちる
    else me.y += (gy - me.y) * Math.min(1, dt * 14);
    kid.position.set(me.x, me.y, me.z);
    kid.rotation.y += (((me.yaw - kid.rotation.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 10);
    // 後ろから追うカメラ。建物に埋まらないよう、間に高い所があれば寄せる
    let d = walkView.dist;
    const cp = Math.cos(walkView.pitch), sx = Math.sin(walkView.yaw) * cp, sz = Math.cos(walkView.yaw) * cp, sy = Math.sin(walkView.pitch);
    for (let t = 1.5; t < d; t += 1) {
      if (place.surfaceAt(me.x + sx * t, me.z + sz * t) > me.y + 1 + sy * t - 0.5) { d = Math.max(2.5, t - 1); break; }
    }
    camera.position.set(me.x + sx * d, me.y + 1 + sy * d, me.z + sz * d);
    camera.lookAt(me.x, me.y + 1, me.z);
    view.x = me.x; view.z = me.z; view.y = me.y;
  }

  return {
    get active() { return me.active; },
    me, step, teleport, setWalking, walkBtn,
  };
}
