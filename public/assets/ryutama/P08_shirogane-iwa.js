// P08 白金のたてがみ岩: 場所のアセット(見た目の作り方 + 設定の要点)。
export default {
  id: 'P08', kind: 'area', name: '白金のたてがみ岩', yomi: 'しろがねのたてがみいわ',
  original: 'ライオンフィールド',        // もとの(実在の)場所。ゲームの中では名前を出さない
  zone: 'lion',            // kodomo.js のゾーン id
  note: 'シロガネの群れが昼寝する岩場',
  make: null,             // 建物は make(scene, kodomo.buildings().xxx, groundAt?) で建つ。エリアは null
};
