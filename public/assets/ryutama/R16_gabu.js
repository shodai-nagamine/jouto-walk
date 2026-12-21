import { makeGabu } from '../../fantasy_chars.js';
// R16 ガブ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
export default {
  id: 'R16', kind: 'character', name: 'ガブ', motif: 'ワニ',
  role: '沼の渡し守。こわがりで、背中の板を橋にする(予定)',
  species: { name: '沼鰐族', yomi: 'ぬまわにぞく' },   // 種族名(name はこの個体の固有名)
  kin: [   // 同じ種族の仲間(tint = 色味、scale = 大きさ。見た目は make を使い回す)
    { id: 'R16-2', name: 'ガブロウ', note: 'ガブの兄', tint: 0xb0c8a0, scale: 1.2, talk: '弟はこわがりだが、渡し守の仕事はまじめだ' },
    { id: 'R16-3', name: 'ワニコ', note: 'ガブの妹', tint: null, scale: 0.5, talk: 'ワニコもランタン持ちたい！' },
  ],
  home: 'hunter',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 6, "spd": 0.8, "talkR": 3.5},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeGabu,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
