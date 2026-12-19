// 新都心ふれあい動物園。
//
// 新都心公園(OSM の公園ポリゴン)の中で、建物・道路から離れた平らな所を探して
// 柵を 5 つ並べ、沖縄にゆかりのある動物を放す。動物は柵の中を歩き、ときどき
// 草を食べる。近づくと立ち止まってこちらを向き、はじめて会った種は紹介が出る。
//
// 動物の造形は Antigravity(agy)に契約(contracts/zoo-animals.md)を渡して
// 書かせる(zoo_agy.js)。まだ届いていなければ箱で組んだ仮の動物で動く。
import * as THREE from './lib/three.module.js';

const AGY = await import('./zoo_agy.js').then((m) => m.makeAnimal).catch(() => null);

export const ZOO_PARK = '新都心公園';

// 柵ごとの中身。n=頭数、spd=歩く速さ(m/s)、gait=脚の振りの速さ
const PENS = [
  { kind: 'horse', name: 'ヨナグニウマ', n: 2, spd: 0.9, gait: 5,
    note: '与那国島の在来馬。体高 120cm ほどの小さな馬で、日本在来馬 8 種のひとつ' },
  { kind: 'goat', name: 'ヤギ（ヒージャー）', n: 3, spd: 0.6, gait: 7,
    note: '沖縄では「ヒージャー」と呼ばれ、昔から家で飼われてきた身近な動物' },
  { kind: 'agu', name: 'アグー', n: 3, spd: 0.5, gait: 8,
    note: '琉球王朝の頃から沖縄で飼われてきた黒い在来豚。一時は 18 頭まで減った' },
  { kind: 'rabbit', name: 'ウサギ', n: 4, spd: 1.2, gait: 0,
    note: 'ふれあい広場の人気者。耳で体の熱を逃がしている' },
  { kind: 'kuina', name: 'ヤンバルクイナ', n: 2, spd: 0.8, gait: 10,
    note: '沖縄本島北部のやんばるだけにすむ飛べない鳥。国の天然記念物（ここは保護飼育の想定）' },
];
const PEN_W = 11, PEN_D = 9, GAP = 2.4;              // 柵 1 つの大きさと間隔(m)
const SITE_W = PENS.length * PEN_W + (PENS.length - 1) * GAP + 4, SITE_D = PEN_D + 8;

/** 仮の動物(agy の造形が届くまで)。原点=足の裏・前方 -Z・parts は契約と同じ */
export function makeAnimalMesh(kind) {
  let g = null;
  try { g = AGY ? AGY(kind) : null; } catch { g = null; }   // agy がまだ作っていない種は仮の箱
  return g ?? boxAnimal(kind);
}
function boxAnimal(kind) {
  const S = { horse: [0.5, 0.6, 1.5, 1.2, 0x8a5a33], goat: [0.35, 0.4, 0.8, 0.8, 0xf2f0ea],
    agu: [0.4, 0.35, 0.8, 0.55, 0x222222], rabbit: [0.18, 0.16, 0.3, 0.28, 0xf5f5f5],
    kuina: [0.14, 0.16, 0.26, 0.34, 0x3a3a3a] }[kind] ?? [0.5, 0.5, 1.2, 1.0, 0x9a8a70];
  const [w, h, l, H, col] = S;
  const m = new THREE.MeshLambertMaterial({ color: col });
  const g = new THREE.Group();
  const legLen = H - h;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m);
  body.position.y = legLen + h / 2; g.add(body);
  const head = new THREE.Group(); head.position.set(0, legLen + h * 0.8, -l / 2); g.add(head);
  const hm = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, h * 0.7, w * 0.9), m);
  hm.position.set(0, h * 0.2, -w * 0.4); head.add(hm);
  const leg = (x, z) => {
    const p = new THREE.Group(); p.position.set(x, legLen, z); g.add(p);
    const lm = new THREE.Mesh(new THREE.BoxGeometry(w * 0.2, legLen, w * 0.2),
      kind === 'kuina' ? new THREE.MeshLambertMaterial({ color: 0xd33a2a }) : m);
    lm.position.y = -legLen / 2; p.add(lm);
    return p;
  };
  if (kind === 'kuina') {
    g.userData.parts = { legL: leg(-w * 0.25, 0), legR: leg(w * 0.25, 0), head };
  } else {
    g.userData.parts = { legFL: leg(-w * 0.35, -l * 0.35), legFR: leg(w * 0.35, -l * 0.35),
      legBL: leg(-w * 0.35, l * 0.35), legBR: leg(w * 0.35, l * 0.35), head, tail: null };
  }
  return g;
}

/** 木の看板(文字の長さに合わせて縮める)。makeLabel は 512px 固定で長い名前が切れる */
export function signLabel(text, w, h) {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = Math.round(1024 * h / w);
  const c = cv.getContext('2d');
  c.fillStyle = '#6b4a2b'; c.fillRect(0, 0, cv.width, cv.height);
  c.strokeStyle = '#f3e6c8'; c.lineWidth = 10; c.strokeRect(14, 14, cv.width - 28, cv.height - 28);
  c.fillStyle = '#fff8e8';
  let fs = cv.height * 0.56;
  c.font = `bold ${fs}px "Hiragino Sans", sans-serif`;
  const tw = c.measureText(text).width;
  if (tw > cv.width * 0.88) { fs *= cv.width * 0.88 / tw; c.font = `bold ${fs}px "Hiragino Sans", sans-serif`; }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, cv.width / 2, cv.height / 2 + fs * 0.05);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }));
  s.scale.set(w, h, 1);
  return s;
}

export function createZoo(ctx) {
  const { groundAt, distToBuilding, onRoad, addSolid, say, getPlayer } = ctx;
  let site = null;          // { x0, z0, tile } 柵の並びの左上(北西)の角
  let group = null;
  const animals = [];
  const met = new Set(JSON.parse(localStorage.getItem('jouto-walk:zoo') ?? '[]'));

  function inRing(f, X, Z, x, z) {
    let inside = false;
    for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
      const ax = X(f[i]), az = Z(f[i + 1]), bx = X(f[j]), bz = Z(f[j + 1]);
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
    }
    return inside;
  }

  /** 公園の中で、柵の並び全体が収まる平らで空いた場所を探す */
  function findSite(t) {
    const parks = (t.data.parks ?? []).filter((p) => p.name === ZOO_PARK);
    if (!parks.length) return null;
    // いちばん大きい区画(芝生広場がある側)
    const area = (f) => { let a = 0; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) a += t.X(f[j]) * t.Z(f[i + 1]) - t.X(f[i]) * t.Z(f[j + 1]); return Math.abs(a / 2); };
    const park = parks.sort((a, b) => area(b.f) - area(a.f))[0];
    const xs = park.f.filter((_, i) => i % 2 === 0).map(t.X);
    const zs = park.f.filter((_, i) => i % 2 === 1).map(t.Z);
    const minx = Math.min(...xs), maxx = Math.max(...xs), minz = Math.min(...zs), maxz = Math.max(...zs);
    const cx = (minx + maxx) / 2, cz = (minz + maxz) / 2;
    let best = null, bestScore = Infinity;
    for (let x0 = minx; x0 + SITE_W < maxx; x0 += 4) {
      for (let z0 = minz; z0 + SITE_D < maxz; z0 += 4) {
        let ok = true, lo = Infinity, hi = -Infinity;
        for (let u = 0; u <= 1 && ok; u += 0.25) {
          for (let v = 0; v <= 1 && ok; v += 0.5) {
            const x = x0 + u * SITE_W, z = z0 + v * SITE_D;
            if (!inRing(park.f, t.X, t.Z, x, z) || onRoad(x, z) || distToBuilding(x, z, 8) < 6) ok = false;
            const y = groundAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y);
          }
        }
        if (!ok) continue;
        // 平らなほど・公園の真ん中に近いほど良い
        const score = (hi - lo) * 40 + Math.hypot(x0 + SITE_W / 2 - cx, z0 + SITE_D / 2 - cz) * 0.05;
        if (score < bestScore) { bestScore = score; best = { x0, z0 }; }
      }
    }
    return best;
  }

  const wood = new THREE.MeshLambertMaterial({ color: 0x9a7048 });
  const straw = new THREE.MeshLambertMaterial({ color: 0xd9c27a });
  const roofM = new THREE.MeshLambertMaterial({ color: 0xc4573a });   // 赤瓦の色

  /** 柵 1 区画: 杭と横木 2 段。手前(南)に入口は作らない(中へは入れない) */
  function buildPen(g, x0, z0, tag) {
    const posts = [];
    const add = (geo, mat, x, y, z, ry = 0) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry;
      m.castShadow = true; g.add(m); return m;
    };
    const postGeo = new THREE.BoxGeometry(0.12, 1.1, 0.12);
    const sides = [[x0, z0, x0 + PEN_W, z0], [x0 + PEN_W, z0, x0 + PEN_W, z0 + PEN_D],
      [x0 + PEN_W, z0 + PEN_D, x0, z0 + PEN_D], [x0, z0 + PEN_D, x0, z0]];
    for (const [ax, az, bx, bz] of sides) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 1.8);
      const yaw = Math.atan2(bx - ax, bz - az);
      for (let i = 0; i < n; i++) {
        const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
        posts.push(add(postGeo, wood, x, groundAt(x, z) + 0.55, z));
      }
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, gy = groundAt(mx, mz);
      for (const h of [0.45, 0.9]) add(new THREE.BoxGeometry(0.06, 0.1, L), wood, mx, gy + h, mz, yaw);
      addSolid(mx, mz, 0.2, L, yaw, gy + 1.0, tag);   // 跨げない高さの柵として登録
    }
    // 小屋(奥=北側)と、えさ箱
    const hx = x0 + PEN_W * 0.75, hz = z0 + 1.5, hy = groundAt(hx, hz);
    add(new THREE.BoxGeometry(2.6, 1.6, 2.0), wood, hx, hy + 0.8, hz);
    const roof = add(new THREE.ConeGeometry(2.1, 0.9, 4), roofM, hx, hy + 2.05, hz, Math.PI / 4);
    roof.scale.set(1, 1, 0.8);
    const fx = x0 + 2, fz = z0 + PEN_D - 1.5;
    add(new THREE.BoxGeometry(1.4, 0.35, 0.5), wood, fx, groundAt(fx, fz) + 0.25, fz);
    add(new THREE.BoxGeometry(1.2, 0.12, 0.35), straw, fx, groundAt(fx, fz) + 0.45, fz);
  }

  /** タイル t を建てるときに呼ぶ。新都心公園を含むタイルなら動物園を置く */
  function addTo(t) {
    if (site) return;
    const s = findSite(t);
    if (!s) return;
    site = { ...s, tile: t.key };
    group = new THREE.Group();
    const { x0, z0 } = s;
    PENS.forEach((P, k) => {
      const px = x0 + 2 + k * (PEN_W + GAP), pz = z0 + 2;
      buildPen(group, px, pz, t.key);
      // 看板(柵の手前)
      const lab = signLabel(P.name, 4.2, 0.9);
      lab.position.set(px + PEN_W / 2, groundAt(px + PEN_W / 2, pz + PEN_D) + 2.1, pz + PEN_D + 0.4);
      group.add(lab);
      for (let i = 0; i < P.n; i++) {
        const g = makeAnimalMesh(P.kind);
        g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        const a = {
          g, P, parts: g.userData.parts ?? {},
          box: [px + 1.2, pz + 3.4, px + PEN_W - 1.2, pz + PEN_D - 1.2],   // 小屋の前だけ歩く
          x: 0, z: 0, tx: 0, tz: 0, yaw: Math.random() * 6.28, ph: Math.random() * 6,
          wait: Math.random() * 3, graze: 0,
        };
        a.x = a.tx = a.box[0] + Math.random() * (a.box[2] - a.box[0]);
        a.z = a.tz = a.box[1] + Math.random() * (a.box[3] - a.box[1]);
        group.add(g);
        animals.push(a);
      }
    });
    // 入口のアーチ
    const ex = x0 + SITE_W / 2, ez = z0 + SITE_D, ey = groundAt(ex, ez);
    for (const sx of [-2.6, 2.6]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 0.3), wood);
      m.position.set(ex + sx, ey + 1.6, ez); group.add(m);
    }
    const arch = signLabel('新都心 ふれあい動物園', 7.2, 1.2);
    arch.position.set(ex, ey + 3.5, ez); group.add(arch);
    t.group.add(group);
    console.log(`[${t.key}] ふれあい動物園 ${animals.length} 頭 (${Math.round(ex)}, ${Math.round(ez)})`);
  }

  /** タイルを捨てるときに呼ぶ */
  function drop(key) {
    if (!site || site.tile !== key) return;
    site = null; group = null; animals.length = 0;      // 描画物は t.group と一緒に消える
  }

  function step(dt, now) {
    if (!site || !animals.length) return;
    const player = getPlayer();
    const d0 = Math.hypot(player.x - (site.x0 + SITE_W / 2), player.z - (site.z0 + SITE_D / 2));
    if (d0 > 260) return;                       // 遠くでは動かさない
    for (const a of animals) {
      const pd = stepAnimal(a, dt, now, player, groundAt);
      if (pd < 3.5 && !met.has(a.P.kind)) {
        met.add(a.P.kind);
        localStorage.setItem('jouto-walk:zoo', JSON.stringify([...met]));
        say(`${a.P.name} となかよくなった（${met.size}/${PENS.length}）— ${a.P.note}`);
      }
    }
  }


  /** 入口の前(歩きだす場所の候補)。まだ置いていなければ公園の中心の目安 */
  function entrance() {
    // 置く前(タイル未読込)は公園のおおよその中心。読んだあとで入口に移す
    return site ? { x: site.x0 + SITE_W / 2, z: site.z0 + SITE_D + 14 } : null;
  }

  return { addTo, drop, step, entrance, metCount: () => met.size, total: PENS.length };
}

function turn(cur, want, k) {
  let d = want - cur;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return cur + Math.max(-k, Math.min(k, d));
}

/**
 * 動物 1 頭を 1 フレーム進める。a = { g, P:{kind,spd,gait}, parts, box:[x0,z0,x1,z1],
 * x, z, tx, tz, yaw, ph, wait, graze }。プレイヤーまでの距離を返す。
 */
export function stepAnimal(a, dt, now, player, groundAt) {
  const pd = Math.hypot(player.x - a.x, player.z - a.z);
  let moving = false;
  if (pd < 4.5) {
    // 近くに来たら立ち止まって、こちらを向く
    a.yaw = turn(a.yaw, Math.atan2(-(player.x - a.x), -(player.z - a.z)), dt * 3);
  } else if (a.wait > 0) {
    a.wait -= dt;
    a.graze = Math.max(0, a.graze - dt);
  } else {
    const dx = a.tx - a.x, dz = a.tz - a.z, L = Math.hypot(dx, dz);
    if (L < 0.2) {
      // 着いた。ときどき草を食べてから次へ
      a.wait = 1.5 + Math.random() * 4;
      if (Math.random() < 0.6) a.graze = a.wait;
      const [x0, z0, x1, z1] = a.box;
      a.tx = x0 + Math.random() * (x1 - x0); a.tz = z0 + Math.random() * (z1 - z0);
    } else {
      a.yaw = turn(a.yaw, Math.atan2(-dx, -dz), dt * 2.5);   // 前方は -Z
      const v = Math.min(L, a.P.spd * dt);
      a.x += -Math.sin(a.yaw) * v; a.z += -Math.cos(a.yaw) * v;
      moving = true;
    }
  }
  a.ph += dt * (moving ? (a.P.gait || 9) : 0);
  const sw = moving ? Math.sin(a.ph) * 0.45 : 0;
  const p = a.parts;
  let hop = 0;
  if (a.P.kind === 'rabbit') {
    hop = moving ? Math.abs(Math.sin(a.ph * 0.9 + 1)) * 0.18 : 0;
    if (moving) a.ph += dt * 9;
    for (const k of ['legBL', 'legBR']) if (p[k]) p[k].rotation.x = moving ? -Math.abs(Math.sin(a.ph)) * 0.6 : 0;
  } else if (p.legL) {
    p.legL.rotation.x = sw; p.legR.rotation.x = -sw;
  } else if (p.legFL) {
    p.legFL.rotation.x = sw; p.legBR.rotation.x = sw; p.legFR.rotation.x = -sw; p.legBL.rotation.x = -sw;
  }
  if (p.head) p.head.rotation.x = a.graze > 0 ? 0.55 + Math.sin(now * 0.006 + a.ph) * 0.08 : 0;
  if (p.tail) p.tail.rotation.y = Math.sin(now * 0.004 + a.ph) * 0.4;
  if (p.trunk) p.trunk.rotation.x = Math.sin(now * 0.002 + a.ph) * 0.25;
  if (p.wingL && a.P.kind === 'eagle') {
    const f = Math.max(0, Math.sin(now * 0.0007 + a.ph)) > 0.97 ? Math.sin(now * 0.02) * 0.8 : 0;
    p.wingL.rotation.z = f; p.wingR.rotation.z = -f;
  }
  a.g.position.set(a.x, groundAt(a.x, a.z) + hop, a.z);
  a.g.rotation.y = a.yaw;
  return pd;
}
