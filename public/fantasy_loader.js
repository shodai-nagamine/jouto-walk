// 竜とたまごの森のローディング画面: 走る主人公が、竜の吐く火の玉をジャンプでよける 2D のドット絵アニメ。
// three.js より先に動かしたいので、モジュールではなく普通のスクリプトで、canvas 2D だけで描く。
// タイトル(#title)が閉じたら止まる。
(() => {
  const cv = document.getElementById('loader');
  if (!cv) return;
  const g = cv.getContext('2d');
  const W = cv.width, H = cv.height, P = 4;            // 1 ドット = 4px
  const GY = H - 28;                                    // 地面の高さ
  const px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w * P, h * P); };
  // ドット絵(1 文字 = 1 ドット、. は透明)
  const sprite = (rows, pal) => rows.map((r) => [...r].map((ch) => pal[ch] ?? null));
  const HERO_PAL = { p: '#6b3fa0', y: '#f6d84a', s: '#f0c8a0', k: '#2a1d16', e: '#1a1a1a', b: '#2f6fb8', r: '#c8323a', d: '#3b2f55', w: '#7a4a2a' };
  const heroTop = ['...y....', '..ppp...', '.ppypp..', 'ppppppp.', '.kssss..', '.ksese..', '.kssss..', 'rbbbbbr.', 'rbyyybr.', 'rbbbbbr.'];
  const heroRun = [['.d..d...', '.d...d..', 'ww...ww.'], ['..dd....', '..dd....', '..ww....']];
  const heroJump = ['.d...d..', 'd.....d.', 'w......w'];
  const DRA_PAL = { a: '#3a2a52', b: '#2a1e3e', c: '#6a3a5a', h: '#d8d0c0', e: '#ff3a2a', m: '#5a2a4a' };
  const dragonUp = ['.......mm.........', '......mmmm........', '.....mmmmmm.......', '....mmmmmmm.......', 'h.h.....aaa.......', '.aaa...aaaaa......', 'aeaaa.aaaaaaa.....', 'aaaaaaaaaaaaaab...', '.cc.aaaaaaaaaaabb.', '....cccccaa...bbbb', '.....a..a......bb.'];
  const dragonDn = ['h.h...............', '.aaa..............', 'aeaaa..aaa........', 'aaaaaaaaaaaa......', '.cc.aaaaaaaaaab...', '....cccaaaaaaabbb.', '.....mmmmmmm...bbb', '....mmmmmmmm....b.', '.....mmmmmm.......', '......mmmm........', '.....a..a.........'];
  const drawSprite = (rows, x, y, flip = false) => {
    rows.forEach((r, j) => r.forEach((c, i) => { if (c) px(x + (flip ? (r.length - 1 - i) : i) * P, y + j * P, 1, 1, c); }));
  };
  const S = {
    heroTop: sprite(heroTop, HERO_PAL), heroRun: heroRun.map((r) => sprite(r, HERO_PAL)), heroJump: sprite(heroJump, HERO_PAL),
    dUp: sprite(dragonUp, DRA_PAL), dDn: sprite(dragonDn, DRA_PAL),
  };
  // 星と丘(ずっと同じ並び)
  const stars = Array.from({ length: 40 }, (_, i) => [(i * 73) % W, (i * 37) % (GY - 40)]);
  // 森: 奥(ゆっくり)と手前(速め)の2列の木。モノトーンの影絵。丸い木(ガジュマル風)ととがった木(マツ風)をまぜる
  const farTrees = Array.from({ length: 14 }, (_, i) => ({ x: i * 26, h: 26 + ((i * 29) % 5) * 6, kind: (i * 7) % 3 }));
  const nearTrees = Array.from({ length: 8 }, (_, i) => ({ x: i * 44, h: 34 + ((i * 17) % 4) * 7, kind: (i * 5) % 3 }));
  function tree(x, base, h, kind, leaf, trunk) {
    const tw = 4;
    g.fillStyle = trunk; g.fillRect(Math.round(x - tw / 2), base - h * 0.45, tw, h * 0.45);
    g.fillStyle = leaf;
    if (kind === 0) {                       // とがった木: 下ほど広い段々
      for (let k = 0; k < 4; k++) { const w = 22 - k * 5, y = base - h * 0.35 - (k + 1) * h * 0.16; g.fillRect(Math.round(x - w / 2), Math.round(y), w, Math.ceil(h * 0.18)); }
    } else {                                // 丸い木: 箱を重ねたこんもり
      const r = h * 0.32, cy = base - h * 0.62;
      g.fillRect(Math.round(x - r), Math.round(cy - r * 0.6), Math.round(r * 2), Math.round(r * 1.2));
      g.fillRect(Math.round(x - r * 0.7), Math.round(cy - r), Math.round(r * 1.4), Math.round(r * 2));
      if (kind === 2) g.fillRect(Math.round(x + r * 0.3), Math.round(cy - r * 1.2), Math.round(r * 0.8), Math.round(r * 0.8));
    }
  }
  const wrap = (x0, speed, span) => ((x0 - scroll * speed) % span + span) % span - 24;

  const hero = { x: 56, y: 0, vy: 0, air: false };
  const balls = [];
  let t = 0, last = performance.now(), nextShot = 1.2, scroll = 0, dodged = 0, shown = 0;
  function frame(now) {
    if (getComputedStyle(document.getElementById('title')).display === 'none') return;   // ゲームが始まったら止める
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; t += dt;
    scroll += dt * 90;
    // 空
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1a1446'); sky.addColorStop(0.7, '#6a4fa8'); sky.addColorStop(1, '#ff9a8a');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (const [x, y] of stars) px(x, y, 0.5, 0.5, (Math.floor(t * 3 + x) % 5) ? '#fff6d0' : '#fff6d055');
    px(W - 170, 14, 5, 5, '#fff0c8');                                     // 月
    // 森(奥の木はゆっくり、手前の木は速めに流れる)
    for (const tr of farTrees) tree(wrap(tr.x, 0.25, 14 * 26), GY, tr.h, tr.kind, '#5c5a64', '#5c5a64');
    for (const tr of nearTrees) tree(wrap(tr.x, 0.55, 8 * 44), GY, tr.h, tr.kind, '#2c2b31', '#2c2b31');
    // 地面のブロック
    for (let x = -((scroll) % 16); x < W; x += 16) {
      g.fillStyle = '#4f8a3a'; g.fillRect(x, GY, 16, 6);
      g.fillStyle = (Math.floor((x + scroll) / 16) % 2) ? '#7a5a3a' : '#6a4a2a'; g.fillRect(x, GY + 6, 16, H - GY - 6);
    }
    // 竜(右上で羽ばたき、ときどき火の玉を吐く)
    const dx = W - 96 + Math.sin(t * 1.3) * 8, dy = 18 + Math.sin(t * 2.1) * 6;
    drawSprite(Math.floor(t * 4) % 2 ? S.dUp : S.dDn, dx, dy);
    nextShot -= dt;
    if (nextShot <= 0) {
      nextShot = 1.1 + Math.random() * 0.9;
      balls.push({ x: dx + 4, y: dy + 10 * P, vx: -150 - Math.random() * 30, vy: 40, ground: false });
    }
    // 火の玉: 口から地面へ落ち、地面を転がって左へ
    for (const b of balls) {
      if (!b.ground) { b.vy += 260 * dt; b.y += b.vy * dt; if (b.y >= GY - 10) { b.y = GY - 10; b.ground = true; } }
      b.x += (b.ground ? -120 - 90 : b.vx) * dt;   // 転がるときは地面といっしょに流れる
      const fl = Math.floor(t * 12) % 2;
      px(b.x - 2, b.y - 2, 3, 3, '#ff7a2a'); px(b.x, b.y, 2, 2, fl ? '#ffd24a' : '#fff0a0');
      for (let k = 1; k < 4; k++) px(b.x + k * 6, b.y + 2 - (fl ? k : 0), 1, 1, '#ff9a3a');   // 尾
    }
    while (balls.length && balls[0].x < -20) { balls.shift(); dodged++; }
    // 主人公: 火の玉が近づいたら跳ぶ
    const near = balls.find((b) => b.ground && b.x > hero.x && b.x - hero.x < 44);
    if (near && !hero.air) { hero.vy = -170; hero.air = true; }
    if (hero.air) { hero.vy += 420 * dt; hero.y += hero.vy * dt; if (hero.y >= 0) { hero.y = 0; hero.vy = 0; hero.air = false; } }
    const top = GY - 13 * P + hero.y;
    drawSprite(S.heroTop, hero.x, top);
    drawSprite(hero.air ? S.heroJump : S.heroRun[Math.floor(t * 10) % 2], hero.x, top + 10 * P);
    // マント(走ると後ろへなびく)
    px(hero.x - P * (hero.air ? 2 : 1 + (Math.floor(t * 10) % 2)), top + 7 * P, 1, 3, '#c8323a');
    // よけた数
    g.fillStyle = '#fff3d6'; g.font = 'bold 12px system-ui, sans-serif';
    g.fillText(`よけた火の玉 ${dodged}`, 8, 16);
    // 読み込みの進み具合(fantasy.js が window.__load.p に 0〜100 を入れる。段階のあいだは少しずつ進める)
    const L = window.__load || { p: 0, next: 20 };
    shown = Math.max(shown, Math.min(L.p >= 100 ? 100 : L.next - 1, shown + dt * (L.p >= 100 ? 120 : 6)), L.p);
    const pc = Math.floor(Math.min(100, shown));
    const bw = W - 16;
    g.fillStyle = '#0008'; g.fillRect(8, H - 12, bw, 6);
    g.fillStyle = pc >= 100 ? '#7ad85a' : '#ffb43a'; g.fillRect(8, H - 12, bw * pc / 100, 6);
    g.fillStyle = '#fff3d6'; g.textAlign = 'right';
    g.fillText(pc >= 100 ? 'じゅんびOK 100%' : `読み込み中 ${pc}%`, W - 8, H - 16);
    g.textAlign = 'left';
    const btn = document.getElementById('start');
    if (btn && btn.disabled) btn.textContent = `読み込み中… ${pc}%`;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
