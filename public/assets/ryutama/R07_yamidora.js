// R07 ヤミドラ(光の姿): キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeYamidoraLight } from '../../fantasy_chars.js';
export default {
  id: 'R07', kind: 'character', name: 'ヤミドラ(光の姿)', motif: '闇の竜',
  role: '空から火の玉を落とす。星の輪をすべてくぐると光の姿に戻る。闇の姿は fantasy_dragon.js の makeDragon(色)',
  species: { name: '星竜族', yomi: 'ほしりゅうぞく', note: 'ヤミドラは星竜族の最後の 1 頭。だからひとりぼっちだった' },   // 種族名
  home: 'sky',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"fireEvery": 1.7},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeYamidoraLight,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
