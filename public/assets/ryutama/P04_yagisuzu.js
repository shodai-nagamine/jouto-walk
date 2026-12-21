// P04 ヤギ鈴の牧場: 場所のアセット(見た目の作り方 + 設定の要点)。
export default {
  id: 'P04', kind: 'area', name: 'ヤギ鈴の牧場', yomi: 'やぎすずのぼくじょう',
  original: 'チルドレンズファーム',        // もとの(実在の)場所。ゲームの中では名前を出さない
  zone: 'farm',            // kodomo.js のゾーン id
  note: 'ヤギとウサギ。鈴の音でカゲコウモリを寄せつけない',
  make: null,             // 建物は make(scene, kodomo.buildings().xxx, groundAt?) で建つ。エリアは null
};
