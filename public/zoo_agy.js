import * as THREE from './lib/three.module.js';

const lambert = (color) => new THREE.MeshLambertMaterial({ color });

const PALETTES = {
  goat: null,
  horse: null,
  agu: null,
  rabbit: null,
  kuina: null,
  lion: null,
  whitelion: null,
  elephant: null,
  giraffe: null,
  hippo: null,
  jaguar: null,
  croc: null,
  otter: null,
  anteater: null,
  bear: null,
  yamaneko: null,
  eagle: null,
};

function getMats(kind) {
  if (PALETTES[kind]) return PALETTES[kind];
  const defs = {
    goat: { body: 0xf2efe6, beard: 0xd8d0bc, horn: 0x8a7b66, dark: 0x36312c, nose: 0xd2a298 },
    horse: { body: 0x8b4a24, mane: 0x221812, lower: 0x56321e },
    agu: { body: 0x222226, ear: 0x323036, snout: 0x5a4648, dark: 0x131316 },
    rabbit: { body: 0xc99a6e, white: 0xf6f3eb, pink: 0xe4ada8, eye: 0x221814 },
    kuina: { dark: 0x20221e, wing: 0x3b3526, white: 0xf0eee8, red: 0xd82820 },
    lion: { body: 0xd4a459, belly: 0xe4c48a, mane: 0x4b2a14, maneDark: 0x321a0b, nose: 0x2a1c18 },
    whitelion: { body: 0xf0ebe0, belly: 0xfaf7f0, mane: 0xdfd4be, maneDark: 0xcbbca0, nose: 0x4a3b34 },
    elephant: { body: 0x7c8085, dark: 0x5a5e63, tusk: 0xf0e9d6, eye: 0x1e1c1a },
    giraffe: { body: 0xf0dec0, spot: 0x9c4d21, mane: 0x4e2610, dark: 0x2b1e16 },
    hippo: { body: 0x6f6270, snout: 0x8b747e, mouth: 0x4c2a32, dark: 0x2b242c },
    jaguar: { body: 0xe6a82e, belly: 0xf6e6c2, spot: 0x1b1714 },
    croc: { body: 0x385032, belly: 0xb2ac7e, ridge: 0x22331f, eye: 0xd4b63c },
    otter: { body: 0x6b4c35, face: 0xe6dfd0, belly: 0x9c8268, dark: 0x221a16 },
    anteater: { body: 0x7a6c5d, stripe: 0x1c1917, white: 0xebe6da, tail: 0x5d5146, claw: 0xd8cfb8 },
    bear: { body: 0x1e1e22, crescent: 0xf4f2ea, snout: 0x4c423b, dark: 0x0f0f12 },
    yamaneko: { body: 0x8c7b64, belly: 0xcfc3ae, spot: 0x362b22, white: 0xf3efe6 },
    eagle: { body: 0x3d281b, dark: 0x201510, yellow: 0xf0c428, white: 0xf2eee4 },
  };
  const mats = {};
  for (const [k, hex] of Object.entries(defs[kind])) mats[k] = lambert(hex);
  PALETTES[kind] = mats;
  return mats;
}

function add(parent, geo, mat, pos = [0, 0, 0], rot = null, scale = null) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function pivot(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function makeSimpleLeg(parent, x, pivotY, z, topR, botR, hoofR, hoofH, over, legMat, hoofMat) {
  const g = pivot(parent, x, pivotY, z);
  const legH = pivotY - hoofH + over;
  add(g, new THREE.CylinderGeometry(topR, botR, legH, 8), legMat, [0, over - legH / 2, 0]);
  add(g, new THREE.CylinderGeometry(botR, hoofR, hoofH, 8), hoofMat, [0, -pivotY + hoofH / 2, 0]);
  return g;
}

function makeHorseLeg(parent, x, pivotY, z, topR, midR, botR, hoofR, lowerH, hoofH, over, m) {
  const g = pivot(parent, x, pivotY, z);
  const upperH = pivotY - lowerH - hoofH + over;
  add(g, new THREE.CylinderGeometry(topR, midR, upperH, 8), m.body, [0, over - upperH / 2, 0]);
  add(g, new THREE.CylinderGeometry(midR, botR, lowerH, 8), m.lower, [0, -pivotY + hoofH + lowerH / 2, 0]);
  add(g, new THREE.CylinderGeometry(botR, hoofR, hoofH, 8), m.mane, [0, -pivotY + hoofH / 2, 0]);
  return g;
}

// 1. ヤギ（ヒージャー）: 体高 ~0.82m, メッシュ 22個
function buildGoat(m) {
  const g = new THREE.Group();
  // 胴体
  add(g, new THREE.CapsuleGeometry(0.145, 0.40, 6, 10), m.body, [0, 0.45, 0], [Math.PI / 2, 0, 0], [0.88, 1, 1.05]);
  add(g, new THREE.SphereGeometry(0.135, 8, 6), m.body, [0, 0.46, -0.24], null, [0.88, 1, 0.95]);

  // 四肢（付け根 y=0.36 は胴体下端 0.30 より内側、底面 y=0）
  const legFL = makeSimpleLeg(g, -0.085, 0.36, -0.21, 0.036, 0.025, 0.030, 0.06, 0.05, m.body, m.dark);
  const legFR = makeSimpleLeg(g, 0.085, 0.36, -0.21, 0.036, 0.025, 0.030, 0.06, 0.05, m.body, m.dark);
  const legBL = makeSimpleLeg(g, -0.085, 0.36, 0.20, 0.044, 0.025, 0.030, 0.06, 0.05, m.body, m.dark);
  const legBR = makeSimpleLeg(g, 0.085, 0.36, 0.20, 0.044, 0.025, 0.030, 0.06, 0.05, m.body, m.dark);

  // 首・頭（首付け根を原点に）
  const head = pivot(g, 0, 0.50, -0.24);
  add(head, new THREE.CylinderGeometry(0.062, 0.085, 0.28, 8), m.body, [0, 0.09, -0.05], [-0.52, 0, 0]);
  add(head, new THREE.SphereGeometry(0.088, 10, 8), m.body, [0, 0.24, -0.14], null, [0.85, 0.95, 1.1]);
  add(head, new THREE.CylinderGeometry(0.034, 0.058, 0.15, 8), m.body, [0, 0.21, -0.24], [-Math.PI / 2 - 0.22, 0, 0]);
  add(head, new THREE.SphereGeometry(0.028, 8, 6), m.nose, [0, 0.195, -0.315]);
  // あごひげ
  add(head, new THREE.ConeGeometry(0.034, 0.13, 6), m.beard, [0, 0.115, -0.255], [Math.PI, 0, 0]);
  // 短い角・立った耳・目
  const hornGeo = new THREE.ConeGeometry(0.020, 0.13, 6);
  const earGeo = new THREE.ConeGeometry(0.024, 0.11, 6);
  const eyeGeo = new THREE.SphereGeometry(0.014, 6, 6);
  for (const s of [-1, 1]) {
    add(head, hornGeo, m.horn, [s * 0.038, 0.34, -0.125], [0.45, 0, -s * 0.18]);
    add(head, earGeo, m.body, [s * 0.082, 0.295, -0.115], [0.15, 0, -s * 0.70], [0.85, 1, 0.45]);
    add(head, eyeGeo, m.dark, [s * 0.068, 0.255, -0.19]);
  }

  // 短く立った尾
  const tail = pivot(g, 0, 0.54, 0.30);
  add(tail, new THREE.ConeGeometry(0.032, 0.13, 6), m.body, [0, 0.04, 0.045], [0.65, 0, 0]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 2. ヨナグニウマ（与那国馬）: 体高 ~1.225m, メッシュ 27個
function buildHorse(m) {
  const g = new THREE.Group();
  // 太く深いずんぐりした胴体（下端 y=0.38、背中上端 y=0.98）
  add(g, new THREE.CapsuleGeometry(0.28, 0.54, 6, 12), m.body, [0, 0.68, 0], [Math.PI / 2, 0, 0], [0.95, 1, 1.07]);
  add(g, new THREE.SphereGeometry(0.275, 10, 8), m.body, [0, 0.695, -0.32], null, [0.94, 1.03, 0.96]);
  add(g, new THREE.SphereGeometry(0.28, 10, 8), m.body, [0, 0.70, 0.31], null, [0.96, 1.03, 0.98]);

  // 短く太い四肢（付け根 y=0.48 は胴体下端 0.38 より十分内側、上端 y=0.60 まで埋込、底面 y=0）
  const legFL = makeHorseLeg(g, -0.14, 0.48, -0.31, 0.085, 0.058, 0.048, 0.060, 0.18, 0.065, 0.12, m);
  const legFR = makeHorseLeg(g, 0.14, 0.48, -0.31, 0.085, 0.058, 0.048, 0.060, 0.18, 0.065, 0.12, m);
  const legBL = makeHorseLeg(g, -0.14, 0.48, 0.30, 0.094, 0.062, 0.048, 0.060, 0.18, 0.065, 0.12, m);
  const legBR = makeHorseLeg(g, 0.14, 0.48, 0.30, 0.094, 0.062, 0.048, 0.060, 0.18, 0.065, 0.12, m);

  // 太めの首・頭・たてがみ
  const head = pivot(g, 0, 0.78, -0.38);
  add(head, new THREE.CylinderGeometry(0.118, 0.195, 0.40, 8), m.body, [0, 0.13, -0.085], [-0.56, 0, 0]);
  add(head, new THREE.BoxGeometry(0.072, 0.40, 0.13), m.mane, [0, 0.185, 0.0], [-0.56, 0, 0]);
  add(head, new THREE.ConeGeometry(0.050, 0.15, 6), m.mane, [0, 0.37, -0.22], [-1.2, 0, 0]);
  add(head, new THREE.SphereGeometry(0.122, 10, 8), m.body, [0, 0.325, -0.21], null, [0.88, 0.98, 1.15]);
  add(head, new THREE.CylinderGeometry(0.060, 0.094, 0.25, 8), m.body, [0, 0.245, -0.35], [-Math.PI / 2 - 0.48, 0, 0]);
  add(head, new THREE.SphereGeometry(0.062, 8, 6), m.lower, [0, 0.185, -0.46], null, [0.95, 0.85, 0.9]);
  const earGeo = new THREE.ConeGeometry(0.030, 0.115, 6);
  const eyeGeo = new THREE.SphereGeometry(0.019, 6, 6);
  for (const s of [-1, 1]) {
    add(head, earGeo, m.body, [s * 0.072, 0.45, -0.175], [-0.1, 0, -s * 0.18]);
    add(head, eyeGeo, m.mane, [s * 0.096, 0.335, -0.265]);
  }

  // 黒っぽい豊かな尾（付け根 pivot は尻球表面より内側、±0.3 振っても離れず1本につながる）
  const tail = pivot(g, 0, 0.83, 0.50);
  add(tail, new THREE.CylinderGeometry(0.045, 0.062, 0.20, 8), m.mane, [0, -0.06, 0.045], [-0.72, 0, 0]);
  add(tail, new THREE.CapsuleGeometry(0.066, 0.34, 6, 8), m.mane, [0, -0.295, 0.125], [-0.08, 0, 0], [0.92, 1, 1]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 3. アグー（沖縄の在来豚）: 体高 ~0.565m, メッシュ 21個
function buildAgu(m) {
  const g = new THREE.Group();
  // 黒い胴体＋少し丸い背中
  add(g, new THREE.CapsuleGeometry(0.19, 0.36, 8, 12), m.body, [0, 0.34, 0.02], [Math.PI / 2, 0, 0], [1.02, 1, 1.02]);
  add(g, new THREE.SphereGeometry(0.205, 10, 8), m.body, [0, 0.365, -0.02], null, [0.95, 0.98, 1.35]);

  // 短い四肢（付け根 y=0.22 は胴体下端 0.145 より内側、底面 y=0）
  const legFL = makeSimpleLeg(g, -0.115, 0.22, -0.20, 0.056, 0.036, 0.042, 0.045, 0.05, m.body, m.dark);
  const legFR = makeSimpleLeg(g, 0.115, 0.22, -0.20, 0.056, 0.036, 0.042, 0.045, 0.05, m.body, m.dark);
  const legBL = makeSimpleLeg(g, -0.115, 0.22, 0.21, 0.064, 0.036, 0.042, 0.045, 0.05, m.body, m.dark);
  const legBR = makeSimpleLeg(g, 0.115, 0.22, 0.21, 0.064, 0.036, 0.042, 0.045, 0.05, m.body, m.dark);

  // 頭・豚鼻・前に垂れた耳
  const head = pivot(g, 0, 0.36, -0.27);
  add(head, new THREE.SphereGeometry(0.155, 10, 8), m.body, [0, 0.01, -0.09], null, [0.95, 0.96, 1.1]);
  add(head, new THREE.CylinderGeometry(0.058, 0.092, 0.11, 10), m.body, [0, -0.04, -0.25], [-Math.PI / 2 - 0.12, 0, 0]);
  add(head, new THREE.CylinderGeometry(0.056, 0.056, 0.028, 10), m.snout, [0, -0.048, -0.305], [-Math.PI / 2 - 0.12, 0, 0], [1.12, 1, 0.85]);
  const nostrilGeo = new THREE.SphereGeometry(0.012, 6, 6);
  const earGeo = new THREE.SphereGeometry(0.076, 8, 6);
  const eyeGeo = new THREE.SphereGeometry(0.015, 6, 6);
  for (const s of [-1, 1]) {
    add(head, nostrilGeo, m.dark, [s * 0.022, -0.048, -0.318]);
    // 前下方へ大きく垂れる耳
    add(head, earGeo, m.ear, [s * 0.10, 0.055, -0.16], [-0.68, 0, -s * 0.55], [0.85, 0.26, 1.35]);
    add(head, eyeGeo, m.dark, [s * 0.105, 0.02, -0.19]);
  }

  // 短い尾
  const tail = pivot(g, 0, 0.39, 0.34);
  add(tail, new THREE.CylinderGeometry(0.014, 0.022, 0.12, 6), m.body, [0, -0.03, 0.04], [0.85, 0, 0]);
  add(tail, new THREE.SphereGeometry(0.022, 6, 6), m.body, [0, -0.07, 0.09]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 4. ウサギ: 体高 ~0.29m（耳を除く）, メッシュ 20個
function buildRabbit(m) {
  const g = new THREE.Group();
  // 丸い胴体と白い胸
  add(g, new THREE.SphereGeometry(0.115, 10, 8), m.body, [0, 0.135, 0.015], null, [0.88, 0.88, 1.32]);
  add(g, new THREE.SphereGeometry(0.072, 8, 6), m.white, [0, 0.115, -0.105], null, [0.95, 0.9, 0.85]);

  // 前脚（付け根 y=0.10, 底面 y = 0.10 - 0.085 - 0.020*0.75 = 0）
  const frontLegGeo = new THREE.CylinderGeometry(0.022, 0.018, 0.10, 8);
  const frontPawGeo = new THREE.SphereGeometry(0.020, 8, 6);
  const makeFront = (x) => {
    const leg = pivot(g, x, 0.10, -0.105);
    add(leg, frontLegGeo, m.body, [0, -0.035, 0]);
    add(leg, frontPawGeo, m.body, [0, -0.085, -0.012], null, [0.95, 0.75, 1.35]);
    return leg;
  };
  // 後脚（大きな腿と長い足先、底面 y = 0.11 - 0.092 - 0.030*0.60 = 0）
  const thighGeo = new THREE.SphereGeometry(0.068, 8, 6);
  const hindFootGeo = new THREE.SphereGeometry(0.030, 8, 6);
  const makeHind = (x) => {
    const leg = pivot(g, x, 0.11, 0.075);
    add(leg, thighGeo, m.body, [0, -0.015, 0.01], null, [0.75, 1.05, 1.15]);
    add(leg, hindFootGeo, m.body, [0, -0.092, -0.035], null, [0.85, 0.60, 2.0]);
    return leg;
  };
  const legFL = makeFront(-0.058);
  const legFR = makeFront(0.058);
  const legBL = makeHind(-0.082);
  const legBR = makeHind(0.082);

  // 頭・長い耳
  const head = pivot(g, 0, 0.185, -0.115);
  add(head, new THREE.SphereGeometry(0.078, 10, 8), m.body, [0, 0.035, -0.055], null, [0.92, 0.95, 1.12]);
  add(head, new THREE.SphereGeometry(0.044, 8, 6), m.body, [0, 0.012, -0.125], null, [1.15, 0.85, 0.85]);
  add(head, new THREE.SphereGeometry(0.014, 6, 6), m.pink, [0, 0.022, -0.160]);
  const earOutGeo = new THREE.CapsuleGeometry(0.022, 0.135, 6, 8);
  const earInGeo = new THREE.CapsuleGeometry(0.014, 0.105, 4, 6);
  const eyeGeo = new THREE.SphereGeometry(0.014, 6, 6);
  for (const s of [-1, 1]) {
    add(head, earOutGeo, m.body, [s * 0.038, 0.175, -0.035], [0.22, 0, -s * 0.18], [0.85, 1, 0.45]);
    add(head, earInGeo, m.pink, [s * 0.038, 0.170, -0.044], [0.22, 0, -s * 0.18], [0.85, 1, 0.35]);
    add(head, eyeGeo, m.eye, [s * 0.062, 0.048, -0.105]);
  }

  // 白くて丸い尾
  const tail = pivot(g, 0, 0.145, 0.155);
  add(tail, new THREE.SphereGeometry(0.052, 8, 8), m.white, [0, 0.01, 0.035]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 5. ヤンバルクイナ: 体高 ~0.33m, メッシュ 23個
function buildKuina(m) {
  const g = new THREE.Group();
  // ずんぐりした胴体（お尻を少し上げた姿勢）
  const body = pivot(g, 0, 0.165, 0.01);
  body.rotation.x = -0.18;
  add(body, new THREE.SphereGeometry(0.088, 10, 8), m.dark, [0, 0, 0], null, [0.88, 0.92, 1.38]);
  // 飛ばない鳥の小さな翼・短い尾
  const wingGeo = new THREE.SphereGeometry(0.072, 8, 6);
  for (const s of [-1, 1]) {
    add(body, wingGeo, m.wing, [s * 0.068, 0.01, 0.015], null, [0.35, 0.72, 1.35]);
  }
  add(body, new THREE.ConeGeometry(0.032, 0.085, 6), m.dark, [0, 0.042, 0.132], [0.95, 0, 0]);
  // 腹の白い横縞 4本（胸〜両脇腹に沿う楕円バンド）
  const stripeGeo = new THREE.CylinderGeometry(1, 1, 0.011, 12);
  const stripes = [
    [0.005, -0.028, 0.081, 0.095],
    [-0.018, -0.030, 0.079, 0.092],
    [-0.041, -0.026, 0.071, 0.082],
    [-0.062, -0.020, 0.054, 0.062],
  ];
  for (const [sy, sz, rx, rz] of stripes) {
    add(body, stripeGeo, m.white, [0, sy, sz], null, [rx, 1, rz]);
  }

  // 赤い二本脚（付け根 y=0.125 は胴体内部、底面 y = 0.125 - 0.120 - 0.005 = 0）
  const upperGeo = new THREE.CylinderGeometry(0.022, 0.014, 0.045, 8);
  const shinGeo = new THREE.CylinderGeometry(0.011, 0.009, 0.105, 8);
  const toeFGeo = new THREE.BoxGeometry(0.036, 0.010, 0.052);
  const toeBGeo = new THREE.BoxGeometry(0.014, 0.010, 0.026);
  const makeLeg = (x) => {
    const leg = pivot(g, x, 0.125, 0.015);
    add(leg, upperGeo, m.dark, [0, -0.01, 0]);
    add(leg, shinGeo, m.red, [0, -0.070, 0]);
    add(leg, toeFGeo, m.red, [0, -0.120, -0.022]);
    add(leg, toeBGeo, m.red, [0, -0.120, 0.016]);
    return leg;
  };
  const legL = makeLeg(-0.042);
  const legR = makeLeg(0.042);

  // 首・頭・赤いくちばし
  const head = pivot(g, 0, 0.205, -0.085);
  add(head, new THREE.CylinderGeometry(0.030, 0.044, 0.09, 8), m.dark, [0, 0.035, -0.018], [-0.25, 0, 0]);
  add(head, new THREE.SphereGeometry(0.044, 10, 8), m.dark, [0, 0.085, -0.038], null, [0.92, 0.95, 1.12]);
  add(head, new THREE.ConeGeometry(0.020, 0.095, 8), m.red, [0, 0.075, -0.118], [-Math.PI / 2 - 0.08, 0, 0]);
  const cheekGeo = new THREE.BoxGeometry(0.012, 0.014, 0.042);
  const eyeGeo = new THREE.SphereGeometry(0.009, 6, 6);
  for (const s of [-1, 1]) {
    add(head, cheekGeo, m.white, [s * 0.038, 0.080, -0.028], [0.15, 0, 0]);
    add(head, eyeGeo, m.red, [s * 0.035, 0.094, -0.062]);
  }

  g.userData.parts = { legL, legR, head };
  return g;
}

function makePawLeg(parent, x, pivotY, z, topR, botR, pawR, pawH, over, mat) {
  const g = pivot(parent, x, pivotY, z);
  const legH = pivotY - pawH * 0.5 + over;
  add(g, new THREE.CylinderGeometry(topR, botR, legH, 8), mat, [0, over - legH / 2, 0]);
  add(g, new THREE.SphereGeometry(pawR, 8, 6), mat, [0, -pivotY + pawH / 2, -pawR * 0.22], null, [1.0, pawH / (2 * pawR), 1.32]);
  return g;
}

function makeElephantLeg(parent, x, pivotY, z, topR, botR, footR, footH, over, m) {
  const g = pivot(parent, x, pivotY, z);
  const legH = pivotY - footH + over;
  add(g, new THREE.CylinderGeometry(topR, botR, legH, 10), m.body, [0, over - legH / 2, 0]);
  add(g, new THREE.CylinderGeometry(botR, footR, footH, 10), m.dark, [0, -pivotY + footH / 2, 0]);
  return g;
}

// 6. ライオン（オス） / 7. ホワイトライオン: 体高 ~1.18m, メッシュ 26個
function buildLion(m) {
  const g = new THREE.Group();
  // 長く低く厚い胴体（胸・腰を力強く）
  add(g, new THREE.CapsuleGeometry(0.235, 0.78, 6, 12), m.body, [0, 0.63, 0.04], [Math.PI / 2, 0, 0], [0.96, 1, 1.06]);
  add(g, new THREE.SphereGeometry(0.265, 10, 8), m.body, [0, 0.64, -0.44], null, [0.96, 1.06, 1.04]);
  add(g, new THREE.SphereGeometry(0.245, 10, 8), m.body, [0, 0.65, 0.48], null, [1.04, 1.02, 1.08]);

  // 低く太い四肢（付け根 y=0.49・埋込 0.16 は胸・尻球中心付近、底面 y=0）
  const legFL = makePawLeg(g, -0.140, 0.49, -0.44, 0.118, 0.072, 0.086, 0.095, 0.16, m.body);
  const legFR = makePawLeg(g, 0.140, 0.49, -0.44, 0.118, 0.072, 0.086, 0.095, 0.16, m.body);
  const legBL = makePawLeg(g, -0.132, 0.49, 0.47, 0.138, 0.070, 0.084, 0.095, 0.16, m.body);
  const legBR = makePawLeg(g, 0.132, 0.49, 0.47, 0.138, 0.070, 0.084, 0.095, 0.16, m.body);
  for (const leg of [legFL, legFR]) leg.children[0].scale.set(0.84, 1, 1.08);
  for (const leg of [legBL, legBR]) leg.children[0].scale.set(0.74, 1, 1.12);

  // 首・頭・豊かなたてがみ
  const head = pivot(g, 0, 0.76, -0.54);
  add(head, new THREE.SphereGeometry(0.285, 12, 10), m.mane, [0, 0.11, -0.08], null, [1.02, 1.10, 0.96]);
  add(head, new THREE.SphereGeometry(0.22, 10, 8), m.maneDark, [0, -0.11, -0.05], null, [0.95, 1.08, 0.88]);
  add(head, new THREE.SphereGeometry(0.245, 10, 8), m.maneDark, [0, 0.14, -0.02], null, [1.06, 1.04, 0.85]);
  add(head, new THREE.ConeGeometry(0.22, 0.42, 8), m.mane, [0, 0.08, 0.12], [1.38, 0, 0], [1.06, 1, 0.86]);
  add(head, new THREE.SphereGeometry(0.155, 10, 8), m.body, [0, 0.12, -0.25], null, [0.98, 0.96, 1.05]);
  add(head, new THREE.BoxGeometry(0.13, 0.10, 0.15), m.belly, [0, 0.065, -0.39]);
  add(head, new THREE.SphereGeometry(0.055, 8, 6), m.belly, [0, 0.015, -0.38], null, [1.0, 0.72, 1.15]);
  add(head, new THREE.SphereGeometry(0.036, 8, 6), m.nose, [0, 0.095, -0.465], null, [1.2, 0.85, 0.7]);
  const earGeo = new THREE.SphereGeometry(0.052, 8, 6);
  const eyeGeo = new THREE.SphereGeometry(0.020, 6, 6);
  for (const s of [-1, 1]) {
    add(head, earGeo, m.body, [s * 0.175, 0.285, -0.22], null, [0.95, 0.95, 0.55]);
    add(head, eyeGeo, m.nose, [s * 0.082, 0.155, -0.385]);
  }

  // 長い尾と先の房
  const tail = pivot(g, 0, 0.70, 0.69);
  add(tail, new THREE.CylinderGeometry(0.036, 0.026, 0.40, 8), m.body, [0, -0.10, 0.15], [-0.95, 0, 0]);
  add(tail, new THREE.CylinderGeometry(0.026, 0.022, 0.38, 8), m.body, [0, -0.373, 0.402], [-0.52, 0, 0]);
  add(tail, new THREE.SphereGeometry(0.062, 8, 6), m.maneDark, [0, -0.53, 0.52], [-0.95, 0, 0], [0.85, 1.42, 0.90]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 8. インドゾウ: 体高 ~2.74m, メッシュ 26個
function buildElephant(m) {
  const g = new THREE.Group();
  // 大きく丸い胴体（インドゾウの盛り上がった背中）
  add(g, new THREE.CapsuleGeometry(0.78, 1.05, 8, 12), m.body, [0, 1.82, 0.05], [Math.PI / 2, 0, 0], [0.96, 1, 1.08]);
  add(g, new THREE.SphereGeometry(0.79, 10, 8), m.body, [0, 1.93, -0.05], null, [0.95, 0.98, 1.25]);
  add(g, new THREE.SphereGeometry(0.68, 10, 8), m.body, [0, 1.78, -0.78], null, [0.98, 1.02, 0.92]);

  // 太い柱状の四肢（付け根 y=1.38 は胴体内部、底面 y=0）
  const legFL = makeElephantLeg(g, -0.43, 1.38, -0.72, 0.27, 0.22, 0.25, 0.14, 0.36, m);
  const legFR = makeElephantLeg(g, 0.43, 1.38, -0.72, 0.27, 0.22, 0.25, 0.14, 0.36, m);
  const legBL = makeElephantLeg(g, -0.42, 1.38, 0.72, 0.28, 0.21, 0.24, 0.14, 0.36, m);
  const legBR = makeElephantLeg(g, 0.42, 1.38, 0.72, 0.28, 0.21, 0.24, 0.14, 0.36, m);

  // 頭・盛り上がった額・斜め後ろに開く大きな耳・牙
  const head = pivot(g, 0, 2.02, -1.16);
  add(head, new THREE.CylinderGeometry(0.44, 0.52, 0.48, 10), m.body, [0, 0.02, -0.04], [-Math.PI / 2 + 0.15, 0, 0]);
  add(head, new THREE.SphereGeometry(0.52, 12, 10), m.body, [0, 0.12, -0.34], null, [0.96, 1.08, 1.02]);
  add(head, new THREE.SphereGeometry(0.36, 10, 8), m.body, [0, 0.40, -0.30], null, [1.06, 0.88, 0.92]);
  const earGeo = new THREE.SphereGeometry(0.53, 10, 8);
  const tuskGeo = new THREE.ConeGeometry(0.065, 0.62, 8);
  const eyeGeo = new THREE.SphereGeometry(0.042, 6, 6);
  for (const s of [-1, 1]) {
    add(head, earGeo, m.body, [s * 0.64, 0.06, -0.14], [0.10, -s * 0.86, -s * 0.16], [1.02, 1.04, 0.18]);
    add(head, tuskGeo, m.tusk, [s * 0.28, -0.22, -0.76], [-1.65, 0, s * 0.12]);
    add(head, eyeGeo, m.eye, [s * 0.42, 0.14, -0.62]);
  }

  // 太く垂れた長い鼻（上端は頭球内部に埋込、rotation.x ±0.4 で接地せず頭から離れない）
  const trunk = pivot(head, 0, 0.06, -0.52);
  add(trunk, new THREE.CylinderGeometry(0.31, 0.23, 0.80, 10), m.body, [0, -0.22, -0.16], [0.38, 0, 0]);
  add(trunk, new THREE.CylinderGeometry(0.23, 0.175, 0.55, 10), m.body, [0, -0.84, -0.34], [0.12, 0, 0]);
  add(trunk, new THREE.CylinderGeometry(0.175, 0.130, 0.50, 10), m.body, [0, -1.34, -0.36], [-0.05, 0, 0]);
  add(trunk, new THREE.CylinderGeometry(0.130, 0.095, 0.28, 8), m.body, [0, -1.70, -0.295], [-0.38, 0, 0]);

  // 細い尾と先の房
  const tail = pivot(g, 0, 1.88, 1.28);
  add(tail, new THREE.CylinderGeometry(0.036, 0.052, 0.78, 8), m.body, [0, -0.35, 0.14], [-0.24, 0, 0]);
  add(tail, new THREE.SphereGeometry(0.068, 8, 6), m.dark, [0, -0.76, 0.24], null, [0.85, 1.45, 0.85]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail, trunk };
  return g;
}

// 9. アミメキリン: 体高 ~4.70m（角先まで）, メッシュ 30個
function buildGiraffe(m) {
  const g = new THREE.Group();
  // 傾斜した胴体と高い肩のふくらみ
  add(g, new THREE.CapsuleGeometry(0.42, 0.72, 6, 12), m.body, [0, 2.18, 0.04], [Math.PI / 2 + 0.30, 0, 0], [0.84, 1, 1.08]);
  add(g, new THREE.SphereGeometry(0.44, 10, 8), m.body, [0, 2.38, -0.40], null, [0.84, 1.12, 1.02]);
  // 胴体の網目（6角柱3個を千鳥配置）
  const hexGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  const bodyRot = [0.30 - Math.PI / 6, 0, Math.PI / 2];
  const bodySpots = [
    [0.23, 0.755, 0.23, 0, 2.40, -0.42],
    [0.23, 0.710, 0.24, 0, 2.06, -0.02],
    [0.23, 0.690, 0.24, 0, 2.24, 0.38],
  ];
  for (const [rx, w, rz, sx, sy, sz] of bodySpots) {
    add(g, hexGeo, m.spot, [sx, sy, sz], bodyRot, [rx, w, rz]);
  }

  // 四肢（前膝 y=1.12m・後飛節 y=1.17m、そこから下の細い管骨と蹄、底面 y=0）
  const fUpGeo = new THREE.CylinderGeometry(0.145, 0.064, 1.22, 8);
  const fCanGeo = new THREE.CylinderGeometry(0.046, 0.036, 1.05, 8);
  const bUpGeo = new THREE.CylinderGeometry(0.178, 0.064, 1.12, 8);
  const bCanGeo = new THREE.CylinderGeometry(0.046, 0.036, 1.10, 8);
  const hoofGeo = new THREE.CylinderGeometry(0.038, 0.066, 0.12, 8);
  const makeFront = (x) => {
    const leg = pivot(g, x, 2.02, -0.42);
    add(leg, fUpGeo, m.body, [0, -0.29, 0.015], [-0.04, 0, 0], [0.76, 1, 1.08]);
    add(leg, fCanGeo, m.body, [0, -1.395, 0.028], [0.02, 0, 0], [0.82, 1, 1.04]);
    add(leg, hoofGeo, m.dark, [0, -1.96, 0.002], null, [0.82, 1, 1.28]);
    return leg;
  };
  const makeHind = (x) => {
    const leg = pivot(g, x, 1.90, 0.42);
    add(leg, bUpGeo, m.body, [0, -0.19, 0.050], [-0.27, 0, 0], [0.76, 1, 1.16]);
    add(leg, bCanGeo, m.body, [0, -1.25, 0.176], [0.02, 0, 0], [0.82, 1, 1.04]);
    add(leg, hoofGeo, m.dark, [0, -1.84, 0.146], null, [0.82, 1, 1.28]);
    return leg;
  };
  const legFL = makeFront(-0.19);
  const legFR = makeFront(0.19);
  const legBL = makeHind(-0.19);
  const legBR = makeHind(0.19);

  // 長い首・たてがみ・首網目3個・長い顔の頭・オシコーン2本・葉状の耳
  const head = pivot(g, 0, 2.58, -0.52);
  add(head, new THREE.CylinderGeometry(0.118, 0.270, 2.00, 10), m.body, [0, 0.78, -0.37], [-0.46, 0, 0], [0.76, 1, 1.10]);
  add(head, new THREE.BoxGeometry(0.052, 1.74, 0.105), m.mane, [0, 0.78, -0.21], [-0.51, 0, 0]);
  const neckSpots = [
    [0.190, 0.375, 0.215, 0, 0.38, -0.17],
    [0.175, 0.312, 0.190, 0, 0.82, -0.39],
    [0.160, 0.256, 0.162, 0, 1.25, -0.60],
  ];
  for (const [rx, w, rz, sx, sy, sz] of neckSpots) {
    add(head, hexGeo, m.spot, [sx, sy, sz], [-0.46, 0, Math.PI / 2], [rx, w, rz]);
  }
  add(head, new THREE.CylinderGeometry(0.092, 0.155, 0.52, 8, 1, false, Math.PI / 8), m.body, [0, 1.626, -0.913], [-Math.PI / 2 - 0.76, 0, 0], [0.98, 1, 0.86]);
  add(head, new THREE.SphereGeometry(0.093, 10, 8), m.body, [0, 1.447, -1.102], [-Math.PI / 2 - 0.76, 0, 0], [0.98, 1.24, 0.86]);
  const hornGeo = new THREE.CylinderGeometry(0.032, 0.021, 0.27, 6);
  const earGeo = new THREE.SphereGeometry(0.145, 8, 6);
  for (const s of [-1, 1]) {
    add(head, hornGeo, m.mane, [s * 0.056, 1.98, -0.81], [0.12, 0, -s * 0.07]);
    add(head, earGeo, m.body, [s * 0.220, 1.892, -0.735], [0.18, -s * 0.44, s * 0.56], [1.05, 0.45, 0.24]);
  }

  // 飛節丈まで垂れる尾と房
  const tail = pivot(g, 0, 2.22, 0.72);
  add(tail, new THREE.CylinderGeometry(0.026, 0.018, 0.96, 6), m.body, [0, -0.45, 0.07], [-0.14, 0, 0]);
  add(tail, new THREE.SphereGeometry(0.060, 8, 6), m.dark, [0, -1.03, 0.15], null, [0.85, 2.2, 0.85]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 10. カバ: 体高 ~1.44m, メッシュ 27個
function buildHippo(m) {
  const g = new THREE.Group();
  // 灰紫の樽のような大きな胴体と下腹
  add(g, new THREE.CapsuleGeometry(0.55, 0.96, 8, 12), m.body, [0, 0.86, 0], [Math.PI / 2, 0, 0], [1.06, 1, 1.04]);
  add(g, new THREE.SphereGeometry(0.52, 10, 8), m.snout, [0, 0.78, 0.02], null, [1.04, 0.90, 1.45]);

  // 短く太い四肢（付け根 y=0.48 は胴体内部、底面 y=0）
  const legFL = makeSimpleLeg(g, -0.32, 0.48, -0.56, 0.18, 0.145, 0.16, 0.08, 0.20, m.body, m.dark);
  const legFR = makeSimpleLeg(g, 0.32, 0.48, -0.56, 0.18, 0.145, 0.16, 0.08, 0.20, m.body, m.dark);
  const legBL = makeSimpleLeg(g, -0.32, 0.48, 0.56, 0.19, 0.145, 0.16, 0.08, 0.20, m.body, m.dark);
  const legBR = makeSimpleLeg(g, 0.32, 0.48, 0.56, 0.19, 0.145, 0.16, 0.08, 0.20, m.body, m.dark);

  // 大きな頭・四角い口と鼻先・小さな耳
  const head = pivot(g, 0, 0.90, -0.96);
  add(head, new THREE.CylinderGeometry(0.38, 0.46, 0.34, 10), m.body, [0, 0.02, -0.06], [-Math.PI / 2 + 0.08, 0, 0]);
  add(head, new THREE.SphereGeometry(0.36, 10, 8), m.body, [0, 0.14, -0.26], null, [1.08, 0.96, 1.05]);
  add(head, new THREE.BoxGeometry(0.56, 0.28, 0.54), m.body, [0, 0.08, -0.68]);
  add(head, new THREE.SphereGeometry(0.24, 10, 8), m.snout, [0, 0.08, -0.90], null, [1.26, 0.66, 0.68]);
  add(head, new THREE.BoxGeometry(0.48, 0.06, 0.46), m.mouth, [0, -0.07, -0.66]);
  add(head, new THREE.BoxGeometry(0.50, 0.14, 0.48), m.snout, [0, -0.14, -0.66]);
  const nostrilBumpGeo = new THREE.SphereGeometry(0.055, 8, 6);
  const nostrilGeo = new THREE.SphereGeometry(0.022, 6, 6);
  const eyeBumpGeo = new THREE.SphereGeometry(0.075, 8, 6);
  const eyeGeo = new THREE.SphereGeometry(0.036, 6, 6);
  const earGeo = new THREE.SphereGeometry(0.078, 8, 6);
  for (const s of [-1, 1]) {
    add(head, nostrilBumpGeo, m.body, [s * 0.14, 0.22, -0.84], null, [1.0, 0.72, 1.15]);
    add(head, nostrilGeo, m.dark, [s * 0.14, 0.23, -0.89]);
    add(head, eyeBumpGeo, m.body, [s * 0.21, 0.36, -0.40]);
    add(head, eyeGeo, m.dark, [s * 0.23, 0.37, -0.45]);
    add(head, earGeo, m.body, [s * 0.23, 0.45, -0.18], null, [0.78, 1.18, 0.52]);
  }

  // 短く平たい尾
  const tail = pivot(g, 0, 0.88, 0.96);
  add(tail, new THREE.ConeGeometry(0.055, 0.34, 6), m.body, [0, -0.14, 0.08], [Math.PI - 0.32, 0, 0], [1.15, 1, 0.55]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 11. ジャガー: 体高 ~0.73m, メッシュ 30個
function buildJaguar(m) {
  const g = new THREE.Group();
  // 低くがっしりした胴体
  add(g, new THREE.CapsuleGeometry(0.145, 0.56, 6, 10), m.body, [0, 0.44, 0.02], [Math.PI / 2, 0, 0], [0.92, 1, 1.02]);
  add(g, new THREE.SphereGeometry(0.165, 10, 8), m.body, [0, 0.46, -0.32], null, [0.96, 1.02, 1.02]);
  add(g, new THREE.SphereGeometry(0.155, 10, 8), m.body, [0, 0.45, 0.34], null, [0.94, 1.0, 1.08]);

  // 黒い斑点（両側面〜背中を千鳥に5個配置）
  const spotGeo = new THREE.SphereGeometry(1, 8, 6);
  const spots = [
    [0, 0.52, -0.30, 0.162, 0.048, 0.058],
    [0, 0.39, -0.16, 0.148, 0.044, 0.056],
    [0, 0.52, -0.02, 0.145, 0.048, 0.060],
    [0, 0.39, 0.14, 0.148, 0.044, 0.056],
    [0, 0.50, 0.32, 0.152, 0.048, 0.060],
  ];
  for (const [x, y, z, sx, sy, sz] of spots) {
    add(g, spotGeo, m.spot, [x, y, z], null, [sx, sy, sz]);
  }

  // 力強い猫科の四肢（前脚は肘折れ＋大足先、後脚は太い腿＋後ろ飛節＋前傾下腿、底面 y=0）
  const fUpGeo = new THREE.CapsuleGeometry(0.054, 0.165, 6, 10);
  const fLowGeo = new THREE.CylinderGeometry(0.056, 0.044, 0.24, 8);
  const fPawGeo = new THREE.SphereGeometry(0.052, 8, 6);
  const bUpGeo = new THREE.CapsuleGeometry(0.046, 0.24, 6, 10);
  const bLowGeo = new THREE.CylinderGeometry(0.044, 0.036, 0.175, 8);
  const bPawGeo = new THREE.SphereGeometry(0.048, 8, 6);
  const makeFront = (x) => {
    const leg = pivot(g, x, 0.42, -0.31);
    add(leg, fUpGeo, m.body, [-Math.sign(x) * 0.006, -0.052, 0.020], [-0.30, 0, 0], [0.94, 1, 1.24]);
    add(leg, fLowGeo, m.body, [0, -0.258, 0.037], [0.10, 0, 0], [0.88, 1, 1.06]);
    add(leg, fPawGeo, m.body, [0, -0.38776, 0.002], null, [1.06, 0.62, 1.44]);
    return leg;
  };
  const makeHind = (x) => {
    const leg = pivot(g, x, 0.43, 0.32);
    add(leg, bUpGeo, m.body, [-Math.sign(x) * 0.006, -0.105, 0.052], [-0.38, 0, 0], [0.98, 1, 1.52]);
    add(leg, bLowGeo, m.body, [0, -0.305, 0.079], [0.32, 0, 0], [0.86, 1, 1.06]);
    add(leg, bPawGeo, m.body, [0, -0.39928, 0.024], null, [1.02, 0.64, 1.48]);
    return leg;
  };
  const legFL = makeFront(-0.105);
  const legFR = makeFront(0.105);
  const legBL = makeHind(-0.102);
  const legBR = makeHind(0.102);

  // 低めに構えた首・頭・丸い耳
  const head = pivot(g, 0, 0.50, -0.42);
  add(head, new THREE.CylinderGeometry(0.100, 0.130, 0.22, 8), m.body, [0, 0.04, -0.06], [-1.12, 0, 0]);
  add(head, new THREE.SphereGeometry(0.122, 10, 8), m.body, [0, 0.11, -0.20], null, [1.05, 0.94, 1.06]);
  add(head, new THREE.BoxGeometry(0.104, 0.074, 0.115), m.belly, [0, 0.070, -0.315]);
  add(head, new THREE.SphereGeometry(0.026, 8, 6), m.spot, [0, 0.094, -0.374], null, [1.2, 0.85, 0.7]);
  const earGeo = new THREE.SphereGeometry(0.038, 8, 6);
  const eyeGeo = new THREE.SphereGeometry(0.015, 6, 6);
  for (const s of [-1, 1]) {
    add(head, earGeo, m.body, [s * 0.094, 0.194, -0.18], null, [0.95, 0.95, 0.50]);
    add(head, eyeGeo, m.spot, [s * 0.064, 0.132, -0.304]);
  }

  // 長くしなやかな尾（先端は黒）
  const tail = pivot(g, 0, 0.48, 0.48);
  add(tail, new THREE.CylinderGeometry(0.034, 0.026, 0.30, 8), m.body, [0, -0.07, 0.11], [-0.95, 0, 0]);
  add(tail, new THREE.CylinderGeometry(0.026, 0.020, 0.28, 8), m.spot, [0, -0.26, 0.295], [-0.48, 0, 0]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 12. ワニ: 体高 ~0.37m, メッシュ 29個
function buildCroc(m) {
  const g = new THREE.Group();
  // 暗い緑の長く平たい胴体と淡い腹・背中の鱗隆起
  add(g, new THREE.CapsuleGeometry(0.17, 0.78, 6, 10), m.body, [0, 0.21, 0.02], [Math.PI / 2, 0, 0], [1.26, 1, 0.70]);
  add(g, new THREE.CapsuleGeometry(0.155, 0.74, 6, 10), m.belly, [0, 0.175, 0.02], [Math.PI / 2, 0, 0], [1.14, 1, 0.58]);
  const ridgeGeo = new THREE.BoxGeometry(0.17, 0.052, 0.20);
  for (const rz of [-0.28, 0.02, 0.32]) add(g, ridgeGeo, m.ridge, [0, 0.335, rz]);

  // 横に張り出した短い四肢（付け根 y=0.18 は胴体内部、底面 y=0）
  const upperGeo = new THREE.CylinderGeometry(0.048, 0.040, 0.19, 8);
  const lowerGeo = new THREE.CylinderGeometry(0.040, 0.034, 0.13, 8);
  const footGeo = new THREE.BoxGeometry(0.085, 0.028, 0.115);
  const makeCrocLeg = (s, z) => {
    const leg = pivot(g, s * 0.15, 0.18, z);
    add(leg, upperGeo, m.body, [s * 0.072, -0.022, 0], [0, 0, s * 1.22]);
    add(leg, lowerGeo, m.body, [s * 0.160, -0.105, -0.01]);
    add(leg, footGeo, m.ridge, [s * 0.168, -0.166, -0.038]);
    return leg;
  };
  const legFL = makeCrocLeg(-1, -0.32);
  const legFR = makeCrocLeg(1, -0.32);
  const legBL = makeCrocLeg(-1, 0.34);
  const legBR = makeCrocLeg(1, 0.34);

  // 頭・突き出た長い口先・盛り上がった目
  const head = pivot(g, 0, 0.22, -0.48);
  add(head, new THREE.BoxGeometry(0.26, 0.14, 0.26), m.body, [0, 0.015, -0.07]);
  add(head, new THREE.BoxGeometry(0.165, 0.072, 0.42), m.body, [0, -0.005, -0.37]);
  add(head, new THREE.SphereGeometry(0.078, 8, 6), m.body, [0, 0.004, -0.57], null, [1.12, 0.52, 0.85]);
  add(head, new THREE.BoxGeometry(0.155, 0.044, 0.52), m.belly, [0, -0.052, -0.31]);
  const eyeBumpGeo = new THREE.SphereGeometry(0.040, 8, 6);
  const eyeGeo = new THREE.SphereGeometry(0.020, 6, 6);
  for (const s of [-1, 1]) {
    add(head, eyeBumpGeo, m.body, [s * 0.082, 0.112, -0.13], null, [0.85, 1, 1.25]);
    add(head, eyeGeo, m.eye, [s * 0.100, 0.120, -0.15]);
  }

  // 長く平たい尾と上の隆起
  const tail = pivot(g, 0, 0.20, 0.50);
  add(tail, new THREE.BoxGeometry(0.22, 0.15, 0.42), m.body, [0, -0.01, 0.18], [0.08, 0, 0]);
  add(tail, new THREE.BoxGeometry(0.14, 0.12, 0.42), m.body, [0, -0.042, 0.56], [0.07, 0, 0]);
  add(tail, new THREE.ConeGeometry(0.078, 0.48, 6), m.body, [0, -0.072, 0.96], [Math.PI / 2 + 0.06, 0, 0], [0.65, 1, 1.05]);
  add(tail, new THREE.BoxGeometry(0.042, 0.058, 0.68), m.ridge, [0, 0.058, 0.44], [0.10, 0, 0]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 13. コツメカワウソ: 体高 ~0.27m, メッシュ 23個
function buildOtter(m) {
  const g = new THREE.Group();
  // 茶色の細長い胴体と明るめの腹
  add(g, new THREE.CapsuleGeometry(0.074, 0.28, 6, 10), m.body, [0, 0.145, 0.01], [Math.PI / 2, 0, 0], [0.96, 1, 1.02]);
  add(g, new THREE.SphereGeometry(0.076, 8, 6), m.body, [0, 0.155, 0.06], null, [0.95, 0.96, 1.45]);
  add(g, new THREE.CapsuleGeometry(0.060, 0.24, 6, 8), m.belly, [0, 0.122, -0.02], [Math.PI / 2, 0, 0], [0.90, 1, 0.85]);

  // 短い四肢（付け根 y=0.115 は胴体内部、底面 y=0）
  const legFL = makePawLeg(g, -0.052, 0.115, -0.13, 0.028, 0.020, 0.026, 0.026, 0.045, m.body);
  const legFR = makePawLeg(g, 0.052, 0.115, -0.13, 0.028, 0.020, 0.026, 0.026, 0.045, m.body);
  const legBL = makePawLeg(g, -0.054, 0.115, 0.14, 0.032, 0.020, 0.028, 0.026, 0.045, m.body);
  const legBR = makePawLeg(g, 0.054, 0.115, 0.14, 0.032, 0.020, 0.028, 0.026, 0.045, m.body);

  // 首・白っぽい顔と喉・小さな耳
  const head = pivot(g, 0, 0.160, -0.175);
  add(head, new THREE.CylinderGeometry(0.052, 0.066, 0.13, 8), m.body, [0, 0.025, -0.045], [-0.95, 0, 0]);
  add(head, new THREE.SphereGeometry(0.052, 8, 6), m.face, [0, -0.002, -0.068], null, [0.94, 0.86, 1.25]);
  add(head, new THREE.SphereGeometry(0.064, 10, 8), m.body, [0, 0.058, -0.118], null, [1.04, 0.85, 1.12]);
  add(head, new THREE.SphereGeometry(0.060, 10, 8), m.face, [0, 0.036, -0.145], null, [1.12, 0.78, 0.92]);
  add(head, new THREE.SphereGeometry(0.042, 8, 6), m.face, [0, 0.028, -0.190], null, [1.16, 0.76, 0.78]);
  add(head, new THREE.SphereGeometry(0.016, 6, 6), m.dark, [0, 0.042, -0.222], null, [1.25, 0.85, 0.75]);
  const earGeo = new THREE.SphereGeometry(0.019, 6, 6);
  const eyeGeo = new THREE.SphereGeometry(0.012, 6, 6);
  for (const s of [-1, 1]) {
    add(head, earGeo, m.body, [s * 0.058, 0.082, -0.095], null, [0.9, 0.9, 0.55]);
    add(head, eyeGeo, m.dark, [s * 0.038, 0.060, -0.180]);
  }

  // 付け根が太く長い尾
  const tail = pivot(g, 0, 0.145, 0.195);
  add(tail, new THREE.CylinderGeometry(0.064, 0.044, 0.19, 8), m.body, [0, -0.024, 0.078], [-1.26, 0, 0]);
  add(tail, new THREE.ConeGeometry(0.044, 0.24, 8), m.body, [0, -0.078, 0.275], [Math.PI / 2 + 0.20, 0, 0]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 14. オオアリクイ: 体高 ~0.84m, メッシュ 29個
function buildAnteater(m) {
  const g = new THREE.Group();
  // アーチ型背中の胴体と曲面に密着する白黒の斜め帯（楕円球2枚重ね＋胸黒）
  add(g, new THREE.CapsuleGeometry(0.22, 0.58, 6, 12), m.body, [0, 0.54, 0.04], [Math.PI / 2, 0, 0], [0.92, 1, 1.08]);
  add(g, new THREE.SphereGeometry(0.23, 10, 8), m.body, [0, 0.59, -0.02], null, [0.84, 1.08, 1.85]);
  const bandGeo = new THREE.SphereGeometry(1, 12, 8);
  add(g, bandGeo, m.white, [0, 0.562, -0.13], [-0.52, 0, 0], [0.220, 0.118, 0.48]);
  add(g, bandGeo, m.stripe, [0, 0.545, -0.13], [-0.52, 0, 0], [0.225, 0.068, 0.43]);
  add(g, new THREE.SphereGeometry(0.185, 8, 6), m.stripe, [0, 0.48, -0.34], null, [0.96, 0.94, 0.90]);

  // 極太の白い前脚（黒リング＋白甲＋爪、底面 y=0）と後脚
  const armGeo = new THREE.CylinderGeometry(0.082, 0.066, 0.42, 8);
  const wristGeo = new THREE.CylinderGeometry(0.067, 0.064, 0.075, 8);
  const padGeo = new THREE.BoxGeometry(0.076, 0.060, 0.086);
  const clawGeo = new THREE.BoxGeometry(0.056, 0.036, 0.055);
  const makeFront = (x) => {
    const leg = pivot(g, x, 0.44, -0.32);
    add(leg, armGeo, m.white, [0, -0.10, 0]);
    add(leg, wristGeo, m.stripe, [0, -0.345, 0]);
    add(leg, padGeo, m.white, [0, -0.410, -0.008]);
    add(leg, clawGeo, m.claw, [0, -0.422, 0.042]);
    return leg;
  };
  const legFL = makeFront(-0.118);
  const legFR = makeFront(0.118);
  const legBL = makeSimpleLeg(g, -0.118, 0.44, 0.34, 0.082, 0.052, 0.060, 0.075, 0.12, m.body, m.stripe);
  const legBR = makeSimpleLeg(g, 0.118, 0.44, 0.34, 0.082, 0.052, 0.060, 0.075, 0.12, m.body, m.stripe);
  for (const leg of [legBL, legBR]) leg.children[0].scale.set(1, 1, 1.18);

  // 細長い筒状の口先・小さな耳と目
  const head = pivot(g, 0, 0.56, -0.42);
  add(head, new THREE.CylinderGeometry(0.095, 0.158, 0.26, 8), m.body, [0, 0.00, -0.07], [-Math.PI / 2 - 0.22, 0, 0]);
  add(head, new THREE.CylinderGeometry(0.048, 0.095, 0.34, 8), m.body, [0, -0.082, -0.352], [-Math.PI / 2 - 0.34, 0, 0]);
  add(head, new THREE.CylinderGeometry(0.022, 0.048, 0.24, 8), m.body, [0, -0.182, -0.618], [-Math.PI / 2 - 0.40, 0, 0]);
  add(head, new THREE.SphereGeometry(0.024, 6, 6), m.stripe, [0, -0.236, -0.745]);
  const earGeo = new THREE.SphereGeometry(0.028, 6, 6);
  const eyeGeo = new THREE.SphereGeometry(0.014, 6, 6);
  for (const s of [-1, 1]) {
    add(head, earGeo, m.body, [s * 0.072, 0.068, -0.17], null, [0.75, 1, 0.55]);
    add(head, eyeGeo, m.stripe, [s * 0.062, -0.020, -0.29]);
  }

  // ふさふさの大きな旗尾（角張りのない楕円球3段＋軸）
  const tail = pivot(g, 0, 0.55, 0.46);
  add(tail, new THREE.CylinderGeometry(0.088, 0.048, 0.86, 8), m.body, [0, -0.05, 0.41], [-Math.PI / 2 + 0.24, 0, 0]);
  add(tail, new THREE.SphereGeometry(0.21, 10, 8), m.tail, [0, -0.09, 0.34], [0.22, 0, 0], [0.42, 1.15, 1.85]);
  add(tail, new THREE.SphereGeometry(0.195, 10, 8), m.tail, [0, -0.16, 0.68], [0.18, 0, 0], [0.38, 1.18, 1.75]);
  add(tail, new THREE.SphereGeometry(0.145, 8, 6), m.stripe, [0, -0.22, 0.58], [0.18, 0, 0], [0.36, 0.92, 2.35]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 15. ツキノワグマ: 体高 ~0.89m, メッシュ 22個
function buildBear(m) {
  const g = new THREE.Group();
  // 黒く幅広でがっしりした胴体・胸前面に沿う白いV字（三日月）
  add(g, new THREE.CapsuleGeometry(0.255, 0.52, 6, 12), m.body, [0, 0.51, 0.04], [Math.PI / 2, 0, 0], [1.10, 1, 1.06]);
  add(g, new THREE.SphereGeometry(0.275, 10, 8), m.body, [0, 0.54, -0.25], null, [1.08, 1.04, 1.04]);
  add(g, new THREE.SphereGeometry(0.26, 10, 8), m.body, [0, 0.52, 0.34], null, [1.10, 1.02, 1.06]);
  const vBarGeo = new THREE.CapsuleGeometry(0.034, 0.175, 4, 8);
  for (const s of [-1, 1]) {
    add(g, vBarGeo, m.crescent, [s * 0.095, 0.480, -0.494], [0, -s * 0.27, -s * 0.99], [1, 1, 0.85]);
  }

  // 幅広スタンスの太い四肢（付け根 y=0.39・埋込 0.16 は胸・尻球内部、底面 y=0）
  const legFL = makePawLeg(g, -0.170, 0.39, -0.27, 0.105, 0.078, 0.094, 0.080, 0.16, m.body);
  const legFR = makePawLeg(g, 0.170, 0.39, -0.27, 0.105, 0.078, 0.094, 0.080, 0.16, m.body);
  const legBL = makePawLeg(g, -0.165, 0.39, 0.32, 0.118, 0.078, 0.094, 0.080, 0.16, m.body);
  const legBR = makePawLeg(g, 0.165, 0.39, 0.32, 0.118, 0.078, 0.094, 0.080, 0.16, m.body);
  for (const leg of [legBL, legBR]) leg.children[0].scale.set(0.85, 1, 1.12);

  // 首・丸い頭・大きな丸い耳
  const head = pivot(g, 0, 0.62, -0.45);
  add(head, new THREE.CylinderGeometry(0.155, 0.195, 0.22, 8), m.body, [0, 0.02, -0.04], [-Math.PI / 2 + 0.25, 0, 0]);
  add(head, new THREE.SphereGeometry(0.175, 10, 8), m.body, [0, 0.07, -0.20], null, [1.08, 0.96, 1.04]);
  add(head, new THREE.CylinderGeometry(0.060, 0.096, 0.16, 8), m.snout, [0, 0.025, -0.37], [-Math.PI / 2 - 0.12, 0, 0]);
  add(head, new THREE.SphereGeometry(0.038, 8, 6), m.dark, [0, 0.042, -0.455], null, [1.15, 0.85, 0.75]);
  const earGeo = new THREE.SphereGeometry(0.062, 8, 6);
  const eyeGeo = new THREE.SphereGeometry(0.018, 6, 6);
  for (const s of [-1, 1]) {
    add(head, earGeo, m.body, [s * 0.145, 0.208, -0.17], null, [1.0, 1.0, 0.52]);
    add(head, eyeGeo, m.dark, [s * 0.078, 0.105, -0.34]);
  }

  // ごく短い丸い尾
  const tail = pivot(g, 0, 0.55, 0.58);
  add(tail, new THREE.SphereGeometry(0.055, 8, 6), m.body, [0, -0.01, 0.035], null, [0.9, 0.9, 1.15]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 16. ツシマヤマネコ: 体高 ~0.306m（頭頂 ~0.29m）, メッシュ 30個
function buildYamaneko(m) {
  const g = new THREE.Group();
  // 灰褐色のやや胴長な体と暗い斑3個（千鳥配置）
  add(g, new THREE.CapsuleGeometry(0.068, 0.24, 6, 10), m.body, [0, 0.175, 0.01], [Math.PI / 2, 0, 0], [0.92, 1, 1.04]);
  const spotGeo = new THREE.SphereGeometry(1, 8, 6);
  const spots = [
    [0, 0.202, -0.09, 0.066, 0.022, 0.028],
    [0, 0.162, 0.005, 0.066, 0.021, 0.028],
    [0, 0.200, 0.10, 0.066, 0.022, 0.028],
  ];
  for (const [x, y, z, sx, sy, sz] of spots) add(g, spotGeo, m.spot, [x, y, z], null, [sx, sy, sz]);

  // ヤマネコの関節付き四肢（前脚は肘折れ＋前足先、後脚は広い腿＋後ろ飛節＋前傾下腿、底面 y=0）
  const fUpGeo = new THREE.CapsuleGeometry(0.021, 0.064, 6, 10);
  const fLowGeo = new THREE.CylinderGeometry(0.022, 0.0175, 0.090, 8);
  const fPawGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const bUpGeo = new THREE.CapsuleGeometry(0.019, 0.094, 6, 10);
  const bLowGeo = new THREE.CylinderGeometry(0.0185, 0.0155, 0.068, 8);
  const bPawGeo = new THREE.SphereGeometry(0.021, 8, 6);
  const makeFront = (x) => {
    const leg = pivot(g, x, 0.160, -0.110);
    add(leg, fUpGeo, m.body, [-Math.sign(x) * 0.004, -0.020, 0.010], [-0.28, 0, 0], [0.94, 1, 1.24]);
    add(leg, fLowGeo, m.body, [0, -0.099, 0.016], [0.09, 0, 0], [0.88, 1, 1.06]);
    add(leg, fPawGeo, m.body, [0, -0.14636, 0.002], null, [1.04, 0.62, 1.44]);
    return leg;
  };
  const makeHind = (x) => {
    const leg = pivot(g, x, 0.165, 0.125);
    add(leg, bUpGeo, m.body, [-Math.sign(x) * 0.003, -0.041, 0.021], [-0.42, 0, 0], [0.99, 1, 1.50]);
    add(leg, bLowGeo, m.body, [0, -0.118, 0.033], [0.34, 0, 0], [0.86, 1, 1.06]);
    add(leg, bPawGeo, m.body, [0, -0.15156, 0.010], null, [1.00, 0.64, 1.46]);
    return leg;
  };
  const legFL = makeFront(-0.044);
  const legFR = makeFront(0.044);
  const legBL = makeHind(-0.044);
  const legBR = makeHind(0.044);

  // 頭・丸い耳・耳の後ろの白い斑
  const head = pivot(g, 0, 0.190, -0.150);
  add(head, new THREE.CylinderGeometry(0.040, 0.054, 0.09, 8), m.body, [0, 0.020, -0.024], [-0.85, 0, 0]);
  add(head, new THREE.SphereGeometry(0.056, 10, 8), m.body, [0, 0.046, -0.085], null, [1.06, 0.92, 1.04]);
  add(head, new THREE.SphereGeometry(0.028, 8, 6), m.belly, [0, 0.028, -0.136], null, [1.15, 0.78, 0.85]);
  add(head, new THREE.SphereGeometry(0.011, 6, 6), m.spot, [0, 0.036, -0.158], null, [1.2, 0.85, 0.7]);
  const earGeo = new THREE.SphereGeometry(0.024, 8, 6);
  const earSpotGeo = new THREE.SphereGeometry(0.015, 6, 6);
  const eyeGeo = new THREE.SphereGeometry(0.010, 6, 6);
  for (const s of [-1, 1]) {
    add(head, earGeo, m.spot, [s * 0.044, 0.091, -0.072], [0.08, 0, -s * 0.22], [0.95, 1.05, 0.50]);
    add(head, earSpotGeo, m.white, [s * 0.044, 0.092, -0.059], [0.08, 0, -s * 0.22], [0.95, 0.95, 0.45]);
    add(head, eyeGeo, m.spot, [s * 0.030, 0.054, -0.135]);
  }

  // 太く短い尾と暗い輪
  const tail = pivot(g, 0, 0.190, 0.180);
  const tailRot = [Math.PI / 2 + 0.32, 0, 0];
  add(tail, new THREE.CapsuleGeometry(0.030, 0.14, 6, 8), m.body, [0, -0.028, 0.088], tailRot);
  const ringGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.024, 8);
  add(tail, ringGeo, m.spot, [0, -0.017, 0.055], tailRot);
  add(tail, ringGeo, m.spot, [0, -0.035, 0.109], tailRot);
  add(tail, new THREE.SphereGeometry(0.031, 8, 6), m.spot, [0, -0.052, 0.159]);

  g.userData.parts = { legFL, legFR, legBL, legBR, head, tail };
  return g;
}

// 17. カンムリワシ: 体高 ~0.60m, メッシュ 30個
function buildEagle(m) {
  const g = new THREE.Group();
  // 直立寄りのこげ茶の胴体・小粒白斑5個（千鳥）・白帯のある尾羽
  const body = pivot(g, 0, 0.31, 0.01);
  body.rotation.x = -0.50;
  add(body, new THREE.CapsuleGeometry(0.095, 0.18, 6, 10), m.body, [0, 0, 0], null, [0.95, 1, 0.96]);
  const spotGeo = new THREE.SphereGeometry(0.011, 6, 6);
  const chestSpots = [
    [-0.036, 0.060, -0.084],
    [0.036, 0.060, -0.084],
    [0, 0.005, -0.091],
    [-0.038, -0.055, -0.083],
    [0.038, -0.055, -0.083],
  ];
  for (const [sx, sy, sz] of chestSpots) {
    add(body, spotGeo, m.white, [sx, sy, sz], null, [0.85, 1.35, 0.45]);
  }
  add(body, new THREE.BoxGeometry(0.085, 0.17, 0.022), m.dark, [0, -0.21, 0.03], [0.18, 0, 0]);
  add(body, new THREE.BoxGeometry(0.088, 0.036, 0.026), m.white, [0, -0.235, 0.034], [0.18, 0, 0]);

  // 力強い黄色い二本脚（足指統合、付け根 y=0.21 は胴体内部、底面 y=0）
  const upperGeo = new THREE.CylinderGeometry(0.032, 0.020, 0.11, 8);
  const shinGeo = new THREE.CylinderGeometry(0.014, 0.012, 0.135, 8);
  const footGeo = new THREE.BoxGeometry(0.046, 0.016, 0.092);
  const makeLeg = (x) => {
    const leg = pivot(g, x, 0.21, 0.015);
    add(leg, upperGeo, m.body, [0, -0.025, 0]);
    add(leg, shinGeo, m.yellow, [0, -0.135, 0]);
    add(leg, footGeo, m.yellow, [0, -0.202, -0.008]);
    return leg;
  };
  const legL = makeLeg(-0.052);
  const legR = makeLeg(0.052);

  // 左右の翼（肩の付け根を原点に、小粒の白い斑点各1個）
  const wingGeo = new THREE.SphereGeometry(0.095, 8, 6);
  const tipGeo = new THREE.ConeGeometry(0.046, 0.16, 6);
  const makeWing = (s) => {
    const w = pivot(g, s * 0.082, 0.385, -0.020);
    add(w, wingGeo, m.body, [s * 0.022, -0.095, 0.055], [-0.50, 0, s * 0.08], [0.32, 1.48, 0.92]);
    add(w, tipGeo, m.dark, [s * 0.018, -0.225, 0.135], [Math.PI - 0.50, 0, s * 0.06], [0.42, 1, 1.05]);
    add(w, spotGeo, m.white, [s * 0.052, -0.090, 0.052], [-0.50, 0, 0], [0.45, 1.35, 0.95]);
    return w;
  };
  const wingL = makeWing(-1);
  const wingR = makeWing(1);

  // 首頭一体＋黄色い顔・ろう膜・暗くちばし＋白アーチ＆3枚扇羽の冠羽（head は回転の付け根のまま）
  const head = pivot(g, 0, 0.435, -0.062);
  add(head, new THREE.CapsuleGeometry(0.056, 0.055, 6, 10), m.body, [0, 0.058, -0.018], [-0.16, 0, 0], [0.96, 1, 1.04]);
  add(head, new THREE.SphereGeometry(0.050, 8, 6), m.yellow, [0, 0.082, -0.046], null, [1.05, 0.58, 0.96]);
  add(head, new THREE.CylinderGeometry(0.018, 0.027, 0.040, 8), m.yellow, [0, 0.078, -0.092], [-Math.PI / 2 - 0.12, 0, 0]);
  add(head, new THREE.ConeGeometry(0.018, 0.052, 6), m.dark, [0, 0.062, -0.122], [-Math.PI / 2 - 0.68, 0, 0]);
  const eyeGeo = new THREE.SphereGeometry(0.011, 6, 6);
  for (const s of [-1, 1]) add(head, eyeGeo, m.dark, [s * 0.045, 0.090, -0.062]);
  add(head, new THREE.TorusGeometry(0.052, 0.014, 6, 10, Math.PI * 1.08), m.white, [0, 0.098, -0.020], [0.62, 0, -0.04 * Math.PI], [1.15, 1.05, 0.85]);
  const crestGeo = new THREE.ConeGeometry(0.027, 0.105, 5);
  add(head, crestGeo, m.dark, [0, 0.128, 0.022], [0.85, 0, 0], [1.15, 1, 0.35]);
  for (const s of [-1, 1]) {
    add(head, crestGeo, m.dark, [s * 0.044, 0.116, 0.016], [0.76, s * 0.20, -s * 0.68], [1.15, 1, 0.35]);
  }

  g.userData.parts = { legL, legR, head, wingL, wingR };
  return g;
}

const BUILDERS = {
  goat: buildGoat,
  horse: buildHorse,
  agu: buildAgu,
  rabbit: buildRabbit,
  kuina: buildKuina,
  lion: buildLion,
  whitelion: buildLion,
  elephant: buildElephant,
  giraffe: buildGiraffe,
  hippo: buildHippo,
  jaguar: buildJaguar,
  croc: buildCroc,
  otter: buildOtter,
  anteater: buildAnteater,
  bear: buildBear,
  yamaneko: buildYamaneko,
  eagle: buildEagle,
};

/** kind: 'goat' | 'horse' | 'agu' | 'rabbit' | 'kuina' | 'lion' | 'whitelion' | 'elephant' | 'giraffe' | 'hippo' | 'jaguar' | 'croc' | 'otter' | 'anteater' | 'bear' | 'yamaneko' | 'eagle'
 *  @returns {THREE.Group} */
export function makeAnimal(kind) {
  const build = BUILDERS[kind];
  if (!build) throw new Error(`Unknown animal kind: ${kind}`);
  return build(getMats(kind));
}
