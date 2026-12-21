// P01 ひかり卵の円殿: 場所のアセット(見た目の作り方 + 設定の要点)。
import { buildEnden } from '../../fantasy_buildings.js';
export default {
  id: 'P01', kind: 'building', name: 'ひかり卵の円殿', yomi: 'ひかりたまごの まるどの',
  original: 'ワンダーミュージアム',        // もとの(実在の)場所。ゲームの中では名前を出さない
  zone: 'gate',            // kodomo.js のゾーン id
  note: '琉球石灰岩の曲線の石垣、アーチの門、赤瓦の円い屋根を金の竜が巻き、6 色の竜玉が光る。たまごを持ち帰る場所',
  make: buildEnden,             // 建物は make(scene, kodomo.buildings().xxx, groundAt?) で建つ。エリアは null
};
