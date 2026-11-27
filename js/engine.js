/* =====================================================================
 *  HEART STAGE engine v4
 *  DOM非依存。仕様は docs/spec.md を参照。「仮」は未確定値。
 * ===================================================================== */
const ENGINE = (function () {
'use strict';

const INT_MAX = 2147483647;

const CONFIG = {
  heartCapBase: 100,
  heartLife: 10,                  // 仮：ハート寿命（秒）
  expireRate: 0.2,
  overflowRate: 0.2,
  handInit: 5, handMin: 3, handMax: 8,
  deckMax: 100,
  apPerSong: 120,
  emptySlotPenalty: 0.10, emptySlotPenaltyMax: 0.95,
  heatUpCap: 0.9,
  voltLvCapBase: 150,
  voltLvMax: 3000,
  mentalDownVoltLvLoss: 3,
  mentalDownRecoverPerSec: 0.10,  // 仮：メンタルダウン中の回復（最大値比/秒）
  mentalDownRelease: 0.6,
  mentalDrainPerSong: 1.2,        // 仮：1曲で自然減少するメンタル（最大値比）
  skillsPerSong: 255,
  autoCollectHearts: 50,          // オート回収するハート数（本家のAUTO HEART設定値）
  autoCollectMargin: 0.3,
  moodCoef: { happy: 0.005, mellow: 0.005, neutral: 0.0025 },
  moodLimit: 100,
  attrMatch: 1.5,
  sideRatio: 0.1,
  weakChance: 0.5,                // 「確率アップ」（大幅でない）の発動率
};

/* ---------- ハートランク（判定値 = 画面ハート数 × 実効ボルテージLv.） ---------- */
const RANKS = [
  { name: 'NICE',      min: 0,   mult: 1.0, minLv: 1, color: '#4aa3ff' },
  { name: 'GOOD',      min: 100, mult: 2.0, minLv: 1, color: '#ffd23f' },
  { name: 'GREAT',     min: 200, mult: 2.5, minLv: 2, color: '#ff8c2a' }, // minLv は仮
  { name: 'PERFECT',   min: 360, mult: 3.0, minLv: 4, color: '#ff4053' },
  { name: 'LOVELIVE!', min: 720, mult: 3.5, minLv: 8, color: '#ff5fc8' },
];
function rankOf(value, lv) { let r = RANKS[0]; for (const x of RANKS) if (value >= x.min && lv >= x.minLv) r = x; return r; }

/* ---------- ボルテージ Pt → Lv ---------- */
// Lv20 で累計601（wiki）。Lv20以降は wiki の概算値。Lv90〜500 は線形補間（仮）
function voltNeed(lv) {
  if (lv < 20) return Math.ceil(10 * Math.pow(1.115, lv - 1));
  const steps = [[30, 20000], [40, 50000], [50, 60000], [60, 60000], [70, 70000], [80, 70000], [90, 80000]];
  for (const [upto, v] of steps) if (lv < upto) return v;
  if (lv < 500) return Math.round(80000 + (lv - 90) * (800000 - 80000) / 410);
  return 800000;
}
const VOLT_CUM = [0, 0];
for (let lv = 2; lv <= CONFIG.voltLvMax; lv++) VOLT_CUM[lv] = VOLT_CUM[lv - 1] + voltNeed(lv - 1);
function voltLvFromPt(pt, cap) {
  let lo = 1, hi = Math.min(cap, CONFIG.voltLvMax);
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (VOLT_CUM[mid] <= pt) lo = mid; else hi = mid - 1; }
  return lo;
}

/* ---------- 1回の獲得LOVE上限（×INT_MAX） ---------- */
function loveCapUnits(hearts, attractPct, effVolt) {
  const h = hearts < 100 ? 0 : hearts <= 10000 ? hearts / 100 : Math.min(190, 100 + (hearts - 10000) / 1000);
  const x = Math.max(0, attractPct);
  const a = x <= 1e7 ? Math.sqrt(x / 1000) : Math.min(200, 100 + Math.sqrt((x - 1e7) / 9000));
  const v = effVolt;
  let vt;
  if (v <= 10) vt = 0;
  else if (v <= 20) vt = (v - 10) * 7;
  else if (v <= 40) vt = 70 + (v - 20) * 1.5;
  else if (v <= 100) vt = 100 + (v - 40) * 0.75;
  else vt = Math.min(200, 145 + (v - 100) * 0.55);
  return Math.max(1, 1 + h + a + vt);
}

/* ---------- 期 ---------- */
const TERMS = {
  T1: { name: '103期', apMax: 10, mentalCapRate: 1.0, cooldown: false },
  T2: { name: '104期', apMax: 20, mentalCapRate: 1.0, cooldown: false },
  T3: { name: '105期', apMax: 20, mentalCapRate: 2.0, cooldown: true },
};

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* =====================================================================
 *  効果DSL（docs/spec.md「効果DSL」参照）
 * ===================================================================== */
const CATEGORY = {
  heartCapture: 'heart', voltGain: 'volt', loveAttract: 'attract', apGain: 'ap',
  mentalRecover: 'mental', heatUp: 'heatUp', ambience: 'ambience',
  mentalProtect: 'protect', mentalGuard: 'guard', wideHeart: 'wide',
};
const SCALABLE = new Set(Object.keys(CATEGORY));
const up = x => Math.ceil(x - 1e-9);
// メイン効果＝スキル文の最初の効果（条件付きならその中の最初）
function mainType(card) {
  let e = card?.def.skill.effects[0];
  while (e?.t === 'if') e = e.then[0];
  return e?.t === 'resetShuffle' ? 'reshuffle' : e?.t;
}
const NUM_KEYS = ['beats', 'pt', 'pct', 'ap', 'n', 'v'];
const scaleEffect = (e, k) => e.t === 'if' ? { ...e, then: e.then.map(x => scaleEffect(x, k)), ...(e.else ? { else: e.else.map(x => scaleEffect(x, k)) } : {}) }
  : Object.fromEntries(Object.entries(e).map(([key, val]) => [key, NUM_KEYS.includes(key) && typeof val === 'number' ? val * k : val]));

const EFFECTS = {
  heartCapture(g, p, k) { g.addHearts(up(p.beats * k) * g.beatHeartCount(), 'skill'); },
  voltGain(g, p, k) { g.addVoltPt(up(p.pt * k)); },
  loveAttract(g, p, k) { g.addMod('attract', up(p.pct * k), p.scope || 'stage'); },
  apGain(g, p, k) { g.ap = Math.min(g.apMax, g.ap + p.ap * k); },
  mentalRecover(g, p, k) { if (!g.mentalDown) g.healMental(g.mentalMax * p.pct / 100 * k); },
  handLimit(g, p) { g.changeHandLimit(p.n, p.scope || 'section'); },
  wideHeart(g, p, k) { g.addMod('heartCap', Math.round(p.n * k), p.scope || 'section'); },
  heatUp(g, p, k) { g.addMod('heatUp', p.pct * k / 100, p.scope || 'stage'); },
  apRate(g, p) { g.addMod('apRate', p.pct / 100, p.scope || 'section'); },
  costMod(g, p) { g.addMod('cost', p.n, p.scope || 'section'); },
  reshuffle(g, p) { g.reshuffleHand(false, p.search); },
  resetShuffle(g, p) { g.reshuffleHand(true, p.search); },
  apSet(g, p) { g.ap = Math.max(0, Math.min(g.apMax, p.ap)); },
  vibes(g, p) { g.addMod('beatHeart', p.n, p.scope || 'stage'); },
  ambience(g, p, k) { let v = p.v * k; if (p.dir === 'auto' && g.mood < 0) v = -v; g.addMod('mood', v, p.scope || 'stage'); },
  mentalProtect(g, p, k) { g.protect += g.mentalMax * p.pct / 100 * k; },
  mentalGuard(g, p, k) { g.guard += g.mentalMax * p.pct / 100 * k; },
  boost(g, p) { g.boosts.push({ target: p.target, pct: p.pct, count: p.count ?? 1, scope: p.scope || null, who: p.who || null }); },
  amplify(g, p) { g.amps.push({ pct: p.pct, count: p.count ?? 1, scope: p.scope || null, who: p.who || null }); },
  draw(g, p) { for (let i = 0; i < p.n && g.hand.length < CONFIG.handMax; i++) if (!g.drawOne()) break; },
  voltCap(g, p) { g.addMod('voltCap', p.n, p.scope || 'stage'); },
  voltMax(g) { g.voltPt = Math.max(g.voltPt, VOLT_CUM[g.voltLvCap]); },
  mentalDamage(g, p) { g.damageMental(p.of === 'current' ? g.mental * p.pct / 100 : g.mentalMax * p.pct / 100); },
  apLoss(g, p) { g.ap = Math.max(0, g.ap - p.ap); },
  voltLoss(g, p) { g.addVoltPt(-p.pt); },
  dress(g, p, k, ctx) { for (let i = 0; i < (p.count ?? 1); i++) g.addCardInstance(p.card, p.to || 'drawRandom'); },
  blessing(g, p, k, ctx) {
    const pool = p.target === 'hand' ? g.hand : p.target === 'drawPile' ? g.drawPile : g.deckCards();
    for (const c of pool) if (c !== ctx.card && g.matchWho(c, p.who)) c.costAdj -= p.n;
  },
  selfCost(g, p, k, ctx) { if (!ctx.card) return; if (p.until === 'section') ctx.card.costSec -= p.n; else ctx.card.costAdj -= p.n; },
  imitation(g, p, k, ctx) { if (ctx.card) g.setImitation(ctx.card, p); },
  noDown(g, p) { g.addMod('noDown', 1, p.scope || 'section'); },
  voltPerSec(g, p, k) { g.addMod('voltPerSec', p.pt * k, p.scope || 'stage'); },
  mentalPerSec(g, p, k) { g.addMod('mentalPerSec', p.pct * k, p.scope || 'stage'); },
  apMax(g, p) { g.addMod('apMax', p.n, p.scope || 'stage'); },
  saReset(g, p, k, ctx) {
    // 【仮】使ったカード自身は再使用可能にしない（自分で自分を無限に使えてしまうため）
    if (g.centerCard && g.centerCard !== ctx.card && (!p.who || g.matchWho(g.centerCard, p.who))) g.saUsed = false;
    for (const c of g.exCards) if (c !== ctx.card && (!p.who || g.matchWho(c, p.who))) c.exUsed = false;
  },
  infinite(g, p) { g.addMod('inf_' + p.what, 1, p.scope || 'stage'); },
  // 「デッキ内の〇〇カードN枚につき…」：枚数に応じて効果量を倍にする
  perCount(g, p, k, ctx) {
    const n = Math.floor(g.deckCards().filter(c => g.matchWho(c, p.who)).length / (p.per || 1));
    if (n > 0) g.activate(p.then.map(e => scaleEffect(e, n)), ctx);
  },
  mentalCap(g, p) { g.addMod('mentalCap', p.pct, p.scope || 'stage'); },
};

/* ---------- 特性 ---------- */
function traitsOf(c, t) { return (c.def.traits || []).filter(x => x.t === t); }

/* =====================================================================
 *  Live
 * ===================================================================== */
class Live {
  /**
   * o.song  楽曲（docs/spec.md「楽曲」）
   * o.deck  { term, entries:[{id, member, role:'main'|'side'|'free'}], emptySide, ace }
   * o.cardDb { id: cardDef }
   */
  constructor(o) {
    this.song = o.song;
    this.term = TERMS[o.deck.term] || TERMS.T2;
    this.rng = mulberry32(o.seed ?? (Math.random() * 2 ** 31) | 0);
    this.cardDb = o.cardDb;
    this.handlers = {}; this.log = []; this.uiEvents = [];

    this.cards = []; this.uidSeq = 0;
    for (const e of o.deck.entries) {
      const def = this.cardDb[e.id]; if (!def) continue;
      this.cards.push(this.newInstance(def, e.role));
    }
    this.emptySlots = o.deck.emptySide || 0;

    // メイン100%・サイド10%・フリー0%
    const w = c => c.role === 'main' ? 1 : c.role === 'side' ? CONFIG.sideRatio : 0;
    this.mentalMax = Math.max(1, Math.round(this.cards.reduce((s, c) => s + (c.def.mental || 0) * w(c), 0)));
    const singers = new Set(this.song.singers);
    this.appeal = this.cards.filter(c => w(c) > 0 && c.members.some(m => singers.has(m)))
      .reduce((s, c) => s + Object.entries(c.def.appeal || {})
        .reduce((a, [k, v]) => a + v * w(c) * (k === this.song.attr ? CONFIG.attrMatch : 1), 0), 0);
    this.heartBase = Math.max(1, Math.floor(this.appeal / 100)); // 仮
    this.centerCard = this.cards.find(c => c.role === 'main' && c.members.includes(this.song.center)) || null;
    // LRは編成されていれば枠に関わらずEXスペシャルアピールを1回使える
    this.exCards = this.cards.filter(c => c.def.rarity === 'LR' && c.def.sa);
    for (const c of this.exCards) c.exUsed = false;

    this.time = 0; this.sectionIdx = -1; this.finished = false;
    this.love = 0; this.ap = 0;
    this.mental = this.mentalMax; this.mentalDown = false; this.protect = 0; this.guard = 0;
    this.voltPt = 0; this.hearts = [];
    this.mods = []; this.boosts = []; this.amps = [];
    this.cooldown = this.term.cooldown ? this.song.duration / CONFIG.skillsPerSong : 0;
    this.cooldownUntil = 0; this.saUsed = false;
    this.nextBeat = this.beatInterval();
    this.autoCollect = false; this.autoSkill = false; this.aiCd = 0;
    this.lastPlayed = null; this.playingCard = null; this.inHand = new Set();
    this.pendingDrawIndex = null;
    this.stats = { collects: 0, maxCollect: 0, maxRank: 'NICE', skills: 0, mentalDowns: 0, expired: 0, overflow: 0, capped: 0, beats: 0, imitations: 0, traits: 0, loveCurve: [[0, 0]] };

    // 領域
    this.drawPile = []; this.discard = []; this.hand = []; this.stageZone = []; this.excluded = [];
    const ace = this.cards.find(c => c.def.id === o.deck.ace) || null;
    const rest = this.shuffle(this.cards.filter(c => c !== ace));
    // 「初期手札に加わる確率が大幅に増加」は山札の上へ。「ドローされない」は初期手札に入れない
    const start = rest.filter(c => traitsOf(c, 'favoriteStart').length);
    const blocked = rest.filter(c => traitsOf(c, 'noDraw').length && !start.includes(c));
    const normal = rest.filter(c => !start.includes(c) && !blocked.includes(c));
    this.drawPile = [...blocked, ...normal, ...start]; // pop側が山札の上
    if (ace) this.hand.push(ace);
    while (this.hand.length < this.handLimit) {
      const i = this.drawPile.findLastIndex(c => !traitsOf(c, 'noDraw').length);
      if (i < 0) break;
      this.hand.push(this.drawPile.splice(i, 1)[0]);
    }

    this.on('collect', d => this.checkImitations('collect', d));
    this.on('sectionEnd', () => this.checkImitations('sectionEnd'));
    this.installTraits(); // 初期手札の配布ではドロー特性は発動しない
    this.syncHand();
    this.enterSection(0);
    this.emit('liveStart', {});
  }
  newInstance(def, role) {
    const members = def.members || (def.member ? [def.member] : []);
    return { uid: this.uidSeq++, def, member: members[0] || null, members, role, isMain: role === 'main',
      token: !!def.token, uses: 0, costAdj: 0, costSec: 0, costGrow: 0, shots: {}, collect: {} };
  }

  /* ---------- イベント ---------- */
  on(evt, fn) { (this.handlers[evt] ||= []).push(fn); }
  emit(evt, data) { for (const fn of this.handlers[evt] || []) fn(data, this); }
  note(msg) { this.log.push(`[${this.time.toFixed(1)}] ${msg}`); this.uiEvents.push({ type: 'log', msg }); }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /* ---------- 期限付き補正 ---------- */
  addMod(stat, value, scope) { this.mods.push({ stat, value, scope }); }
  modSum(stat) { let s = 0; for (const m of this.mods) if (m.stat === stat) s += m.value; return s; }
  expireScope(scope) {
    this.mods = this.mods.filter(m => m.scope !== scope);
    this.boosts = this.boosts.filter(b => b.scope !== scope);
    this.amps = this.amps.filter(a => a.scope !== scope);
  }

  /* ---------- 楽曲・セクション・ムード ---------- */
  get section() { return this.song.sections[this.sectionIdx]; }
  get fever() { return !!this.section?.fever; }
  beatInterval() { return 240 / this.song.bpm; }
  baseMoodAt(t) {
    const pts = this.song.mood; if (!pts?.length) return 0;
    let v = pts[0][1];
    for (const [t0, v0] of pts) { if (t0 <= t + 1e-9) v = v0; else break; }
    return v;
  }
  get mood() { const L = CONFIG.moodLimit; return Math.max(-L, Math.min(L, this.baseMoodAt(this.time) + this.modSum('mood'))); }
  moodMult(favorite) {
    const m = this.mood;
    if (favorite === 'happy') return 1 + Math.max(0, m) * CONFIG.moodCoef.happy;
    if (favorite === 'mellow') return 1 + Math.max(0, -m) * CONFIG.moodCoef.mellow;
    if (favorite === 'neutral') return 1 + Math.abs(m) * CONFIG.moodCoef.neutral;
    return 1;
  }
  // 有志推定式 floor(28800/(BPM×秒) × ムード補正 + 1)。BPM×秒 = 240×小節数
  beatHeartCount() {
    const singers = this.song.singers.map(n => this.cards.find(c => c.role === 'main' && c.members.includes(n))).filter(Boolean);
    const corr = singers.length ? singers.reduce((s, c) => s + this.moodMult(c.def.mood), 0) / singers.length : 1;
    return Math.max(0, Math.floor(120 / this.song.bars * corr + 1) + this.modSum('beatHeart'));
  }
  enterSection(idx) {
    if (this.sectionIdx >= 0) {
      this.collect('section');
      this.expireScope('section');
      // 期限切れの後に通知する（「セクションが変わったとき、このセクション中…」が次のセクションに残るように）
      this.emit('sectionEnd', { idx: this.sectionIdx });
      for (const c of this.cards) c.costSec = 0;
      this.refillHand(); // セクション限定の手札上限減少が切れたら上限まで引き直す
    }
    this.sectionIdx = idx;
    const sec = this.section;
    this.note(`セクション開始：${sec.name}${sec.fever ? '（FEVER）' : ''}`);
    this.emit('sectionStart', { idx });
    if (sec.effects?.length) this.activate(sec.effects, { source: 'section' });
    this.uiEvents.push({ type: 'section', name: sec.name, fever: !!sec.fever });
  }

  /* ---------- 条件 ---------- */
  evalCond(c, ctx = {}) {
    if (!c) return true;
    const cmp = (a, op, b) => op === '>=' ? a >= b - 1e-9 : op === '<=' ? a <= b + 1e-9 : op === '<' ? a < b : op === '>' ? a > b : Math.abs(a - b) < 1e-9;
    switch (c.k) {
      case 'and': return c.list.every(x => this.evalCond(x, ctx));
      case 'not': return !this.evalCond(c.c, ctx);
      case 'mood': {
        const m = this.mood, n = c.min ?? 1;
        if (c.lt != null) return (c.side === 'happy' ? m : c.side === 'mellow' ? -m : Math.abs(m)) < c.lt;
        if (c.side === 'zero') return Math.abs(m) < 0.5;
        if (c.side === 'happy') return m >= n - 1e-9;
        if (c.side === 'mellow') return -m >= n - 1e-9;
        return Math.abs(m) >= n - 1e-9;
      }
      case 'mental': return c.op === 'zero' ? !this.mentalInf && this.mental <= 1e-9 : cmp(this.mentalInf ? Infinity : this.mental / this.mentalMax * 100, c.op, c.pct);
      case 'volt': return cmp(this.voltLv, c.op, c.lv);
      case 'deck': return cmp(this.deckCards().length, c.op, c.n);
      case 'attract': return cmp(this.attractPct, c.op, c.pct);
      case 'fever': return this.fever;
      case 'section': return this.section?.no === c.n;
      case 'sectionRange': return !this.fever && (this.section?.no ?? -1) >= c.a && this.section.no <= c.b;
      case 'sectionUpTo': return !this.fever && (this.section?.no ?? 99) <= c.n;
      case 'sectionFrom': return !this.fever && (this.section?.no ?? 0) >= c.n;
      case 'lastSection': return this.sectionIdx === this.song.sections.length - 1;
      case 'uses': return cmp(ctx.card?.uses ?? 0, c.op, c.n);
      case 'true': return true;
      default: return false;
    }
  }

  /* ---------- ボルテージ ---------- */
  get voltLvCap() { return Math.max(1, Math.min(CONFIG.voltLvMax, CONFIG.voltLvCapBase + this.modSum('voltCap'))); }
  // 【仮】「ボルテージLv.を無限」は内部上限（CONFIG.voltLvMax）として扱う
  get voltLv() { return this.modSum('inf_volt') ? CONFIG.voltLvMax : voltLvFromPt(this.voltPt, this.voltLvCap); }
  get apInf() { return this.modSum('inf_ap') > 0; }
  get mentalInf() { return this.modSum('inf_mental') > 0; }
  get effVolt() { return this.voltLv * (this.fever ? 2 : 1); }
  addVoltPt(pt) { this.voltPt = Math.max(0, this.voltPt + pt); } // Lv上限を超えてもPt.は貯まる
  voltProgress() {
    const lv = this.voltLv; if (lv >= this.voltLvCap || lv >= CONFIG.voltLvMax) return 1;
    return (this.voltPt - VOLT_CUM[lv]) / (VOLT_CUM[lv + 1] - VOLT_CUM[lv]);
  }

  /* ---------- ハート ---------- */
  get heartCap() { return Math.max(1, CONFIG.heartCapBase + this.modSum('heartCap')); }
  get rankValue() { return this.hearts.length * this.effVolt; }
  get rank() { return rankOf(this.rankValue, this.effVolt); }
  get attractPct() { return this.modSum('attract'); }
  perHeartLove(rank) { return this.heartBase * rank.mult * Math.max(0, 1 + this.attractPct / 100); }
  addHearts(n, source) {
    if (n <= 0) return;
    const space = Math.max(0, this.heartCap - this.hearts.length);
    const add = Math.min(n, space);
    const cap = Math.min(add, 3000); // 描画用の座標は3000個まで
    const visualHearts = [];
    for (let i = 0; i < add; i++) {
      const heart = i < cap ? { born: this.time, x: 0.06 + this.rng() * 0.88, y: 0.12 + this.rng() * 0.76, ph: this.rng() * 6.28 } : { born: this.time, x: 0.5, y: 0.5, ph: 0 };
      this.hearts.push(heart);
      if (i >= add - 300) visualHearts.push(heart);
    }
    const over = n - add;
    if (over > 0) {
      const raw = over * this.perHeartLove(this.rank) * CONFIG.overflowRate;
      this.love += Math.floor(Math.min(raw, INT_MAX)); // あふれたハートの上限は基礎カンスト値のまま
      this.stats.overflow += over;
      this.uiEvents.push({ type: 'overflow', n: over });
    }
    if (add > 0) this.uiEvents.push({ type: 'heartsAdded', n: add, source, hearts: visualHearts });
    this.emit('heartsAdded', { n: add, over, source });
  }
  collect(reason = 'tap') {
    const n = this.hearts.length; if (n === 0) return 0;
    const r = this.rank;
    const hearts = this.hearts.slice(-300);
    const raw = n * this.perHeartLove(r);
    const cap = loveCapUnits(n, this.attractPct, this.effVolt) * INT_MAX;
    const gain = Math.floor(Math.min(raw, cap));
    if (raw > cap) this.stats.capped++;
    this.love += gain; this.hearts = [];
    this.stats.collects++; this.stats.maxCollect = Math.max(this.stats.maxCollect, gain);
    this.stats.loveCurve.push([this.time, this.love]);
    if (RANKS.indexOf(r) > RANKS.findIndex(x => x.name === this.stats.maxRank)) this.stats.maxRank = r.name;
    this.expireScope('nextCollect');
    this.uiEvents.push({ type: 'collect', gain, rank: r, n, reason, hearts });
    this.emit('collect', { n, gain, rank: r, reason });
    return gain;
  }

  /* ---------- メンタル ---------- */
  get mentalCap() { return this.mentalMax * Math.max(0.01, this.term.mentalCapRate + this.modSum('mentalCap') / 100); }
  healMental(x) { if (x > 0) this.mental = Math.min(this.mentalCap, this.mental + x); }
  damageMental(amount) {
    if (this.mentalDown || this.mentalInf || amount <= 0) return;
    const blocked = Math.min(this.guard, amount); this.guard -= blocked;
    this.mental = Math.max(0, this.mental - (amount - blocked));
    this.checkDown();
  }
  drainMental(amount) {
    if (this.mentalInf) return;
    const blocked = Math.min(this.protect, amount); this.protect -= blocked;
    this.mental = Math.max(0, this.mental - (amount - blocked));
    this.checkDown();
  }
  checkDown() { if (this.mental <= 1e-9 && !this.mentalDown && !this.modSum('noDown')) this.enterMentalDown(); }

  /* ---------- 山札・手札 ---------- */
  get handLimit() { return Math.min(CONFIG.handMax, Math.max(CONFIG.handMin, CONFIG.handInit + this.modSum('handLimit'))); }
  changeHandLimit(n, scope) {
    const before = this.handLimit;
    this.addMod('handLimit', n, scope);
    if (n < 0) {
      // 減少効果：減少量と超過枚数の小さい方だけランダムに捨てる
      const drop = Math.min(before - this.handLimit, Math.max(0, this.hand.length - this.handLimit));
      for (let i = 0; i < drop; i++) this.discard.push(this.hand.splice(Math.floor(this.rng() * this.hand.length), 1)[0]);
      this.syncHand();
    } else this.refillHand();
  }
  deckCards() { return [...this.hand, ...this.drawPile, ...this.discard, ...this.stageZone.map(s => s.card)]; }
  matchWho(card, who) {
    if (!who) return true;
    if (!card) return false;
    if (card.token) return (who.includes('dress') && card.def.tokenKind === 'dress') || who.includes(card.def.tokenName);
    return card.members.some(m => who.includes(m));
  }
  // 2=優先（大幅）, 1=優先（50%）, 0=通常, -1=ドローされない
  drawPriority(c, search) {
    const nd = traitsOf(c, 'noDraw')[0];
    const after = m => this.lastPlayed && m.some(x => this.lastPlayed.members.includes(x) || (this.lastPlayed.token && x === 'dress'));
    if (nd) return (nd.allow ? this.evalCond(nd.allow, { card: c }) : nd.after && after(nd.after)) ? 2 : -1;
    let p = 0;
    if (search && this.matchWho(c, search.who)) p = search.strong ? 2 : 1;
    for (const t of traitsOf(c, 'chain')) if (after(t.who)) p = Math.max(p, t.strong ? 2 : 1);
    for (const t of traitsOf(c, 'chainMain')) if (this.lastPlayed && t.kinds.includes(mainType(this.lastPlayed))) p = Math.max(p, t.strong ? 2 : 1);
    for (const t of traitsOf(c, 'favorite')) if (this.evalCond(t.cond, { card: c })) p = Math.max(p, t.strong ? 2 : 1);
    return p;
  }
  pickIndex(search) {
    if (!this.drawPile.length) return -1;
    const strong = [], weak = [], normal = [];
    this.drawPile.forEach((c, i) => { const p = this.drawPriority(c, search); (p === 2 ? strong : p === 1 ? weak : p === 0 ? normal : []).push(i); });
    const pick = a => a[Math.floor(this.rng() * a.length)];
    if (strong.length) return pick(strong);
    if (weak.length && this.rng() < CONFIG.weakChance) return pick(weak);
    if (normal.length) return normal.at(-1);
    return -2; // ドローされないカードしかない
  }
  drawOne(search) {
    let i = this.pickIndex(search);
    if (i < 0 && this.discard.length) { this.recycle(); i = this.pickIndex(search); }
    if (i === -2) i = Math.floor(this.rng() * this.drawPile.length);
    if (i < 0) return null;
    const c = this.drawPile.splice(i, 1)[0];
    if (this.pendingDrawIndex != null) {
      const insertAt = Math.min(this.pendingDrawIndex, this.hand.length);
      this.hand.splice(insertAt, 0, c);
      this.pendingDrawIndex++;
    } else {
      this.hand.push(c);
    }
    this.syncHand();
    this.emit('draw', { card: c });
    this.uiEvents.push({ type: 'draw', card: c });
    return c;
  }
  recycle() {
    if (!this.discard.length) return false;
    const back = this.discard; this.discard = [];
    this.drawPile = this.shuffle([...this.drawPile, ...back]);
    this.note('山札リシャッフル');
    this.emit('shuffle', { cards: back });
    return true;
  }
  refillHand(search) { while (this.hand.length < this.handLimit) { if (!this.drawOne(search)) break; } }
  // シャッフル：手札を捨てて引き直す。リセット：さらに捨札を山札に戻してから引く
  reshuffleHand(reset, search) {
    const target = Math.min(CONFIG.handMax, Math.max(this.handLimit, this.hand.length + (this.playingCard ? 1 : 0)));
    const out = this.hand; this.discard.push(...out); this.hand = [];
    this.syncHand();
    this.emit('handOut', { cards: out });
    if (reset) this.recycle();
    while (this.hand.length < target) { if (!this.drawOne(search)) break; }
  }
  addCardInstance(cardId, to) {
    const def = this.cardDb[cardId]; if (!def) { this.note(`不明なカード：${cardId}`); return; }
    if (this.deckCards().length >= CONFIG.deckMax) return;
    const c = this.newInstance(def, 'token'); c.token = true;
    this.cards.push(c);
    if (to === 'hand' && this.hand.length < CONFIG.handMax) { this.hand.push(c); this.syncHand(); }
    else if (to === 'discard') this.discard.push(c);
    else if (to === 'drawTop') this.drawPile.push(c);
    else this.drawPile.splice(Math.floor(this.rng() * (this.drawPile.length + 1)), 0, c);
    this.note(`カード追加：${def.name}`);
  }
  detach(c) {
    for (const zone of [this.discard, this.drawPile, this.hand]) {
      const i = zone.indexOf(c); if (i >= 0) { zone.splice(i, 1); this.syncHand(); return true; }
    }
    const i = this.stageZone.findIndex(s => s.card === c);
    if (i >= 0) { this.stageZone.splice(i, 1); return true; }
    return false;
  }
  // 「手札にある間」の効果を出し入れする
  syncHand() {
    const now = new Set(this.hand), prev = this.inHand;
    this.inHand = now;
    for (const c of prev) if (!now.has(c)) { this.expireScope('hand:' + c.uid); c.collect = {}; }
    for (const c of now) if (!prev.has(c)) for (const tr of traitsOf(c, 'whileInHand')) {
      if (tr.cond && !this.evalCond(tr.cond, { card: c })) continue;
      this.activate(scopeTo(tr.effects, 'hand:' + c.uid), { card: c, source: 'trait' });
    }
  }

  /* ---------- AP ---------- */
  get apMax() { return Math.max(1, this.term.apMax + this.modSum('apMax')); }
  apRegenPerSec() {
    const base = CONFIG.apPerSong / this.song.duration;
    const x = Math.min(CONFIG.heatUpCap, this.modSum('heatUp'));
    const speed = Math.min(10, 1 / (1 - x)) * Math.max(0, 1 + this.modSum('apRate'));
    const slot = 1 - Math.min(CONFIG.emptySlotPenaltyMax, CONFIG.emptySlotPenalty * this.emptySlots);
    return base * speed * slot;
  }
  costOf(card) {
    let cost = card.def.cost + this.modSum('cost') + card.costAdj + card.costSec + card.costGrow;
    for (const t of traitsOf(card, 'costMental')) {
      const mentalPct = this.mentalMax ? this.mental / this.mentalMax * 100 : 0;
      cost += t.n * Math.min(1, Math.max(0, mentalPct / 200));
    }
    for (const t of traitsOf(card, 'costCond')) if (this.evalCond(t.cond, { card })) cost += t.n;
    for (const t of traitsOf(card, 'costPerHand')) {
      if (t.cond && !this.evalCond(t.cond, { card })) continue;
      cost += t.n * this.hand.filter(c => c !== card && (t.kinds ? t.kinds.includes(mainType(c)) : this.matchWho(c, t.who))).length;
    }
    return Math.max(Math.min(1, card.def.cost), Math.round(cost));
  }

  /* ---------- 効果の発動 ----------
   * 伸びる効果1つごとに：倍率 = ムード補正 × (1+ブースト%) × (1+増幅%)
   * ブースト・増幅は対象効果1つにつき1回消費（同じスキル内で複数回あれば複数回消費）
   */
  consume(list, ok) {
    let s = 0;
    for (const b of list) if (b.count > 0 && ok(b)) { s += b.pct; b.count--; }
    return 1 + s / 100;
  }
  activate(effects, ctx = {}) {
    const card = ctx.card || null;
    const moodK = card && ctx.source !== 'section' ? this.moodMult(card.def.mood) : 1;
    const run = list => {
      for (const e of list) {
        if (e.t === 'if') { if (this.evalCond(e.cond, ctx)) run(e.then); else if (e.else) run(e.else); continue; }
        const h = EFFECTS[e.t];
        if (!h) { this.note(`未実装の効果：${e.t}`); continue; }
        let k = 1;
        if (SCALABLE.has(e.t)) {
          const cat = CATEGORY[e.t];
          const bk = this.consume(this.boosts, b => (b.target === cat || b.target === 'all') && this.matchWho(card, b.who));
          const ak = this.consume(this.amps, a => this.matchWho(card, a.who));
          k = moodK * bk * ak;
          if (this.absorb(e, k)) continue;
        }
        h(this, e, k, ctx);
      }
    };
    run(effects);
    this.boosts = this.boosts.filter(b => b.count > 0);
    this.amps = this.amps.filter(a => a.count > 0);
  }

  /* ---------- イミテーション ---------- */
  setImitation(card, p) {
    const i = this.discard.indexOf(card); if (i >= 0) this.discard.splice(i, 1);
    this.stageZone.push({ card, p, absorbed: 0, collected: 0 });
    this.note(`イミテーション：${card.def.name} がステージにセット`);
  }
  absorb(e, k) {
    const slot = this.stageZone.find(s => s.p.absorb === CATEGORY[e.t]);
    if (!slot) return false;
    const amt = (e.beats ?? e.pt ?? e.pct ?? e.ap ?? e.v ?? e.n ?? 0) * k;
    slot.absorbed += slot.p.unit === 'hearts' && e.beats != null ? amt * this.beatHeartCount() : amt;
    this.uiEvents.push({ type: 'absorb', name: slot.card.def.name });
    this.checkImitations('absorb');
    return true;
  }
  checkImitations(kind, d) {
    for (const s of [...this.stageZone]) {
      const c = s.p.cond;
      if (kind === 'collect' && d) s.collected += d.n;
      const fire = (c.type === 'absorbed' && s.absorbed >= c.amount)
        || (c.type === 'collect' && s.collected >= c.hearts)
        || (c.type === 'sectionEnd' && kind === 'sectionEnd');
      if (fire) this.releaseImitation(s);
    }
  }
  releaseImitation(s) {
    this.stageZone.splice(this.stageZone.indexOf(s), 1);
    this.discard.push(s.card);
    this.stats.imitations++;
    const v = s.absorbed * (s.p.mult || 0), sc = s.p.scope || 'stage';
    const map = { heart: { t: 'heartCapture', beats: v }, volt: { t: 'voltGain', pt: v }, attract: { t: 'loveAttract', pct: v, scope: sc },
      ap: { t: 'apGain', ap: v }, mental: { t: 'mentalRecover', pct: v }, heatUp: { t: 'heatUp', pct: v, scope: sc }, ambience: { t: 'ambience', v, dir: 'auto', scope: sc },
      protect: { t: 'mentalProtect', pct: v }, guard: { t: 'mentalGuard', pct: v } };
    if (v > 0 && map[s.p.absorb]) EFFECTS[map[s.p.absorb].t](this, map[s.p.absorb], 1, { card: s.card });
    if (s.p.then?.length) this.activate(s.p.then, { card: s.card, source: 'imitation' });
    this.note(`イミテーション発動：${s.card.def.name}`);
    this.uiEvents.push({ type: 'imitation', name: s.card.def.name });
  }

  /* ---------- 特性 ---------- */
  fireTrait(c, tr, why) {
    if (tr.cond && !this.evalCond(tr.cond, { card: c })) return false;
    if (tr.nth != null && c.uses !== tr.nth) return false;
    if (tr.max != null) { const key = tr.key ?? tr.t; c.shots[key] = (c.shots[key] || 0) + 1; if (c.shots[key] > tr.max) return false; }
    this.stats.traits++;
    this.uiEvents.push({ type: 'trait', name: c.def.name, why });
    if (tr.effects?.length) this.activate(tr.effects, { card: c, source: 'trait' });
    return true;
  }
  installTraits() {
    const each = (cards, t, why) => { for (const c of cards) for (const tr of traitsOf(c, t)) this.fireTrait(c, tr, why); };
    this.on('draw', ({ card }) => each([card], 'onDraw', 'ドロー'));
    this.on('sectionStart', ({ idx }) => { if (idx > 0) each([...this.hand], 'overSection', 'オーバーセクション'); });
    this.on('handOut', ({ cards }) => each(cards, 'handOut', 'ハンドアウト'));
    this.on('shuffle', ({ cards }) => each(cards, 'onShuffle', 'シャッフル'));
    this.on('liveStart', () => { if (this.centerCard) each([this.centerCard], 'center', 'センター'); });
    this.on('prePlay', ({ card }) => each([card], 'onSelfPlay', 'ショット'));
    this.on('collect', ({ n }) => {
      // 手札に入ってから一度だけ発動。手札を離れると c.collect がリセットされ再び数え始める
      for (const c of [...this.hand]) traitsOf(c, 'heartCollect').forEach((tr, i) => {
        if (c.collect[i] === 'done') return;
        c.collect[i] = (c.collect[i] || 0) + n;
        if (c.collect[i] >= tr.n && this.fireTrait(c, tr, 'ハートコレクト')) c.collect[i] = 'done';
      });
    });
    this.on('play', ({ card: c }) => {
      each([c], 'bonus', '追加効果');
      for (const t of traitsOf(c, 'costGrow')) c.costGrow = t.max != null ? Math.max(-Math.abs(t.max), Math.min(Math.abs(t.max), c.costGrow + t.n)) : c.costGrow + t.n;
      for (const h of [...this.hand]) for (const tr of traitsOf(h, 'onMemberPlay'))
        if (this.matchWho(c, tr.who)) this.fireTrait(h, tr, '連動');
      const lim = traitsOf(c, 'limit')[0], enc = traitsOf(c, 'encore')[0];
      if (lim && c.uses >= lim.n) {
        if (this.detach(c)) {
          this.excluded.push(c); this.note(`除外：${c.def.name}`);
          if (lim.effects?.length) this.activate(lim.effects, { card: c, source: 'trait' });
        }
      } else if (enc && this.detach(c)) {
        if (enc.to === 'drawTop') this.drawPile.push(c);
        else this.drawPile.splice(Math.floor(this.rng() * (this.drawPile.length + 1)), 0, c);
      }
    });
  }

  /* ---------- スキル使用 ---------- */
  get coolingDown() { return this.time < this.cooldownUntil - 1e-9; }
  canPlay(card) { return !this.finished && !this.mentalDown && !this.coolingDown && (this.apInf || this.ap >= this.costOf(card)); }
  playCard(idx) {
    const c = this.hand[idx]; if (!c || !this.canPlay(c)) return false;
    if (!this.apInf) this.ap -= this.costOf(c);
    c.costAdj = 0; c.uses++;
    this.cooldownUntil = this.time + this.cooldown;
    this.pendingDrawIndex = null;
    this.hand.splice(idx, 1); this.syncHand();
    if (!this.drawPile.length) this.recycle();
    this.playingCard = c; this.lastPlayed = c;
    this.pendingDrawIndex = idx;
    this.emit('prePlay', { card: c });
    this.activate(c.def.skill.effects, { card: c, source: 'skill' });
    this.playingCard = null;
    if (!this.stageZone.some(s => s.card === c)) this.discard.push(c);
    this.stats.skills++;
    this.note(`${c.member || 'カード'}「${c.def.name}」`);
    this.uiEvents.push({ type: 'play', card: c, time: this.time });
    this.emit('play', { card: c });
    if (this.hand.length < this.handLimit) {
      this.pendingDrawIndex = idx;
      this.drawOne();
    }
    this.pendingDrawIndex = null;
    return true;
  }
  canSA() {
    const c = this.centerCard;
    return !!c?.def.sa && !this.saUsed && !this.finished && !this.mentalDown && !this.coolingDown && (this.apInf || this.ap >= c.def.sa.cost);
  }
  useSA() {
    if (!this.canSA()) return false;
    const c = this.centerCard, sa = c.def.sa;
    if (!this.apInf) this.ap -= sa.cost;
    this.saUsed = true; this.cooldownUntil = this.time + this.cooldown;
    this.activate(sa.effects, { card: c, source: 'sa' });
    this.note(`SPECIAL APPEAL「${sa.name}」`);
    this.uiEvents.push({ type: 'sa', name: sa.name, card: c, time: this.time });
    this.emit('sa', { card: c });
    return true;
  }
  canEx(c) {
    return !!c?.def.sa && !c.exUsed && !this.finished && !this.mentalDown && !this.coolingDown && (this.apInf || this.ap >= c.def.sa.cost);
  }
  useEx(c) {
    if (!this.canEx(c)) return false;
    const sa = c.def.sa;
    if (!this.apInf) this.ap -= sa.cost;
    c.exUsed = true; this.cooldownUntil = this.time + this.cooldown;
    this.activate(sa.effects, { card: c, source: 'sa' });
    this.note(`EX SPECIAL APPEAL「${sa.name}」`);
    this.uiEvents.push({ type: 'sa', name: 'EX ' + sa.name, card: c, time: this.time });
    this.emit('sa', { card: c });
    return true;
  }

  /* ---------- 時間進行 ---------- */
  update(dt) {
    if (this.finished) return;
    const end = this.song.duration;
    const t = Math.min(this.time + dt, end);
    while (this.time < t - 1e-12) {
      const nextSec = this.section.end;
      const step = Math.min(t, this.nextBeat, nextSec) - this.time;
      this.tick(step);
      if (this.time >= this.nextBeat - 1e-9) { this.beat(); this.nextBeat += this.beatInterval(); }
      if (this.time >= nextSec - 1e-9 && this.sectionIdx < this.song.sections.length - 1) this.enterSection(this.sectionIdx + 1);
    }
    if (this.time >= end - 1e-9) this.finish();
  }
  beat() {
    this.stats.beats++;
    this.addHearts(this.beatHeartCount(), 'beat');
    this.emit('beat', {});
  }
  tick(dt) {
    this.time += dt;
    if (this.mentalDown) {
      this.mental += this.mentalMax * CONFIG.mentalDownRecoverPerSec * dt;
      if (this.mental >= this.mentalMax * CONFIG.mentalDownRelease) { this.mentalDown = false; this.note('メンタルダウン回復'); }
    } else {
      this.ap = Math.min(this.apMax, this.ap + this.apRegenPerSec() * dt);
      this.drainMental(this.mentalMax * (this.song.mentalDrain ?? CONFIG.mentalDrainPerSong) / this.song.duration * dt);
    }
    if (this.mental > this.mentalCap) this.mental = this.mentalCap;
    const vps = this.modSum('voltPerSec'); if (vps) this.addVoltPt(vps * dt);
    const mps = this.modSum('mentalPerSec'); if (mps && !this.mentalDown) this.healMental(this.mentalMax * mps / 100 * dt);
    const life = CONFIG.heartLife;
    if (this.autoCollect && this.hearts.length && (this.hearts.length >= Math.min(this.heartCap, CONFIG.autoCollectHearts)
      || this.time - this.hearts[0].born >= life - CONFIG.autoCollectMargin)) this.collect('auto');
    if (this.hearts.length && this.time - this.hearts[0].born >= life) {
      const alive = this.hearts.filter(h => this.time - h.born < life);
      const dead = this.hearts.length - alive.length;
      const r = this.rank;
      this.hearts = alive;
      this.love += Math.floor(dead * this.perHeartLove(r) * CONFIG.expireRate);
      this.stats.expired += dead;
    }
    if (this.autoSkill) this.ai(dt);
  }
  enterMentalDown() {
    this.mental = 0; this.mentalDown = true; this.stats.mentalDowns++;
    const lv = this.voltLv, newLv = Math.max(1, lv - CONFIG.mentalDownVoltLvLoss);
    this.voltPt = VOLT_CUM[newLv];
    this.note(`メンタルダウン（ボルテージLv.${lv}→${newLv}）`);
    this.uiEvents.push({ type: 'mentalDown' });
    this.emit('mentalDown', {});
  }
  finish() {
    if (this.finished) return;
    this.time = this.song.duration;
    this.collect('end');
    this.finished = true;
    this.emit('finish', {});
    this.uiEvents.push({ type: 'finish' });
  }

  /* ---------- 簡易オート ---------- */
  ai(dt) {
    this.aiCd -= dt; if (this.aiCd > 0 || this.mentalDown || this.coolingDown) return;
    const lowMental = this.mental < this.mentalMax * 0.35;
    const secLeft = this.section.end - this.time;
    const scoreList = (list, w = 1) => {
      let s = 0;
      for (const e of list) {
        switch (e.t) {
          case 'if': s += this.evalCond(e.cond) ? scoreList(e.then, w) : e.else ? scoreList(e.else, w) : 0; break;
          case 'mentalRecover': case 'mentalProtect': s += lowMental ? 100 : 2; break;
          case 'mentalGuard': case 'noDown': s += 5; break;
          case 'heartCapture': s += this.hearts.length < this.heartCap * 0.7 ? (this.fever ? 60 : 35) : 3; break;
          case 'voltGain': case 'voltMax': case 'voltPerSec': s += 40; break;
          case 'loveAttract': s += e.scope === 'section' && secLeft < 4 ? 1 : 30; break;
          case 'apGain': case 'heatUp': case 'blessing': s += 25; break;
          case 'boost': case 'amplify': s += 28; break;
          case 'wideHeart': case 'handLimit': s += e.scope === 'stage' || secLeft > 6 ? 20 : 1; break;
          case 'mentalDamage': {
            const dmg = e.of === 'current' ? this.mental * e.pct / 100 : this.mentalMax * e.pct / 100;
            s -= dmg >= this.mental + this.guard && !this.modSum('noDown') ? 300 : lowMental ? 200 : 15; break;
          }
          case 'voltLoss': s -= e.pt === Infinity ? Math.min(200, this.voltLv * 4) : 10; break;
          case 'apLoss': s -= 10; break;
          default: s += 10;
        }
      }
      return s * w;
    };
    let best = -1, bestScore = 5;
    this.hand.forEach((c, i) => { if (this.canPlay(c)) { const s = scoreList(c.def.skill.effects) - this.costOf(c) * 0.5; if (s > bestScore) { best = i; bestScore = s; } } });
    if (best >= 0) { this.playCard(best); this.aiCd = 0.3; }
    else if (this.canSA() && this.time > 2) this.useSA();
    else if (this.time > 2) { const ex = this.exCards.find(c => this.canEx(c)); if (ex) this.useEx(ex); }
  }
}

// 「手札にある間」の効果を、そのカード専用の期限に置き換える
function scopeTo(effects, scope) {
  return effects.map(e => e.t === 'if' ? { ...e, then: scopeTo(e.then, scope), ...(e.else ? { else: scopeTo(e.else, scope) } : {}) } : (e.scope === 'hand' ? { ...e, scope } : e));
}

const ENGINE = { INT_MAX, CONFIG, RANKS, TERMS, EFFECTS, CATEGORY, VOLT_CUM, rankOf, voltNeed, voltLvFromPt, loveCapUnits, traitsOf, Live };
if (typeof module !== 'undefined') module.exports = ENGINE;
return ENGINE;
})();
