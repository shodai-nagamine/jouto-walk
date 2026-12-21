// P09 ひそみの密林: 場所のアセット(見た目の作り方 + 設定の要点)。
export default {
  id: 'P09', kind: 'area', name: 'ひそみの密林', yomi: 'ひそみのみつりん',
  original: 'ハンターの潜む秘境',        // もとの(実在の)場所。ゲームの中では名前を出さない
  zone: 'hunter',            // kodomo.js のゾーン id
  note: 'ガブの沼、ナガシタのアリ塚、カゲコウモリのねぐら',
  make: null,             // 建物は make(scene, kodomo.buildings().xxx, groundAt?) で建つ。エリアは null
};
