// R03 ホーホー: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeHoho } from '../../fantasy_chars.js';
export default {
  id: 'R03', kind: 'character', name: 'ホーホー', motif: 'フクロウの博士',
  role: 'たまご図鑑。2段ジャンプ「風の羽」を授ける予定',
  home: 'gate',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 6, "spd": 0.7, "talkR": 5},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeHoho,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
