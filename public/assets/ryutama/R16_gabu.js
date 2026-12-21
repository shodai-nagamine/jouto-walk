import { makeGabu } from '../../fantasy_chars.js';
// R16 ガブ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
export default {
  id: 'R16', kind: 'character', name: 'ガブ', motif: 'ワニ',
  role: '沼の渡し守。こわがりで、背中の板を橋にする(予定)',
  home: 'hunter',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 6, "spd": 0.8, "talkR": 3.5},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeGabu,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
