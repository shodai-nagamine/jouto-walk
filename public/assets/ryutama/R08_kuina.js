// R08 クイナ隊長: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeKuina } from '../../fantasy_chars.js';
export default {
  id: 'R08', kind: 'character', name: 'クイナ隊長', motif: 'ヤンバルクイナ',
  role: '島風の小径を走る伝令。クイナ走り(30 秒、足 1.6 倍)を授ける',
  species: { name: '走りクイナ族', yomi: 'はしりくいなぞく' },   // 種族名(name はこの個体の固有名)
  kin: [   // 同じ種族の仲間(tint = 色味、scale = 大きさ。見た目は make を使い回す)
    { id: 'R08-2', name: 'ピッチ', note: '伝令の隊員', tint: null, scale: 0.9, talk: '隊長はいつも全力で走るんだ。ついていくのが大変！' },
    { id: 'R08-3', name: 'キョロ', note: '見張りの隊員', tint: 0xd0d8b0, scale: 0.9, talk: 'キョロキョロ…ヌスットンはまだ来てないな' },
  ],
  home: 'ryukyu',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"spd": 3.2, "talkR": 2.8, "boostSec": 30, "boostMul": 1.6},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeKuina,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
