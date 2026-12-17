import * as THREE from './lib/three.module.js';

function mergeGeometries(list) {
  let vCount = 0;
  let iCount = 0;
  for (const g of list) {
    vCount += g.getAttribute('position').count;
    iCount += g.getIndex().count;
  }
  const pos = new Float32Array(vCount * 3);
  const nrm = new Float32Array(vCount * 3);
  const idx = new Uint16Array(iCount);
  let vOff = 0;
  let iOff = 0;
  for (const g of list) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const ix = g.getIndex();
    pos.set(p.array, vOff * 3);
    nrm.set(n.array, vOff * 3);
    for (let k = 0; k < ix.count; k++) idx[iOff + k] = ix.array[k] + vOff;
    vOff += p.count;
    iOff += ix.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/** @returns {{ arm: THREE.BufferGeometry, light: THREE.BufferGeometry }} */
export function makeLampGeometries() {
  const armParts = [];

  // 電柱に巻く取付バンド（上下2本）と取付ブラケット
  for (const y of [8.28, 8.52]) {
    armParts.push(new THREE.CylinderGeometry(0.15, 0.15, 0.032, 8).translate(0, y, 0));
  }
  armParts.push(new THREE.BoxGeometry(0.075, 0.30, 0.08).translate(0, 8.40, 0.145));

  // 少し反り上がった細い腕パイプ
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 8.46, 0.14),
    new THREE.Vector3(0, 8.76, 0.68),
    new THREE.Vector3(0, 8.86, 1.40)
  );
  armParts.push(new THREE.TubeGeometry(curve, 10, 0.024, 6, false));

  // 根元の斜め補強ステー
  const b0 = new THREE.Vector3(0, 8.30, 0.15);
  const b1 = curve.getPoint(0.28);
  const bd = b1.clone().sub(b0);
  armParts.push(
    new THREE.CylinderGeometry(0.014, 0.014, bd.length(), 6, 1, true)
      .rotateX(Math.atan2(bd.z, bd.y))
      .translate((b0.x + b1.x) * 0.5, (b0.y + b1.y) * 0.5, (b0.z + b1.z) * 0.5)
  );

  // 先端の LED 灯具（わずかに前上向きに配置し、下面の発光面を道路側下向きにする）
  const headMat = new THREE.Matrix4()
    .makeTranslation(0, 8.88, 1.56)
    .multiply(new THREE.Matrix4().makeRotationX(-0.12));

  const neck = new THREE.BoxGeometry(0.08, 0.056, 0.12).translate(0, 0, -0.17).applyMatrix4(headMat);
  const bezel = new THREE.CylinderGeometry(0.13, 0.125, 0.022, 10)
    .scale(1, 1, 0.22 / 0.13)
    .translate(0, -0.003, 0.02)
    .applyMatrix4(headMat);
  const hood = new THREE.SphereGeometry(1, 10, 3, 0, Math.PI * 2, 0, Math.PI * 0.5)
    .scale(0.13, 0.058, 0.22)
    .translate(0, 0.008, 0.02)
    .applyMatrix4(headMat);
  const rib = new THREE.BoxGeometry(0.05, 0.022, 0.24).translate(0, 0.056, 0.0).applyMatrix4(headMat);
  armParts.push(neck, bezel, hood, rib);

  // 下向きの発光面（浅い逆ドーム型 LED ディフューザー）
  const diffuser = new THREE.SphereGeometry(1, 10, 2, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.46)
    .scale(0.095, 0.024, 0.175)
    .translate(0, -0.011, 0.025)
    .applyMatrix4(headMat);

  return {
    arm: mergeGeometries(armParts),
    light: mergeGeometries([diffuser]),
  };
}
