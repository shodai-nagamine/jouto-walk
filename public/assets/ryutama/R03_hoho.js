// R03 ホーホー: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeHoho } from '../../fantasy_chars.js';
export default {
  id: 'R03', kind: 'character', name: 'ホーホー', motif: 'フクロウの博士',
  role: 'たまご図鑑。2段ジャンプ「風の羽」を授ける予定',
  species: { name: '森フクロウ族', yomi: 'もりふくろうぞく' },   // 種族名(name はこの個体の固有名)
  kin: [   // 同じ種族の仲間(tint = 色味、scale = 大きさ。見た目は make を使い回す)
    { id: 'R03-2', name: 'ポウ', note: 'ホーホーの弟子', tint: null, scale: 0.7, talk: 'ポウは図鑑の見習い。夜になると目がさえるんだ' },
    { id: 'R03-3', name: 'ククル', note: '森の夜番', tint: 0xb0b8d0, scale: 1.0, talk: 'クルル…夜の森で光るものは、たいていたまごか星だよ' },
  ],
  home: 'gate',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 6, "spd": 0.7, "talkR": 5},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeHoho,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
