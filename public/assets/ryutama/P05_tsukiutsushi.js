// P05 月映しの池: 場所のアセット(見た目の作り方 + 設定の要点)。
export default {
  id: 'P05', kind: 'area', name: '月映しの池', yomi: 'つきうつしのいけ',
  original: '池と広場',        // もとの(実在の)場所。ゲームの中では名前を出さない
  zone: 'pond',            // kodomo.js のゾーン id
  note: '夜に月と浮島が映る池',
  make: null,             // 建物は make(scene, kodomo.buildings().xxx, groundAt?) で建つ。エリアは null
};
