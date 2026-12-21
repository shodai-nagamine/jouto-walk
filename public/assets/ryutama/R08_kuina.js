// R08 クイナ隊長: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeKuina } from '../../fantasy_chars.js';
export default {
  id: 'R08', kind: 'character', name: 'クイナ隊長', motif: 'ヤンバルクイナ',
  role: '島風の小径を走る伝令。クイナ走り(30 秒、足 1.6 倍)を授ける',
  home: 'ryukyu',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"spd": 3.2, "talkR": 2.8, "boostSec": 30, "boostMul": 1.6},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeKuina,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
