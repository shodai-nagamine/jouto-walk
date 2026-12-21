// R02 ガジュ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeGaju } from '../../fantasy_chars.js';
export default {
  id: 'R02', kind: 'character', name: 'ガジュ', motif: 'キジムナー(ガジュマルの精)',
  role: '森の 3 か所を移り、近いたまごの方角を教える',
  home: 'satoyama',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 6, "spd": 1.6, "talkR": 3.5},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeGaju,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
