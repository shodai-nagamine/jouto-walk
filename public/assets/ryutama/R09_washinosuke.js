// R09 ワシノスケ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeWashi } from '../../fantasy_chars.js';
export default {
  id: 'R09', kind: 'character', name: 'ワシノスケ', motif: 'カンムリワシ',
  role: '高い木の見張り番。60 秒いっしょに飛び、火の玉の予告を延ばしカゲコウモリを追い払う',
  home: 'ryukyu',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"perchY": 7, "guardSec": 60, "talkR": 4},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeWashi,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
