// ボクセルの街で車を運転する(place-voxel.html 用)。歩くモード(place_walk.js)から車に近づいて「乗る」。
//   物理: Rapier(@dimforge/rapier3d-compat、public/lib/rapier.mjs)のレイキャスト式の車
//         (DynamicRayCastVehicleController)。初めて乗るときにだけ読み込む(約 4MB、スマホの初回表示を重くしない)
//   地面: 車のまわり 192m 四方だけ、place.groundAt から 1m 格子の高さ場(heightfield)を作る。
//         建物・石垣・水・殿舎(place.solids)は 1m マスを横につないだ箱にして壁にする。
//         車が窓の中心から 60m 離れたら作り直す(街全体を一度に作るとスマホで重い)
//   操作: スマホ = 左下のスティック(nipplejs、上で進む・下でブレーキ/バック、左右でハンドル)
//         PC = W/↑ 進む、S/↓ ブレーキ・バック、A/D/←/→ ハンドル、スペース サイドブレーキ
//         右側をドラッグで見回す(離すと後ろに戻る)、ピンチ/ホイールで距離
//   車の前は +X(Rapier の車の既定の前向き)。見た目もそれに合わせて組む。
import * as THREE from './lib/three.module.js';
import { VoxelBuilder, voxelMat } from './voxel.js';

// ------------------------------------------------ 見た目(箱を積んだ小さな車。長さ 4.0m・幅 1.7m)
const VS = 0.1; // 1 ボクセル = 10cm
function makeCarMesh() {
  const g = new THREE.Group();
  const b = new VoxelBuilder(VS, [-20 * VS, 0, -8.5 * VS]);
  const body = 0x3fa7c9, dark = 0x1d2a33, glass = 0x9fd3ec, light = 0xfff3b0, red = 0xd83a2e;
  for (let x = 0; x < 40; x++) for (let z = 0; z < 17; z++) {
    // 下回り(y 3..8)
    for (let y = 3; y < 9; y++) {
      let c = body;
      if (y === 3) c = dark;
      if (x === 39 && y >= 6 && y <= 7 && (z <= 3 || z >= 13)) c = light;      // 前照灯
      if (x === 0 && y >= 6 && y <= 7 && (z <= 3 || z >= 13)) c = red;         // 尾灯
      if (x === 39 && y === 4) c = dark;                                        // バンパー
      b.set(x, y, z, c);
    }
    // 屋根まわり(y 9..14)、前後を少し絞る
    if (x >= 8 && x <= 30 && z >= 1 && z <= 15) for (let y = 9; y < 15; y++) {
      if (y >= 13 && (x < 10 || x > 27)) continue;
      const edgeX = x === 8 || x === 30 || (y >= 13 && (x === 10 || x === 27));
      const side = z === 1 || z === 15;
      let c = body;
      if (y >= 10 && y <= 12 && (edgeX || side) && x !== 19) c = glass;
      if (y === 14) c = body;
      b.set(x, y, z, c);
    }
  }
  const m = new THREE.Mesh(b.build(0.03), voxelMat); m.castShadow = true; g.add(m);
  // 車輪(箱で組んだ円。回転させるので別の部品)
  const wb = new VoxelBuilder(VS * 0.7, [0, 0, 0]);
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
    const r = Math.hypot(i, j); if (r > 5.2) continue;
    for (let k = -1; k <= 1; k++) wb.set(i, j, k, r < 2.2 ? 0xb8bec4 : 0x24282c);
  }
  const wgeo = wb.build(0.02);
  const wheels = [];
  for (let i = 0; i < 4; i++) {
    const piv = new THREE.Group(); const w = new THREE.Mesh(wgeo, voxelMat); w.castShadow = true;
    w.position.set(-0.035, -0.035, -0.035); piv.add(w); g.add(piv); wheels.push(piv);
  }
  g.userData.wheels = wheels;
  return g;
}

function el(tag, css, text) {
  const e = document.createElement(tag);
  e.style.cssText = css; if (text) e.textContent = text;
  document.body.append(e);
  return e;
}

// 車の寸法(シャシー原点からの位置、+X が前)
const HALF = { x: 1.95, y: 0.32, z: 0.82 };
const WHEELS = [[1.25, 0.82], [1.25, -0.82], [-1.25, 0.82], [-1.25, -0.82]]; // 前左, 前右, 後左, 後右
const WHEEL_R = 0.36, REST = 0.32, MESH_Y = -0.42; // 見た目の床の高さ(シャシー原点から)
const WIN = 192, CELL = 1, REBUILD = 60;

export function createDriver({ scene, camera, place, canvas, view, B, walker, onMode }) {
  const car = makeCarMesh(); scene.add(car);
  const st = { active: false, parked: { x: 0, y: 0, z: 0, yaw: 0 }, speed: 0, look: 0, dist: 12, upsideT: 0 };
  let R = null, world = null, body = null, veh = null, loading = null;
  let win = null; const winCols = [];

  // ------------------------------------------------ UI
  const btnCss = 'position:fixed;right:12px;bottom:60px;border:0;border-radius:18px;padding:9px 16px;color:#fff;font-size:15px;font-weight:bold;box-shadow:0 2px 6px #0003;';
  const rideBtn = el('button', `display:none;${btnCss}right:96px;background:#2f8fd8;`, '🚗 乗る');
  const exitBtn = el('button', `display:none;${btnCss}background:#e8503a;`, '降りる');
  const resetBtn = el('button', 'display:none;position:fixed;right:12px;top:80px;border:0;border-radius:14px;padding:6px 10px;background:#fffd;color:#23343f;font-size:12px;box-shadow:0 1px 4px #0002;', '車を起こす');
  const brakeBtn = el('button', 'display:none;position:fixed;right:16px;bottom:112px;width:76px;height:76px;border:0;border-radius:50%;background:#e8a13a;color:#fff;font-size:14px;font-weight:bold;box-shadow:0 2px 6px #0003;touch-action:none;', 'ブレーキ');
  const meter = el('div', 'display:none;position:fixed;left:50%;bottom:62px;transform:translateX(-50%);background:#0008;color:#fff;border-radius:12px;padding:4px 12px;font:bold 20px system-ui;pointer-events:none;', '0 km/h');
  const zone = el('div', 'display:none;position:fixed;left:0;bottom:50px;width:45vw;height:45vh;z-index:5;touch-action:none;');
  let joy = null; const stick = { x: 0, y: 0 };
  let brakeHeld = false;
  brakeBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); brakeHeld = true; });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) brakeBtn.addEventListener(t, () => { brakeHeld = false; });

  // ------------------------------------------------ 駐車位置を決める(歩き始めた所の近く、平らで建物でない所)
  function freeAt(x, z) {
    if (x < B.minx + 4 || x > B.maxx - 4 || z < B.minz + 4 || z > B.maxz - 4) return false;
    for (const [dx, dz] of [[0, 0], [2.2, 0], [-2.2, 0], [0, 1.2], [0, -1.2], [2.2, 1.2], [-2.2, -1.2], [2.2, -1.2], [-2.2, 1.2]]) {
      const px = x + dx, pz = z + dz;
      if (place.isWater?.(px, pz) || inSolid(px, pz, Infinity)) return false;
      if (place.surfaceAt(px, pz) - place.groundAt(px, pz) > 0.25) return false;
      if (Math.abs(place.groundAt(px, pz) - place.groundAt(x, z)) > 0.8) return false;
    }
    return true;
  }
  function park(x, z, yaw) {
    for (let r = 4; r < 80; r += 2) for (let a = 0; a < 24; a++) {
      const px = x + Math.cos(a / 24 * Math.PI * 2) * r, pz = z + Math.sin(a / 24 * Math.PI * 2) * r;
      if (freeAt(px, pz)) { Object.assign(st.parked, { x: px, z: pz, y: place.groundAt(px, pz), yaw: roadYaw(px, pz, yaw) }); placeMesh(); return; }
    }
    Object.assign(st.parked, { x, z, y: place.surfaceAt(x, z), yaw }); placeMesh();
  }
  /** いちばん先まで走れる向き(道なりに停める) */
  function roadYaw(x, z, yaw) {
    let best = yaw, bestL = -1;
    for (let a = 0; a < 16; a++) {
      const y = a / 16 * Math.PI * 2, fx = Math.cos(y), fz = -Math.sin(y);
      let L = 0;
      for (; L < 40; L++) {
        const px = x + fx * (L + 2.5), pz = z + fz * (L + 2.5);
        if (place.isWater?.(px, pz) || place.surfaceAt(px, pz) - place.groundAt(px, pz) > 0.7 || inSolid(px, pz, place.groundAt(px, pz))) break;
      }
      if (L > bestL) { bestL = L; best = y; }
    }
    return best;
  }
  function placeMesh() {
    const p = st.parked;
    car.position.set(p.x, p.y, p.z);
    car.rotation.set(0, p.yaw, 0);
    car.userData.wheels.forEach((w, i) => { w.position.set(WHEELS[i][0], WHEEL_R, WHEELS[i][1] * 0.98); w.rotation.set(0, 0, 0); });
  }

  // ------------------------------------------------ 当たり
  const solids = place.solids ?? [];
  function inSolid(x, z, y) {
    for (const s of solids) {
      const dx = x - s.cx, dz = z - s.cz;
      const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
      if (Math.abs(lx) < s.hw && Math.abs(lz) < s.hd && y < s.top) return true;
    }
    return false;
  }
  /** 車のまわり WIN 四方の地面と壁を作り直す */
  function buildWindow(cx, cz) {
    for (const c of winCols) world.removeCollider(c, false);
    winCols.length = 0;
    cx = Math.round(cx); cz = Math.round(cz);
    const n = WIN / CELL, x0 = cx - WIN / 2, z0 = cz - WIN / 2;
    // 地面: (n+1)x(n+1) 点、列 = x、行 = z(列優先)
    const H = new Float32Array((n + 1) * (n + 1));
    for (let i = 0; i <= n; i++) for (let k = 0; k <= n; k++) {
      const x = Math.min(B.maxx, Math.max(B.minx, x0 + i * CELL)), z = Math.min(B.maxz, Math.max(B.minz, z0 + k * CELL));
      H[i * (n + 1) + k] = place.groundAt(x, z);
    }
    winCols.push(world.createCollider(R.ColliderDesc.heightfield(n, n, H, { x: WIN, y: 1, z: WIN })
      .setTranslation(cx, 0, cz).setFriction(1.0)));
    // 壁: 1m マスごとに「段が 0.7m より高い・水・殿舎・街の外」を調べ、x 方向につないで箱にする
    const wall = (x, z) => {
      if (x < B.minx + 1 || x > B.maxx - 1 || z < B.minz + 1 || z > B.maxz - 1) return 30;
      const g = place.groundAt(x, z);
      if (place.isWater?.(x, z)) return g + 3;
      const s = place.surfaceAt(x, z);
      if (s - g > 0.7) return s;
      if (inSolid(x, z, g)) return g + 8;
      return null;
    };
    for (let k = 0; k < n; k++) {
      const z = z0 + (k + 0.5) * CELL;
      let run = null;
      const flush = () => {
        if (!run) return;
        const w = (run.i1 - run.i0 + 1) * CELL, xm = x0 + (run.i0 + run.i1 + 1) / 2 * CELL;
        const bot = run.lo - 2, top = run.hi;
        winCols.push(world.createCollider(R.ColliderDesc.cuboid(w / 2, (top - bot) / 2, CELL / 2)
          .setTranslation(xm, (top + bot) / 2, z).setFriction(0.3)));
        run = null;
      };
      for (let i = 0; i < n; i++) {
        const x = x0 + (i + 0.5) * CELL, t = wall(x, z);
        if (t === null) { flush(); continue; }
        const g = place.groundAt(x, z);
        if (run && Math.abs(t - run.hi) < 1.5) { run.i1 = i; run.hi = Math.max(run.hi, t); run.lo = Math.min(run.lo, g); }
        else { flush(); run = { i0: i, i1: i, hi: t, lo: g }; }
      }
      flush();
    }
    win = { cx, cz };
  }

  // ------------------------------------------------ 物理の準備(初めて乗るとき)
  async function ensurePhysics() {
    if (world) return;
    loading ??= (async () => {
      const mod = await import('./lib/rapier.mjs');
      R = mod.default; await R.init();
      world = new R.World({ x: 0, y: -9.81, z: 0 });
      world.timestep = 1 / 60;
      body = world.createRigidBody(R.RigidBodyDesc.dynamic().setCanSleep(false).setLinearDamping(0.05).setAngularDamping(0.4));
      world.createCollider(R.ColliderDesc.cuboid(HALF.x, HALF.y, HALF.z).setTranslation(0, 0.18, 0)
        .setDensity(1150 / (8 * HALF.x * HALF.y * HALF.z)).setFriction(0.3), body);
      veh = world.createVehicleController(body);
      for (const [x, z] of WHEELS) veh.addWheel({ x, y: 0, z }, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: -1 }, REST, WHEEL_R);
      for (let i = 0; i < 4; i++) {
        veh.setWheelSuspensionStiffness(i, 26); veh.setWheelSuspensionCompression(i, 2.4); veh.setWheelSuspensionRelaxation(i, 3.2);
        veh.setWheelMaxSuspensionTravel(i, 0.25); veh.setWheelMaxSuspensionForce(i, 40000);
        veh.setWheelFrictionSlip(i, 1.8); veh.setWheelSideFrictionStiffness(i, 1.0);
      }
    })();
    await loading;
  }

  // ------------------------------------------------ 乗る・降りる
  async function enter() {
    if (st.active) return;
    rideBtn.textContent = 'エンジン始動中…';
    await ensurePhysics();
    rideBtn.textContent = '🚗 乗る';
    const p = st.parked;
    buildWindow(p.x, p.z);
    body.setTranslation({ x: p.x, y: p.y + WHEEL_R + REST + 0.05, z: p.z }, true);
    body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw), true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    walker.setWalking(false);
    walker.walkBtn.style.display = 'none';
    st.active = true; st.look = 0; st.camYaw = p.yaw;
    st.fov = camera.fov; camera.fov = 55; camera.updateProjectionMatrix(); // 速さが分かるよう広角に
    for (const e of [exitBtn, resetBtn, brakeBtn, meter, zone]) e.style.display = 'block';
    rideBtn.style.display = 'none'; wasWalking = false;
    joy ??= (await import('./lib/nipplejs.mjs')).default.create({
      zone, mode: 'static', position: { left: '80px', bottom: '80px' }, color: 'white', size: 110, restOpacity: 0.6,
    });
    joy.on('move', ({ data: d }) => { if (!d?.vector) return; const f = Math.min(1, d.force); stick.x = d.vector.x * f; stick.y = d.vector.y * f; });
    joy.on('end', () => { stick.x = 0; stick.y = 0; });
    onMode?.(true);
  }
  function exit() {
    if (!st.active) return;
    st.active = false;
    camera.fov = st.fov; camera.updateProjectionMatrix();
    for (const e of [exitBtn, resetBtn, brakeBtn, meter, zone]) e.style.display = 'none';
    walker.walkBtn.style.display = 'block';
    stick.x = stick.y = 0;
    const t = body.translation(), q = body.rotation();
    const yaw = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w), 'YXZ').y;
    Object.assign(st.parked, { x: t.x, z: t.z, y: place.groundAt(t.x, t.z), yaw });
    placeMesh();
    // 運転席側(左)に降りる
    view.x = t.x - Math.sin(yaw) * 2.2; view.z = t.z - Math.cos(yaw) * 2.2;
    view.yaw = yaw + Math.PI / 2;
    walker.setWalking(true);
    onMode?.(false);
  }
  rideBtn.addEventListener('click', () => {
    if (rideBtn.textContent.includes('呼ぶ')) { const m = walker.me; park(m.x, m.z, m.yaw + Math.PI / 2); } else enter();
  });
  exitBtn.addEventListener('click', exit);
  resetBtn.addEventListener('click', () => uprightCar());
  function uprightCar() {
    const t = body.translation(), q = body.rotation();
    const yaw = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w), 'YXZ').y;
    body.setTranslation({ x: t.x, y: place.groundAt(t.x, t.z) + 1.2, z: t.z }, true);
    body.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  // ------------------------------------------------ 入力(キーと見回し)
  const keys = new Set();
  addEventListener('keydown', (e) => { if (st.active) { keys.add(e.key.toLowerCase()); if (e.key === ' ') e.preventDefault(); } });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  const ptrs = new Map(); let last = null;
  canvas.addEventListener('pointerdown', (e) => { if (!st.active) return; e.stopImmediatePropagation(); canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); last = null; }, true);
  const up = (e) => { if (!st.active) return; e.stopImmediatePropagation(); ptrs.delete(e.pointerId); last = null; };
  canvas.addEventListener('pointerup', up, true); canvas.addEventListener('pointercancel', up, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!st.active) return; e.stopImmediatePropagation();
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, e);
    const P = [...ptrs.values()];
    const cx = P.reduce((s, p) => s + p.clientX, 0) / P.length;
    const span = P.length > 1 ? Math.hypot(P[0].clientX - P[1].clientX, P[0].clientY - P[1].clientY) : 0;
    if (last && last.n === P.length) {
      if (P.length > 1) { if (last.span) st.dist = Math.min(30, Math.max(5, st.dist * last.span / span)); }
      else st.look -= (cx - last.cx) * 0.008;
    }
    last = { n: P.length, cx, span };
  }, true);
  canvas.addEventListener('wheel', (e) => {
    if (!st.active) return; e.preventDefault(); e.stopImmediatePropagation();
    st.dist = Math.min(30, Math.max(5, st.dist * Math.exp(e.deltaY * 0.001)));
  }, { capture: true, passive: false });

  // ------------------------------------------------ 1 コマ
  const qv = new THREE.Quaternion(), fwd = new THREE.Vector3(), upv = new THREE.Vector3();
  let acc = 0;
  function step(dt) {
    let thr = stick.y, steer = stick.x;
    if (keys.has('w') || keys.has('arrowup')) thr += 1;
    if (keys.has('s') || keys.has('arrowdown')) thr -= 1;
    if (keys.has('a') || keys.has('arrowleft')) steer -= 1;
    if (keys.has('d') || keys.has('arrowright')) steer += 1;
    thr = Math.max(-1, Math.min(1, thr)); steer = Math.max(-1, Math.min(1, steer));
    const hand = keys.has(' ') || brakeHeld;
    const v = veh.currentVehicleSpeed(); // 前向き(+X)の速さ m/s
    // 進む: 前輪駆動。下に倒すと、進んでいる間はブレーキ、止まったらバック
    let engine = 0, brake = 0;
    if (thr > 0.05) engine = v < 15 ? 3000 * thr : 0;
    else if (thr < -0.05) { if (v > 0.8) brake = 60 * -thr; else engine = v > -5 ? 1800 * thr : 0; }
    else brake = 4; // アクセルを離すとゆっくり止まる
    if (hand) brake = 90;
    // ハンドルは速いほど小さく切れる
    const maxSteer = 0.55 / (1 + Math.abs(v) * 0.06);
    for (let i = 0; i < 4; i++) {
      veh.setWheelEngineForce(i, i < 2 ? -engine : 0);  // Rapier の車は力を負にすると +X に進む
      veh.setWheelBrake(i, brake);
      veh.setWheelSteering(i, i < 2 ? -steer * maxSteer : 0);
    }
    acc += dt;
    while (acc >= 1 / 60) { veh.updateVehicle(1 / 60); world.step(); acc -= 1 / 60; }
    const t = body.translation(), q = body.rotation();
    if (Math.hypot(t.x - win.cx, t.z - win.cz) > REBUILD) buildWindow(t.x, t.z);
    if (t.y < place.groundAt(t.x, t.z) - 5) uprightCar(); // 地面の下に落ちたら戻す
    qv.set(q.x, q.y, q.z, q.w);
    upv.set(0, 1, 0).applyQuaternion(qv);
    st.upsideT = upv.y < 0.3 && Math.abs(v) < 1 ? st.upsideT + dt : 0;
    if (st.upsideT > 2) { uprightCar(); st.upsideT = 0; }
    // 見た目
    car.position.set(t.x, t.y, t.z).add(upv.clone().multiplyScalar(MESH_Y));
    car.quaternion.copy(qv);
    const W = car.userData.wheels;
    for (let i = 0; i < 4; i++) {
      const L = veh.wheelSuspensionLength(i) ?? REST;
      W[i].position.set(WHEELS[i][0], -MESH_Y - L, WHEELS[i][1] * 0.98);
      W[i].rotation.set(0, veh.wheelSteering(i) ?? 0, 0);
      W[i].children[0].rotation.z = -(veh.wheelRotation(i) ?? 0);
    }
    meter.textContent = `${Math.round(Math.abs(v) * 3.6)} km/h`;
    // カメラ: 車の後ろを追う。見回しは離すと戻る
    fwd.set(1, 0, 0).applyQuaternion(qv);
    const carYaw = Math.atan2(-fwd.z, fwd.x); // +X から見た向き
    if (ptrs.size === 0) st.look *= Math.max(0, 1 - dt * 1.5);
    const target = carYaw + st.look;
    let dy = ((target - st.camYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    st.camYaw += dy * Math.min(1, dt * 3);
    const pitch = 0.36, d = st.dist;
    const bx = -Math.cos(st.camYaw), bz = Math.sin(st.camYaw);
    let dd = d;
    for (let s = 2; s < d; s += 1) {
      if (place.surfaceAt(t.x + bx * s * Math.cos(pitch), t.z + bz * s * Math.cos(pitch)) > t.y + 1.2 + Math.sin(pitch) * s - 0.5) { dd = Math.max(3.5, s - 1); break; }
    }
    camera.position.set(t.x + bx * dd * Math.cos(pitch), t.y + 1.2 + Math.sin(pitch) * dd, t.z + bz * dd * Math.cos(pitch));
    camera.lookAt(t.x, t.y + 1, t.z);
    view.x = t.x; view.z = t.z; view.y = t.y;
  }

  /** 歩いている間、車の近くなら「乗る」、遠ければ「車を呼ぶ」を出す。歩き始めに遠ければ近くに回す */
  let wasWalking = false;
  function watch(me) {
    const d = Math.hypot(me.x - st.parked.x, me.z - st.parked.z);
    if (!wasWalking && d > 40) park(me.x, me.z, me.yaw + Math.PI / 2);
    wasWalking = walker.active;
    if (!rideBtn.textContent.includes('…')) rideBtn.textContent = d < 5 ? '🚗 乗る' : '🚗 車を呼ぶ';
    rideBtn.style.display = walker.active && (d < 5 || d > 40) ? 'block' : 'none';
    if (d < 40) preloadSoon();
  }
  let pre = false;
  function preloadSoon() { if (!pre) { pre = true; (window.requestIdleCallback ?? setTimeout)(() => ensurePhysics()); } }

  return {
    get active() { return st.active; },
    park, enter, exit, step, watch,
    debug: () => world && { stick: { ...stick }, v: veh.currentVehicleSpeed(), p: body.translation(), contact: [0, 1, 2, 3].map((i) => veh.wheelIsInContact(i)), parked: st.parked }, preload: () => ensurePhysics(),
  };
}
