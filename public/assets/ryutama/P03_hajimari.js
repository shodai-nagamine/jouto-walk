// P03 はじまりの広場: 場所のアセット(見た目の作り方 + 設定の要点)。
export default {
  id: 'P03', kind: 'area', name: 'はじまりの広場', yomi: 'はじまりのひろば',
  original: '入口の広場',        // もとの(実在の)場所。ゲームの中では名前を出さない
  zone: 'gate',            // kodomo.js のゾーン id
  note: '旅の子が最初に立つ場所',
  make: null,             // 建物は make(scene, kodomo.buildings().xxx, groundAt?) で建つ。エリアは null
};
