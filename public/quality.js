// 画質の自動調整(+ ?q=low|mid|high 固定, ?stats で計測表示)
// 方針: 実測のフレーム間隔がしばらく遅ければ1段下げ、長く余裕があれば1段戻す。
//   下げる順: 解像度(pixelRatio) → 影マップ縮小 → 影を隔フレーム更新 → 影オフ
//   開始時の段(=最上段)より上には戻さない。戻した直後にまた下げた場合は、
//   それ以降は戻さない(上下のバタつき防止)。毎フレームの割り当ては無し。
import * as THREE from './lib/three.module.js';
import { setPuddles } from './wet.js';

const SLOW_MS = 22;       // この平均を超えたら「遅い」
const SLOW_SEC = 3;       // 遅い状態がこの秒数続いたら1段下げ
const GOOD_MS = 18;       // これ未満なら「余裕あり」(60Hz vsync の 16.7ms を見込む)
const GOOD_SEC = 10;      // 余裕がこの秒数続いたら1段戻す
const COOL_SEC = 3;       // 段を変えた直後は効果が出るまで判定しない
const GAP_MS = 250;       // これ以上空いたフレームはタブ復帰・停止とみなして無視

export function createQuality({ renderer, sun, scene, touch, search = location.search }) {
  const qs = new URLSearchParams(search);
  const pr0 = renderer.getPixelRatio();
  const sh0 = sun.shadow.mapSize.x;

  // 段の一覧(0が最上段)。同じ設定が並ばないよう重複は除く
  const levels = [{ pr: pr0, sh: sh0, half: false, off: false }];
  for (const pr of [1.5, 1.25, 1.0]) {
    if (pr < levels[levels.length - 1].pr - 0.01) levels.push({ ...levels[levels.length - 1], pr });
  }
  for (const sh of [sh0 / 2, 512]) {
    if (sh >= 512 && sh < levels[levels.length - 1].sh) levels.push({ ...levels[levels.length - 1], sh });
  }
  levels.push({ ...levels[levels.length - 1], half: true });
  levels.push({ ...levels[levels.length - 1], off: true });

  let cur = 0, applied = null;
  function apply(i) {
    const L = levels[i], P = applied;
    if (!P || P.pr !== L.pr) renderer.setPixelRatio(L.pr);   // 内部で setSize し直し(リサイズ後もこの値を保つ)
    renderer.setSize(innerWidth, innerHeight);
    if (!P || P.sh !== L.sh) {
      sun.shadow.mapSize.set(L.sh, L.sh);
      if (P) { sun.shadow.map?.dispose(); sun.shadow.map = null; }   // 次のフレームで作り直される
    }
    renderer.shadowMap.autoUpdate = !L.half;
    if (!P || P.off !== L.off) {
      renderer.shadowMap.enabled = !L.off;
      if (P) scene.traverse((o) => {                      // シェーダの組み直しを通知
        if (!o.material) return;
        for (const m of [].concat(o.material)) m.needsUpdate = true;
      });
    }
    setPuddles(!L.half && !L.off);       // 雨の水たまりは影を間引く段から止める(路面の暗さだけ残す)
    applied = L; cur = i;
  }

  // ?q= で固定。high=最上段 / mid=解像度1.0 / low=影も縮小
  const fixed = qs.get('q');
  let auto = true;
  if (fixed === 'high' || fixed === 'mid' || fixed === 'low') {
    auto = false;
    let i = 0;
    if (fixed === 'mid') i = Math.max(0, levels.findIndex((l) => l.pr <= 1.01));
    if (fixed === 'low') i = Math.max(0, levels.findIndex((l) => l.pr <= 1.01 && l.sh <= 512));
    if (i < 0) i = levels.length - 1;
    apply(i);
  } else apply(0);

  // ---- 計測
  let last = 0, ema = 16.7, slowT = 0, goodT = 0, cool = COOL_SEC, upLock = false, lastUpAt = -1e9;
  let clock = 0, frame = 0;
  // ---- 表示(?stats)
  let el = null, shownT = 0, accN = 0, accMs = 0;
  if (qs.has('stats')) {
    el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;padding:4px 7px;border-radius:5px;' +
      'background:rgba(0,0,0,.6);color:#9f9;font:11px/1.45 ui-monospace,monospace;white-space:pre;pointer-events:none';
    document.body.appendChild(el);
  }

  /** 計測を捨てて仕切り直す(タブ復帰など) */
  function reset() { last = 0; slowT = 0; goodT = 0; cool = COOL_SEC; }
  document.addEventListener('visibilitychange', reset);

  /** 毎フレーム描画の直前に呼ぶ。dt は使わず自前で実測する(tick側は 0.05 で頭打ちのため) */
  function update() {
    const now = performance.now();
    const ms = last ? now - last : 0;
    last = now;
    frame++;
    if (levels[cur].half) renderer.shadowMap.needsUpdate = (frame & 1) === 0;   // 影は隔フレーム
    if (!ms || ms > GAP_MS || document.hidden) { slowT = goodT = 0; return; }   // 停止明けは数えない
    const sec = ms / 1000;
    clock += sec;
    ema += (ms - ema) * 0.1;
    if (el) {
      accN++; accMs += ms;
      if (clock - shownT > 0.5) {
        shownT = clock;
        const r = renderer.info.render, L = levels[cur];
        el.textContent = `${(accMs / accN).toFixed(1)}ms ${(1000 * accN / accMs).toFixed(0)}fps\n` +
          `calls ${r.calls}  tri ${r.triangles}\n` +
          `Q${cur}/${levels.length - 1}${auto ? ' auto' : ' fixed'} pr${renderer.getPixelRatio()} ` +
          `sh${L.off ? 'off' : L.sh + (L.half ? '/2' : '')}`;
        accN = 0; accMs = 0;
      }
    }
    if (!auto) return;
    if (cool > 0) { cool -= sec; return; }
    if (ema > SLOW_MS) {
      goodT = 0; slowT += sec;
      if (slowT > SLOW_SEC && cur < levels.length - 1) {
        if (clock - lastUpAt < 30) upLock = true;      // 戻した直後にまた遅い → もう戻さない
        apply(cur + 1); slowT = 0; cool = COOL_SEC; ema = 16.7;
        console.log(`画質を段階${cur}へ(下げ)`);
      }
    } else {
      slowT = Math.max(0, slowT - sec);
      if (ema < GOOD_MS && cur > 0 && !upLock) {
        goodT += sec;
        if (goodT > GOOD_SEC) {
          apply(cur - 1); goodT = 0; cool = COOL_SEC; lastUpAt = clock;
          console.log(`画質を段階${cur}へ(戻し)`);
        }
      } else goodT = 0;
    }
  }
  return { update, levels, level: () => cur };
}
