import { makeTonton } from '../../fantasy_chars.js';
// R11 トントン: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
export default {
  id: 'R11', kind: 'character', name: 'トントン', motif: 'アグー(沖縄の在来豚)',
  role: 'ちんすこうでハートを 1 つ回復。鼻で土を掘るのが得意な見習いコック',
  home: 'farm',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 8, "spd": 1.2, "talkR": 3},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeTonton,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
