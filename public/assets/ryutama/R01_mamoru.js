// R01 マモル: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeMamoru } from '../../fantasy_chars.js';
export default {
  id: 'R01', kind: 'character', name: 'マモル', motif: 'シーサー(魔除けの獅子像)',
  role: 'ひかり卵の円殿の門番。ハートを満タンにする。2 段目のスキル「シーサーに乗る」を授ける予定',
  home: 'gate',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 7, "spd": 0.9, "talkR": 5},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeMamoru,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
