// R12 長老パオ: キャラクターのアセット(見た目の作り方 + 設定の要点 + ゲームでの数値)。
// 設定の詳細は Doc「りゅうたま キャラクターと森の暮らし」、仕様は「りゅうたま 仕様書(GDD)」。
export default {
  id: 'R12', kind: 'character', name: '長老パオ', motif: 'ゾウ',
  role: '役割は仕様書で検討中',
  home: 'savanna',            // ふだん暮らすエリア(kodomo.js のゾーン id)
  params: {},
  status: 'design',        // game = ゲームに入っている / design = デザイン画待ち
  make: null,             // THREE.Group を返す(userData.anim(t, flag) で動く)
};
