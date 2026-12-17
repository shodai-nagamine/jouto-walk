# 契約: 街灯の頭（agy 向け）

城東小あるきは「那覇のいま」の時刻で夜になる。夜に街を灯す**街灯の頭**を作ってほしい。
既存の電柱（`CylinderGeometry(0.13, 0.17, 9.5, 6)`、足元が原点、高さ 9.5m）に取り付ける。

## 出すもの

`public/lamp_agy.js` に次の関数を1つだけ export する。

```js
import * as THREE from './lib/three.module.js';
/** @returns {{ arm: THREE.BufferGeometry, light: THREE.BufferGeometry }} */
export function makeLampGeometries() { ... }
```

- `arm`: 腕・灯具の笠など**光らない部分**（灰色の Lambert で塗られる）
- `light`: **光る部分**（下向きの発光面。夜に暖色で自発光させる）

## 寸法と座標

- 原点 = **電柱の足元の中心**。+Y が上、腕は **+Z 方向**へ伸ばす
- 腕の付け根は高さ 8.2〜8.8m、電柱の表面（半径 0.15m）から始める
- 腕の長さ 1.2〜1.8m。先端の灯具は道路側（+Z）に下向き
- 沖縄の街なかの、細い腕が少し反り上がった LED 街灯のシルエット

## 制約（守ってほしい）

- `three.module.js` 以外を import しない（addons の BufferGeometryUtils も無い。結合は自前で）
- 基本ジオメトリ（Box / Cylinder / Sphere など）を組み合わせて、**1本のジオメトリに結合**して返す。
  `position` と `normal` を持ち、index の有無は揃える
- 三角形は arm + light で **400 枚以内**（InstancedMesh で数百本並ぶ）
- テクスチャ・マテリアル・Mesh は作らない（ジオメトリだけ返す）
- ファイルは 80 行程度まで

## 検分の観点

- 電柱に刺さって浮いていないか（付け根が半径 0.15m の円に接しているか）
- 夜に下から見上げたとき、光る面が見えるか（`light` は下を向いているか）
