import { makeTonton } from '../../fantasy_chars.js';
// R11 トントン: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
export default {
  id: 'R11', kind: 'character', name: 'トントン', motif: 'アグー(沖縄の在来豚)',
  role: 'ちんすこうでハートを 1 つ回復。鼻で土を掘るのが得意な見習いコック',
  species: { name: 'アグー族', yomi: 'あぐーぞく' },   // 種族名(name はこの個体の固有名)
  kin: [   // 同じ種族の仲間(tint = 色味、scale = 大きさ。見た目は make を使い回す)
    { id: 'R11-2', name: 'ブーノ', note: 'トントンの親方。森の料理番', tint: null, scale: 1.3, talk: 'トントンはまだ見習いだブー。ちんすこうの焼き加減がまだまだだブー' },
    { id: 'R11-3', name: 'コトン', note: 'トントンの弟', tint: null, scale: 0.7, talk: 'お兄ちゃんのちんすこう、いちばんおいしいブー' },
  ],
  home: 'farm',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 8, "spd": 1.2, "talkR": 3},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeTonton,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
