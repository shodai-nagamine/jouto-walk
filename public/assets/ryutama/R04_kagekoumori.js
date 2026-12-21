// R04 カゲコウモリ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeBat } from '../../fantasy_chars.js';
export default {
  id: 'R04', kind: 'character', name: 'カゲコウモリ', motif: 'コウモリ(オリイオオコウモリ等)',
  role: '追ってきてたまごを元の場所へ戻す。上から踏めば追い払える',
  species: { name: '影蝙蝠族', yomi: 'かげこうもりぞく', note: '3 匹の名前はクロ・ヨル・スミ' },   // 種族名
  home: 'hunter',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"spd": 3.0, "chase": 14},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeBat,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
