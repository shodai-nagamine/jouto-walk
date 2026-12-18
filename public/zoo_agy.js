import * as THREE from './lib/three.module.js';

const lambert = (color) => new THREE.MeshLambertMaterial({ color });

const PALETTES = {
  goat: null,
  horse: null,
  agu: null,
  rabbit: null,
  kuina: null,
};

function getMats(kind) {
  if (PALETTES[kind]) return PALETTES[kind];
  const defs = {
    goat: { body: 0xf2efe6, beard: 0xd8d0bc, horn: 0x8a7b66, dark: 0x36312c, nose: 0xd2a298 },
    horse: { body: 0x8b4a24, mane: 0x221812, lower: 0x56321e },
    agu: { body: 0x222226, ear: 0x323036, snout: 0x5a4648, dark: 0x131316 },
    rabbit: { body: 0xc99a6e, white: 0xf6f3eb, pink: 0xe4ada8, eye: 0x221814 },
    kuina: { dark: 0x20221e, wing: 0x3b3526, white: 0xf0eee8, red: 0xd82820 },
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

const BUILDERS = {
  goat: buildGoat,
  horse: buildHorse,
  agu: buildAgu,
  rabbit: buildRabbit,
  kuina: buildKuina,
};

/** kind: 'goat' | 'horse' | 'agu' | 'rabbit' | 'kuina'
 *  @returns {THREE.Group} */
export function makeAnimal(kind) {
  const build = BUILDERS[kind];
  if (!build) throw new Error(`Unknown animal kind: ${kind}`);
  return build(getMats(kind));
}
