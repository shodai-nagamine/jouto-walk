// R02 ガジュ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeGaju } from '../../fantasy_chars.js';
export default {
  id: 'R02', kind: 'character', name: 'ガジュ', motif: 'キジムナー(ガジュマルの精)',
  role: '森の 3 か所を移り、近いたまごの方角を教える',
  species: { name: 'キジムナー族', yomi: 'きじむなーぞく' },   // 種族名(name はこの個体の固有名)
  kin: [   // 同じ種族の仲間(tint = 色味、scale = 大きさ。見た目は make を使い回す)
    { id: 'R02-2', name: 'ヒラ', note: 'ガジュの妹', tint: 0xffd8d0, scale: 0.85, talk: 'ガジュ兄ちゃん見なかった？すぐ木に隠れちゃうの' },
    { id: 'R02-3', name: 'アコウ', note: 'キジムナーの長老', tint: 0xd8c8a8, scale: 1.1, talk: 'わしらはガジュマルとアコウの木に住む。木を切る者には、いたずらするぞ' },
  ],
  home: 'satoyama',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 6, "spd": 1.6, "talkR": 3.5},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeGaju,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
