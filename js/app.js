/* =========================================================
   名鉄 運転士用スタフ風タイムテーブル — app logic
   Pure static JS. Data: data/stations.json, weekday.json, holiday.json,
   *_subway.json, meta.json (parsed from official Meitetsu timetable PDFs)
   ========================================================= */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const SKEY = 'meitetsuStaff.v1.settings';
  const TKEY_PREFIX = 'meitetsuStaff.v1.train.';
  // v19: データJSONのキャッシュ版。index.html の css/js の ?v=19 と同期させる。
  // v9 では data/*.json を ?v= なしの force-cache で取得していたため、v8 時点の旧データ
  // （河和行きが河和口止まり）が端末のHTTPキャッシュに残り続けていた。
  const DATA_VER = 19;

  const DAY_LABEL = { weekday: '平日', holiday: '土・休日' };
  const LINE_SHORT = {
    NH: '名古屋本線', TK: '豊川線', GN: '西尾線・蒲郡線', MY: '三河線', MU: '三河線',
    TT: '豊田線・地下鉄鶴舞線', TA: '常滑線・空港線・河和線・知多新線', CH: '築港線',
    ST: '瀬戸線', TB: '津島線', BS: '尾西線', IY: '犬山線・各務原線', HM: '広見線',
    KM: '小牧線・地下鉄上飯田線', TH: '竹鼻線・羽島線',
  };
  const LINE_FILTER_LABEL = {
    NH: '名古屋本線', TK: '豊川線', GN: '西尾線・蒲郡線', MY: '三河線（知立〜猿投）',
    MU: '三河線（碧南〜知立）', TT: '豊田線・地下鉄鶴舞線', TA: '常滑線・空港線・河和線・知多新線',
    CH: '築港線', ST: '瀬戸線', TB: '津島線', BS: '尾西線', IY: '犬山線・各務原線',
    HM: '広見線', KM: '小牧線・地下鉄上飯田線', TH: '竹鼻線・羽島線',
  };
  const LINE_ORDER = ['NH', 'TK', 'GN', 'MY', 'MU', 'TT', 'TA', 'CH', 'ST', 'TB', 'BS', 'IY', 'HM', 'KM', 'TH'];
  const TYPE_ORDER = ['普通', '準急', '急行', '快急', '特急', '快特', 'μＳ'];
  // 運転士用の略称表示（ユーザー指定の駅名短縮一覧。表示時のみ適用し、検索・一覧・データは正式名）
  const SHORT_NAME = {
    // 河和線
    '河和口': '河口', '知多武豊': '武豊', '知多半田': '半田', '住吉町': '住吉', '半田口': '半口',
    '阿久比': '阿久', '巽ヶ丘': '巽丘', '巽ケ丘': '巽丘', '八幡新田': '新田',
    '南加木屋': '南加', '加木屋中ノ池': '中池', '高横須賀': '高横', '太田川': '太田',
    // 常滑・空港線
    '豊田本町': '豊本', '大同町': '大同', '聚楽園': '楽園', '新日鉄前': '日鉄', '尾張横須賀': '尾横',
    '新舞子': '舞子', '西ノ口': '西口', 'りんくう常滑': 'りんくう', '中部国際空港': '空港',
    // 名古屋本線
    '名電赤坂': '赤坂', '名電長沢': '長沢', '名電山中': '山中', '東岡崎': '東岡', '岡崎公園前': '岡公',
    '矢作橋': '矢作', '一ツ木': '一木', '富士松': '富松', '中京競馬場前': '中京', '左京山': '佐山',
    '本星崎': '星崎', '神宮前': '神宮', '名鉄名古屋': '名古', '東枇杷島': '東枇杷', '西枇杷島': '西枇杷',
    '二ツ杁': '二杁', '新川橋': '新川', '須ヶ口': '須口', '須ケ口': '須口', '丸ノ内': '丸内',
    '新清洲': '清須', '国府宮': '国宮', '島氏永': '島氏', '妙興寺': '妙寺', '名鉄一宮': '一宮',
    '今伊勢': '今勢', '新木曽川': '新木曽', '木曽川堤': '木堤', '名鉄岐阜': '岐阜',
    // 犬山線
    '下小田井': '下小', '中小田井': '中小', '上小田井': '上小', '徳重・名古屋芸大': '徳重', '大山寺': '大寺',
    '木津用水': '用水', '犬山口': '犬口', '犬山遊園': '遊園', '新鵜沼': '鵜沼',
    // 既存の短縮（指定一覧と重複しないものは維持）
    '小田渕': '小田',
  };
  const MARK_CYCLE = ['M', 'μ', 'S', ''];
  const BADGE_CYCLE = ['簡', '指', '空', ''];

  const shortName = (n) => SHORT_NAME[n] || n || '';
  const pad2 = (n) => String(n).padStart(2, '0');
  const fmtMin = (m) => (m == null || m < 0) ? '' : `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
  // 秒単位（深夜は 24:xx:xx のように 24 時超えで表示）
  const fmtHMS = (sec) => {
    if (sec == null || sec < 0) return '';
    const s = Math.round(sec);
    return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}`;
  };
  const fmtHMFromSec = (sec) => {
    if (sec == null || sec < 0) return '';
    const s = Math.round(sec);
    return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor(s / 60) % 60)}`;
  };

  // ------------------------------------------------------------------ v5: physics model
  // 距離・速度計算による秒単位時刻推定（推定値）。
  // 走行曲線: 加速 2.8 km/h/s (0.78 m/s²) → 巡航 → 減速 3.8 km/h/s (1.06 m/s²) の台形/三角速度曲線。
  // vmax = min(路線最高速度, 種別上限)。駅間営業キロは data/distances.json。
  const ACC_MS2 = 2.8 / 3.6;
  const DEC_MS2 = 3.8 / 3.6;
  const TYPE_CAP = { '普通': 95, '準急': 100, '急行': 110, '快急': 110, '特急': 120, '快特': 120, 'μＳ': 120 };
  const TYPE_DWELL = { '普通': 12, '準急': 14, '急行': 18, '快急': 20, '特急': 25, '快特': 25, 'μＳ': 25 };
  const W_RUN = 1.0, W_DWELL = 5.0, DWELL_MIN = 4.0, GS_ITERS = 600, REPAIR_SWEEPS = 6;
  // v6: 推定秒は 15 秒刻み（:00 / :15 / :30 / :45）に四捨五入。最小走行時分を下回る区間にはペナルティ
  const TICK_PENALTY = 40;

  // v6: 15 秒刻みスナップの動的計画法（step=15 が通常、5 はフォールバック）。
  // 各イベント（発車・到着）の候補 = 分窓 [m*60, m*60+59] 内の刻み（15秒なら :00/:15/:30/:45 の4つ）。
  // ハード制約: 分窓内 / 連続イベントが刻み1つ以上進む（着<発、発<次の着）。
  // ソフト制約: 走行が最小走行時分（tmin）に足りない分だけ TICK_PENALTY/秒。
  // コスト: 連続値 v からの偏差 |tick - v|。返り値 { ticks, penalized } または null。
  function snapTicks(v, lo, hi, vmin, step) {
    const N = v.length;
    const cand = new Array(N);
    for (let j = 0; j < N; j++) {
      const base = Math.floor(lo[j] / 60) * 60;
      const cs = [];
      for (let t = base; t <= hi[j] + 1e-9; t += step) {
        if (t >= lo[j] - 1e-9) cs.push(t);
      }
      if (!cs.length) return null;
      cand[j] = cs;
    }
    const INF = 1e18;
    const dp = new Array(N), bp = new Array(N);
    for (let j = 0; j < N; j++) {
      dp[j] = new Array(cand[j].length).fill(INF);
      bp[j] = new Array(cand[j].length).fill(-1);
    }
    for (let a = 0; a < cand[0].length; a++) dp[0][a] = Math.abs(cand[0][a] - v[0]);
    for (let j = 1; j < N; j++) {
      const isArr = (j % 2 === 1);   // 奇数 = 到着（直前は発車なので走行区間）
      const ceilMin = isArr ? Math.max(step, Math.ceil(vmin[j >> 1] - 1e-9)) : step;
      let any = false;
      for (let a = 0; a < cand[j].length; a++) {
        const tj = cand[j][a];
        for (let b = 0; b < cand[j - 1].length; b++) {
          if (dp[j - 1][b] >= INF) continue;
          const gap = tj - cand[j - 1][b];
          if (gap < step) continue;
          const shortfall = isArr ? Math.max(0, ceilMin - gap) : 0;
          const c = dp[j - 1][b] + Math.abs(tj - v[j]) + shortfall * TICK_PENALTY;
          if (c < dp[j][a]) { dp[j][a] = c; bp[j][a] = b; }
        }
        if (dp[j][a] < INF) any = true;
      }
      if (!any) return null;
    }
    let a = 0;
    for (let k = 1; k < cand[N - 1].length; k++) if (dp[N - 1][k] < dp[N - 1][a]) a = k;
    if (dp[N - 1][a] >= INF) return null;
    const ticks = new Array(N);
    for (let j = N - 1; j >= 0; j--) { ticks[j] = cand[j][a]; a = bp[j][a]; }
    let penalized = 0;
    for (let j = 1; j < N; j += 2) {
      if (ticks[j] - ticks[j - 1] < Math.ceil(vmin[j >> 1] - 1e-9)) penalized++;
    }
    return { ticks, penalized };
  }

  // 停車→停車の最小走行時分（秒）
  function runTimeSec(distKm, vKmh) {
    const m = distKm * 1000;
    if (!(m > 0) || !(vKmh > 0)) return 0;
    const v = vKmh / 3.6;
    const da = v * v / (2 * ACC_MS2);
    const db = v * v / (2 * DEC_MS2);
    if (da + db <= m) return v / ACC_MS2 + v / DEC_MS2 + (m - da - db) / v;
    const vp = Math.sqrt(2 * m * ACC_MS2 * DEC_MS2 / (ACC_MS2 + DEC_MS2));
    return vp / ACC_MS2 + vp / DEC_MS2;
  }
  // 区間の出発駅から xKm 進んだ地点の走行曲線上の相対時刻（秒）
  function runCurveTimeAt(xKm, totalKm, vKmh) {
    const L = totalKm * 1000, x = xKm * 1000;
    if (!(L > 0) || !(vKmh > 0)) return 0;
    if (x <= 0) return 0;
    const total = runTimeSec(totalKm, vKmh);
    if (x >= L) return total;
    const v = vKmh / 3.6;
    const da = v * v / (2 * ACC_MS2);
    const db = v * v / (2 * DEC_MS2);
    if (da + db <= L) {
      if (x <= da) return Math.sqrt(2 * x / ACC_MS2);
      if (x <= L - db) return v / ACC_MS2 + (x - da) / v;
      return total - Math.sqrt(2 * (L - x) / DEC_MS2);
    }
    const vp = Math.sqrt(2 * L * ACC_MS2 * DEC_MS2 / (ACC_MS2 + DEC_MS2));
    const dpa = vp * vp / (2 * ACC_MS2);
    if (x <= dpa) return Math.sqrt(2 * x / ACC_MS2);
    return total - Math.sqrt(2 * (L - x) / DEC_MS2);
  }

  const S = {
    meta: null,
    stations: [],
    days: {},          // day -> {list, byNo, types}
    day: 'weekday',
    train: null,
    settings: { day: 'weekday', brightness: 100, showPass: false, showLoopPass: true, colored: true, colorV: 2, mark: 'M', showSec: true, last: {} },
    overtakes: null,   // data/overtakes.json（待避駅 loopStations・実際の追い越し overtakes）
    typeChanges: null, // data/typechanges.json（v8: 公式PDF注記から抽出した種別変更 {駅}から{新種別}）
    edits: {},
    running: false,
    listDay: 'weekday',
    listLimit: 120,
    confirmed: {},     // trainKey -> Set(stopKey) 停車確認済み（このセッション内）
    alert: null,       // { stop, mode: 'auto' | 'test' | 'sim' }
    dist: null,        // distances.json（全15路線の駅間営業キロ・路線最高速度）
    timeline: null,    // 現在列車の秒単位タイムライン（推定）
    // v7: 待避駅（通過待ち）の通過時刻表示: data/overtakes.json の loopStations / overtakes を使用
    sim: { active: false, sec: 0, playing: false, rate: 1, lastTs: 0 },   // テスト用シミュレート時計
    simConfirmed: {},  // シミュレート中の停車確認済み（本番の停車確認とは分離）
  };

  // 停車確認アラート: 到着（着がなければ発車）の何秒前から、何秒後までを接近とみなすか
  const STOP_ALERT_BEFORE_SEC = 60;
  const STOP_ALERT_AFTER_SEC = 15;
  // v12: 予告画面（白地に赤文字・ボタンなし）を表示してから、赤い停車確認画面（黄色いボタン）へ
  // 自動で切り替えるまでの時間（ミリ秒）。参考写真 IMG_1845 の簡易画面を5秒ほど表示する。
  const STOP_PREALERT_MS = 5000;

  // ------------------------------------------------------------------ storage
  function loadSettings() {
    try {
      const raw = localStorage.getItem(SKEY);
      if (raw) {
        const o = JSON.parse(raw);
        S.settings = Object.assign(S.settings, o);
        if (!S.settings.last || typeof S.settings.last !== 'object') S.settings.last = {};
        // 種別の色分けはデフォルトON。旧設定（colored:false の初期値）は引き継がず、
        // 新方式（colorV:2）で明示的にOFFにした場合だけOFFを維持する。
        if (o.colorV !== 2) {
          S.settings.colored = true;
          S.settings.colorV = 2;
          saveSettings();
        } else {
          S.settings.colored = !!o.colored;
        }
      }
    } catch (e) { /* ignore */ }
  }
  function saveSettings() {
    try { localStorage.setItem(SKEY, JSON.stringify(S.settings)); } catch (e) { /* ignore */ }
  }
  function trainKey(day, t) {
    return `${day}:${t.no || 'sub'}:${t.o}:${t.d}:${t.f}:${t.l}`;
  }
  function loadEdits(key) {
    try {
      const raw = localStorage.getItem(TKEY_PREFIX + encodeURIComponent(key));
      S.edits = raw ? JSON.parse(raw) : {};
    } catch (e) { S.edits = {}; }
  }
  function saveEdits() {
    if (!S.train) return;
    try {
      const key = trainKey(S.day, S.train);
      if (Object.keys(S.edits).length === 0) localStorage.removeItem(TKEY_PREFIX + encodeURIComponent(key));
      else localStorage.setItem(TKEY_PREFIX + encodeURIComponent(key), JSON.stringify(S.edits));
    } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------------ data
  // v10: すべてのデータ取得に ?v=DATA_VER を付け、キャッシュは HTTP の再検証に任せる（no-cache）。
  // 版を上げれば URL 自体が新しくなるので、旧版の JSON が端末に残っていても必ず新データを読む。
  async function fetchJSON(path) {
    const sep = path.includes('?') ? '&' : '?';
    const r = await fetch(`${path}${sep}v=${DATA_VER}`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  }

  async function loadDay(day) {
    if (S.days[day]) return S.days[day];
    const [main, sub] = await Promise.all([
      fetchJSON(`data/${day}.json`),
      fetchJSON(`data/${day}_subway.json`).catch(() => ({ trains: [] })),
    ]);
    const list = [];
    const byNo = new Map();
    const types = new Set();
    main.trains.forEach((t) => {
      t._sub = false; t._idx = list.length; list.push(t);
      if (!byNo.has(t.no)) byNo.set(t.no, []);
      byNo.get(t.no).push(t);
      if (t.t) types.add(t.t);
    });
    (sub.trains || []).forEach((t) => {
      t._sub = true; t._idx = list.length; list.push(t);
      if (t.t) types.add(t.t);
    });
    const d = { list, byNo, types: TYPE_ORDER.filter((x) => types.has(x)) };
    S.days[day] = d;
    return d;
  }

  function findDefaultTrain(dayData) {
    return dayData.list.find((t) => t.no === '980' && t.l === 'NH' && t.o === '東岡崎')
      || dayData.list.find((t) => t.no === '980')
      || dayData.list[0];
  }

  // ------------------------------------------------------------------ train selection
  function setTrain(day, idx, opts = {}) {
    const d = S.days[day];
    if (!d || !d.list[idx]) return;
    S.day = day;
    S.train = d.list[idx];
    S.settings.day = day;
    S.settings.last[day] = trainKey(day, S.train);
    saveSettings();
    loadEdits(trainKey(day, S.train));
    S.timeline = null;
    if (S.sim.active) exitSim(true);
    hideStopAlert();
    closeAllOverlays();
    renderAll();
    if (S.running || S.sim.active) updateLivePosition(activeSec());
    if (!opts.silent) scrollGridTop();
  }

  function scrollGridTop() {
    const w = $('gridWrap');
    if (w) w.scrollTop = 0;
  }

  function dayLabel(day) { return DAY_LABEL[day] || day; }
  function lineTitle(t) {
    const lc = t.lc && t.lc.length ? t.lc : [t.l];
    const names = lc.map((c) => LINE_SHORT[c] || c);
    const uniq = names.filter((n, i) => names.indexOf(n) === i);
    if (uniq.length === 1) return uniq[0];
    return `${uniq[0]}→${uniq[uniq.length - 1]}`;
  }

  // ------------------------------------------------------------------ v5: 秒単位タイムライン（推定）
  function pairDist(a, b) {
    if (!S.dist || !a || !b) return null;
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    return S.dist.pairs[k] || null;
  }
  function typeCapOf(t) {
    const tt = (t && t.tt && t.tt.length) ? t.tt : [(t && t.t) || '普通'];
    let cap = 0;
    tt.forEach((x) => { cap = Math.max(cap, TYPE_CAP[x] || 100); });
    return cap || 100;
  }
  function dwellBaseOf(t) {
    const tt = (t && t.tt && t.tt.length) ? t.tt : [(t && t.t) || '普通'];
    let dw = 0;
    tt.forEach((x) => { dw = Math.max(dw, TYPE_DWELL[x] || 15); });
    return dw || 15;
  }

  // 1列車の全ステップ（停車・通過）に推定秒時刻を付与する。
  //  - 公式PDFの分（HH:MM）の窓 [m*60, m*60+59] を必ず守る
  //  - 走行は最小走行時分以上、停車は 4 秒以上、単調増加
  //  - 通過駅は走行曲線に沿って距離比例で補間
  function estimateTimeline(t) {
    const seq = t.st || [];
    const n = seq.length;
    const cap = typeCapOf(t);
    const dwellBase = dwellBaseOf(t);
    const entries = new Array(n).fill(null);
    const res = { entries, startSec: null, endSec: null, missing: 0, stopsCount: 0, fallback: 0, fallback5: 0, tickStep: 0 };
    if (!n) return res;

    // 連続エントリ間の距離・最高速度
    const segs = [];
    for (let i = 0; i < n - 1; i++) {
      const p = pairDist(S.stations[seq[i][0]], S.stations[seq[i + 1][0]]);
      if (p) segs.push(p);
      else { res.missing++; segs.push({ km: 1.0, maxSpeed: 60 }); }
    }

    const stopIdx = [];
    for (let i = 0; i < n; i++) { if (seq[i][1] >= 0 || seq[i][2] >= 0) stopIdx.push(i); }
    const m = stopIdx.length;
    res.stopsCount = m;
    if (m === 0) return res;
    if (m === 1) {
      const i = stopIdx[0];
      const a = seq[i][1], d = seq[i][2];
      const tt = ((d >= 0 ? d : a) * 60) + 30;
      entries[i] = { i, stop: true, arrSec: tt, depSec: tt };
      res.startSec = tt; res.endSec = tt;
      return res;
    }

    // 停車所間の km / vmax / 最小走行時分
    const info = [];
    for (let k = 0; k < m - 1; k++) {
      const i0 = stopIdx[k], i1 = stopIdx[k + 1];
      let km = 0, vmax = cap;
      for (let j = i0; j < i1; j++) { km += segs[j].km; vmax = Math.min(vmax, segs[j].maxSpeed); }
      info.push({ km, vmax, tmin: runTimeSec(km, vmax), i0, i1 });
    }

    // 公式PDFの分による窓
    const W = [];
    for (let k = 0; k < m; k++) {
      const i = stopIdx[k];
      const a = seq[i][1], d = seq[i][2];
      if (k === 0) {
        const tt = d >= 0 ? d : a;
        W.push({ aLo: null, aHi: null, dLo: tt * 60, dHi: tt * 60 + 59 });
      } else if (k === m - 1) {
        const tt = a >= 0 ? a : d;
        W.push({ aLo: tt * 60, aHi: tt * 60 + 59, dLo: null, dHi: null });
      } else if (a >= 0 && d >= 0) {
        W.push({ aLo: a * 60, aHi: a * 60 + 59, dLo: d * 60, dHi: d * 60 + 59 });
      } else {
        const tt = a >= 0 ? a : d;
        W.push({ aLo: tt * 60, aHi: tt * 60 + 59, dLo: tt * 60, dHi: tt * 60 + 59 });
      }
    }

    // 目標停留時間 D（分差がある駅はその分差に合わせる）
    let Dt = [];
    for (let k = 1; k < m - 1; k++) {
      const i = stopIdx[k];
      const a = seq[i][1], d = seq[i][2];
      let tgt;
      if (a >= 0 && d >= 0 && d > a) {
        const nn = d - a;
        tgt = nn === 1 ? 40 : nn * 60 - 5;
      } else tgt = dwellBase;
      Dt.push(tgt);
    }
    const Tmin = info.reduce((s, x) => s + x.tmin, 0);
    const Tnom = W[m - 1].aLo - W[0].dLo;   // = (終着の分 - 始発の分) * 60
    let slack = Tnom - Tmin - Dt.reduce((s, x) => s + x, 0);
    if (slack < 0) {
      const over = -slack;
      const tot = Dt.reduce((s, x) => s + Math.max(0, x - DWELL_MIN), 0);
      if (tot > 0) {
        const f = Math.max(0, (tot - over) / tot);
        Dt = Dt.map((x) => DWELL_MIN + (x - DWELL_MIN) * f);
        slack = Tnom - Tmin - Dt.reduce((s, x) => s + x, 0);
      }
      if (slack < 0) slack = 0;
    }
    const Rt = info.map((x) => (Tmin > 0 ? x.tmin * (1 + slack / Tmin) : x.tmin));

    // イベント列: [dep0, arr1, dep1, arr2, ..., arr_{m-1}]  N = 2m-2
    const N = 2 * m - 2;
    const lo = new Array(N).fill(0), hi = new Array(N).fill(0);
    for (let k = 0; k < m; k++) {
      if (k === 0) { lo[0] = W[0].dLo; hi[0] = W[0].dHi; }
      else if (k === m - 1) { lo[N - 1] = W[k].aLo; hi[N - 1] = W[k].aHi; }
      else {
        lo[2 * k - 1] = W[k].aLo; hi[2 * k - 1] = W[k].aHi;
        lo[2 * k] = W[k].dLo; hi[2 * k] = W[k].dHi;
      }
    }
    const tgt = [], wt = [];
    for (let k = 0; k < m - 1; k++) {
      tgt.push(Rt[k]); wt.push(W_RUN);
      if (k < m - 2) { tgt.push(Dt[k]); wt.push(W_DWELL); }
    }

    // 重み付き・箱制約付き Gauss-Seidel
    const v = new Array(N);
    for (let j = 0; j < N; j++) v[j] = (lo[j] + hi[j]) / 2;
    for (let it = 0; it < GS_ITERS; it++) {
      for (let j = 0; j < N; j++) {
        let nv;
        if (j === 0) nv = v[1] - tgt[0];
        else if (j === N - 1) nv = v[N - 2] + tgt[N - 2];
        else {
          const wl = wt[j - 1], wr = wt[j];
          nv = (wl * (v[j - 1] + tgt[j - 1]) + wr * (v[j + 1] - tgt[j])) / (wl + wr);
        }
        if (nv < lo[j]) nv = lo[j]; else if (nv > hi[j]) nv = hi[j];
        v[j] = nv;
      }
    }
    // ハード制約の補正（走行 >= tmin、停留 >= DWELL_MIN）
    const vmin = info.map((x) => x.tmin);
    for (let sw = 0; sw < REPAIR_SWEEPS; sw++) {
      let changed = false;
      for (let j = 1; j < N; j++) {
        const needMin = (j % 2 === 1) ? vmin[j >> 1] : DWELL_MIN;
        const need = v[j - 1] + needMin;
        if (v[j] < need - 1e-6) { v[j] = Math.min(hi[j], need); changed = true; }
      }
      for (let j = N - 2; j >= 0; j--) {
        const nj = j + 1;
        const needMin = (nj % 2 === 1) ? vmin[nj >> 1] : DWELL_MIN;
        const need = v[j + 1] - needMin;
        if (v[j] > need + 1e-6) { v[j] = Math.max(lo[j], need); changed = true; }
      }
      if (!changed) break;
    }
    // v6: 連続値 v を 15 秒刻み（:00 / :15 / :30 / :45）に四捨五入してスナップ。
    // 15 秒刻みで解が無い極端な列車（同一分に 5 イベント以上など）だけ 5 秒刻み→整数秒にフォールバック。
    let ticks = null;
    const snap15 = snapTicks(v, lo, hi, vmin, 15);
    if (snap15) { ticks = snap15.ticks; res.fallback = snap15.penalized; res.tickStep = 15; }
    if (!ticks) {
      const snap5 = snapTicks(v, lo, hi, vmin, 5);
      if (snap5) { ticks = snap5.ticks; res.fallback = snap5.penalized; res.fallback5 = 1; res.tickStep = 5; }
    }
    if (!ticks) {
      // 最終手段: 従来の整数秒丸め（前進補正）
      const t2 = v.map((x) => Math.round(x));
      for (let j = 1; j < N; j++) {
        const needMin = (j % 2 === 1) ? vmin[j >> 1] : DWELL_MIN;
        const need = t2[j - 1] + Math.max(1, Math.ceil(needMin - 1e-9));
        if (t2[j] < need) { t2[j] = need; res.fallback++; }
      }
      for (let j = 0; j < N; j++) {
        const bHi = Math.floor(hi[j]), bLo = Math.ceil(lo[j]);
        if (t2[j] < bLo) { t2[j] = bLo; res.fallback++; }
        else if (t2[j] > bHi) { t2[j] = bHi; res.fallback++; }
      }
      ticks = t2;
    }
    for (let j = 0; j < N; j++) v[j] = ticks[j];

    for (let k = 0; k < m; k++) {
      const i = stopIdx[k];
      if (k === 0) entries[i] = { i, stop: true, arrSec: null, depSec: v[0] };
      else if (k === m - 1) entries[i] = { i, stop: true, arrSec: v[N - 1], depSec: null };
      else entries[i] = { i, stop: true, arrSec: v[2 * k - 1], depSec: v[2 * k] };
    }

    // 通過駅の通過時刻（走行曲線に沿って比例配分）
    for (let k = 0; k < m - 1; k++) {
      const i0 = info[k].i0, i1 = info[k].i1;
      const dep = entries[i0].depSec, arr = entries[i1].arrSec;
      const span = arr - dep;
      const tmin = info[k].tmin, km = info[k].km;
      let x = 0;
      for (let j = i0 + 1; j < i1; j++) {
        x += segs[j - 1].km;
        let ps;
        if (tmin > 0 && km > 0) {
          const trel = runCurveTimeAt(x, km, info[k].vmax);
          ps = dep + Math.round((span * trel) / tmin);
        } else {
          ps = dep + Math.round(span * (x / Math.max(km, 1e-9)));
        }
        ps = Math.max(dep + 1, Math.min(arr - 1, ps));
        entries[j] = { i: j, stop: false, passSec: ps };
      }
    }
    res.startSec = entries[stopIdx[0]].depSec;
    res.endSec = entries[stopIdx[m - 1]].arrSec;
    return res;
  }

  function ensureTimeline() {
    if (!S.train) return null;
    const key = trainKey(S.day, S.train);
    if (!S.timeline || S.timeline._key !== key) {
      S.timeline = estimateTimeline(S.train);
      S.timeline._key = key;
    }
    return S.timeline;
  }
  function tlEntry(i) {
    const tl = ensureTimeline();
    return (tl && tl.entries) ? tl.entries[i] : null;
  }

  // ------------------------------------------------------------------ rendering
  function renderAll() {
    renderTitle();
    renderHeader();
    renderGrid();
    renderSide();
    renderDaySegs();
    updateRunningHighlight();
  }

  // v16: 下部の「公式PDF注記: …」バーは廃止（ユーザー要望 #1181）。データ元は ⋮メニュー「データ情報」で確認できる。

  // v6: 画面上部は「乗務区」表記（路線名の羅列をやめる）。
  // 実際の名鉄の乗務員区所（乗務区／運輸区）への路線別マッピング。
  // 出典: 日本語版Wikipedia「名古屋鉄道」乗務員区所、名古屋鉄道 採用サイト「鉄道エキスパート職コース」、
  //       名古屋鉄道ニュースリリース 2023-08-10「運転士用タブレット端末の使用開始について」（導入線区: 全線（築港線を除く））。
  // 直通列車は始発側（line chain の先頭路線）の乗務区を表示する。
  const DEPOT_BY_LINE = {
    NH: '名古屋乗務区', TK: '名古屋乗務区', TB: '名古屋乗務区', BS: '名古屋乗務区', TH: '名古屋乗務区',
    TA: '神宮前乗務区',
    IY: '犬山乗務区', HM: '犬山乗務区', KM: '犬山乗務区',
    GN: '知立乗務区', MY: '知立乗務区', MU: '知立乗務区', TT: '知立乗務区',
    ST: '瀬戸運輸区',
    CH: '金山幹事駅',   // 築港線はワンマン運転を金山幹事駅係員が担当（運転士用タブレットの対象外）
  };
  function depotLabel(t) {
    if (!t) return '名鉄時刻表';
    const lc = (t.lc && t.lc.length) ? t.lc : [t.l];
    for (const c of lc) { if (DEPOT_BY_LINE[c]) return DEPOT_BY_LINE[c]; }
    return LINE_SHORT[lc[0]] || '名鉄時刻表';
  }
  function renderTitle() {
    const t = S.train;
    $('titleLine').textContent = t ? depotLabel(t) : '名鉄時刻表';
    $('titleDay').textContent = dayLabel(S.day);
    const btn = $('btnDayTitle');
    if (btn) {
      btn.title = t ? `${lineTitle(t)}（${dayLabel(S.day)}）` : '';
      btn.setAttribute('aria-label', `${t ? depotLabel(t) : '名鉄時刻表'}（${dayLabel(S.day)}） タップでダイヤ切替`);
    }
  }

  function renderHeader() {
    const t = S.train;
    if (!t) return;
    const type = t.t || '普通';
    const typeEl = $('trainType');
    typeEl.textContent = type;
    typeEl.dataset.type = type;
    typeEl.classList.toggle('small', type.length > 3);
    typeEl.title = t.tt && t.tt.length > 1 ? `区間で種別が変わります: ${t.tt.join(' → ')}` : type;

    $('origName').textContent = shortName(t.o);
    $('origName').title = t.o;
    $('destName').textContent = shortName(t.d);
    $('destName').title = t.d;
    $('trainNo').textContent = t.no || '—';

    $('carNum').value = S.edits.cars != null ? S.edits.cars : '4';
    $('setNo').value = S.edits.setNo != null ? S.edits.setNo : '0001';

    const mark = S.edits.mark != null ? S.edits.mark : (S.settings.mark || 'M');
    $('btnMark').textContent = mark || ' ';
    $('btnMark').classList.toggle('empty', !mark);

    const tsukoOn = S.edits.tsuko !== false;
    $('tsukoBadge').classList.toggle('off', !tsukoOn);
    $('tsukoBadge').setAttribute('aria-pressed', String(tsukoOn));
    $('btnMark').classList.toggle('empty', !mark);

    // optional type colouring (ON by default; toggle in ⋮ menu)
    $('app').classList.toggle('colored', !!S.settings.colored);

    // 発・着駅名が欄からはみ出さないよう、収まらない場合だけ文字サイズを自動調整
    fitNames();
  }

  // 1行のテキストを要素の幅に収まるまで段階的に縮小する（幅が足りていればCSSのまま）
  function fitTextWidth(el, minPx) {
    if (!el) return;
    el.style.fontSize = '';
    let size = parseFloat(getComputedStyle(el).fontSize) || 16;
    const min = minPx || 11;
    let guard = 0;
    while (el.scrollWidth > el.clientWidth + 0.5 && size > min && guard++ < 90) {
      size -= 0.5;
      el.style.fontSize = size.toFixed(1) + 'px';
    }
  }
  function fitNames() {
    fitTextWidth($('origName'), 11);
    fitTextWidth($('destName'), 11);
  }

  // ------------------------------------------------------------------ v7: 待避駅（通過待ち）の通過時刻
  // data/overtakes.json の loopStations（待避設備のある駅）を通過するとき、
  // 参考写真（実機タブレット 872F の聚楽・西口の行）のように小さい駅名＋発欄に通過時刻だけを表示する。
  function loopStationSet() {
    const arr = (S.overtakes && S.overtakes.loopStations) || [];
    return new Set(arr);
  }
  // 通過時刻は v6 と同じ 15 秒刻み（:00/:15/:30/:45）に切り捨て。HH:MM は連続推定値の分と一致する。
  function passTick(sec) {
    return sec == null ? null : Math.floor(sec / 15) * 15;
  }
  // その列車・その駅での実際の待避（同じ方向の待車がいた場合）の記録
  function loopOvertakeOf(day, t, name) {
    if (!t || !S.overtakes || !S.overtakes.overtakes) return null;
    const d = S.overtakes.overtakes[day];
    if (!d) return null;
    const k = `${t.no || 'sub'}:${t.o}:${t.d}:${t.f}:${t.l}`;
    const list = d[k];
    if (!list) return null;
    for (const x of list) {
      if (x && x[0] === name) return { no: x[1], type: x[2], passSec: x[3] };
    }
    return null;
  }

  // 時刻セル: HH:MM（+ 秒表示ONなら右肩に小さく SS。v12: 実機写真 IMG_1086 の「09:19 ⁴⁰」と同じくコロンなし）
  function setTimeCell(td, sec, showSec) {
    td.textContent = '';
    if (sec == null) return;
    td.appendChild(document.createTextNode(fmtHMFromSec(sec)));
    if (showSec) {
      const sp = document.createElement('span');
      sp.className = 'sec';
      sp.textContent = pad2(Math.round(sec) % 60);
      td.appendChild(sp);
    }
    td.title = `${fmtHMS(sec)}（距離・速度計算による推定値）`;
  }

  // ------------------------------------------------------------------ v8/v13: 乗務区切替の灰色表示（外・〇〇）と種別変更枠
  // 名鉄の乗務員はほぼ全ての列車で神宮前駅で交代する（神宮前駅: 一部の列車を除き運転士・車掌が当駅で交代）。
  // 犬山線と地下鉄鶴舞線・豊田線の直通列車は上小田井で犬山乗務区⇔知立乗務区が交代する。
  // v13: 「外・名本」「外・常滑」などの区切り行は表示せず、乗務区切替駅（神宮前・上小田井）から先を灰色（網掛け）にする。
  // v15: 乗務区切替駅（神宮前・上小田井）の行そのものは通常の白のままにし、その次の停車駅（金山・堀田 など両方向とも）から灰色にする。
  // 灰色行のどれかをタップすると、その列車の灰色をすべて解除して通常表示に戻す（列車ごとに S.edits.unlock へ保存、⋮入力リセットで戻る）。
  const CHAIN_ABBR = {
    NH: '名本', TK: '豊川', GN: '西尾', GN2: '蒲郡', MY: '三河', MU: '三河',
    TT: '豊田', TT2: '鶴舞', TA: '常滑', TA2: '空港', TA3: '河和', TA4: '知多',
    CH: '築港', ST: '瀬戸', TB: '津島', BS: '尾西', BS2: '尾西',
    IY: '犬山', IY2: '各務', HM: '広見', KM: '小牧', KM2: '上飯田',
    TH: '竹鼻', TH2: '羽島',
  };
  const DEPOT_BY_CHAIN = {
    NH: '名古屋乗務区', TK: '名古屋乗務区', TB: '名古屋乗務区', BS: '名古屋乗務区', BS2: '名古屋乗務区',
    TH: '名古屋乗務区', TH2: '名古屋乗務区',
    TA: '神宮前乗務区', TA2: '神宮前乗務区', TA3: '神宮前乗務区', TA4: '神宮前乗務区',
    IY: '犬山乗務区', IY2: '犬山乗務区', HM: '犬山乗務区', KM: '犬山乗務区', KM2: '犬山乗務区',
    GN: '知立乗務区', GN2: '知立乗務区', MY: '知立乗務区', MU: '知立乗務区', TT: '知立乗務区', TT2: '知立乗務区',
    ST: '瀬戸運輸区', CH: '金山幹事駅',
  };
  const WEST_NH_STATIONS = new Set(['金山', '名鉄名古屋', '栄生']);

  function pairChain(a, b) {
    const p = pairDist(a, b);
    return p && p.chain ? p.chain : null;
  }
  function nextCrewDepot(chains, from) {
    for (let i = from; i < chains.length; i++) {
      const c = chains[i];
      if (!c || c === 'NH') continue;
      return DEPOT_BY_CHAIN[c] || '';
    }
    return '名古屋乗務区';
  }
  // 列車の乗務区切替（外セクション）一覧: [{ idx, station, label, nextDep, startDep, kind }]
  function sectionBoundaries(t) {
    if (!t || !t.st) return [];
    const stl = t.st;
    const n = stl.length;
    if (n < 3) return [];
    const chains = [];
    for (let k = 0; k < n - 1; k++) chains.push(pairChain(S.stations[stl[k][0]], S.stations[stl[k + 1][0]]));
    const origin = S.stations[stl[0][0]];
    const dest = S.stations[stl[n - 1][0]];
    const startDep = depotLabel(t);
    const out = [];
    for (let k = 1; k < n - 1; k++) {
      const s = stl[k];
      if (s[1] < 0 && s[2] < 0) continue;   // 通過駅では区切らない
      const name = S.stations[s[0]];
      const c0 = chains[k - 1], c1 = chains[k];
      if (!c0 || !c1) continue;
      if (name === '神宮前') {
        const afterTa = c1 === 'TA' || c1 === 'TA2' || c1 === 'TA3' || c1 === 'TA4';
        // 神宮前乗務区が本線から乗務する列車（栄生・名鉄名古屋・金山始発 → 常滑線方面）は切替なし
        if (WEST_NH_STATIONS.has(origin) && afterTa) continue;
        // 神宮前乗務区が本線へ直通乗務して 金山・名鉄名古屋・栄生 で終わる列車は切替なし
        if (c1 === 'NH' && WEST_NH_STATIONS.has(dest)) continue;
        out.push({ idx: k, stationId: s[0], station: name, label: CHAIN_ABBR[c1] || '', nextDep: nextCrewDepot(chains, k), startDep, kind: 'shrine' });
      } else if (name === '上小田井' && ((c0 === 'IY' && c1 === 'TT2') || (c0 === 'TT2' && c1 === 'IY'))) {
        out.push({ idx: k, stationId: s[0], station: name, label: CHAIN_ABBR[c1] || '', nextDep: nextCrewDepot(chains, k), startDep, kind: 'oda' });
      }
    }
    return out;
  }
  // data/typechanges.json の種別変更（[{駅名, 新種別}] の配列、駅順）
  function typeChangesOf(day, t) {
    if (!t || !S.typeChanges || !S.typeChanges.trains) return [];
    const d = S.typeChanges.trains[day === 'holiday' ? 'holiday' : 'weekday'];
    if (!d) return [];
    const k = `${t.no || 'sub'}:${t.o}:${t.d}:${t.f}:${t.l}`;
    const arr = d[k];
    return Array.isArray(arr) ? arr : [];
  }
  // v13: 灰色表示の行をタップ → その列車の灰色表示をすべて解除して通常表示に戻す（区切り行は廃止したので解除のみ）。
  function unlockOutsideSection(id) {
    if (!id) return;
    const arr = Array.isArray(S.edits.unlock) ? S.edits.unlock.slice() : [];
    if (arr.includes(id)) return;
    arr.push(id);
    S.edits.unlock = arr;
    saveEdits();
    renderGrid();
    toast('灰色表示を通常表示に戻しました');
  }

  function renderGrid() {
    const t = S.train;
    const table = $('ttGrid');
    table.innerHTML = '';
    if (!t) return;
    const showPass = !!S.settings.showPass;
    const showLoopPass = S.settings.showLoopPass !== false;
    const loopSet = loopStationSet();
    const showSec = S.settings.showSec !== false;
    ensureTimeline();
    const st = t.st;
    // v8: 乗務区切替（外・{路線略称}）と種別変更枠（{駅}から{新種別}）
    const boundaries = sectionBoundaries(t);
    const bByStation = new Map(boundaries.map((b) => [b.idx, b]));
    const unlocked = new Set(Array.isArray(S.edits.unlock) ? S.edits.unlock : []);
    const tcByStation = new Map();
    typeChangesOf(S.day, t).forEach((c) => { if (Array.isArray(c) && c[0] && !tcByStation.has(c[0])) tcByStation.set(c[0], c[1]); });
    let outsideB = null;
    // first / last timed (stopping) index
    let firstTimed = -1, lastTimed = -1;
    st.forEach((s, i) => {
      if (s[1] >= 0 || s[2] >= 0) {
        if (firstTimed < 0) firstTimed = i;
        lastTimed = i;
      }
    });

    const rows = [];
    st.forEach((s, i) => {
      const a = s[1], d = s[2];
      const isPass = a < 0 && d < 0;
      if (!isPass) { rows.push({ i, a, d, isPass: false, isLoop: false }); return; }
      // v7: 待避設備のある駅（待避駅）を通過する行は、通過時刻つきで表示（既定ON）
      const isLoop = loopSet.has(S.stations[s[0]] || '');
      if (isLoop && showLoopPass) { rows.push({ i, a, d, isPass: true, isLoop: true }); return; }
      // それ以外の通過駅（または待避通過時刻をOFFにしたとき）は従来どおり「通過駅も表示する」で「レ」表示
      if (showPass) rows.push({ i, a, d, isPass: true, isLoop: false });
    });

    const colgroup = document.createElement('colgroup');
    // v16: IMG_1086 実測の列比率（駅名 19.3%／着 37.5%／記号 5.9%／発 37.3%）
    [19.3, 37.5, 5.9, 37.3].forEach((w) => {
      const c = document.createElement('col');
      c.style.width = w + '%';
      colgroup.appendChild(c);
    });
    table.appendChild(colgroup);

    const tbody = document.createElement('tbody');
    rows.forEach((r) => {
      // v13: 乗務区切替駅（神宮前・上小田井）は境界の基準（外・〇〇の区切り行は出さない）。
      // v15: 境界の適用（outsideB の設定）はこの行と種別変更枠を描いた後に移した（切替駅そのものは白のまま、次の行から灰色）。
      const bHere = bByStation.get(r.i);
      const tr = document.createElement('tr');
      tr.dataset.idx = String(r.i);
      const name = S.stations[st[r.i][0]] || '';
      if (!r.isPass) {
        tr.classList.add('timrow');
        tr.setAttribute('role', 'button');
        tr.title = 'タップで停車駅を選択（進段）';
        if (r.i === firstTimed) tr.classList.add('origrow');
        if (r.i === lastTimed) tr.classList.add('destrow');
      } else if (r.isLoop) {
        tr.classList.add('passrow', 'hikae');
      } else {
        tr.classList.add('passrow');
      }

      const tdSt = document.createElement('td');
      tdSt.className = 'st';
      tdSt.textContent = shortName(name);
      tdSt.title = name;

      const tdA = document.createElement('td');
      tdA.className = 'tm';
      const tdSym = document.createElement('td');
      tdSym.className = 'sym';
      const tdD = document.createElement('td');
      tdD.className = 'tm';

      if (r.isPass && r.isLoop) {
        // v7: 待避駅の通過時刻（参考写真 IMG_1828: 聚楽 08:31 / 西口 08:59 の行）
        // 着欄・記号欄は空欄、発欄に通過時刻（15秒刻み）だけを表示。停車駅ではないので停車確認の対象外。
        const tl = tlEntry(r.i);
        const raw = tl && tl.passSec != null ? tl.passSec : null;
        const ps = raw != null ? passTick(raw) : null;
        const ov = loopOvertakeOf(S.day, t, name);
        if (ps != null) {
          setTimeCell(tdD, ps, showSec);
          tdD.title = `${fmtHMS(ps)}（通過・距離・速度計算による推定値）`;
        }
        tr.title = ov
          ? `${name}（待避駅・通過推定・${ov.no || ''}列車の待避あり）`
          : `${name}（待避駅・通過推定）`;
        tr.setAttribute('aria-label', `${name} 通過 ${ps != null ? fmtHMFromSec(ps) : ''}`);
      } else if (r.isPass) {
        tdSym.textContent = 'レ';
        tdSym.title = '通過';
      } else {
        // 「〃」での省略は行わない。
        // 始発駅: 着は空欄・発を表示 / 終着駅: 着を表示・発は空欄 /
        // 中間駅: 公式PDFに片方しか無い場合も、同じ HH:MM を着・発の両方に表示する。
        const isFirst = r.i === firstTimed;
        const isLast = r.i === lastTimed;
        const tl = tlEntry(r.i);
        if (!isFirst) {
          const arrSec = tl && tl.arrSec != null ? tl.arrSec : null;
          if (arrSec != null) setTimeCell(tdA, arrSec, showSec);
        }
        if (!isLast) {
          const depSec = tl && tl.depSec != null ? tl.depSec : null;
          if (depSec != null) setTimeCell(tdD, depSec, showSec);
        }
        if (r.a >= 0 && r.d >= 0 && (r.d - r.a) >= 2) {
          tdSym.innerHTML = '<span class="wait">⊗</span>';
          tdSym.title = `停車時間あり（${fmtMin(r.a)} → ${fmtMin(r.d)}）`;
        }
      }
      tr.append(tdSt, tdA, tdSym, tdD);
      // v8/v13: 乗務区切替の外セクション（灰色表示）— 切替駅の次の行から末尾まで。灰色行のどれかをタップすると通常表示に戻る
      // v14: 解除キーの接頭辞は out14:（v8〜v13 の旧 unlock out: は無効のまま）。
      if (outsideB && !unlocked.has(outsideB.id)) {
        tr.classList.add('outside-gray');
        tr.dataset.outid = outsideB.id;
        if (tr.classList.contains('timrow')) {
          const who = outsideB.nextDep && outsideB.nextDep !== outsideB.startDep
            ? `乗務区切替: ${outsideB.startDep} → ${outsideB.nextDep}（${outsideB.station}）`
            : `乗務区切替: ${outsideB.station}で乗務員交代（${outsideB.nextDep || outsideB.startDep}）`;
          tr.title = `${who} — 灰色表示（乗務区切替の外区間）。タップで通常表示に戻す（通常表示後はタップで進段選択）`;
        }
      }
      tbody.appendChild(tr);
      // v8: 種別変更枠（{短縮駅名}から{新種別}）— 変更駅の行の直後（種別ごとの色・フォント）
      if (!r.isPass && tcByStation.has(name)) {
        const nt = tcByStation.get(name);
        const tb = document.createElement('tr');
        tb.className = 'secrow sec-typechg';
        tb.dataset.type = nt;
        tb.title = `種別変更: ${name}から${nt}（公式PDFの注記）`;
        const tdc = document.createElement('td');
        tdc.colSpan = 4;
        tdc.textContent = `${shortName(name)}から${nt}`;
        tb.appendChild(tdc);
        tbody.appendChild(tb);
      }
      // v15: 乗務区切替駅（神宮前・上小田井）の行と、その下の種別変更枠（神宮から急行 など）は白のまま残し、
      // この次の行（金山・堀田 など両方向の次の停車駅）から末尾までを灰色表示にする。
      if (bHere) outsideB = Object.assign({ id: `out14:${bHere.stationId}` }, bHere);
    });

    table.appendChild(tbody);
    snapGridPixels();
    fillGridRows();
    fitGridNames();
    applyRowSelection(false);
  }

  // v19: 罫線・枠の隙間（1px の欠け・にじみ）の修正。
  // 時刻表の幅・列幅・行の高さを整数 CSS px に丸める。端数のまま（v18 は表幅 418.047px、列境 81.984 / 238.375 /
  // 262.969px、行 40.002px など）だと、実機 iPad の Safari で 1px 罫線が半端なピクセルに落ちてにじんだり、
  // セルの地色（黄色の選択行・灰色行）の境目に白いヘアラインが覗いたりする。
  // 左ペインの幅も整数pxにし、発着見出しの下端を整数pxに合わせて表の先頭行をちょうど罫線の位置から始める。
  function snapGridPixels() {
    const left = document.querySelector('.left');
    const side = document.querySelector('.side');
    const sb = document.querySelector('.subhead');
    const gw = $('gridWrap');
    const table = $('ttGrid');
    const rootStyle = document.documentElement.style;
    if (window.matchMedia('(max-width: 760px)').matches) {
      // スマホ（縦積み・全幅表示）は CSS のまま。インラインで上書きした値を戻す
      if (left) left.style.flex = '';
      if (side) side.style.flex = '';
      if (sb) sb.style.height = '';
      if (table) { table.style.width = ''; table.querySelectorAll('col').forEach((c) => { c.style.width = ''; }); }
      rootStyle.removeProperty('--grid-row-h');
      return;
    }
    if (!left || !side || !gw || !table) return;
    // 左右ペインの境目（縦の外枠線）を整数pxに
    const appW = $('app').clientWidth;
    if (appW > 0) {
      const lw = Math.round(appW * 0.628);
      left.style.flex = `0 0 ${lw}px`;
      side.style.flex = `1 1 ${appW - lw}px`;
    }
    // 発着見出しの下端（= 表の上端）を整数pxに
    if (sb) {
      sb.style.height = '';
      const r = sb.getBoundingClientRect();
      const frac = r.bottom - Math.round(r.bottom);
      if (Math.abs(frac) > 0.02) sb.style.height = (r.height - frac).toFixed(2) + 'px';
    }
    // 表の幅と列幅を整数pxに（合計が表幅と一致するよう最後の列で端数を吸収）
    const tw = Math.max(80, Math.round(gw.clientWidth * 0.815));
    table.style.width = tw + 'px';
    const ws = [Math.round(tw * 0.193), Math.round(tw * 0.375), Math.round(tw * 0.059)];
    ws.push(tw - (ws[0] + ws[1] + ws[2]));
    table.querySelectorAll('col').forEach((c, i) => { if (ws[i] != null) c.style.width = ws[i] + 'px'; });
    // 行の高さを整数pxに（v18 の 3.39vh は iPad 820×1180 で 40px）
    const rowH = Math.max(22, Math.min(40, Math.round(window.innerHeight * 0.0339)));
    rootStyle.setProperty('--grid-row-h', rowH + 'px');
  }

  // v16: IMG_1086 と同じく、停車駅の下に空の罫線行を画面下端（表の下端）まで埋める。
  // 行の高さは CSS で固定し（v18: 3.39vh・iPad 820×1180 で 40px）、伸縮させない。
  // 端数は最後の空行を部分的な高さにして下端 gap 0px に合わせる（長い列車で画面を超えるときは空行を入れずスクロール）。
  function fillGridRows() {
    const wrap = $('gridWrap');
    const table = $('ttGrid');
    if (!wrap || !table) return;
    table.querySelectorAll('tr.filler').forEach((tr) => tr.remove());
    const tbody = table.querySelector('tbody');
    if (!tbody) return;
    const rowTr = tbody.querySelector('tr');
    if (!rowTr) return;
    const firstCell = rowTr.querySelector('td');
    if (!firstCell) return;
    const avail = wrap.clientHeight;
    if (avail <= 0) return;
    // 行ピッチを実測（border-collapse の罫線共有を考慮して 2 行以上あれば差分から）
    const rows = [...tbody.children];
    let rowH = firstCell.getBoundingClientRect().height;
    if (rows.length >= 2) {
      const h2 = rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top;
      if (h2 > 4) rowH = h2;
    }
    if (rowH < 4) return;
    const existing = rows.length;
    const curH = tbody.getBoundingClientRect().height;
    const fullFillers = Math.max(0, Math.floor(avail / rowH) - existing);
    for (let k = 0; k < fullFillers; k++) {
      const tr = document.createElement('tr');
      tr.className = 'filler';
      for (let c = 0; c < 4; c++) tr.appendChild(document.createElement('td'));
      tbody.appendChild(tr);
    }
    const rem = avail - (curH + fullFillers * rowH) - 1;
    if (rem > 4) {
      // 最後の空行は残り高さぶんだけ（画面下端までピッタリ埋める）
      const tr = document.createElement('tr');
      tr.className = 'filler filler-part';
      for (let c = 0; c < 4; c++) {
        const td = document.createElement('td');
        td.style.height = rem.toFixed(1) + 'px';
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
      // v19: border-collapse の折り返し（±0.5px）を最後の空行で吸収し、表の下端を wrap の下端にぴったり合わせる
      const wr = wrap.getBoundingClientRect();
      const over = table.getBoundingClientRect().bottom - (wr.top + wrap.clientHeight);
      if (Math.abs(over) > 0.05 && Math.abs(over) < 4) {
        const nh = Math.max(4, rem - over);
        [...tr.children].forEach((td) => { td.style.height = nh.toFixed(2) + 'px'; });
      }
    }
  }

  // v16: 駅名欄が狭くなった（IMG_1086 の幅）ので、収まらない駅名は欄に合わせて自動縮小（省略しない）。
  // 描画結果は変わらないよう、まず td の内容の実幅を canvas で測ってから 1 回だけ縮小率を当てる。
  function fitGridNames() {
    const ctx = document.createElement('canvas').getContext('2d');
    document.querySelectorAll('#ttGrid td.st').forEach((td) => {
      td.style.fontSize = '';
      const txt = td.textContent || '';
      if (!txt || !ctx) return;
      const cs = getComputedStyle(td);
      let size = parseFloat(cs.fontSize) || 16;
      const padL = parseFloat(cs.paddingLeft) || 0;
      const padR = parseFloat(cs.paddingRight) || 0;
      const inner = td.clientWidth - padL - padR;
      if (inner <= 0) return;
      ctx.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
      const w = ctx.measureText(txt).width;
      if (w > inner) {
        size = Math.min(size, Math.max(9, size * inner / w * 0.99));
        td.style.fontSize = size.toFixed(1) + 'px';
      }
    });
  }

  // ------------------------------------------------------------------ 進段（タップで選んだ停車駅の行を黄橙色に）
  // 選んだ駅は列車ごとに S.edits.sel（停車駅の station index）として localStorage に保存する。
  function applyRowSelection(scroll) {
    const sel = S.edits.sel != null ? Number(S.edits.sel) : null;
    let target = null;
    document.querySelectorAll('#ttGrid tr[data-idx]').forEach((r) => {
      const on = sel != null && Number(r.dataset.idx) === sel;
      r.classList.toggle('selrow', on);
      if (on) { r.setAttribute('aria-current', 'true'); target = r; } else r.removeAttribute('aria-current');
    });
    if (scroll && target) scrollRowToUpperArea(target);
    updateEarlyLight();
  }

  // ------------------------------------------------------------------ v10/v11: 発車時刻30秒前〜発車時刻の赤点滅
  // ユーザー要望: 「次に合わせたらずっと点滅するのではなく発車時刻30秒前に次駅に合わせると点灯するように
  // してほしいのと 発車時刻になったら点灯を終了するようにしてほしい」（v10）
  // → v11: 「先程のものみたいに点灯？するのではなく固定になってしまっているため先程のように点灯するものに
  // 戻してほしいです」（30秒前〜発車時刻のウィンドウは v10 のまま、点灯を v9 と同じ点滅に戻す）
  // 乗務開始中または走行シミュレート中に停車駅行（次駅）を選んだとき、その1つ前の停車駅（これから発車する駅）
  // の発車時刻までが 0 < 残り <= 30 秒の間だけ、右パネルの時計枠（.clock-box）をピンク赤で点滅
  // （CSS early-light＋@keyframes early-blink）し、選んだ行をコーラル色（tr.selrow.early）にする。
  // 発車時刻になったら（残り <= 0）即座に消灯し、通常の白い時計枠・黄橙の選択行に戻る。
  // 30秒より前（残り > 30）・乗務開始/シミュレート外・始発駅の行（1つ前の停車駅がない）は点灯しない。
  const EARLY_LIGHT_SEC = 30;
  function fmtRemain(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
  // 選択中の停車駅（次駅）と、その1つ前の停車駅（これから発車する駅）の発車時刻を返す。
  function earlyLightTarget() {
    const sel = S.edits.sel != null ? Number(S.edits.sel) : null;
    if (sel == null || !S.train || !S.train.st || !S.train.st[sel]) return null;
    const tl = tlEntry(sel);
    if (!tl || !tl.stop) return null;          // 停車駅の行だけ（通過行・待避駅行は選択対象外）
    const stops = stopList(S.train);
    const k = stops.findIndex((s) => s.i === sel);
    if (k < 1) return null;                      // 始発駅の行は1つ前の停車駅がないので対象外
    const prev = stops[k - 1];
    const prevDep = prev.depSec != null ? prev.depSec : prev.arrSec;
    if (prevDep == null) return null;
    return { sel, prevName: prev.name, prevDep };
  }
  function updateEarlyLight(curSec) {
    if (curSec == null) curSec = activeSec();
    const box = document.querySelector('.clock-box');
    const cap = $('earlyCap');
    const t = earlyLightTarget();
    const rem = t ? (t.prevDep - curSec) : null;
    const on = !!(t && rem != null && (S.running || S.sim.active) && rem > 0 && rem <= EARLY_LIGHT_SEC);
    const tip = on ? `発車まで残り ${fmtRemain(rem)}（${shortName(t.prevName)}発・発車時刻30秒前に点灯）` : '';
    if (box) {
      box.classList.toggle('early-light', on);
      if (on) box.title = tip; else box.removeAttribute('title');
    }
    if (cap) {
      cap.hidden = !on;
      cap.textContent = on ? `▲ 発車まで残り ${fmtRemain(rem)}（${shortName(t.prevName)}発）` : '';
    }
    document.querySelectorAll('#ttGrid tr[data-idx]').forEach((r) => {
      const isSel = !!t && Number(r.dataset.idx) === t.sel;
      r.classList.toggle('early', !!(on && isSel));
      if (isSel && on) {
        if (r.dataset.earlyTitle == null) r.dataset.earlyTitle = r.title || '';
        r.title = tip;
      } else if (isSel && r.dataset.earlyTitle != null) {
        r.title = r.dataset.earlyTitle || 'タップで停車駅を選択（進段）';
        delete r.dataset.earlyTitle;
      }
    });
  }

  // 選んだ行が表の上部（約28%）に来るようにグリッドだけを滑らかにスクロールし、先の駅も見えるようにする
  function scrollRowToUpperArea(tr) {
    const wrap = $('gridWrap');
    if (!wrap) return;
    const wr = wrap.getBoundingClientRect();
    const rr = tr.getBoundingClientRect();
    const max = Math.max(0, wrap.scrollHeight - wrap.clientHeight);
    const top = Math.max(0, Math.min(max, wrap.scrollTop + (rr.top - wr.top) - wrap.clientHeight * 0.28));
    try { wrap.scrollTo({ top, behavior: 'smooth' }); }
    catch (e) { wrap.scrollTop = top; }
  }

  // タップした停車駅行を進段選択（同じ行をもう一度タップで解除）
  function toggleRowSelection(i) {
    const sel = S.edits.sel != null ? Number(S.edits.sel) : null;
    const next = sel === i ? null : i;
    if (next == null) delete S.edits.sel; else S.edits.sel = next;
    saveEdits();
    applyRowSelection(true);
    if (next != null) {
      const s = S.train && S.train.st && S.train.st[i];
      const name = s ? (S.stations[s[0]] || '') : '';
      // 走行地点が未入力、または自動セットのままなら、選んだ駅名（短縮表示）に合わせる
      if (name) setRunAuto(shortName(name));
    }
  }

  // 右パネル「走行地点」への自動セット（手入力があれば上書きしない）
  function setRunAuto(name) {
    if (!S.edits.run || S.edits.runAuto) {
      S.edits.run = name;
      S.edits.runAuto = true;
      saveEdits();
      $('fRun').value = name;
    }
  }

  function renderSide() {
    $('fRun').value = S.edits.run != null ? S.edits.run : '';
    $('fCar').value = S.edits.carNo != null ? S.edits.carNo : '';
    $('fCarBadge').textContent = S.edits.carBadge != null ? (S.edits.carBadge || '·') : '簡';
    $('fSlow').value = S.edits.slow != null ? S.edits.slow : '';
    $('fNote').value = S.edits.note != null ? S.edits.note : '';
  }

  // v16: 走行地点の「自動」ピル（緑文字）は廃止したが、自動更新の状態管理（S.edits.runAuto）はそのまま使う。

  function renderDaySegs() {
    document.querySelectorAll('#listDaySeg button').forEach((b) => b.classList.toggle('on', b.dataset.day === S.listDay));
    document.querySelectorAll('#menuDaySeg button').forEach((b) => b.classList.toggle('on', b.dataset.day === S.day));
    document.querySelectorAll('#daySegModal button').forEach((b) => b.classList.toggle('on', b.dataset.day === S.day));
    $('mnuPass').classList.toggle('on', !!S.settings.showPass);
    $('mnuLoopPass').classList.toggle('on', S.settings.showLoopPass !== false);
    $('mnuColor').classList.toggle('on', !!S.settings.colored);
    $('mnuSec').classList.toggle('on', S.settings.showSec !== false);
    const passEl = $('mnuPass');
    passEl.textContent = S.settings.showPass ? '通過駅も表示中（停車駅のみに戻す）' : '通過駅も表示する';
    $('dayNote').textContent = `現在表示中: ${dayLabel(S.day)}ダイヤ`;
    // v19: シミュレーション中だけ ⋮ メニューに「シミュレーション終了（実時刻へ）」を出す
    const sx = $('mnuSimExit');
    if (sx) sx.hidden = !S.sim.active;
  }

  // ------------------------------------------------------------------ clock & running state
  function buildClock() {
    const ticks = $('ticks');
    const nums = $('nums');
    const NS = 'http://www.w3.org/2000/svg';
    let html = '';
    for (let i = 0; i < 60; i++) {
      const ang = (i * 6 - 90) * Math.PI / 180;
      const major = i % 5 === 0;
      const r1 = major ? 38.5 : 41.5;
      const r2 = 45.5;
      const x1 = 50 + r1 * Math.cos(ang), y1 = 50 + r1 * Math.sin(ang);
      const x2 = 50 + r2 * Math.cos(ang), y2 = 50 + r2 * Math.sin(ang);
      html += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="#111" stroke-width="${major ? 1.6 : 0.8}"/>`;
    }
    ticks.innerHTML = html;
    let nh = '';
    for (let n = 1; n <= 12; n++) {
      const ang = (n * 30 - 90) * Math.PI / 180;
      const r = 32.5;
      const x = 50 + r * Math.cos(ang), y = 50 + r * Math.sin(ang) + 2.6;
      nh += `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" text-anchor="middle" font-size="9" font-weight="600" fill="#111" font-family="Helvetica, Arial, sans-serif">${n}</text>`;
    }
    nums.innerHTML = nh;
  }

  function realNowSec() {
    const now = new Date();
    let sec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + now.getMilliseconds() / 1000;
    if (S.train) {
      const f = S.train.f != null ? S.train.f : 0;
      if (f >= 20 * 60 && sec < 6 * 3600) sec += 86400;   // 深夜帯の列車
    }
    return sec;
  }
  // 表示・判定の基準時刻: シミュレート中は simSec、通常は現在時刻（秒）
  function activeSec() { return S.sim.active ? S.sim.sec : realNowSec(); }

  function tickClock() {
    const nowMs = Date.now();
    if (S.sim.active) {
      if (S.sim.playing) {
        const dt = Math.min(1, Math.max(0, (nowMs - (S.sim.lastTs || nowMs)) / 1000));
        S.sim.sec += dt * S.sim.rate;
        const tl = ensureTimeline();
        if (tl && tl.endSec != null && S.sim.sec >= tl.endSec + 30) {
          S.sim.sec = tl.endSec + 30;
          setSimPlaying(false);
        }
      }
      S.sim.lastTs = nowMs;
    }
    const cur = activeSec();
    const hh = Math.floor(cur / 3600);
    const mm = Math.floor(cur / 60) % 60;
    const ssFrac = cur % 60;
    $('digi').textContent = `${pad2(hh)} : ${pad2(mm)} : ${pad2(Math.floor(ssFrac))}`;
    const sec = ssFrac;
    const min = mm + sec / 60;
    const hr = (hh % 12) + min / 60;
    $('hHand').setAttribute('transform', `rotate(${(hr * 30).toFixed(2)} 50 50)`);
    $('mHand').setAttribute('transform', `rotate(${(min * 6).toFixed(2)} 50 50)`);
    $('sHand').setAttribute('transform', `rotate(${(sec * 6).toFixed(2)} 50 50)`);
    if (S.running || S.sim.active) {
      updateRunningHighlight(cur);
      checkStopAlert(cur);
      updateLivePosition(cur);
    }
    updateSimUI(cur);
    updateEarlyLight(cur);
  }

  function updateRunningHighlight(curSec) {
    const rows = document.querySelectorAll('#ttGrid tr[data-idx]');
    rows.forEach((r) => r.classList.remove('now'));
    // v16: 時計下の緑文字キャプション「▲ 次の停車駅: …」は廃止（ユーザー要望 #1169）。行の黄色ハイライトは続ける。
    if ((!S.running && !S.sim.active) || !S.train) return;
    if (curSec == null) curSec = activeSec();
    const stops = stopList(S.train);
    let next = null;
    for (const s of stops) {
      const depSec = s.depSec != null ? s.depSec : s.arrSec;   // 次の停車駅（終着は到着時刻）
      if (depSec != null && depSec >= curSec) { next = s; break; }
    }
    if (!next) return;
    const row = document.querySelector(`#ttGrid tr[data-idx="${next.i}"]`);
    if (row) row.classList.add('now');
  }

  // ------------------------------------------------------------------ stop confirmation alert
  // 停車駅の一覧（通過駅を除く）。各駅に表示用の着時刻（arr）・発時刻（dep）と始発/終着フラグを持たせる。
  // 公式PDFは始発駅に発時刻だけ、終着駅に着時刻だけ（データ上は dep 側）を持つことがあるため補正する。
  function stopList(t) {
    ensureTimeline();
    const stops = [];
    t.st.forEach((s, i) => {
      if (s[1] < 0 && s[2] < 0) return;
      const e = tlEntry(i);
      stops.push({
        i, name: S.stations[s[0]] || '', a: s[1], d: s[2],
        arrSec: e && e.stop ? e.arrSec : null,
        depSec: e && e.stop ? e.depSec : null,
      });
    });
    stops.forEach((s, k) => {
      s.first = k === 0;
      s.last = k === stops.length - 1;
      s.arr = s.first ? null : (s.a >= 0 ? s.a : (s.d >= 0 ? s.d : null));
      s.dep = s.last ? null : (s.d >= 0 ? s.d : (s.a >= 0 ? s.a : null));
    });
    return stops;
  }

  function stopKey(s) { return `${s.i}:${s.a}:${s.d}`; }

  function stopTimeSec(s) {
    if (s.arrSec != null) return s.arrSec;
    if (s.depSec != null) return s.depSec;
    const m = s.arr != null ? s.arr : s.dep;
    return m == null ? null : m * 60;
  }
  // 接近とみなす時間帯の終わり（秒）: 到着+15秒。停車時間（着→発）がある駅は発車時刻まで待てる。
  function stopWindowEndSec(s, tSec) {
    const depSec = s.depSec != null ? s.depSec : tSec;
    return Math.max(tSec + STOP_ALERT_AFTER_SEC, depSec);
  }

  function confirmedSet(sim) {
    if (!S.train) return new Set();
    const map = sim ? S.simConfirmed : S.confirmed;
    const k = trainKey(S.day, S.train);
    if (!map[k]) map[k] = new Set();
    return map[k];
  }

  // 停車確認画面の着・発時刻（秒表示ONなら HH:MM:SS、OFFなら HH:MM）
  function renderStopAlertTimes(stop) {
    const showSec = S.settings.showSec !== false;
    $('saArr').textContent = stop.arrSec != null ? (showSec ? fmtHMS(stop.arrSec) : fmtHMFromSec(stop.arrSec))
      : (stop.arr != null ? fmtMin(stop.arr) : '—');
    $('saDep').textContent = stop.depSec != null ? (showSec ? fmtHMS(stop.depSec) : fmtHMFromSec(stop.depSec))
      : (stop.dep != null ? fmtMin(stop.dep) : '—');
    $('saArr').title = stop.arrSec != null ? `${fmtHMS(stop.arrSec)}着（距離・速度計算による推定値）` : '始発（着時刻なし）';
    $('saDep').title = stop.depSec != null ? `${fmtHMS(stop.depSec)}発（距離・速度計算による推定値）` : '終着（発時刻なし）';
    const note = $('saNote');
    if (note) note.hidden = !showSec;
  }

  // v12: 停車確認の2段階表示
  //   Stage 1 = 予告画面（#stopAlert.stop-prealert）: 白地に赤文字・ボタンなし。5秒間表示。
  //   Stage 2 = 従来の赤い停車確認画面（#stopAlert.stop-confirm）: 黄色い「停車確認」ボタン。
  // 予告画面をタップすると待たずに Stage 2 へ進む。
  function clearStopAlertTimer() {
    if (S.alert && S.alert.timer) {
      clearTimeout(S.alert.timer);
      S.alert.timer = null;
    }
  }

  function setStopAlertStage(stage) {
    const a = S.alert;
    if (!a) return;
    clearStopAlertTimer();
    a.stage = stage;
    const el = $('stopAlert');
    if (!el) return;
    el.classList.toggle('stop-prealert', stage === 'pre');
    el.classList.toggle('stop-confirm', stage === 'confirm');
    el.setAttribute('aria-label', stage === 'pre' ? '停車確認（まもなく）' : '停車確認');
    fitTextWidth($('saStation'), 16);
  }

  function startStopPreAlertTimer() {
    const a = S.alert;
    if (!a) return;
    a.timer = setTimeout(() => {
      // 列車変更・乗務終了・確認済みなどで画面が閉じられていたら何もしない
      if (S.alert === a && a.stage === 'pre' && !$('stopAlert').hidden) {
        setStopAlertStage('confirm');
      }
    }, STOP_PREALERT_MS);
  }

  function showStopAlert(stop, mode) {
    if (!S.train || !stop) return;
    clearStopAlertTimer();
    S.alert = { stop, mode, stage: 'pre', timer: null };
    const cars = ($('carNum').value || '').trim() || '4';
    $('saCars').textContent = cars;
    const nm = shortName(stop.name);
    $('saStation').textContent = `${nm}停車`;
    $('saStation').title = stop.name;
    renderStopAlertTimes(stop);
    // 右パネルの走行地点にも接近駅名を表示（手入力があれば尊重）
    setRunAuto(nm);
    $('stopAlert').hidden = false;
    document.querySelector('.left').classList.add('alerting');
    setStopAlertStage('pre');
    startStopPreAlertTimer();
    if (S.running || S.sim.active) updateRunningHighlight(activeSec());
    try { $('stopAlert').scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
  }

  function hideStopAlert() {
    clearStopAlertTimer();
    S.alert = null;
    const el = $('stopAlert');
    if (el) {
      el.hidden = true;
      el.classList.remove('stop-prealert', 'stop-confirm');
    }
    const left = document.querySelector('.left');
    if (left) left.classList.remove('alerting');
  }

  function confirmStopAlert() {
    const a = S.alert;
    if (a && S.train && (a.mode === 'auto' || a.mode === 'sim')) confirmedSet(a.mode === 'sim').add(stopKey(a.stop));
    hideStopAlert();
    if (S.running || S.sim.active) updateRunningHighlight(activeSec());
  }

  // 乗務中（またはシミュレート中）: 未確認の停車駅の接近時間帯に入っていたら自動で停車確認画面を出す
  function checkStopAlert(curSec) {
    if (!S.train || S.alert) return;
    if (!S.running && !S.sim.active) return;
    if (curSec == null) curSec = activeSec();
    const isSim = S.sim.active;
    const conf = confirmedSet(isSim);
    const stops = stopList(S.train);
    for (const s of stops) {
      const tSec = stopTimeSec(s);
      if (tSec == null) continue;
      if (conf.has(stopKey(s))) continue;
      const start = tSec - STOP_ALERT_BEFORE_SEC;
      const end = stopWindowEndSec(s, tSec);
      if (curSec >= start && curSec <= end) { showStopAlert(s, isSim ? 'sim' : 'auto'); return; }
      if (curSec < start) return;   // これより先の駅はまだ先
    }
  }

  // ⋮ メニューの「停車確認画面テスト」: 時計に関係なく停車確認画面をプレビューする
  function openStopAlertTest() {
    if (!S.train) return;
    const stops = stopList(S.train);
    if (!stops.length) return;
    const curSec = activeSec();
    const conf = confirmedSet(S.sim.active);
    let pick = null;
    if (S.running || S.sim.active) {
      // 乗務中・シミュレート中なら、本来出るはずの「次の停車駅」
      for (const s of stops) {
        const tSec = stopTimeSec(s);
        if (tSec == null || conf.has(stopKey(s))) continue;
        if (stopWindowEndSec(s, tSec) >= curSec) { pick = s; break; }
      }
    } else {
      // 非乗務中は、現在時刻以降の最初の中間停車駅（着・発の両方がある駅）
      pick = stops.find((s) => s.arr != null && s.dep != null && stopTimeSec(s) >= curSec) || null;
    }
    if (!pick) {
      // 全駅が過ぎている場合は運行後半（約3/4地点）の代表駅をプレビュー
      pick = stops[Math.min(stops.length - 2, Math.max(1, Math.round((stops.length - 1) * 0.75)))] || stops[0];
    }
    showStopAlert(pick, S.sim.active ? 'sim' : 'test');
  }

  // ------------------------------------------------------------------ v5: 走行地点の自動移動
  function entryName(i) {
    const t = S.train;
    return t && t.st[i] ? shortName(S.stations[t.st[i][0]] || '') : '';
  }
  // 時刻 curSec のときの走行地点ラベル（駅名 / 駅A〜駅B間）
  function positionLabel(tl, curSec) {
    const ent = tl.entries;
    let first = -1, last = -1;
    for (let i = 0; i < ent.length; i++) {
      if (ent[i]) { if (first < 0) first = i; last = i; }
    }
    if (first < 0) return null;
    const eF = ent[first];
    const startDep = eF.stop ? eF.depSec : eF.passSec;
    if (curSec < startDep) return entryName(first);
    for (let i = first; i <= last; i++) {
      const e = ent[i];
      if (!e) continue;
      if (e.stop) {
        // 停車中（停車駅に停まっている）
        if ((e.arrSec == null || curSec >= e.arrSec) && (e.depSec == null || curSec < e.depSec)) {
          return entryName(i);
        }
      }
      const tLeave = e.stop ? e.depSec : e.passSec;
      if (tLeave == null) continue;
      if (curSec >= tLeave) {
        let j = i + 1;
        while (j <= last && !ent[j]) j++;
        if (j > last) return entryName(last);   // 終着駅に到着後
        const ne = ent[j];
        const tArr = ne.stop ? (ne.arrSec != null ? ne.arrSec : ne.depSec) : ne.passSec;
        if (curSec < tArr) return `${entryName(i)}〜${entryName(j)}間`;
      }
    }
    return entryName(last);
  }

  function updateLivePosition(curSec) {
    if (!S.train) return;
    if (!S.running && !S.sim.active) return;
    if (S.edits.runAuto === false) return;   // 手入力があれば上書きしない
    const tl = ensureTimeline();
    if (!tl) return;
    if (curSec == null) curSec = activeSec();
    const label = positionLabel(tl, curSec);
    if (label == null) return;
    if (S.edits.run !== label || S.edits.runAuto !== true) {
      S.edits.run = label;
      S.edits.runAuto = true;
      saveEdits();
      $('fRun').value = label;
    }
  }

  // ------------------------------------------------------------------ v5: 走行シミュレート（テスト時計）
  function simBounds() {
    const tl = ensureTimeline();
    if (!tl || tl.startSec == null) return null;
    const lo = Math.floor(tl.startSec - 60);
    const hi = Math.max(Math.ceil(tl.endSec + 60), lo + 60);
    return { lo, hi };
  }

  function startSim(sec) {
    if (!S.train) return;
    const tl = ensureTimeline();
    if (!tl || tl.startSec == null) return;
    S.sim.active = true;
    S.sim.playing = false;
    S.sim.lastTs = Date.now();
    S.simConfirmed = {};   // v19: 新しいシミュレーション開始時は停車確認の確認済みをリセット
    if (sec != null) S.sim.sec = sec;
    else {
      const b = simBounds();
      const rn = realNowSec();
      if (b && rn >= b.lo && rn <= b.hi) S.sim.sec = rn;
      else S.sim.sec = tl.startSec - 70;   // 発車70秒前（停車確認の60秒前より手前）から開始
    }
    hideStopAlert();
    // v16: 画面下に浮かぶ SIM バーは廃止。シミュレートは ⋮メニューのモーダル内で操作する。
    setSimPlaying(false);
    tickClock();
  }

  function exitSim(silent) {
    if (!S.sim.active) { $('ovSim').hidden = true; return; }
    S.sim.active = false;
    S.sim.playing = false;
    $('ovSim').hidden = true;
    if (S.alert && S.alert.mode === 'sim') hideStopAlert();
    setSimPlaying(false);
    // v19: シミュレーション終了時に「次の停車駅」の黄色ハイライト（tr.now）を残さない。
    // 乗務中なら実時刻での次の停車駅に付け替え、乗務外なら消す。
    if (S.running) updateRunningHighlight(activeSec());
    else document.querySelectorAll('#ttGrid tr.now').forEach((r) => r.classList.remove('now'));
    updateEarlyLight(activeSec());
    if (!silent) {
      tickClock();
      toast('現在時刻に戻しました');
    }
  }

  function setSimPlaying(on) {
    S.sim.playing = !!on;
    if (on) S.sim.lastTs = Date.now();
    const pl = $('simPlay');
    if (pl) pl.textContent = S.sim.playing ? '⏸ 一時停止' : '▶ 再生';
  }

  function simSetSec(sec) {
    const b = simBounds();
    if (!b || !S.sim.active) return;
    S.sim.sec = Math.max(b.lo, Math.min(b.hi, sec));
    S.sim.lastTs = Date.now();
    tickClock();
  }

  function updateSimUI(cur) {
    if (!S.sim.active) return;
    const tl = ensureTimeline();
    if (!tl || tl.startSec == null) return;
    const tStr = fmtHMS(Math.floor(S.sim.sec));
    const st = $('simTime'); if (st) st.textContent = tStr;
    const b = simBounds();
    if (b) {
      const rg = $('simRange');
      if (rg) {
        rg.value = String(Math.max(0, Math.min(1000, Math.round(1000 * (S.sim.sec - b.lo) / (b.hi - b.lo)))));
      }
    }
    const sub = $('simSub');
    if (sub && S.train) {
      sub.textContent = `${shortName(S.train.o)} ${fmtHMS(tl.startSec)} 発 → ${shortName(S.train.d)} ${fmtHMS(tl.endSec)} 着（推定・距離／速度計算）`;
    }
  }

  function openSimPanel() {
    if (!S.train) return;
    if (!S.sim.active) startSim();
    // v19: モーダルを閉じている間もシミュレーションは動き続けている。
    // 開き直したときは今の走行時刻・再生状態（▶ 再生／⏸ 一時停止）をそのまま表示する。
    const pl = $('simPlay');
    if (pl) pl.textContent = S.sim.playing ? '⏸ 一時停止' : '▶ 再生';
    updateSimUI(activeSec());
    $('ovSim').hidden = false;
  }

  function simJumpTo(kind) {
    if (!S.train) return;
    if (!S.sim.active) startSim();
    const tl = ensureTimeline();
    if (!tl || tl.startSec == null) return;
    if (kind === 'dep') { simSetSec(tl.startSec - 10); return; }
    // 最初の途中駅（到着時刻あり）の 70 秒前
    const stops = stopList(S.train);
    let target = null;
    for (let k = 1; k < stops.length - 1; k++) { if (stops[k].arrSec != null) { target = stops[k]; break; } }
    if (!target) target = stops[stops.length - 1];
    if (target && target.arrSec != null) simSetSec(target.arrSec - 70);
    else simSetSec(tl.startSec - 10);
  }


  // ------------------------------------------------------------------ day switching
  async function switchDay(day) {
    if (!DAY_LABEL[day]) return;
    if (day === S.day) { closeOverlaysKeepSim(); return; }
    let d;
    try { d = await loadDay(day); } catch (e) { toast('データの読み込みに失敗しました'); return; }
    const no = S.train ? S.train.no : '';
    if (!no) {
      // 地下鉄線内のみの列車は番号がない: 同じ区間があれば切替、なければ案内のみ
      const cands = (d.list || []).filter((x) => x._sub && x.o === S.train.o && x.d === S.train.d);
      if (cands.length) { setTrain(day, cands[0]._idx); toast(`${dayLabel(day)}ダイヤの地下鉄線内列車を表示`); }
      else { toast(`${dayLabel(day)}ダイヤに同じ列車はありません`); }
      return;
    }
    const cands = d.byNo.get(no) || [];
    if (cands.length) {
      const pick = cands.find((x) => x.o === S.train.o && x.d === S.train.d) || cands[0];
      setTrain(day, pick._idx);
      toast(`${dayLabel(day)}ダイヤの ${no}列車 を表示しました`);
    } else {
      closeOverlaysKeepSim();
      renderDaySegs();
      toast(`${dayLabel(day)}ダイヤに ${no}列車 はありません（${dayLabel(S.day)}のみ）`);
    }
  }

  // ------------------------------------------------------------------ train number modal
  function normalizeQuery(q) {
    return String(q || '').trim().toUpperCase().replace(/\s+/g, '').replace(/列車$/, '');
  }

  function openNumberModal(prefill) {
    $('ovNumber').hidden = false;
    const inp = $('numInput');
    inp.value = prefill != null ? prefill : (S.train && S.train.no ? S.train.no : '');
    $('numResult').innerHTML = '';
    $('numDayHint').textContent = `対象ダイヤ: ${dayLabel(S.day)} （列車番号は数字＋英字あり / 例: 980, 840A, 641F）`;
    renderNumberSuggest();
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
  }

  function renderNumberSuggest() {
    const d = S.days[S.day];
    const box = $('numSuggest');
    box.innerHTML = '';
    if (!d) return;
    const q = normalizeQuery($('numInput').value);
    const nums = [...d.byNo.keys()];
    let list;
    if (!q) {
      list = nums.slice(0, 14);
    } else {
      list = nums.filter((n) => n.startsWith(q)).slice(0, 16);
      if (list.length === 0) list = nums.filter((n) => n.includes(q)).slice(0, 16);
    }
    list.forEach((n) => {
      const b = document.createElement('button');
      b.type = 'button';
      const cnt = d.byNo.get(n).length;
      b.innerHTML = `${n}${cnt > 1 ? `<small>×${cnt}</small>` : ''}`;
      b.addEventListener('click', () => { $('numInput').value = n; submitNumber(); });
      box.appendChild(b);
    });
  }

  async function submitNumber() {
    const q = normalizeQuery($('numInput').value);
    const res = $('numResult');
    res.innerHTML = '';
    if (!q) return;
    const d = S.days[S.day];
    const matches = d.byNo.get(q) || [];
    if (matches.length === 1) {
      setTrain(S.day, matches[0]._idx);
      toast(`${matches[0].no}列車（${matches[0].o} → ${matches[0].d}）`);
      return;
    }
    if (matches.length > 1) {
      res.appendChild(msgEl(`「${q}」は${dayLabel(S.day)}に${matches.length}本あります。表示する列車を選んでください。`));
      matches.forEach((t) => res.appendChild(resultItem(t, S.day)));
      return;
    }
    // not found on this day: check the other day
    const other = S.day === 'weekday' ? 'holiday' : 'weekday';
    let od = null;
    try { od = await loadDay(other); } catch (e) { /* ignore */ }
    const om = od ? (od.byNo.get(q) || []) : [];
    if (om.length) {
      const msg = msgEl(`「${q}」は${dayLabel(S.day)}ダイヤにはありません。${dayLabel(other)}ダイヤには${om.length}本あります。`);
      const btns = document.createElement('div');
      btns.className = 'btnrow';
      const b1 = document.createElement('button');
      b1.type = 'button'; b1.className = 'pill primary';
      b1.textContent = `${dayLabel(other)}ダイヤで表示`;
      b1.addEventListener('click', async () => {
        await loadDay(other);
        setTrain(other, om[0]._idx);
        toast(`${dayLabel(other)}ダイヤの ${q}列車 を表示しました`);
      });
      btns.appendChild(b1);
      if (om.length > 1) {
        om.forEach((t) => res.appendChild(resultItem(t, other, true)));
      }
      msg.appendChild(btns);
      res.prepend(msg);
      return;
    }
    res.appendChild(msgEl(`「${q}」は平日・土・休日のいずれにも見つかりませんでした。<br>列車番号は公式PDFの表記どおりに入力してください（例: 980, 840A, 641F）。<br>列車一覧から路線・駅で探すこともできます。`));
  }

  function msgEl(html) {
    const div = document.createElement('div');
    div.className = 'num-msg';
    div.innerHTML = html;
    return div;
  }

  function resultItem(t, day, fromOther) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'res-item';
    const type = t.t || '普通';
    b.innerHTML = `<span class="no">${t.no || '—'}</span>
      <span class="ty" data-type="${esc(type)}">${esc(type)}</span>
      <span class="route">${esc(t.o)} → ${esc(t.d)} <span class="line">${esc(lineTitle(t))}${t._sub ? '（地下鉄線内）' : ''}${fromOther ? '・' + dayLabel(day) : ''}</span></span>
      <span class="tm">${fmtMin(t.f)}</span>`;
    b.addEventListener('click', () => setTrain(day, t._idx));
    return b;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ------------------------------------------------------------------ train list drawer
  function openList() {
    S.listDay = S.day;
    S.listLimit = 120;
    $('ovList').hidden = false;
    ensureListDay(S.listDay).then(() => {
      buildListFilters();
      renderList();
    });
  }

  async function ensureListDay(day) {
    if (!S.days[day]) {
      $('listBody').innerHTML = '<div class="num-msg">読み込み中…</div>';
      try { await loadDay(day); } catch (e) { $('listBody').innerHTML = '<div class="num-msg">読み込みに失敗しました</div>'; }
    }
  }

  function buildListFilters() {
    const lineSel = $('listLine');
    if (lineSel.options.length <= 1) {
      LINE_ORDER.forEach((code) => {
        const o = document.createElement('option');
        o.value = code;
        o.textContent = LINE_FILTER_LABEL[code] || LINE_SHORT[code] || code;
        lineSel.appendChild(o);
      });
    }
    const typeSel = $('listType');
    if (typeSel.options.length <= 1) {
      TYPE_ORDER.forEach((ty) => {
        const o = document.createElement('option');
        o.value = ty; o.textContent = ty;
        typeSel.appendChild(o);
      });
    }
  }

  function filteredList() {
    const d = S.days[S.listDay];
    if (!d) return [];
    const q = normalizeQuery($('listSearch').value);
    const line = $('listLine').value;
    const type = $('listType').value;
    const dir = $('listDir').value;
    return d.list.filter((t) => {
      if (line && !((t.lc && t.lc.includes(line)) || t.l === line)) return false;
      if (type && t.t !== type) return false;
      if (dir && t.dir !== dir) return false;
      if (q) {
        const hay = [];
        if (t.no) hay.push(t.no.toUpperCase());
        hay.push(t.o, t.d, shortName(t.o), shortName(t.d), t.t || '');
        if (t.n) hay.push(t.n);
        for (const s of t.st) hay.push(S.stations[s[0]] || '');
        const ok = hay.some((h) => h && (h.includes(q) || h.toUpperCase().includes(q)));
        if (!ok) return false;
      }
      return true;
    });
  }

  function renderList() {
    const arr = filteredList();
    const body = $('listBody');
    body.innerHTML = '';
    $('listCount').textContent = `${dayLabel(S.listDay)}: ${arr.length}本（全${S.days[S.listDay] ? S.days[S.listDay].list.length : 0}本）`;
    if (!arr.length) {
      body.innerHTML = '<div class="num-msg">条件に合う列車がありません。</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    const show = Math.min(arr.length, S.listLimit);
    for (let i = 0; i < show; i++) {
      const t = arr[i];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'trow';
      const type = t.t || '普通';
      b.innerHTML = `<span class="no">${t.no || '地下鉄'}</span>
        <span class="ty" data-type="${esc(type)}">${esc(type)}</span>
        <span class="route">${esc(t.o)} → ${esc(t.d)}<small>${esc(lineTitle(t))}${t._sub ? '・地下鉄線内' : ''}${t.star ? '・＊運転日注意' : ''}${t.n ? '・' + esc(t.n) : ''}</small></span>
        <span class="tm">${fmtMin(t.f)}発</span>`;
      b.addEventListener('click', () => setTrain(S.listDay, t._idx));
      frag.appendChild(b);
    }
    body.appendChild(frag);
    if (arr.length > show) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'more-btn';
      more.textContent = `さらに表示（残り ${arr.length - show} 本）`;
      more.addEventListener('click', () => { S.listLimit += 200; renderList(); });
      body.appendChild(more);
    }
  }

  // ------------------------------------------------------------------ info modal
  function openInfo() {
    const m = S.meta || {};
    const c = m.counts || {};
    const wd = c.weekday || {}, hd = c.holiday || {};
    const html = `
      <div class="kv">
        <span>ダイヤ改正日</span><span>${esc(m.revision || '2026年3月14日改正')}</span>
        <span>出典</span><span>名古屋鉄道「路線別時刻表」公式PDF（2026.3.14改正・全${c.pdfs || 60}PDF）</span>
        <span>URL</span><span><a href="https://www.meitetsu.co.jp/train/timetable/" target="_blank" rel="noopener">https://www.meitetsu.co.jp/train/timetable/</a></span>
        <span>収録列車</span><span>平日 ${wd.trains != null ? wd.trains : '-'}本（ほか地下鉄線内のみ ${wd.subwayOnly != null ? wd.subwayOnly : 0}本）／ 土・休日 ${hd.trains != null ? hd.trains : '-'}本（ほか ${hd.subwayOnly != null ? hd.subwayOnly : 0}本）</span>
        <span>駅数</span><span>${c.stations || '-'}駅</span>
      </div>
      <h4>データの注意点</h4>
      <ul>
        <li>公式PDFは<b>秒を切り捨てて</b>掲載しているため、分（HH:MM）はPDFの記載どおりです。v12 から実機タブレットの写真（IMG_1086 の「09:19 ⁴⁰」）に合わせ、時刻の右肩に<b>コロンなしの2桁の秒（SS）</b>を小さく上付き表示します。<b>この秒は、駅間の営業キロ（全15路線・${(S.dist && S.dist.audit && S.dist.audit.uniquePairs) || 307}区間）と路線最高速度・加減速性能（加速2.8・減速3.8 km/h/s）から走行曲線を計算した推定値</b>で、実物の運転時刻表（スタフ）と同じ<b>15秒単位（:00 / :15 / :30 / :45）に四捨五入</b>しています（⋮メニュー「秒表示（推定）」でON/OFF切替、既定ON）。</li>
        <li>画面上部の「名古屋乗務区」「神宮前乗務区」などの表記は、列車の始発路線から割り当てた名鉄の乗務員区所（乗務区）の目安です。名古屋乗務区＝名古屋本線・豊川線・津島線・尾西線・竹鼻線・羽島線／神宮前乗務区＝常滑線・空港線・河和線・知多新線／犬山乗務区＝犬山線・各務原線・広見線・小牧線・地下鉄上飯田線／知立乗務区＝三河線・豊田線・西尾線・蒲郡線／瀬戸運輸区＝瀬戸線。公式PDFには乗務区の記載がないため、本線直通列車は始発側の乗務区を表示します（タップすると路線名を表示）。築港線（大江〜東名古屋港）はワンマン運転を金山幹事駅係員が担当しており、運転士用タブレットの導入線区（全線ただし築港線を除く）に含まれないため「金山幹事駅」と表示しています。</li>
        <li>営業キロは日本語版Wikipedia 各路線記事「駅一覧」の駅間キロ・営業キロ（名古屋鉄道公式の路線データに基づく）、最高速度は同「路線諸元」の値です。推定値は参考値であり、公式の秒時刻ではありません。</li>
        <li>⋮メニュー「走行シミュレート（テスト）」で、発車10秒前や途中駅到着70秒前などに飛ばして、走行地点の自動移動・停車確認画面・秒表示をテストできます。</li>
        <li>公式PDFで着・発の両方の記載がある駅はその時刻を表示し、着時刻がない中間駅は省略せず、<b>発車時刻と同じ分（HH:MM）</b>を着欄に表示しています（秒は推定）。公式PDFで発時刻がない中間駅も同様に着時刻と同じ分を発欄に表示します。始発駅の着欄は空欄、終着駅の発欄は空欄です。</li>
        <li>通過駅は「レ」、着と発の差が2分以上ある駅は「⊗」で表示します（⋮メニューで「通過駅も表示」に切替可）。</li>
        <li>通過駅のうち<b>待避設備のある駅（待避駅）</b>を通過するときは、停車駅の間に小さい駅名で<b>通過時刻</b>だけを表示します（着欄・記号欄は空欄、発欄に15秒刻みの推定通過時刻）。対象は ${(S.overtakes && S.overtakes.loopStations) ? S.overtakes.loopStations.length : 22} 駅: ${(S.overtakes && S.overtakes.loopStations) ? S.overtakes.loopStations.join('・') : ''}（日本語版Wikipedia各駅記事の待避線・待避型ホームによる。2026-03-14改正時点）。⋮メニュー「待避通過時刻を表示」でON/OFF切替（既定ON）。通過時刻は距離・速度計算による推定値を15秒刻みに切り捨てた参考値で、公式時刻ではありません。同じ方向の列車が実際に待避している場合は行のツールチップに「◯◯列車の待避あり」と表示します（注: 2026-03-14平日の872F（新鵜沼→空港）は参考写真と同じく聚楽園 08:31・西ノ口 08:59 通過として表示されますが、現行ダイヤではこの時刻に同方向の待車はいません）。</li>
        <li>乗務区が変わるタイミング（ほぼ全ての列車で乗務員が交代する<b>神宮前</b>、犬山線と地下鉄鶴舞線・豊田線を直通する列車の<b>上小田井</b>）では、<b>切替駅の行そのものは白のまま</b>にし、<b>その次の停車駅の行から</b>それ以降の行を<b>灰色（網掛け）</b>で表示します（v13 で「外・名本」「外・常滑」などの区切り行は廃止。v15 で神宮・上小そのものは白、次の金山・堀田などから灰色にしました。神宮の下の「神宮から急行」のような種別変更枠も白のまま）。公式データに乗務区の記載がないため、神宮前での乗務員交代と路線の乗務区割当による推定です（神宮前乗務区が本線から乗務する金山・名鉄名古屋・栄生始発の常滑線列車と、金山・名鉄名古屋・栄生で終わる常滑線直通列車は神宮前で区切りません）。<b>灰色表示の行のどれかをタップすると、その列車の灰色表示をすべて解除して通常表示に戻ります</b>（列車ごとにこの端末に保存。⋮メニュー「この列車の入力内容をリセット」で灰色表示に戻ります）。</li>
        <li>列車種別が途中で変わる列車（公式PDFの注記「神宮前から準急」「太田川から急行」「名古屋から急行」「須ケ口から普通」など）は、変更駅の行の直後に<b>「神宮から準急」「太田から急行」「名古から急行」「須口から普通」</b>のような<b>種別変更枠</b>を、新しい種別の色・フォントで表示します（普通=黒地白文字、準急=緑、急行=青、快急=水色、特急=赤、快特=白地赤文字、μＳ=黒地黄文字。画面上部の種別バーと同じ配色）。</li>
        <li><b>発車時刻30秒前の赤点滅（v10・v11）</b>: 乗務開始中または走行シミュレート中に、時刻表で次の停車駅の行を選ぶと、その1つ上の停車駅（これから発車する駅）の<b>発車時刻の30秒前から発車時刻まで</b>、<b>右パネルの時計枠（アナログ時計＋デジタル時刻）がピンク赤に点滅</b>し（v11 で v9 と同じ1秒周期の点滅に戻しました。端末の「視差効果を減らす」設定では点滅せず静止した光）、選んだ行がコーラル色（赤橙）になります。下に「▲ 発車まで残り 00:25（金山発）」のような残り秒数を表示します。<b>発車時刻になると消灯</b>し、通常の白い時計枠・黄橙の選択行に戻ります。発車まで30秒より前は点灯しません（v9 の「30秒以上前から常に点滅」は廃止）。乗務開始・シミュレート外で行を選んでも点灯しません。始発駅の行（1つ上の停車駅がない）は対象外です。</li>
        <li><b>停車確認の予告画面（v12）</b>: 停車駅に近づくと（乗務開始中・走行シミュレート中は到着60秒前から、⋮メニュー「停車確認画面テスト」でも）、まず<b>白地に赤文字の予告画面</b>（{両数}両・{駅}停車・着時刻・発時刻、ボタンなし）を<b>5秒間</b>表示し、5秒後に従来の<b>赤い停車確認画面</b>（黄色い「停車確認」ボタン）へ自動で切り替わります。予告画面をタップすると待たずに赤い確認画面へ進みます。列車の変更・乗務終了・シミュレーション終了・停車確認で5秒のタイマーは解除されます。</li>
        <li><b>フォント（v12）</b>: 実機タブレットの写真に合わせ、iOS/iPadOS 標準の <b>Hiragino Sans</b>（ヒラギノ角ゴシック）を最優先にしました（Apple 端末以外は Yu Gothic → Noto Sans JP）。</li>
        <li><b>走行シミュレートの継続動作と罫線の継ぎ目修正（v19）</b>: 走行シミュレートのモーダルを ×・背景タップ・Esc で閉じてもシミュレーションは終了せず、メイン画面の時計・走行地点・発車30秒前の赤点滅・停車確認画面がそのまま動き続けます（画面下の SIM バーのような浮遊 UI は出しません）。実時刻に戻すときは、モーダル内の黄色い「現在時刻に戻す（シミュレーション終了）」か、⋮ メニューの「シミュレーション終了（実時刻へ）」をタップしてください（⋮ メニューではシミュレーション実行中だけ表示されます）。また、時刻表の罫線を整数ピクセルに揃え、発着見出しの下線・左ペインの外枠線と二重にならないようにしました。右パネルの「運転概況確認」と「徐行」の間の白い隙間もなくし、実機と同じように枠を接着しています。</li>
        <li><b>停車駅・時刻のさらに縮小（v18）</b>: 種別バー（普通・特急など）や両数の表示はそのままに、時刻表の文字だけをもう一段小さくしました（駅名 28→21px・時刻 30→23px・秒 16.5→12.65px・⊗ 18→14px・待避駅名 10→9.5px・種別変更枠 26.5→20.5px・行の高さ 48.4→40px）。空の罫線行は小さくなった行の高さに合わせて画面下端まで埋まり、列の比率（駅名19.3%／着37.5%／記号5.9%／発37.3%）はこれまでどおりです。</li>
        <li><b>全体サイズの縮小（v17）</b>: 実機 iPad（Hiragino Sans）で文字と枠が大きすぎ、時刻の右端の秒が切れて見えていたため、実機タブレットの写真 IMG_1405 の見た目に合わせて全体の文字・枠を 25〜30% 縮小しました（種別バー 普通 69px・M 78px・両数 64px・通告 32px／駅名 28px・時刻 30px・秒 16.5px／発着・設定番号・列車番号 26〜30px／乗務開始 38px・デジタル時刻 35px・時計 105px／右パネルの見出し 21〜23px・個人通告 16.5px など。行の高さ 48.4px・列の比率 駅名19.3%／着37.5%／記号5.9%／発37.3% はそのまま）。Hiragino Sans は数字が Noto Sans JP より約 16〜24% 広いので、その幅でも着時刻・発時刻のセルに余白を残して収まるよう、時刻欄を右詰め・右余白 6px にして余白を確保し、全セルで横はみ出し・切れが起きないことを検証しました。</li>
        <li><b>実機写真の比率再現（v16）</b>: 実機タブレットの写真 IMG_1086 に合わせ、左ペイン 62.8%／右ペイン 37.2%、時刻表は左ペインの 81.5%（駅名19.3%・着37.5%・記号5.9%・発37.3%、右側は余白）、行の高さは画面高の 4.10%（iPad 820×1180 で 48.4px）、停車駅の下に空の罫線行を画面下端まで埋めて表示します。文字も写真の比率に合わせて大きくしました（普通／急行などの種別バー、駅名・時刻・秒、発着・設定番号、乗務開始、時計・デジタル時刻、右パネルの見出し・個人通告など）。<br>また、乗務中の緑文字のボタン表示（乗務中は黒文字の「乗務終了」に変更）・時計下の「▲ 次の停車駅」・走行地点の「自動」ピル、画面下に浮かぶ SIM バー、最下部の「公式PDF注記」バーを廃止しました（緑の徐行バー・準急の色・時計の赤点滅と「▲ 発車まで残り」はそのまま）。走行シミュレートは ⋮メニューのモーダル内で操作し、モーダルを閉じると終了します（v16）。</li>
        <li><b>データの更新（v12〜v19）</b>: 時刻表データ（data/*.json）は版番号 <code>?v=19</code> を付けて読み込むようにし、古いデータが端末のキャッシュに残って「河和行きが河和口止まり」と表示され続ける問題を解消しました（v9 で河和までの停車駅・終着を修正済み）。v13 では停車確認画面（予告・赤い確認）と右パネルの背景・枠線が端末の画面下端（ホームインジケータの領域も含む）まで隙間なく伸びるようにしました。</li>
        <li><b>灰色表示と明るさ（v14）</b>: トップバーの ＋ で明るさを上げている端末（例: 135%）では、画面全体を明るくする処理（filter: brightness）で通常行も灰色行も白（255）に飽和し、灰色の網掛けが全列車で見えなくなっていました（v13 の不具合）。v14 では行の地色を明るさに合わせて補正し、明るさ 55〜135% のどの設定でも灰色行 <code>#d4d6d8</code> が白く飛ばずはっきり見えるようにしました。v15 では通常行を純白 <code>#ffffff</code> にしたので、明るさ 100% でも 135% でも通常行は真っ白・灰色行は <code>#d4d6d8</code> のままです。また v8〜v13 で端末に保存された「灰色表示を解除」の記録は一度だけ自動でリセットされ、更新後はすべての対象列車が灰色表示に戻ります（両数・メモなど他の入力はそのまま。列車ごとの ⋮「この列車の入力内容をリセット」でも灰色に戻ります）。</li>
        <li>複数路線にまたがる直通列車は、公式PDFの同一列車番号・同一時刻の区間を連結して1本の列車として表示しています（区間で種別が変わる列車は種別バーのツールチップに表示）。</li>
        <li>同じ列車番号が別路線に複数ある場合（例: 平日「980」は名古屋本線・三河線・尾西線に各1本）は、列車番号入力後に選択肢を表示します。</li>
        <li>知多新線の「富貴→内海」区間の単独列車は公式PDFに種別欄がないため<b>普通</b>として扱っています。</li>
        <li>地下鉄線内（上小田井〜赤池、上飯田〜平安通）のみ運転する列車は列車番号の記載がないため、列車一覧に「地下鉄」として掲載しています。</li>
        <li>築港線の列車番号の「＊」は運転日の注意印です（番号からは除いて検索できます）。</li>
        <li>両数・設定番号・走行地点・先頭車号・徐行・個人通告はこの端末のブラウザ（localStorage）に列車ごとに保存されます。公式データには含まれていません。</li>
      </ul>`;
    $('infoBody').innerHTML = html;
    $('ovInfo').hidden = false;
  }

  // ------------------------------------------------------------------ toast
  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  // ------------------------------------------------------------------ overlays
  // 列車の切替などでシミュレーションごと終了するとき（setTrain / ダイヤ切替）
  function closeAllOverlays() {
    if (S.sim.active) exitSim(true);
    ['ovNumber', 'ovList', 'ovMenu', 'ovInfo', 'ovDay', 'ovSim'].forEach((id) => { const el = $(id); if (el) el.hidden = true; });
  }
  // v19: オーバーレイだけ閉じる（走行シミュレートは継続）。×・背景タップ・Esc はこちら。
  function closeOverlaysKeepSim() {
    ['ovNumber', 'ovList', 'ovMenu', 'ovInfo', 'ovDay', 'ovSim'].forEach((id) => { const el = $(id); if (el) el.hidden = true; });
  }
  function anyOverlayOpen() {
    return ['ovNumber', 'ovList', 'ovMenu', 'ovInfo', 'ovDay', 'ovSim'].some((id) => !$(id).hidden);
  }

  // ------------------------------------------------------------------ events
  function bindEvents() {
    // top bar
    $('btnList').addEventListener('click', openList);
    $('btnDayTitle').addEventListener('click', () => { $('ovDay').hidden = false; renderDaySegs(); });
    $('btnDim').addEventListener('click', () => setBrightness(S.settings.brightness - 5));
    $('btnBright').addEventListener('click', () => setBrightness(S.settings.brightness + 5));
    $('btnMenu').addEventListener('click', () => { $('ovMenu').hidden = false; renderDaySegs(); });

    // header edits
    $('btnMark').addEventListener('click', () => {
      const cur = S.edits.mark != null ? S.edits.mark : (S.settings.mark || 'M');
      const i = MARK_CYCLE.indexOf(cur);
      const next = MARK_CYCLE[(i + 1) % MARK_CYCLE.length];
      S.edits.mark = next; S.settings.mark = next; saveEdits(); saveSettings(); renderHeader();
    });
    $('carNum').addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
      S.edits.cars = e.target.value; saveEdits();
      if (!$('stopAlert').hidden) $('saCars').textContent = e.target.value || '4';
    });
    $('carNum').addEventListener('blur', () => {
      if (!S.edits.cars) { $('carNum').value = '4'; S.edits.cars = '4'; saveEdits(); }
      if (!$('stopAlert').hidden) $('saCars').textContent = $('carNum').value || '4';
    });
    $('tsukoBadge').addEventListener('click', () => {
      S.edits.tsuko = !(S.edits.tsuko !== false);
      saveEdits(); renderHeader();
    });
    $('setNo').addEventListener('input', (e) => { S.edits.setNo = e.target.value; saveEdits(); });
    $('btnTrainNo').addEventListener('click', () => openNumberModal());

    // side panel edits
    const bid = (id, key) => $(id).addEventListener('input', (e) => { S.edits[key] = e.target.value; saveEdits(); });
    bid('fRun', 'run'); bid('fCar', 'carNo'); bid('fSlow', 'slow'); bid('fNote', 'note');
    $('fRun').addEventListener('input', () => {
      // 手入力があれば自動更新を止める。空欄に戻すと自動モードに戻る。
      if ($('fRun').value.trim() === '') {
        S.edits.runAuto = true;
        if (S.running || S.sim.active) updateLivePosition(activeSec());
      } else {
        S.edits.runAuto = false;
      }
    });
    // v16: 緑の「自動」ピル（#btnRunAuto）は廃止。走行地点の自動更新はこれまでどおり乗務開始・シミュレート中に動く。

    // 停車確認画面
    $('saConfirm').addEventListener('click', confirmStopAlert);
    // v12: 予告画面（Stage 1）のタップで、5秒待たずに赤い停車確認画面（Stage 2）へ進む
    $('stopAlert').addEventListener('click', () => {
      if (S.alert && S.alert.stage === 'pre') setStopAlertStage('confirm');
    });
    window.addEventListener('resize', () => {
      fitNames();
      snapGridPixels();
      fillGridRows();
      fitGridNames();
      if (!$('stopAlert').hidden) fitTextWidth($('saStation'), 16);
    });
    $('fCarBadge').addEventListener('click', () => {
      const cur = S.edits.carBadge != null ? S.edits.carBadge : '簡';
      const i = BADGE_CYCLE.indexOf(cur);
      S.edits.carBadge = BADGE_CYCLE[(i + 1) % BADGE_CYCLE.length];
      saveEdits(); renderSide();
    });

    // 乗務開始（v16: 乗務中のボタン表示は緑文字をやめ、黒文字の「乗務終了」に）
    $('btnStart').addEventListener('click', () => {
      S.running = !S.running;
      $('btnStart').classList.toggle('active', S.running);
      $('btnStart').setAttribute('aria-pressed', String(S.running));
      $('btnStart').textContent = S.running ? '乗務終了' : '乗務開始';
      const cur = activeSec();
      if (S.running) { updateRunningHighlight(cur); checkStopAlert(cur); updateLivePosition(cur); toast('乗務開始: 現在時刻から次の停車駅を表示します'); }
      else {
        // v12: 乗務終了時は自動表示の停車確認（予告の5秒タイマー含む）を閉じる
        if (S.alert && S.alert.mode === 'auto') hideStopAlert();
        updateRunningHighlight(cur);
      }
      updateEarlyLight(cur);
    });

    // timetable grid: 停車駅の行をタップで選択（進段）。
    // v13: 灰色（外セクション）の行をタップしたときは、その列車の灰色表示をすべて解除して通常表示に戻す（1回目のタップでは行選択しない）。
    $('ttGrid').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-idx]');
      if (!tr) return;
      if (tr.classList.contains('outside-gray')) {
        unlockOutsideSection(tr.dataset.outid);
        return;
      }
      if (!tr.classList.contains('timrow')) return;
      toggleRowSelection(Number(tr.dataset.idx));
    });

    // number modal
    $('numInput').addEventListener('input', renderNumberSuggest);
    $('numInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitNumber(); } });
    $('numGo').addEventListener('click', submitNumber);

    // list drawer
    $('listSearch').addEventListener('input', () => { S.listLimit = 120; renderList(); });
    $('listLine').addEventListener('change', () => { S.listLimit = 120; renderList(); });
    $('listType').addEventListener('change', () => { S.listLimit = 120; renderList(); });
    $('listDir').addEventListener('change', () => { S.listLimit = 120; renderList(); });
    $('listClear').addEventListener('click', () => {
      $('listSearch').value = ''; $('listLine').value = ''; $('listType').value = ''; $('listDir').value = '';
      S.listLimit = 120; renderList();
    });
    $('listDaySeg').addEventListener('click', async (e) => {
      const b = e.target.closest('button[data-day]');
      if (!b) return;
      S.listDay = b.dataset.day;
      S.listLimit = 120;
      renderDaySegs();
      await ensureListDay(S.listDay);
      renderList();
    });

    // menu
    $('mnuPass').addEventListener('click', () => {
      S.settings.showPass = !S.settings.showPass; saveSettings(); $('ovMenu').hidden = true;
      renderAll(); toast(S.settings.showPass ? '通過駅も表示します' : '停車駅のみ表示します');
    });
    $('mnuLoopPass').addEventListener('click', () => {
      S.settings.showLoopPass = !(S.settings.showLoopPass !== false);
      saveSettings(); $('ovMenu').hidden = true;
      renderAll();
      toast(S.settings.showLoopPass !== false ? '待避駅の通過時刻を表示します' : '待避駅の通過時刻を表示しません');
    });
    $('menuDaySeg').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-day]'); if (!b) return;
      $('ovMenu').hidden = true; switchDay(b.dataset.day);
    });
    $('mnuNum').addEventListener('click', () => { $('ovMenu').hidden = true; openNumberModal(); });
    $('mnuList').addEventListener('click', () => { $('ovMenu').hidden = true; openList(); });
    $('mnuColor').addEventListener('click', () => {
      S.settings.colored = !S.settings.colored; S.settings.colorV = 2; saveSettings(); $('ovMenu').hidden = true;
      renderAll(); toast(S.settings.colored ? '種別を色分け表示します' : '種別の色分けを解除しました');
    });
    $('mnuSec').addEventListener('click', () => {
      S.settings.showSec = !(S.settings.showSec !== false);
      saveSettings(); $('ovMenu').hidden = true;
      renderAll();
      if (S.alert) renderStopAlertTimes(S.alert.stop);
      if (S.running || S.sim.active) updateRunningHighlight(activeSec());
      toast(S.settings.showSec ? '秒表示（推定）: ON' : '秒表示（推定）: OFF（HH:MM表示）');
    });
    $('mnuSim').addEventListener('click', () => { $('ovMenu').hidden = true; openSimPanel(); });
    // v19: ⋮ メニューからシミュレーションを終了して実時刻に戻す（モーダルを閉じても継続するため）
    $('mnuSimExit').addEventListener('click', () => { $('ovMenu').hidden = true; if (S.sim.active) exitSim(); });
    $('mnuStopTest').addEventListener('click', () => { $('ovMenu').hidden = true; openStopAlertTest(); });
    $('mnuInfo').addEventListener('click', () => { $('ovMenu').hidden = true; openInfo(); });
    $('mnuReset').addEventListener('click', () => {
      $('ovMenu').hidden = true;
      if (!S.train) return;
      try { localStorage.removeItem(TKEY_PREFIX + encodeURIComponent(trainKey(S.day, S.train))); } catch (e) { /* ignore */ }
      S.edits = {};
      renderAll();
      toast('この列車の入力内容をリセットしました');
    });

    // day chooser modal
    $('daySegModal').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-day]'); if (!b) return;
      switchDay(b.dataset.day);
    });

    // 走行シミュレート（テスト）
    const toggleSimPlay = () => {
      if (!S.sim.active) return;
      const tl = ensureTimeline();
      if (!S.sim.playing && tl && tl.endSec != null && S.sim.sec >= tl.endSec + 29) S.sim.sec = tl.startSec - 10;
      setSimPlaying(!S.sim.playing);
    };
    $('simPlay').addEventListener('click', toggleSimPlay);
    $('simExit').addEventListener('click', () => exitSim());
    $('simRates').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-rate]'); if (!b) return;
      S.sim.rate = Number(b.dataset.rate) || 1;
      document.querySelectorAll('#simRates button').forEach((x) => x.classList.toggle('on', x === b));
      updateSimUI(activeSec());
    });
    $('simRange').addEventListener('input', () => {
      if (!S.sim.active) return;
      const b = simBounds(); if (!b) return;
      const val = Number($('simRange').value);
      S.sim.sec = b.lo + (b.hi - b.lo) * val / 1000;
      S.sim.lastTs = Date.now();
      tickClock();
    });
    $('simMinus30').addEventListener('click', () => { if (S.sim.active) simSetSec(S.sim.sec - 30); });
    $('simPlus30').addEventListener('click', () => { if (S.sim.active) simSetSec(S.sim.sec + 30); });
    $('simPlus120').addEventListener('click', () => { if (S.sim.active) simSetSec(S.sim.sec + 120); });
    $('simJumpDep').addEventListener('click', () => simJumpTo('dep'));
    $('simJumpArr').addEventListener('click', () => simJumpTo('arr'));

    // generic close buttons & background click
    // v19: 走行シミュレートのモーダルは × ボタン／背景タップ／Esc で閉じてもシミュレーションを終了しない。
    //      閉じたあともメイン画面の時計・走行地点・赤点滅・停車確認画面が動き続ける（SIM バーなどの浮遊 UI は出さない）。
    //      実時刻に戻すのは、モーダル内の黄色い「現在時刻に戻す（シミュレーション終了）」か、⋮ メニューの
    //      「シミュレーション終了（実時刻へ）」だけ。
    document.querySelectorAll('[data-close]').forEach((b) => {
      b.addEventListener('click', () => {
        $(b.dataset.close).hidden = true;
      });
    });
    ['ovNumber', 'ovInfo', 'ovDay', 'ovMenu', 'ovSim'].forEach((id) => {
      $(id).addEventListener('click', (e) => {
        if (e.target !== $(id)) return;
        $(id).hidden = true;
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && anyOverlayOpen()) closeOverlaysKeepSim();
    });
  }

  // v14/v15: 明るさ（#app の filter: brightness(f)）と灰色表示の両立。
  // 原因（v13 の不具合）: 明るさを上げる（＋ボタンで 135% など）と filter: brightness(1.35) が
  // 通常行 #e9eaec（233）も灰色行 #d4d6d8（212）も 255 に飽和させ、すべて真っ白に見えて灰色表示が
  // 全列車で消えていた（IMG_1400 の iPad 実機は明るさ 135% だった）。
  // 対策: brightness で掛け算される前に、行の地色をあらかじめ f で割った色にして #app に CSS 変数で渡す。
  // v15: 通常行を純白 #ffffff（255）に、灰色行は #d4d6d8（212,214,216）のまま（差 43 段階）。
  //  → f >= 1: 255/f と 212/f 等を渡し、filter: brightness(f) 後に画面上で白 (255,255,255) と灰色 (212,214,216) に戻る。
  //  → f < 1 のときは通常 255 のまま、灰色は 255 − (255−212)/f 等にして、画面上で灰色が通常より
  //    常に 43 段階（赤）・41 段階（緑）・39 段階（青）暗くなるように補正する（55% で 通常 140 / 灰色 97）。
  function applyBrightness(b) {
    const f = Math.max(0.55, Math.min(1.35, (Number(b) || 100) / 100));
    const st = $('app').style;
    st.setProperty('--bright', f.toFixed(2));
    const k = f >= 1 ? f : 1;
    const pre = (r, g, bl) => `rgb(${Math.min(255, Math.max(0, Math.round(r / k)))},${Math.min(255, Math.max(0, Math.round(g / k)))},${Math.min(255, Math.max(0, Math.round(bl / k)))})`;
    const nr = 255, ng = 255, nb = 255;   // 通常行 #ffffff（純白）
    const br = 212, bg = 214, bb = 216;   // 灰色行 #d4d6d8
    let gr = br, gg = bg, gb = bb;
    if (f < 1) { gr = nr - (nr - br) / f; gg = ng - (ng - bg) / f; gb = nb - (nb - bb) / f; }
    st.setProperty('--row-bg', pre(nr, ng, nb));
    st.setProperty('--gray-bg', pre(gr, gg, gb));
    st.setProperty('--row-active', pre(238, 240, 242));   // #eef0f2
    st.setProperty('--gray-active', pre(197, 200, 203));  // #c5c8cb
    st.setProperty('--now-bg', pre(255, 245, 191));       // #fff5bf（次の停車駅）
  }

  function setBrightness(b) {
    b = Math.max(55, Math.min(135, Math.round(b / 5) * 5));
    S.settings.brightness = b;
    applyBrightness(b);
    saveSettings();
    toast(`明るさ ${b}%`);
  }

  // ------------------------------------------------------------------ boot
  async function init() {
    loadSettings();
    buildClock();
    bindEvents();
    applyBrightness(S.settings.brightness || 100);

    try {
      const [stations, meta, dist, overtakes, typeChanges] = await Promise.all([
        fetchJSON('data/stations.json'),
        fetchJSON('data/meta.json').catch(() => null),
        fetchJSON('data/distances.json').catch(() => null),
        fetchJSON('data/overtakes.json').catch(() => null),
        fetchJSON('data/typechanges.json').catch(() => null),
      ]);
      S.stations = stations;
      S.meta = meta;
      S.dist = dist;
      S.overtakes = overtakes;
      S.typeChanges = typeChanges;
    } catch (e) {
      $('ttGrid').innerHTML = '<tbody><tr><td colspan="4">データの読み込みに失敗しました。ローカルHTTPサーバー経由で開いてください。</td></tr></tbody>';
      return;
    }

    let day = S.settings.day || 'weekday';
    if (!DAY_LABEL[day]) day = 'weekday';
    let d;
    try { d = await loadDay(day); } catch (e) { day = 'weekday'; d = await loadDay(day); }

    // restore last train for this day, else default (平日 980 名古屋本線 = 参考写真の列車)
    // v10: データ修正（例: 河和口→河和）で行先が変わった旧キーは、列車番号・始発・始発時刻・路線が
    // 同じ列車に読み替えて復元する（v8 時代に最後に開いた列車をそのまま引き継ぐ）。
    let idx = -1;
    const lastKey = S.settings.last[day];
    if (lastKey) {
      idx = d.list.findIndex((t) => trainKey(day, t) === lastKey);
      if (idx < 0) {
        const p = String(lastKey).split(':');
        if (p.length === 6) {
          idx = d.list.findIndex((t) => `${t.no || 'sub'}:${t.o}:${t.f}:${t.l}` === `${p[1]}:${p[2]}:${p[4]}:${p[5]}`);
        }
      }
    }
    if (idx < 0) {
      const def = findDefaultTrain(d);
      idx = def ? def._idx : 0;
    }
    setTrain(day, idx, { silent: true });
    tickClock();
    setInterval(tickClock, 250);
    // Webフォント読み込み後にもう一度、駅名の自動縮小を整える
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        fitNames();
        snapGridPixels();
        fillGridRows();
        fitGridNames();
        if (!$('stopAlert').hidden) fitTextWidth($('saStation'), 16);
      }).catch(() => {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
