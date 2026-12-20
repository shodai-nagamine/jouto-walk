// ゆいレールと路線バスを「本物の時刻表どおり」の位置に置くための計算(main.js から使う)。
//
// データは tools/build_transit.py が作る data/transit.json。
//   - ゆいレール: 公式サイトの駅時刻表を列車番号ごとに並べ直したもの(各駅の発車時刻、分)
//   - バス: 沖縄バス・東陽バスの GTFS-JP(OTTOP 公開)のうち、那覇の街を通る便
// 時刻は日本時間。?time=17:30 で時刻を、?date=2026-12-21 で日付を差し替えられる(見比べ用)。

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export async function loadTransit(url = './data/transit.json') {
  try {
    const r = await fetch(url);
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** 日本時間の「いま」: { date:'YYYY-MM-DD', ymd:'YYYYMMDD', dow:0=月…6=日, sec:0 時からの秒 } */
export function jstNow(q = new URLSearchParams(location.search), ms = Date.now()) {
  const t = new Date(ms + 9 * 3600e3);
  let date = t.toISOString().slice(0, 10);
  let sec = t.getUTCHours() * 3600 + t.getUTCMinutes() * 60 + t.getUTCSeconds() + t.getUTCMilliseconds() / 1000;
  if (q.get('date')) date = q.get('date');
  if (q.get('time')) {
    const [h, m] = q.get('time').split(':').map(Number);
    sec = (h * 3600 + (m || 0) * 60 + (sec % 60) + offsetFor(q, ms)) % 86400;
  }
  const dow = (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7;
  return { date, ymd: date.replaceAll('-', ''), dow, sec };
}
// ?time= を付けたときも時計は進める(ページを開いてからの経過を足す)
const T0 = Date.now();
function offsetFor(q, ms) { return (ms - T0) / 1000; }

function prevDay(date) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
function dowOf(date) { return (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7; }

// ------------------------------------------------ ゆいレール
function yuiPattern(yui, date) {
  const p = yui.calendar?.[date];
  if (p && yui.patterns[p]) return yui.patterns[p];
  // カレンダーの外: 土日は休日ダイヤ(祝日は見分けられない)
  const day = DAYS[dowOf(date)];
  return Object.values(yui.patterns).find((v) => v.days.includes(day)) ?? Object.values(yui.patterns)[0];
}

const YUI_DWELL = 0.5;   // 駅での停車(分)。時刻表の発車時刻の 30 秒前に着く

/**
 * いま走っている列車。{ n:列車番号, dir:0=那覇空港行き 1=てだこ浦西方面, a, b, f, wait }
 *  a, b は駅番号(那覇空港=0 … てだこ浦西=18)、f は a→b の進み具合(0〜1)。
 *  停車中は a===b で wait に発車までの秒。
 */
export function yuiTrains(yui, now) {
  const out = [];
  const add = (pat, min) => {
    for (const [dir, n, ts] of pat.trains) {
      // 進む順に並べた (駅番号, 発車時刻)
      const seq = [];
      for (let i = 0; i < ts.length; i++) if (ts[i] != null) seq.push([i, ts[i]]);
      if (dir === 0) seq.sort((p, q) => q[0] - p[0]); else seq.sort((p, q) => p[0] - q[0]);
      if (seq.length < 2 || min < seq[0][1] - YUI_DWELL || min > seq[seq.length - 1][1]) continue;
      for (let k = 0; k < seq.length; k++) {
        const [s, t] = seq[k];
        const last = k === seq.length - 1;
        // 終点の時刻は「着いた時刻」として扱う
        const arr = last ? t : t - YUI_DWELL;
        if (min >= arr && min <= t) { out.push({ n, dir, a: s, b: s, f: 0, wait: last ? 0 : (t - min) * 60 }); break; }
        if (last) break;
        const [s2, t2] = seq[k + 1];
        const arr2 = k + 1 === seq.length - 1 ? t2 : t2 - YUI_DWELL;
        if (min > t && min < arr2) {
          const u = (min - t) / (arr2 - t);
          // 加速・減速(駅を出るときと着くときはゆっくり)
          const f = u * u * (3 - 2 * u) * 0.6 + u * 0.4;
          out.push({ n, dir, a: s, b: s2, f, wait: 0 });
          break;
        }
      }
    }
  };
  const min = now.sec / 60;
  add(yuiPattern(yui, now.date), min);
  // 0 時台は前の日のダイヤの続き(24 時台として載っている)
  if (min < 120) add(yuiPattern(yui, prevDay(now.date)), min + 1440);
  return out;
}

// ------------------------------------------------ バス
function serviceOn(sv, ymd, dow) {
  if (sv.rm.includes(ymd)) return false;
  if (sv.add.includes(ymd)) return true;
  return !!sv.days[dow] && (!sv.from || ymd >= sv.from) && (!sv.to || ymd <= sv.to);
}

/** バスの形(折れ線)を { pts:[{x,z}], cum:[], len } にして持つ */
export function busShapes(bus) {
  return bus.shapes.map((f) => {
    const pts = [], cum = [0];
    for (let i = 0; i + 1 < f.length; i += 2) pts.push({ x: f[i], z: f[i + 1] });
    let len = 0;
    for (let i = 1; i < pts.length; i++) { len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); cum.push(len); }
    return { pts, cum, len };
  });
}

/**
 * いま走っているバス便。{ i:便の番号, trip, d:形の上の距離, wait:停留所で発車までの秒 }
 */
export function busTrips(bus, now) {
  const out = [];
  const look = (date, sec) => {
    const ymd = date.replaceAll('-', ''), dow = dowOf(date);
    const ok = bus.services.map((sv) => serviceOn(sv, ymd, dow));
    bus.trips.forEach((t, i) => {
      if (!ok[t.c]) return;
      const st = t.st;
      if (sec < st[0][1] - 20 || sec > st[st.length - 1][1]) return;
      for (let k = 0; k < st.length; k++) {
        const [d, arr, dep] = st[k];
        // 停留所: 着いてから発車まで(時刻が分単位なので最低 20 秒は停まる)
        const a = Math.min(arr, dep - 20);
        if (sec >= a && sec <= dep) { out.push({ i, trip: t, d, wait: dep - sec }); return; }
        if (k === st.length - 1) return;
        const [d2, arr2, dep2] = st[k + 1];
        const a2 = Math.min(arr2, dep2 - 20);
        if (sec > dep && sec < a2) {
          const u = (sec - dep) / (a2 - dep);
          out.push({ i, trip: t, d: d + (d2 - d) * u, wait: 0 });
          return;
        }
      }
    });
  };
  look(now.date, now.sec);
  if (now.sec < 7200) look(prevDay(now.date), now.sec + 86400);
  return out;
}
