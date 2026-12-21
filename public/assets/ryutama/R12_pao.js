import { makePao } from '../../fantasy_chars.js';
// R12 長老パオ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
export default {
  id: 'R12', kind: 'character', name: '長老パオ', motif: 'ゾウ',
  role: '鼻の水で 40 秒のあいだ火の玉を消す、森の長老',
  species: { name: '大耳族', yomi: 'おおみみぞく' },   // 種族名(name はこの個体の固有名)
  kin: [   // 同じ種族の仲間(tint = 色味、scale = 大きさ。見た目は make を使い回す)
    { id: 'R12-2', name: 'ナミ', note: 'パオの娘', tint: 0xd0d0d8, scale: 0.85, talk: '父は物知りだけど、話が長いのよ' },
    { id: 'R12-3', name: 'パオン', note: 'パオの孫', tint: null, scale: 0.5, talk: 'パオーン！ぼくも鼻で水をとばせるよ' },
  ],
  home: 'savanna',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"roam": 10, "spd": 0.6, "talkR": 5, "waterSec": 40},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makePao,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
