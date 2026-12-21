// R10 ヤマネ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeYamane } from '../../fantasy_chars.js';
export default {
  id: 'R10', kind: 'character', name: 'ヤマネ', motif: 'イリオモテヤマネコ',
  role: '迷い沢の森の猫。残りのたまごの光を太くし、隠された場所を教える',
  home: 'satoyama',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 14, "spd": 1.4, "talkR": 3, "hintSec": 20},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeYamane,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
