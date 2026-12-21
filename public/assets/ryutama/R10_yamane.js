// R10 ヤマネ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeYamane } from '../../fantasy_chars.js';
export default {
  id: 'R10', kind: 'character', name: 'ヤマネ', motif: 'イリオモテヤマネコ',
  role: '迷い沢の森の猫。残りのたまごの光を太くし、隠された場所を教える',
  species: { name: '山猫族', yomi: 'やまねこぞく' },   // 種族名(name はこの個体の固有名)
  kin: [   // 同じ種族の仲間(tint = 色味、scale = 大きさ。見た目は make を使い回す)
    { id: 'R10-2', name: 'ツメ', note: 'ヤマネの兄', tint: 0xc8b8a0, scale: 1.1, talk: '夜目なら妹に負けないにゃ' },
    { id: 'R10-3', name: 'ミィ', note: '子猫', tint: null, scale: 0.6, talk: 'みぃ…まっくらでも、光るたまご見えるよ' },
  ],
  home: 'satoyama',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 14, "spd": 1.4, "talkR": 3, "hintSec": 20},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeYamane,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
