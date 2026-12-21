// R11 トントン: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
export default {
  id: 'R11', kind: 'character', name: 'トントン', motif: 'アグー(沖縄の在来豚)',
  role: '役割は仕様書で検討中',
  home: 'farm',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {},
  status: 'design',        // game = ゲームに入っている / design = デザイン画待ち
  make: null,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
