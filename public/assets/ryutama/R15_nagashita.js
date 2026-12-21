import { makeNagashita } from '../../fantasy_chars.js';
// R15 ナガシタ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
export default {
  id: 'R15', kind: 'character', name: 'ナガシタ', motif: 'アリクイ',
  role: 'ヌスットンが隠したたまごを元の場所へ取り返す',
  species: { name: '長舌族', yomi: 'ながしたぞく' },   // 種族名(name はこの個体の固有名)
  kin: [   // 同じ種族の仲間(tint = 色味、scale = 大きさ。見た目は make を使い回す)
    { id: 'R15-2', name: 'シタノ', note: 'ナガシタの相棒', tint: 0xc8b8a0, scale: 0.9, talk: 'ナガシタの袋には、森じゅうの落とし物が入ってるよ' },
    { id: 'R15-3', name: 'ペロ', note: '子ども', tint: null, scale: 0.55, talk: 'ペロッ。アリさんおいしい' },
  ],
  home: 'hunter',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 8, "spd": 1.0, "talkR": 3},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeNagashita,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
