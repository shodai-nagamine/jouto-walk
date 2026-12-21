// R05 ヌスットン: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeNusutton } from '../../fantasy_chars.js';
export default {
  id: 'R05', kind: 'character', name: 'ヌスットン', motif: 'いたずら者(オリジナル)',
  role: '40 秒後からたまごを別のエリアへ隠す。触ると気絶',
  species: { name: 'マジムン族', yomi: 'まじむんぞく', note: '仲間はみな夜の森に隠れていて、めったに姿を見せない' },   // 種族名
  home: 'pond',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {"startDelay": 40},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeNusutton,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
