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
  const hills = Array.from({ length: 12 }, (_, i) => [i * 48, 16 + ((i * 29) % 5) * 8]);

  const hero = { x: 56, y: 0, vy: 0, air: false };
  const balls = [];
  let t = 0, last = performance.now(), nextShot = 1.2, scroll = 0, dodged = 0;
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
    // 遠くの丘(ゆっくり流れる)
    for (const [x0, h] of hills) {
      const x = ((x0 - scroll * 0.3) % (W + 48) + W + 48) % (W + 48) - 48;
      g.fillStyle = '#3f2f6a'; g.fillRect(x, GY - h, 48, h);
    }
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
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
