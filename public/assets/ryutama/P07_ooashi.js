// P07 大足の草原: 場所のアセット(見た目の作り方 + 設定の要点)。
export default {
  id: 'P07', kind: 'area', name: '大足の草原', yomi: 'おおあしのはら',
  original: '草食獣のあしびなー',        // もとの(実在の)場所。ゲームの中では名前を出さない
  zone: 'savanna',            // kodomo.js のゾーン id
  note: '長老パオ・キリン・ドボンのぬた場',
  make: null,             // 建物は make(scene, kodomo.buildings().xxx, groundAt?) で建つ。エリアは null
};
