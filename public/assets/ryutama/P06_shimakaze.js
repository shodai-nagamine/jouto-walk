// P06 島風の小径: 場所のアセット(見た目の作り方 + 設定の要点)。
export default {
  id: 'P06', kind: 'area', name: '島風の小径', yomi: 'しまかぜのこみち',
  original: '琉球弧エリア',        // もとの(実在の)場所。ゲームの中では名前を出さない
  zone: 'ryukyu',            // kodomo.js のゾーン id
  note: 'クイナ隊長の伝令路とワシノスケの見張り木',
  make: null,             // 建物は make(scene, kodomo.buildings().xxx, groundAt?) で建つ。エリアは null
};
