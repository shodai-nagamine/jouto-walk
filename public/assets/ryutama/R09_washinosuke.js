// R09 ワシノスケ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeWashi } from '../../fantasy_chars.js';
export default {
  id: 'R09', kind: 'character', name: 'ワシノスケ', motif: 'カンムリワシ',
  role: '高い木の見張り番。60 秒いっしょに飛び、火の玉の予告を延ばしカゲコウモリを追い払う',
  species: { name: '冠鷲族', yomi: 'かんむりわしぞく' },   // 種族名(name はこの個体の固有名)
  kin: [   // 同じ種族の仲間(tint = 色味、scale = 大きさ。見た目は make を使い回す)
    { id: 'R09-2', name: 'カザネ', note: 'ワシノスケの妻', tint: 0xd8c0a0, scale: 1.0, talk: '夫は空ばかり見ているの。わたしは森の下を見張るわ' },
    { id: 'R09-3', name: 'ピイ', note: 'ひな', tint: null, scale: 0.5, talk: 'ピイ！ピイも早く飛びたい！' },
  ],
  home: 'ryukyu',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"perchY": 7, "guardSec": 60, "talkR": 4},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeWashi,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
