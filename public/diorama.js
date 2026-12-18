// 箱庭ビュー。いま立っている所のまわり(200m/400m四方)を切り出して、
// 斜め上から平行投影で見下ろす。地面の切り口には土の断面をつけて模型に見せる。
//
// 考え方:
// - **建物は切らない。** 地面・道路・水・人などはクリッピング平面で箱の縁で切るが、
//   建物まで切ると中が空洞の箱が縁に並ぶ。建物は「重心が箱の内側にあるものだけ
//   丸ごと描く」をシェーダで行う(addBuildings が頂点に重心 ctr を持たせている)。
// - クリッピング平面は入るときに全マテリアルへ配り、出るときに外す。
//   切り替えの瞬間だけシェーダの作り直しが走る(毎フレームは何もしない)。
// - 断面の地層は**絵**。実際の地質ではない(凡例にそう書く)。
import * as THREE from './lib/three.module.js';

/** 建物マテリアルに「箱の外の建物を捨てる」処理を足すための共有ユニフォーム。 */
export const DIO_U = {
  uDio: { value: 0 },
  uBox: { value: new THREE.Vector4(0, 0, 0, 0) },   // minx, minz, maxx, maxz
};

/**
 * 建物用マテリアル(Lambert / Depth)に重心の判定を差し込む。
 * 頂点属性 ctr(vec2) = その建物の重心(x,z)が要る。
 */
export function patchBuildingMaterial(mat) {
  mat.userData.noClip = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uDio = DIO_U.uDio;
    sh.uniforms.uBox = DIO_U.uBox;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 ctr;\nvarying vec2 vCtr;')
      .replace('void main() {', 'void main() {\n  vCtr = ctr;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>',
        '#include <common>\nuniform float uDio;\nuniform vec4 uBox;\nvarying vec2 vCtr;')
      .replace('void main() {',
        'void main() {\n  if (uDio > 0.5 && (vCtr.x < uBox.x || vCtr.x > uBox.z ||' +
        ' vCtr.y < uBox.y || vCtr.y > uBox.w)) discard;');
  };
  // 同じソースの別マテリアルとキャッシュを取り違えないように
  mat.customProgramCacheKey = () => 'dio-bldg';
  return mat;
}

/** 断面の地層(絵)。上から赤土・琉球石灰岩・泥岩(クチャ)。1枚 = 深さ 24m。 */
function strataTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const band = (y0, y1, col) => { g.fillStyle = col; g.fillRect(0, y0, 64, y1 - y0); };
  band(0, 30, '#9a5a3c');      // 赤土(島尻マージ)
  band(30, 120, '#d8c9a3');    // 琉球石灰岩
  band(120, 256, '#8d9294');   // 泥岩(クチャ)
  // 石灰岩の孔と泥岩の筋。描いた質感にする(乱数は固定の式で)
  for (let i = 0; i < 140; i++) {
    const x = (i * 37) % 64, y = 34 + ((i * 53) % 84);
    g.fillStyle = 'rgba(120,100,70,.35)';
    g.fillRect(x, y, 2 + (i % 3), 1 + (i % 2));
  }
  for (let y = 128; y < 256; y += 9) { band(y, y + 1, 'rgba(60,66,70,.35)'); }
  // 境目の線
  band(29, 31, 'rgba(60,40,30,.45)');
  band(119, 121, 'rgba(60,60,60,.4)');
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const VIEWS = {
  cinematic: { el: 0.56, spin: true, label: 'シネマティック' },
  iso:       { el: 0.6155, spin: false, label: 'ななめ' },
  low:       { el: 0.30, spin: false, label: '低め' },
  top:       { el: 1.52, spin: false, label: '真上' },
};

/**
 * ctx: { scene, renderer, sun, sky, player, groundAt, waterAt, bstore,
 *        stations, onEnter(), shadowRange }
 */
export function createDiorama(ctx) {
  const { scene, renderer, sun, sky, player, groundAt, waterAt, bstore } = ctx;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  const planes = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), 0),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), 0),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), 0),
    // 台座の底より下を捨てる。無いと標高0mの海面が箱の形に切られて、
    // 台座のはるか下に青い四角として浮かぶ(高台の石嶺で実際に出た)
    new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
  ];
  const strata = strataTexture();
  const skirtMat = new THREE.MeshLambertMaterial({ map: strata, side: THREE.DoubleSide });
  skirtMat.userData.noClip = true;
  const waterMat = new THREE.MeshLambertMaterial({ color: 0x4f8fb0, side: THREE.DoubleSide });
  waterMat.userData.noClip = true;
  const paper = new THREE.Color(0xf1ece0);

  const S = {
    on: false, cx: 0, cz: 0, size: 200, az: 0.8, el: 0.56, zoom: 1, spin: true,
    view: 'cinematic',
  };
  let skirt = null;
  let saved = null;           // 入る前の状態(戻すため)
  const clipped = [];         // planes を配ったマテリアル

  const panel = document.getElementById('dio');
  const $ = (id) => document.getElementById(id);

  function setBox() {
    const h = S.size / 2;
    planes[0].constant = -(S.cx - h);   //  x >= cx-h
    planes[1].constant = S.cx + h;      // -x >= -(cx+h)
    planes[2].constant = -(S.cz - h);
    planes[3].constant = S.cz + h;
    DIO_U.uBox.value.set(S.cx - h, S.cz - h, S.cx + h, S.cz + h);
  }

  /** 箱の4辺に、地表から下へ土の断面を立てる。水の上は水の帯にする。 */
  function buildSkirt() {
    if (skirt) { scene.remove(skirt); skirt.traverse((o) => o.geometry?.dispose()); }
    const h = S.size / 2, step = 2;
    let low = Infinity;
    for (let x = -h; x <= h; x += 10) for (let z = -h; z <= h; z += 10) {
      low = Math.min(low, groundAt(S.cx + x, S.cz + z));
    }
    const bottom = low - 14;
    planes[4].constant = -bottom;       //  y >= bottom
    const SV = [], SU = [], WV = [];
    const edges = [
      [[-h, -h], [h, -h]], [[h, -h], [h, h]], [[h, h], [-h, h]], [[-h, h], [-h, -h]],
    ];
    let u = 0;
    for (const [[x0, z0], [x1, z1]] of edges) {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / step);
      for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 1) / n;
        const ax = S.cx + x0 + (x1 - x0) * a, az = S.cz + z0 + (z1 - z0) * a;
        const bx = S.cx + x0 + (x1 - x0) * b, bz = S.cz + z0 + (z1 - z0) * b;
        const ga = groundAt(ax, az), gb = groundAt(bx, bz);
        const ua = u + (len * a) / 24, ub = u + (len * b) / 24;
        // 断面: v は地表からの深さで取る(地表が上下しても地層は地表に沿う)
        const va = 0, vb = 0;
        const da = (ga - bottom) / 24, db = (gb - bottom) / 24;
        SV.push(ax, ga, az, bx, bottom, bz, bx, gb, bz,
                ax, ga, az, ax, bottom, az, bx, bottom, bz);
        SU.push(ua, 1 - va, ub, 1 - db, ub, 1 - vb,
                ua, 1 - va, ua, 1 - da, ub, 1 - db);
        // 水面が地表より上なら、その間を水の帯で埋める
        const wa = waterAt(ax, az), wb = waterAt(bx, bz);
        if (wa !== null && wb !== null && (wa > ga + 0.05 || wb > gb + 0.05)) {
          const ta = Math.max(wa, ga), tb = Math.max(wb, gb);
          WV.push(ax, ta, az, bx, gb, bz, bx, tb, bz, ax, ta, az, ax, ga, az, bx, gb, bz);
        }
      }
      u += len / 24;
    }
    skirt = new THREE.Group();
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(SV, 3));
    sg.setAttribute('uv', new THREE.Float32BufferAttribute(SU, 2));
    sg.computeVertexNormals();
    skirt.add(new THREE.Mesh(sg, skirtMat));
    if (WV.length) {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute(WV, 3));
      wg.computeVertexNormals();
      skirt.add(new THREE.Mesh(wg, waterMat));
    }
    // 台座の底(真上・真下から覗いたときに穴が開かないように)
    const base = new THREE.Mesh(new THREE.PlaneGeometry(S.size, S.size), skirtMat);
    base.rotation.x = Math.PI / 2;
    base.position.set(S.cx, bottom, S.cz);
    skirt.add(base);
    scene.add(skirt);
    return { low, bottom };
  }

  function applyClip(on) {
    if (on) {
      clipped.length = 0;
      scene.traverse((o) => {
        if (!o.material || o === skirt) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m.userData?.noClip || m.clippingPlanes === planes) continue;
          m.clippingPlanes = planes;
          m.clipShadows = true;
          m.needsUpdate = true;
          clipped.push(m);
        }
      });
    } else {
      for (const m of clipped) { m.clippingPlanes = null; m.needsUpdate = true; }
      clipped.length = 0;
    }
  }

  /** 箱の中にあるものを数えて凡例に出す。 */
  function fillLegend(low) {
    const h = S.size / 2;
    let n = 0, tall = 0;
    for (const r of bstore) {
      const x = (r.minx + r.maxx) / 2, z = (r.minz + r.maxz) / 2;
      if (Math.abs(x - S.cx) <= h && Math.abs(z - S.cz) <= h) {
        n++;
        tall = Math.max(tall, r.top - groundAt(x, z));
      }
    }
    let high = -Infinity;
    for (let x = -h; x <= h; x += 10) for (let z = -h; z <= h; z += 10) {
      high = Math.max(high, groundAt(S.cx + x, S.cz + z));
    }
    // いちばん近い駅の名前を見出しに
    let best = null, bd = Infinity;
    for (const s of ctx.stations ?? []) {
      const d = Math.hypot(s.x - S.cx, s.z - S.cz);
      if (d < bd) { bd = d; best = s; }
    }
    $('dio-title').textContent = best && bd < 1800 ? `${best.name}駅 あたり` : '那覇のまち';
    $('dio-sub').textContent = best && bd < 1800
      ? `駅から ${Math.round(bd)} m ・ ${S.size} × ${S.size} m` : `${S.size} × ${S.size} m`;
    $('dio-n-bldg').textContent = `${n} 棟`;
    $('dio-n-tall').textContent = `${tall.toFixed(0)} m`;
    $('dio-n-elev').textContent = `${Math.max(0, low).toFixed(0)}〜${high.toFixed(0)} m`;
  }

  function rebuild() {
    setBox();
    const { low } = buildSkirt();
    fillLegend(low);
  }

  function setView(name) {
    const v = VIEWS[name];
    if (!v) return;
    S.view = name;
    S.el = v.el;
    S.spin = v.spin;
    for (const b of panel.querySelectorAll('[data-view]')) {
      b.classList.toggle('on', b.dataset.view === name);
    }
  }
  function setSize(sz) {
    S.size = sz;
    for (const b of panel.querySelectorAll('[data-size]')) {
      b.classList.toggle('on', Number(b.dataset.size) === sz);
    }
    if (S.on) rebuild();
  }

  function enter() {
    if (S.on) return;
    S.on = true;
    S.cx = player.x; S.cz = player.z;
    // いま向いている方向を奥にして見下ろす(前方は (-sin yaw, -cos yaw))
    S.az = player.yaw;
    S.zoom = 1;
    saved = {
      bg: scene.background, near: scene.fog?.near, far: scene.fog?.far,
      sky: sky.visible, local: renderer.localClippingEnabled,
      sh: { ...sun.shadow.camera },
    };
    scene.background = paper;
    if (scene.fog) { scene.fog.near = 1e6; scene.fog.far = 2e6; }
    sky.visible = false;
    renderer.localClippingEnabled = true;
    rebuild();
    applyClip(true);
    DIO_U.uDio.value = 1;
    document.body.classList.add('dio');
    ctx.onEnter?.();
  }

  function exit() {
    if (!S.on) return;
    S.on = false;
    DIO_U.uDio.value = 0;
    applyClip(false);
    if (skirt) { scene.remove(skirt); skirt.traverse((o) => o.geometry?.dispose()); skirt = null; }
    scene.background = saved.bg;
    if (scene.fog) { scene.fog.near = saved.near; scene.fog.far = saved.far; }
    sky.visible = saved.sky;
    renderer.localClippingEnabled = saved.local;
    const c = sun.shadow.camera, o = saved.sh;
    Object.assign(c, { left: o.left, right: o.right, top: o.top, bottom: o.bottom, far: o.far });
    c.updateProjectionMatrix();
    document.body.classList.remove('dio');
  }

  const toggle = () => (S.on ? exit() : enter());

  /** 毎フレーム(描く直前)に呼ぶ。カメラと太陽を箱に合わせる。 */
  function update(dt) {
    if (!S.on) return;
    // 霧は毎フレーム遠ざけ直す。他の処理(那覇のいまの天気など)が霧を戻すと、
    // 1500m 先から見ている模型が霧の色一色に塗りつぶされる(iPhone で実際に出た)
    if (scene.fog) { scene.fog.near = 1e6; scene.fog.far = 2e6; }
    sky.visible = false;
    if (S.spin) S.az += dt * 0.07;
    const aspect = innerWidth / innerHeight;
    // 箱の対角が画面に収まる大きさ。縦長の画面では横幅で決める
    const fit = S.size * 0.78 / S.zoom;
    const hh = aspect < 1 ? fit / aspect : fit;
    cam.left = -hh * aspect; cam.right = hh * aspect;
    cam.top = hh; cam.bottom = -hh;
    cam.updateProjectionMatrix();
    const gy = groundAt(S.cx, S.cz);
    const R = 1500;
    // 方位 az の「前方」の反対側(手前)から見る
    const dx = Math.sin(S.az) * Math.cos(S.el), dz = Math.cos(S.az) * Math.cos(S.el);
    cam.position.set(S.cx + dx * R, gy + Math.sin(S.el) * R, S.cz + dz * R);
    cam.up.set(0, 1, 0);
    if (S.el > 1.45) cam.up.set(-Math.sin(S.az), 0, -Math.cos(S.az));
    cam.lookAt(S.cx, gy, S.cz);
    // 影は箱ぜんぶに落とす
    const r = S.size * 0.75, c = sun.shadow.camera;
    if (c.right !== r) {
      Object.assign(c, { left: -r, right: r, top: r, bottom: -r, far: 1200 });
      c.updateProjectionMatrix();
    }
    sun.target.position.set(S.cx, gy, S.cz);
    sun.position.set(S.cx + 300, gy + 520, S.cz + 220);
    sun.target.updateMatrixWorld();
    // コンパス: 北(-Z)が画面のどちらに見えるか
    const n = $('dio-north');
    if (n) n.style.transform = `rotate(${(S.az * 180) / Math.PI}deg)`;
  }

  // ---------------------------------------------------------- 操作
  const el = renderer.domElement;
  const pts = new Map();
  let pinch0 = 0, zoom0 = 1;
  el.addEventListener('pointerdown', (e) => {
    if (!S.on) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = S.zoom;
    }
    S.spin = false;
  });
  addEventListener('pointermove', (e) => {
    if (!S.on || !pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId);
    const mx = e.clientX - p.x, my = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1) {
      S.az -= mx * 0.006;
      S.el = Math.max(0.12, Math.min(1.52, S.el + my * 0.004));
    } else if (pts.size === 2 && pinch0 > 0) {
      const [a, b] = [...pts.values()];
      S.zoom = Math.max(0.6, Math.min(6, zoom0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch0));
    }
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0; };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => {
    if (!S.on) return;
    e.preventDefault();
    S.zoom = Math.max(0.6, Math.min(6, S.zoom * Math.exp(-e.deltaY * 0.0015)));
  }, { passive: false });

  for (const b of panel.querySelectorAll('[data-view]')) {
    b.addEventListener('click', () => setView(b.dataset.view));
  }
  for (const b of panel.querySelectorAll('[data-size]')) {
    b.addEventListener('click', () => setSize(Number(b.dataset.size)));
  }
  $('dio-close')?.addEventListener('click', exit);
  setView('cinematic');

  return { state: S, cam, enter, exit, toggle, update, isOn: () => S.on, setView, setSize };
}
