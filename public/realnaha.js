// いまの那覇 — 現実の時刻・天気・現在地をゲームの世界へ持ち込む。
//
// 1. 空と光: 那覇(城東小)の緯度経度で太陽の高度・方位を計算し、
//    朝焼け・昼・夕焼け・夜を実際の時刻どおりに出す。夜はビルの窓と街灯が灯る。
// 2. 天気: Open-Meteo(無料・キー不要)から那覇のいまの天気を取り、
//    雨・雷・くもり・霧を描く。取れなければ晴れのまま遊べる。
// 3. 現在地: スマホのGPSで、校区に居るなら自分の居場所へ移り、
//    実際に歩くとゲームの中の自分もついてくる。歩いた距離も数える。
//
// main.js の内部には触らず、必要なものは createRealNaha(ctx) で受け取る。
import * as THREE from './lib/three.module.js';

const ORIGIN = { lat: 26.2233, lon: 127.7322 };   // world 座標の原点(城東小まわり)
const M_LAT = 111320.0;
const M_LON = M_LAT * Math.cos(ORIGIN.lat * Math.PI / 180);

/** 緯度経度 → world(x=東, z=南)。tools/build_world.py と同じ換算。 */
export function llToXZ(lat, lon) {
  return { x: (lon - ORIGIN.lon) * M_LON, z: -(lat - ORIGIN.lat) * M_LAT };
}

/** 太陽の高度・方位(ラジアン)。方位は北=0・東=+π/2。誤差は 1° 程度で足りる。 */
export function sunPosition(date, lat = ORIGIN.lat, lon = ORIGIN.lon) {
  const R = Math.PI / 180;
  const d = date.getTime() / 86400000 - 10957.5;          // J2000.0 からの日数
  const g = (357.529 + 0.98560028 * d) * R;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * R;
  const e = (23.439 - 0.00000036 * d) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const H = (gmst * 15 + lon) * R - ra;
  const p = lat * R;
  const alt = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(p) - Math.sin(p) * Math.cos(H));
  return { alt, az };
}

// 時間帯ごとの色。高度(度)で補間する。
//            alt   空の上        地平線        太陽の色   太陽の強さ 環境光  露出
const KEYS = [
  [-18, 0x050a1c, 0x111a33, 0x8fa6d8, 0.25, 0.48, 0.95],
  [-6, 0x16204a, 0x4a4a78, 0x9fb0e0, 0.28, 0.55, 1.0],
  [-1, 0x2b3b78, 0xe8865a, 0xff9a5a, 0.6, 0.7, 1.05],
  [4, 0x3d6bb0, 0xf5b47a, 0xffb27a, 1.3, 1.0, 1.1],
  [14, 0x2f7fc4, 0xcfe4ec, 0xfff2dc, 2.3, 1.5, 1.1],
  [90, 0x2f7fc4, 0xcfe4ec, 0xfff2dc, 2.3, 1.5, 1.1],
];

// WMO の天気コード → 表示と描き方
function weatherOf(code) {
  if (code == null) return { label: '—', icon: '', cloud: 0, rain: 0, fog: 0, thunder: false };
  if (code === 0) return { label: '快晴', icon: '☀️', cloud: 0, rain: 0, fog: 0, thunder: false };
  if (code <= 2) return { label: '晴れ', icon: '🌤', cloud: 0.25, rain: 0, fog: 0, thunder: false };
  if (code === 3) return { label: 'くもり', icon: '☁️', cloud: 0.7, rain: 0, fog: 0, thunder: false };
  if (code === 45 || code === 48) return { label: '霧', icon: '🌫', cloud: 0.6, rain: 0, fog: 1, thunder: false };
  if (code >= 51 && code <= 57) return { label: '霧雨', icon: '🌦', cloud: 0.75, rain: 0.3, fog: 0.3, thunder: false };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    const heavy = code === 65 || code === 82 || code === 67;
    return { label: heavy ? '強い雨' : '雨', icon: '🌧', cloud: 0.85, rain: heavy ? 1 : 0.6, fog: 0.35, thunder: false };
  }
  if (code >= 95) return { label: '雷雨', icon: '⛈', cloud: 0.95, rain: 1, fog: 0.4, thunder: true };
  return { label: 'くもり', icon: '☁️', cloud: 0.6, rain: 0, fog: 0, thunder: false };
}

// 手で切り替えるときの並び(実機確認と、晴れの日に夜景を見たい人のため)
const TIME_MODES = [
  ['now', 'いま'], ['dawn', '朝焼け'], ['noon', '昼'], ['dusk', '夕焼け'], ['night', '夜'],
];
const FIXED_ALT = { dawn: 1.5, noon: 70, dusk: 0.5, night: -25 };
const FIXED_AZ = { dawn: 1.75, noon: 3.14, dusk: -1.85, night: 3.4 };
const WX_MODES = [['now', null], ['clear', 0], ['cloud', 3], ['rain', 63], ['storm', 95]];

const c1 = new THREE.Color(), c2 = new THREE.Color();
function lerpHex(a, b, t, out) { return out.copy(c1.setHex(a)).lerp(c2.setHex(b), t); }

/** 窓の灯り(facadeTexture と同じ割り付け: 4層 × 8窓)。点いている窓だけ明るい。 */
function windowGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  const CW = 32, CH = 64;
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 8; k++) {
      if (rnd() > 0.48) continue;                   // 半分ほどが点いている
      const warm = rnd();
      g.fillStyle = warm > 0.3 ? `rgb(255,${200 + warm * 30 | 0},${120 + warm * 40 | 0})`
                               : 'rgb(200,225,255)';  // 蛍光灯の白
      g.fillRect(k * CW + 7, row * CH + 15, CW - 14, CH - 34);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function createRealNaha(ctx) {
  const { scene, camera, sun, hemi, skyTop, skyBot, airFog, renderer, player,
    bldgMats, worldBounds, say, onTeleport, skyFx } = ctx;

  // ------------------------------------------------ 窓の灯り
  const glow = windowGlowTexture();
  const mats = bldgMats();
  // facade は窓の位置と合わせた灯り、民家は自分の柄をうっすら暖色に光らせる
  mats[0].emissiveMap = glow; mats[0].emissive = new THREE.Color(0);
  mats[1].emissiveMap = mats[1].map; mats[1].emissive = new THREE.Color(0);
  mats[0].needsUpdate = mats[1].needsUpdate = true;
  // 街灯の頭(main.js の電柱が使う)
  const lampMat = ctx.lampMat;
  const lampArmMat = ctx.lampArmMat;   // 腕。夜に真っ暗で灯具だけ浮かないよう少し自発光させる

  // ------------------------------------------------ 星
  const starGeo = new THREE.BufferGeometry();
  const sp = [];
  for (let i = 0; i < 700; i++) {
    const u = Math.random(), v = Math.random() * 0.9 + 0.1;  // 上半球
    const th = u * Math.PI * 2, y = v;
    const r = Math.sqrt(1 - y * y);
    sp.push(Math.cos(th) * r * 1800, y * 1800, Math.sin(th) * r * 1800);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true,
    opacity: 0, depthWrite: false, fog: false,
  }));
  stars.renderOrder = -1;
  scene.add(stars);

  // ------------------------------------------------ 雨
  const RAIN_N = ctx.touch ? 900 : 1800, RAIN_R = 38, RAIN_H = 26;
  const rainPos = new Float32Array(RAIN_N * 6);
  const rainSeed = new Float32Array(RAIN_N * 3);
  for (let i = 0; i < RAIN_N; i++) {
    rainSeed[i * 3] = (Math.random() * 2 - 1) * RAIN_R;
    rainSeed[i * 3 + 1] = Math.random() * RAIN_H;
    rainSeed[i * 3 + 2] = (Math.random() * 2 - 1) * RAIN_R;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({
    color: 0xaabbcc, transparent: true, opacity: 0.45, depthWrite: false,
  }));
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  // ------------------------------------------------ 状態
  let timeMode = 0, wxMode = 0;
  // ?time=noon / ?wx=rain で初期の時間帯・天気を指定できる(確認用・共有用)
  {
    const q = new URLSearchParams(location.search);
    const ti = TIME_MODES.findIndex(([k]) => k === q.get('time'));
    const wi = WX_MODES.findIndex(([k]) => k === q.get('wx'));
    if (ti > 0) timeMode = ti;
    if (wi > 0) wxMode = wi;
  }
  let live = null;          // Open-Meteo の current
  let liveAt = 0;
  let flash = 0, nextBolt = 0;
  const dir = new THREE.Vector3();
  const state = { alt: 0.8, wx: weatherOf(null), night: 0 };

  async function fetchWeather() {
    try {
      const u = 'https://api.open-meteo.com/v1/forecast?latitude=26.2233&longitude=127.7322' +
        '&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,precipitation' +
        '&timezone=Asia%2FTokyo';
      const r = await fetch(u);
      if (!r.ok) throw new Error(r.status);
      live = (await r.json()).current;
      liveAt = Date.now();
    } catch (e) {
      console.warn('天気が取れなかった(晴れで続ける)', e);
    }
    updateLabel();
  }
  fetchWeather();
  setInterval(fetchWeather, 10 * 60 * 1000);

  function currentWx() {
    const code = WX_MODES[wxMode][1];
    if (code != null) return weatherOf(code);
    return weatherOf(live?.weather_code ?? 0);
  }

  function hhmm(d) {
    return d.toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });
  }

  function updateLabel() {
    const el = document.getElementById('rn-now'), ew = document.getElementById('rn-wx');
    if (!el || !ew) return;
    const wx = currentWx();
    const tm = TIME_MODES[timeMode];
    el.textContent = tm[0] === 'now' ? `${hhmm(new Date())}（いま）` : `${tm[1]}（切替中）`;
    const isLive = WX_MODES[wxMode][0] === 'now';
    const temp = live && isLive ? ` ${Math.round(live.temperature_2m)}℃` : '';
    ew.textContent = isLive && !live ? '取得できず（晴れで表示）'
      : `${wx.icon}${wx.label}${temp}${isLive ? '' : '（切替中）'}`;
  }

  /** 時間帯を手で回す。いま → 朝焼け → 昼 → 夕焼け → 夜 → いま */
  function cycleTime() {
    timeMode = (timeMode + 1) % TIME_MODES.length;
    say(timeMode === 0 ? '那覇のいまの時刻にもどしました' : `時間を「${TIME_MODES[timeMode][1]}」にしました`);
    updateLabel();
  }
  function cycleWeather() {
    wxMode = (wxMode + 1) % WX_MODES.length;
    say(wxMode === 0 ? '那覇のいまの天気にもどしました' : `天気を「${currentWx().label}」にしました`);
    updateLabel();
  }

  // ------------------------------------------------ 毎フレーム
  let labelT = 0;
  function step(dt) {
    const now = new Date();
    // 箱庭は「紙の上の模型」として昼の光で見せる。霧・雨・星も出さない
    // (箱庭は入るときに霧を遠ざけるので、ここで毎フレーム戻すと全体が霧の色に沈む)
    const dio = !!ctx.isDio?.();
    const mode = dio ? 'noon' : TIME_MODES[timeMode][0];
    let alt, az;
    if (mode === 'now') ({ alt, az } = sunPosition(now));
    else { alt = FIXED_ALT[mode] * Math.PI / 180; az = FIXED_AZ[mode]; }
    const altDeg = alt * 180 / Math.PI;
    state.alt = alt;

    // 色を補間
    let i = 0;
    while (i < KEYS.length - 2 && altDeg > KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = THREE.MathUtils.clamp((altDeg - a[0]) / (b[0] - a[0]), 0, 1);
    const wx = dio ? weatherOf(0) : currentWx();
    state.wx = wx;
    const gray = wx.cloud * 0.75;
    lerpHex(a[1], b[1], t, skyTop);
    lerpHex(a[2], b[2], t, skyBot);
    // 雲が厚いほど灰色に寄せる(夜は暗いままでよい)
    const lum = (skyBot.r + skyBot.g + skyBot.b) / 3;
    skyTop.lerp(c1.setRGB(lum * 0.8, lum * 0.82, lum * 0.86), gray);
    skyBot.lerp(c1.setRGB(lum * 0.95, lum * 0.96, lum), gray);
    lerpHex(a[3], b[3], t, sun.color);
    const sunK = THREE.MathUtils.lerp(a[4], b[4], t) * (1 - wx.cloud * 0.6);
    sun.intensity = sunK;
    hemi.intensity = THREE.MathUtils.lerp(a[5], b[5], t) * (1 - wx.cloud * 0.15);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(a[6], b[6], t);

    // 光の向き。夜は月明かりとして高めから当てる(影が地面に寝すぎないように)
    const la = altDeg < -4 ? 0.9 : Math.max(alt, 0.12);
    dir.set(Math.sin(az) * Math.cos(la), Math.sin(la), -Math.cos(az) * Math.cos(la));
    ctx.sunDir.copy(dir);
    // 空ドームへ: 太陽の見え(地平線下で消える)・夕焼けの強さ・雲量
    if (skyFx) {
      skyFx.sunVis.value = THREE.MathUtils.smoothstep(altDeg, -3, 3);
      skyFx.warm.value = 1 - THREE.MathUtils.smoothstep(altDeg, 4, 22);
      skyFx.cloud.value = wx.cloud;
    }

    // 霧
    const fogK = Math.max(wx.fog, wx.rain * 0.5);
    airFog.color = skyBot.getHex();
    airFog.near = THREE.MathUtils.lerp(260, 25, fogK);
    airFog.far = THREE.MathUtils.lerp(1250, 330, fogK);
    if (!dio && !document.body.classList.contains('under')) {
      scene.fog.color.copy(skyBot);
      scene.fog.near = airFog.near; scene.fog.far = airFog.far;
    }

    // 夜: 窓・街灯・星
    const night = THREE.MathUtils.clamp((2 - altDeg) / 8, 0, 1);
    state.night = night;
    mats[0].emissive.setScalar(night * 1.15);
    mats[1].emissive.setRGB(night * 0.16, night * 0.11, night * 0.05);
    if (lampMat) lampMat.color.setRGB(0.55 + night * 0.45, 0.55 + night * 0.38, 0.5 + night * 0.15)
      .multiplyScalar(1 + night * 1.6);
    if (lampArmMat) lampArmMat.emissive.setRGB(night * 0.22, night * 0.2, night * 0.16);
    stars.material.opacity = night * (1 - wx.cloud);
    stars.visible = stars.material.opacity > 0.02;
    stars.position.copy(camera.position);

    // 雷: ときどき空がひかる
    if (wx.thunder) {
      if (performance.now() > nextBolt) {
        flash = 1; nextBolt = performance.now() + 4000 + Math.random() * 9000;
        setTimeout(() => say('ゴロゴロ…'), 700 + Math.random() * 900);
      }
    }
    if (flash > 0) {
      const f = flash * (Math.random() > 0.3 ? 1 : 0.2);
      hemi.intensity += f * 3; skyTop.lerp(c1.setRGB(0.85, 0.88, 1), f * 0.8);
      skyBot.lerp(c1.setRGB(0.85, 0.88, 1), f * 0.8);
      flash = Math.max(0, flash - dt * 3.2);
    }

    // 雨
    rain.visible = !dio && wx.rain > 0 && !document.body.classList.contains('under');
    if (rain.visible) {
      const n = Math.floor(RAIN_N * wx.rain);
      rainGeo.setDrawRange(0, n * 2);
      const wind = (live?.wind_speed_10m ?? 10) / 3.6;      // m/s
      const wd = ((live?.wind_direction_10m ?? 180) + 180) * Math.PI / 180; // 風が吹いていく向き
      const wx_ = Math.sin(wd) * wind * 0.25, wz = -Math.cos(wd) * wind * 0.25;
      const fall = 9 * dt, len = 0.55;
      const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
      for (let k = 0; k < n; k++) {
        let y = rainSeed[k * 3 + 1] - fall;
        if (y < 0) y += RAIN_H;
        rainSeed[k * 3 + 1] = y;
        let x = rainSeed[k * 3] + wx_ * dt, z = rainSeed[k * 3 + 2] + wz * dt;
        if (x > RAIN_R) x -= 2 * RAIN_R; if (x < -RAIN_R) x += 2 * RAIN_R;
        if (z > RAIN_R) z -= 2 * RAIN_R; if (z < -RAIN_R) z += 2 * RAIN_R;
        rainSeed[k * 3] = x; rainSeed[k * 3 + 2] = z;
        const o = k * 6, py = cy - 8 + y;
        rainPos[o] = cx + x; rainPos[o + 1] = py; rainPos[o + 2] = cz + z;
        rainPos[o + 3] = cx + x - wx_ * 0.06; rainPos[o + 4] = py + len; rainPos[o + 5] = cz + z - wz * 0.06;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    if ((labelT -= dt) <= 0) { labelT = 15; updateLabel(); }
    stepGps(dt);
  }

  // ------------------------------------------------ 現在地(GPS)
  let watchId = null, gps = null, follow = false, walked = 0, last = null;
  const pin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 60, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x45b6ff, transparent: true, opacity: 0.35, depthWrite: false })
  );
  pin.visible = false;
  scene.add(pin);

  function inWorld(p) {
    const b = worldBounds();
    return p.x > b.minx && p.x < b.maxx && p.z > b.minz && p.z < b.maxz;
  }

  function onPos(pos) {
    const { latitude, longitude, accuracy } = pos.coords;
    const p = llToXZ(latitude, longitude);
    const first = !gps;
    gps = { ...p, acc: accuracy };
    if (!inWorld(p)) {
      const km = Math.hypot(p.x, p.z) / 1000;
      if (first) say(`いまは城東小から約 ${km.toFixed(1)}km。校区やゆいレール沿いに来ると、本当の居場所で遊べます`);
      follow = false; pin.visible = false;
      updateGpsLabel();
      return;
    }
    if (last && accuracy < 30) {
      const d = Math.hypot(p.x - last.x, p.z - last.z);
      if (d > 2 && d < 80) walked += d;        // GPSのゆらぎと瞬間移動は数えない
    }
    if (!last || accuracy < 30) last = p;
    pin.visible = true;
    if (first) {
      follow = true;
      onTeleport(p.x, p.z);
      say('本当の居場所に来ました。実際に歩くと、ゲームの中の自分もついてきます');
    }
    updateGpsLabel();
  }

  function updateGpsLabel() {
    const el = document.getElementById('rn-walk');
    if (!el) return;
    if (watchId == null) { el.textContent = 'タップでGPS'; return; }
    if (!gps) { el.textContent = 'さがし中…'; return; }
    if (!inWorld(gps)) { el.textContent = `${(Math.hypot(gps.x, gps.z) / 1000).toFixed(1)}km 先`; return; }
    el.textContent = `${Math.round(walked)} m${follow ? '' : '（自由）'}`;
  }

  function toggleGps() {
    if (!('geolocation' in navigator)) { say('この端末では現在地が使えません'); return; }
    if (watchId != null) {
      // 2回目のタップ: ついていく ↔ 自由に歩く
      follow = !follow && gps && inWorld(gps);
      say(follow ? '本当の居場所についていきます' : '自由に歩きます（GPSはそのまま数えます）');
      if (follow) onTeleport(gps.x, gps.z);
      updateGpsLabel();
      return;
    }
    watchId = navigator.geolocation.watchPosition(onPos, (e) => {
      say(e.code === 1 ? '位置情報の利用が許可されませんでした' : '現在地が取れませんでした');
      navigator.geolocation.clearWatch(watchId); watchId = null; updateGpsLabel();
    }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    updateGpsLabel();
  }

  function stepGps(dt) {
    if (!gps || !pin.visible) return;
    pin.position.set(gps.x, ctx.groundAt(gps.x, gps.z) + 30, gps.z);
    pin.material.opacity = 0.25 + Math.sin(performance.now() / 300) * 0.1;
    if (!follow) return;
    // 歩いて近づける(1歩ずつ吸い寄せる)。ずれが大きければ飛ぶ
    const dx = gps.x - player.x, dz = gps.z - player.z, d = Math.hypot(dx, dz);
    if (d > 60) onTeleport(gps.x, gps.z);
    else if (d > 1.2) {
      const k = Math.min(1, dt * 1.6);
      ctx.moveTo(player.x + dx * k, player.z + dz * k);
    }
  }

  // ------------------------------------------------ 画面
  document.getElementById('rn-now-row')?.addEventListener('click', (e) => { e.stopPropagation(); cycleTime(); });
  document.getElementById('rn-wx-row')?.addEventListener('click', (e) => { e.stopPropagation(); cycleWeather(); });
  document.getElementById('rn-walk-row')?.addEventListener('click', (e) => { e.stopPropagation(); toggleGps(); });
  addEventListener('keydown', (e) => {
    if (e.repeat || e.target?.tagName === 'INPUT' || e.target?.tagName === 'SELECT') return;
    if (e.code === 'KeyT') cycleTime();
    else if (e.code === 'KeyY') cycleWeather();
    else if (e.code === 'KeyG') toggleGps();
  });
  updateLabel(); updateGpsLabel();

  return { step, cycleTime, cycleWeather, toggleGps, state };
}
