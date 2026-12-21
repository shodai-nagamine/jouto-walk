// R06 6 色の子竜: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
import { makeKodoragon } from '../../fantasy_chars.js';
export default {
  id: 'R06', kind: 'character', name: '6 色の子竜', motif: '竜の子(火・水・森・星・砂・雲)',
  role: 'たまごからかえり、ヒカリについて飛ぶ。make(type) の type は fire|water|forest|star|sand|cloud',
  species: { name: '六彩竜族', yomi: 'ろくさいりゅうぞく', note: '火・水・森・星・砂・雲の 6 匹がきょうだい' },   // 種族名
  home: 'gate',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {},
  status: 'game',        // game = ゲームに入っている / design = デザイン画待ち
  make: makeKodoragon,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
