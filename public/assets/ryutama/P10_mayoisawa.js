// P10 迷い沢の森: 場所のアセット(見た目の作り方 + 設定の要点)。
export default {
  id: 'P10', kind: 'area', name: '迷い沢の森', yomi: 'まよいさわのもり',
  original: '里山の迷宮',        // もとの(実在の)場所。ゲームの中では名前を出さない
  zone: 'satoyama',            // kodomo.js のゾーン id
  note: 'ヤマネの沢とガジュの隠れ木',
  make: null,             // 建物は make(scene, kodomo.buildings().xxx, groundAt?) で建つ。エリアは null
};
