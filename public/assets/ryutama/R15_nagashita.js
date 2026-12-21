import { makeNagashita } from '../../fantasy_chars.js';
// R15 ナガシタ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
export default {
  id: 'R15', kind: 'character', name: 'ナガシタ', motif: 'アリクイ',
  role: 'ヌスットンが隠したたまごを元の場所へ取り返す',
  home: 'hunter',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 8, "spd": 1.0, "talkR": 3},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeNagashita,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
