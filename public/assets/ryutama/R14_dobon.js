import { makeDobon } from '../../fantasy_chars.js';
// R14 ドボン: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
export default {
  id: 'R14', kind: 'character', name: 'ドボン', motif: 'カバ',
  role: '池のぬたばで暮らすのんびり屋。いつか背中に乗せて池を渡す(予定)',
  species: { name: 'ぬた河馬族', yomi: 'ぬたかばぞく' },   // 種族名(name はこの個体の固有名)
  kin: [   // 同じ種族の仲間(tint = 色味、scale = 大きさ。見た目は make を使い回す)
    { id: 'R14-2', name: 'ドンブラ', note: 'ドボンの母', tint: null, scale: 1.1, talk: 'あの子は一日じゅうあくびしてるのよ' },
    { id: 'R14-3', name: 'ポチャ', note: 'ドボンの妹', tint: 0xe0c8c8, scale: 0.5, talk: 'ポチャン！水あそびしよ！' },
  ],
  home: 'savanna',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 5, "spd": 0.5, "talkR": 4},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeDobon,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
