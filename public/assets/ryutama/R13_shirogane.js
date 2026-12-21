import { makeShirogane } from '../../fantasy_chars.js';
// R13 シロガネ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
export default {
  id: 'R13', kind: 'character', name: 'シロガネ', motif: 'ホワイトライオン',
  role: '円殿の騎士でマモルのライバル。8 秒の騎士の守り(無敵)を授ける',
  species: { name: '白獅子族', yomi: 'しろじしぞく' },   // 種族名(name はこの個体の固有名)
  kin: [   // 同じ種族の仲間(tint = 色味、scale = 大きさ。見た目は make を使い回す)
    { id: 'R13-2', name: 'ユキ', note: 'シロガネの妹', tint: 0xf0f0ff, scale: 0.85, talk: '兄はマモルのことになると負けず嫌いなの' },
    { id: 'R13-3', name: 'ギン', note: '見習いの騎士', tint: 0xd0d8e0, scale: 0.7, talk: 'いつか兄さまみたいな騎士になります！' },
  ],
  home: 'lion',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 9, "spd": 1.4, "talkR": 3.5, "guardSec": 8},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeShirogane,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
