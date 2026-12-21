// P02 潮鳴り工房: 場所のアセット(見た目の作り方 + 設定の要点)。
import { buildShionari } from '../../fantasy_buildings.js';
export default {
  id: 'P02', kind: 'building', name: '潮鳴り工房', yomi: 'しおなりこうぼう',
  original: '海族工房',        // もとの(実在の)場所。ゲームの中では名前を出さない
  zone: 'gate',            // kodomo.js のゾーン id
  note: '元海賊の船大工の作業場。石の腰壁と板壁、赤瓦の寄棟、竜玉の紋の帆',
  make: buildShionari,             // 建物は make(scene, kodomo.buildings().xxx, groundAt?) で建つ。エリアは null
};
