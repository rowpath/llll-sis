/* =====================================================================
 *  UI層（index.html）
 * ===================================================================== */
const { Live, CONFIG, RANKS, TERMS } = ENGINE;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n >= 1e15 ? n.toExponential(3) : Math.floor(n).toLocaleString();
const MOOD_JP = { happy: 'ハッピー', mellow: 'メロウ', neutral: 'ニュートラル' };
const MOOD_CLS = { happy: 'mood-h', mellow: 'mood-m', neutral: 'mood-n' };
const STYLE_JP = { performer: 'パフォーマー', moodmaker: 'ムードメーカー', cheerleader: 'チアリーダー', trickster: 'トリックスター' };
const ATTR_JP = { smile: 'スマイル', pure: 'ピュア', cool: 'クール' };
const CAT_JP = { heart: 'ハート', volt: 'ボルテージ', attract: 'アトラクト', ap: 'AP', mental: 'メンタル回復', heatUp: 'ヒートアップ', ambience: 'ムード', protect: 'プロテクト', guard: 'ガード', wide: 'ハート上限', all: '全効果' };
const SCOPE_JP = { stage: 'ステージ中', section: 'セクション中', nextCollect: '次の回収', hand: '手札にある間' };
const MAIN_JP = { reshuffle: 'シャッフル', loveAttract: 'ラブアトラクト', voltGain: 'ボルテージゲイン', mentalRecover: 'メンタルリカバー', mentalProtect: 'メンタルプロテクト',
  mentalGuard: 'メンタルガード', imitation: 'イミテーション', ambience: 'ムード変化', heartCapture: 'ハートキャプチャ', wideHeart: 'ワイドハート', heatUp: 'ヒートアップ', apGain: 'APゲイン' };
const kindsJp = ks => ks.map(k => MAIN_JP[k] || k).join('・');
const SHORT_OF = Object.fromEntries(Object.entries(LLLL.SHORT).map(([s, f]) => [f, s]));
const shortName = n => SHORT_OF[n] || n;

/* ---------------- データ ---------------- */
const OV = window.LLLL_OVERRIDES || {};
const HAS_DATA = Array.isArray(window.LLLL_CARDS) && Array.isArray(window.LLLL_SONGS);
const BUILT = HAS_DATA ? LLLL.buildCards(window.LLLL_CARDS, OV) : { db: {}, list: [], report: null };
const CARD_DB = BUILT.db;
const CARD_LIST = BUILT.list;
const SONGS = HAS_DATA ? LLLL.buildSongs(window.LLLL_SONGS, OV) : [];
const DEFAULT_STARS = { T1: [3e10, 3e11, 2e12], T2: [3e10, 3e11, 2e12], T3: [1e11, 1e12, 1e13] }; // 仮：おすすめ編成のオート結果から設定
const starsOf = s => s.stars || DEFAULT_STARS[s.term];

/* ---------------- 効果の表示 ---------------- */
function condText(c) {
  if (!c) return '';
  switch (c.k) {
    case 'and': return c.list.map(condText).join('かつ');
    case 'mood': return c.side === 'zero' ? 'ムード0' : `ムード${{ happy: 'ハッピー', mellow: 'メロウ', either: 'いずれか' }[c.side]}${c.lt != null ? c.lt + '未満' : c.min + '以上'}`;
    case 'mental': return c.op === 'zero' ? 'メンタル0' : `メンタル${c.pct}%${c.op === '>=' ? '以上' : c.op === '<=' ? '以下' : '未満'}`;
    case 'volt': return `ボルテージLv.${c.lv}${c.op === '>=' ? '以上' : '以下'}`;
    case 'deck': return `デッキ${c.n}枚${c.op === '>=' ? '以上' : c.op === '<=' ? '以下' : c.op === '<' ? '未満' : ''}`;
    case 'attract': return `アトラクト${c.pct}%以上`;
    case 'fever': return 'フィーバー中';
    case 'section': return `${c.n}セクション目`;
    case 'sectionRange': return `${c.a}～${c.b}セクション目`;
    case 'not': return `${condText(c.c)}以外`;
    case 'sectionUpTo': return `${c.n}セクション目まで`;
    case 'sectionFrom': return `${c.n}セクション目以降`;
    case 'lastSection': return '最終セクション';
    case 'uses': return `使用${c.n}回${c.op === '>=' ? '以上' : c.op === '<' ? '未満' : '以下'}`;
    case 'true': return c.note || '常に';
    default: return c.k;
  }
}
const whoText = w => w ? w.map(x => x === 'dress' ? 'ドレス' : shortName(x)).join('・') + 'の' : '';
const cnt = e => e.count === Infinity || e.count == null ? (SCOPE_JP[e.scope] || '') : `${e.count}回`;
function effText(e) {
  switch (e.t) {
    case 'if': {
      const t = `［${condText(e.cond)}］${e.then.map(effText).join('・')}`;
      return e.else?.length ? `${t}／それ以外：${e.else.map(effText).join('・')}` : t;
    }
    case 'heartCapture': return `ハート×${e.beats}`;
    case 'voltGain': return `ボルテージ+${e.pt}`;
    case 'voltLoss': return `<span class="neg">${e.pt === Infinity ? 'ボルテージPt.を0に' : 'ボルテージ-' + e.pt}</span>`;
    case 'loveAttract': return `${SCOPE_JP[e.scope] || ''}LOVE+${e.pct}%`;
    case 'apGain': return `AP+${e.ap}`;
    case 'apLoss': return `<span class="neg">AP-${e.ap}</span>`;
    case 'apSet': return `AP=${e.ap}`;
    case 'mentalRecover': return `メンタル${e.pct}%回復`;
    case 'mentalDamage': return `<span class="neg">メンタル${e.of === 'current' ? '現在値' : ''}${e.pct}%減</span>`;
    case 'handLimit': return `${SCOPE_JP[e.scope] || ''}手札${e.n > 0 ? '+' : ''}${e.n}`;
    case 'wideHeart': return `${SCOPE_JP[e.scope] || ''}ハート上限+${e.n}`;
    case 'heatUp': return `${SCOPE_JP[e.scope] || ''}AP回復${e.pct > 0 ? '+' : ''}${e.pct}%`;
    case 'reshuffle': return '手札シャッフル';
    case 'resetShuffle': return 'リセットシャッフル';
    case 'vibes': return `${SCOPE_JP[e.scope] || ''}ビートハート+${e.n}`;
    case 'ambience': return `${SCOPE_JP[e.scope] || ''}ムード${e.dir === 'auto' ? '±' : e.v > 0 ? 'ハッピー+' : 'メロウ+'}${Math.abs(e.v)}`;
    case 'mentalProtect': return `プロテクト${e.pct}%`;
    case 'mentalGuard': return `ガード${e.pct}%`;
    case 'boost': return `${cnt(e)} ${whoText(e.who)}${CAT_JP[e.target]}+${e.pct}%`;
    case 'amplify': return `${cnt(e)} ${whoText(e.who)}増幅+${e.pct}%`;
    case 'draw': return `${e.n}枚ドロー`;
    case 'voltCap': return `ボルテージLv.上限${e.n > 0 ? '+' : ''}${e.n}`;
    case 'voltMax': return 'ボルテージLv.最大';
    case 'dress': return `${esc(CARD_DB[e.card]?.name || e.card)}×${e.count}追加`;
    case 'blessing': return `${{ hand: '手札', drawPile: '山札', deck: 'デッキ' }[e.target]}の${whoText(e.who)}消費AP-${e.n}`;
    case 'selfCost': return `このスキル消費AP-${e.n}${e.until === 'section' ? '（セクション中）' : ''}`;
    case 'imitation': return e.cond.type === 'sectionEnd'
      ? `ステージにセット：次のセクションまで${CAT_JP[e.absorb]}を吸収し×${e.mult}で発動${e.then?.length ? '・' + e.then.map(effText).join('・') : ''}`
      : `ステージにセット：${CAT_JP[e.absorb]}を${e.cond.amount}吸収で［${(e.then || []).map(effText).join('・')}］`;
    case 'noDown': return `${SCOPE_JP[e.scope] || ''}メンタルダウンしない`;
    case 'voltPerSec': return `毎秒ボルテージ+${e.pt}`;
    case 'mentalPerSec': return `毎秒メンタル${e.pct}%回復`;
    case 'apMax': return `AP上限${e.n > 0 ? '+' : ''}${e.n}`;
    case 'saReset': return `${whoText(e.who)}SA・EXSA再使用可`;
    case 'infinite': return `${SCOPE_JP[e.scope] || ''}${{ ap: 'AP', volt: 'ボルテージLv.', mental: 'メンタル' }[e.what]}無限`;
    case 'mentalCap': return `メンタル上限${e.pct > 0 ? '+' : ''}${e.pct}%`;
    case 'perCount': return `デッキの${esc(e.who.join('・'))}${e.per}枚につき［${e.then.map(effText).join('・')}］`;
    case 'costMod': return `消費AP${e.n > 0 ? '+' : ''}${e.n}`;
    case 'apRate': return `AP回復速度${e.pct > 0 ? '+' : ''}${e.pct}%`;
    default: return e.t;
  }
}
const effsText = list => list?.length ? list.map(effText).join('／') : '<span class="muted">（効果なし）</span>';
function traitText(x) {
  const ef = () => effsText(x.effects);
  const c = x.cond ? `［${condText(x.cond)}］` : '';
  switch (x.t) {
    case 'onDraw': return `ドロー時${c}：${ef()}`;
    case 'overSection': return `セクション切替時${c}：${ef()}`;
    case 'handOut': return `手札から捨てた時：${ef()}`;
    case 'onShuffle': return `山札再構成時：${ef()}`;
    case 'heartCollect': return `手札で${x.n}個回収${c}：${ef()}`;
    case 'onMemberPlay': return `${c}${whoText(x.who)}スキル使用時：${ef()}`;
    case 'onSelfPlay': return `${x.nth ? x.nth + '回目の' : ''}使用時${c}${x.max ? `（${x.max}回まで）` : ''}：${ef()}`;
    case 'whileInHand': return `手札にある間：${ef()}`;
    case 'limit': return `${x.n}回使用で除外${x.effects?.length ? '：' + ef() : ''}`;
    case 'encore': return '使用後山札へ';
    case 'costGrow': return `使うたび消費AP${x.n > 0 ? '+' : ''}${x.n}${x.max ? `（最大${x.max}）` : ''}`;
    case 'costCond': return `${c}消費AP${x.n}`;
    case 'costMental': return `残りメンタルに応じて消費AP${x.n > 0 ? '+' : ''}${x.n}（200%で最大）`;
    case 'costPerHand': return `${c}手札の${x.kinds ? 'メイン効果' + kindsJp(x.kinds) + 'の' : whoText(x.who)}カード1枚につき消費AP${x.n}`;
    case 'chainMain': return `メイン効果${kindsJp(x.kinds)}のスキル使用後ドロー率${x.strong ? '大' : ''}UP`;
    case 'noDraw': return x.after ? `${whoText(x.after)}スキル使用後のみドロー` : 'ドローされない';
    case 'chain': return `${whoText(x.who)}使用後ドロー率${x.strong ? '大' : ''}UP`;
    case 'favorite': return `${c}ドロー率${x.strong ? '大' : ''}UP`;
    case 'favoriteStart': return '初期手札に入りやすい';
    case 'center': return `センター時：${ef()}`;
    case 'bonus': return `${c}追加：${ef()}`;
    default: return x.t;
  }
}
const marks = (part) => (part?.unparsed?.length ? '<span class="warn" title="自動解釈できない部分あり">⚠</span>' : '') + (part?.est ? '<span class="est" title="推定値">≈</span>' : '');
const cardMarks = d => marks(d.skill) + (d.traitUnparsed?.length ? '<span class="warn" title="特性に未対応部分あり">⚠</span>' : '');
function generatedTokenIds(d) {
  const ids = new Set();
  const walk = effects => {
    for (const e of effects || []) {
      if (e.t === 'dress' && e.card) ids.add(e.card);
      walk(e.then); walk(e.else); walk(e.effects);
    }
  };
  walk(d.skill?.effects); walk(d.sa?.effects);
  for (const trait of d.traits || []) walk(trait.effects);
  return (d.tokens || []).filter(id => ids.has(id));
}
function cardDetail(d) {
  const un = list => list?.length ? `<div class="warn">未対応：${list.map(esc).join(' ／ ')}</div>` : '';
  const tokens = generatedTokenIds(d).map(id => CARD_DB[id]).filter(Boolean);
  return `<div class="orig">スキル[AP${d.cost}] ${esc(d.skill.name)}：${esc(d.skill.text)}</div>
    <div class="parsed">→ ${effsText(d.skill.effects)} ${marks(d.skill)}</div>${un(d.skill.unparsed)}
    ${d.sa ? `<div class="orig" style="color:var(--yellow)">SA[AP${d.sa.cost}] ${esc(d.sa.name)}：${esc(d.sa.text)}</div>
    <div class="parsed">→ ${effsText(d.sa.effects)} ${marks(d.sa)}</div>${un(d.sa.unparsed)}` : ''}
    ${d.traitText ? `<div class="orig">特性 ${esc(d.traitName)}：${esc(d.traitText)}</div>
    <div class="parsed">→ ${d.traits.length ? d.traits.map(traitText).join('／') : '（なし）'}</div>${un(d.traitUnparsed)}` : ''}
    ${tokens.length ? `<div class="tokenLinks"><b>生成カードの効果：</b>${tokens.map(t => `<button type="button" class="tokenLink" data-token-id="${esc(t.id)}">${esc(t.name)}</button>`).join('')}</div>` : ''}`;
}
const img = (src, cls = '') => src ? `<img src="${esc(src)}" loading="lazy" alt="" class="${cls}" referrerpolicy="no-referrer">` : '';
document.addEventListener('click', e => {
  const button = e.target.closest('[data-token-id]');
  if (!button) return;
  const d = CARD_DB[button.dataset.tokenId];
  if (!d) return;
  $('tokenDialogContent').innerHTML = `<h3 id="tokenDialogTitle">${esc(d.name)}（生成カード・アクセサリー）</h3><div>消費AP ${d.cost}</div>${cardDetail(d)}`;
  $('tokenDialog').showModal();
});
$('tokenDialogClose').onclick = () => $('tokenDialog').close();
$('tokenDialog').onclick = e => { if (e.target === $('tokenDialog')) $('tokenDialog').close(); };

/* ---------------- 楽曲選択 ---------------- */
let song = SONGS.find(s => s.id === localStorage.getItem('hs4_song')) || SONGS[0] || null;
function renderSongSelect() {
  const sel = $('songSelect'); sel.innerHTML = '';
  const groups = {};
  for (const s of SONGS) (groups[s.category] ||= []).push(s);
  for (const [cat, list] of Object.entries(groups)) {
    const og = document.createElement('optgroup'); og.label = cat;
    for (const s of list) { const o = document.createElement('option'); o.value = s.id; o.textContent = s.name + (s.estimated ? '（構成推定）' : ''); og.appendChild(o); }
    sel.appendChild(og);
  }
  if (song) sel.value = song.id;
  sel.onchange = () => { song = SONGS.find(s => s.id === sel.value); localStorage.setItem('hs4_song', song.id); deck = loadDeck(song.term); renderAll(); };
}
function renderSongInfo() {
  if (!song) { $('songInfo').textContent = '楽曲がありません'; return; }
  const t = TERMS[song.term];
  $('songTerm').textContent = `${t.name}デッキ（AP上限${t.apMax}／メンタル上限${t.mentalCapRate * 100}%${t.cooldown ? '／クールタイムあり' : ''}）`;
  $('songJacket').src = song.image || ''; $('songJacket').style.visibility = song.image ? 'visible' : 'hidden';
  $('songInfo').innerHTML = `<b>${esc(song.name)}</b>　属性 ${ATTR_JP[song.attr]}／センター ${esc(song.center)}／${song.bars}小節（ビートハート${song.bars}回）／BPM ${song.bpm}${song.bpmEstimated ? '<span class="est">（仮）</span>' : ''}／${song.duration.toFixed(0)}秒<br>
    歌唱：${song.singers.map(shortName).join('・')}<br>
    セクション：${song.sections.map(s => `${s.fever ? '★' : ''}${esc(s.name)} ${s.bars}小節${s.estimated ? '<span class="est">（推定）</span>' : ''}`).join(' → ')}<br>
    <span class="muted">目標LOVE（仮）：${starsOf(song).map((v, i) => `☆${i + 1} ${fmt(v)}`).join('　')}</span>`;
}

/* ---------------- デッキ編成 ---------------- */
const rarityRank = r => { const i = LLLL.RARITY_ORDER.indexOf(r); return i < 0 ? 99 : i; };
let activeDeckId = null;
const deckProfilesKey = term => 'hs4_decks_' + term;
const activeDeckKey = term => 'hs4_active_deck_' + term;
const newDeckId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const MEMBER_GRID_LAYOUT = {
  T3: [
    ['セラス', '桂城泉'],
    ['百生吟子', '徒町小鈴', '安養寺姫芽'],
    ['日野下花帆', '村野さやか', '大沢瑠璃乃'],
  ],
  T2: [
    ['百生吟子', '徒町小鈴', '安養寺姫芽'],
    ['日野下花帆', '村野さやか', '大沢瑠璃乃'],
    ['乙宗梢', '夕霧綴理', '藤島慈'],
  ],
  T1: [
    ['日野下花帆', '村野さやか', '大沢瑠璃乃'],
    ['乙宗梢', '夕霧綴理', '藤島慈'],
  ],
};
function deckProfiles(term) {
  let profiles = JSON.parse(localStorage.getItem(deckProfilesKey(term)) || 'null');
  if (!Array.isArray(profiles) || !profiles.length) {
    const legacy = JSON.parse(localStorage.getItem('hs4_deck_' + term) || 'null');
    profiles = [{ id: newDeckId(), name: '編成 1', deck: legacy?.members ? legacy : autoDeck(term) }];
    localStorage.setItem(deckProfilesKey(term), JSON.stringify(profiles));
  }
  return profiles;
}
function loadDeck(term) {
  const profiles = deckProfiles(term);
  const savedId = localStorage.getItem(activeDeckKey(term));
  const profile = profiles.find(p => p.id === savedId) || profiles[0];
  activeDeckId = profile.id;
  localStorage.setItem(activeDeckKey(term), activeDeckId);
  $('deckNameInput').value = profile.name;
  return profile.deck;
}
function saveDeck() {
  if (!song) return;
  const profiles = deckProfiles(song.term);
  let profile = profiles.find(p => p.id === activeDeckId);
  if (!profile) {
    profile = profiles[0];
    activeDeckId = profile.id;
    localStorage.setItem(activeDeckKey(song.term), activeDeckId);
  }
  profile.deck = deck;
  localStorage.setItem(deckProfilesKey(song.term), JSON.stringify(profiles));
}
function emptyDeck(term) {
  const rule = LLLL.DECK_RULE[term];
  return { members: Object.fromEntries(LLLL.TERM_MEMBERS[term].map(m => [m, Array(rule.perMember).fill(null)])), free: Array(rule.free).fill(null), ace: null };
}
// LRは自分の枠に加え、どのメンバーのサイド枠にも入れられる
// 例外: 大賀美沙知は102・103期、「スクールアイドルクラブ102期生」は102〜104期のメンバーのサイド枠に入れられる
const sideTerms = d => d.members.length === 1 && d.members[0] === '大賀美沙知' ? ['102期生', '103期生']
  : /スクールアイドルクラブ102期生/.test(d.name) ? ['102期生', '103期生', '104期生'] : [];
const sideExtraOk = (d, member) => sideTerms(d).some(t => LLLL.UNITS[t].includes(member));
const slotOk = (d, member, idx = 0) => {
  if (d.token) return false;
  if (!member) return true;
  if (idx > 0 && sideExtraOk(d, member)) return true;
  return !d.special && (d.members[0] === member || (idx > 0 && d.rarity === 'LR'));
};
const cardScore = d => (d.skill.unparsed.length + d.traitUnparsed.length) * 10 + rarityRank(d.rarity) - d.srcId / 10000;
function autoDeck(term) {
  const deck = emptyDeck(term), used = new Set();
  // DR・LR は癖が強く簡易オートでは手札に詰まりやすいため、おすすめ編成では使わない
  const pool = CARD_LIST.filter(d => d.rarity !== 'DR' && d.rarity !== 'LR').sort((a, b) => cardScore(a) - cardScore(b));
  for (const m of LLLL.TERM_MEMBERS[term]) {
    const ids = deck.members[m];
    for (let i = 0; i < ids.length; i++) { const d = pool.find(x => !used.has(x.id) && slotOk(x, m)); if (d) { ids[i] = d.id; used.add(d.id); } }
  }
  for (let i = 0; i < deck.free.length; i++) { const d = pool.find(x => !used.has(x.id) && !LLLL.TERM_MEMBERS[term].includes(x.members[0]) && slotOk(x)); if (d) { deck.free[i] = d.id; used.add(d.id); } }
  const center = song && deck.members[song.center]?.[0];
  deck.ace = center || Object.values(deck.members).flat().find(Boolean) || null;
  return deck;
}
let deck = song ? loadDeck(song.term) : null;

function setDeckOptionsOpen(open) {
  $('deckOptions').hidden = !open;
  $('deckNameInput').setAttribute('aria-expanded', String(open));
  $('btnDeckOptions').setAttribute('aria-expanded', String(open));
}
function selectDeckProfile(id) {
  if (!song || !id) return;
  saveDeck();
  const profile = deckProfiles(song.term).find(p => p.id === id);
  if (!profile) return;
  activeDeckId = profile.id;
  localStorage.setItem(activeDeckKey(song.term), activeDeckId);
  deck = profile.deck;
  $('deckNameInput').value = profile.name;
  setDeckOptionsOpen(false);
  renderDeck();
  $('btnDeckOptions').focus();
}
function renderDeck() {
  const box = $('members'); box.innerHTML = '';
  if (!song) return;
  const profiles = deckProfiles(song.term);
  const options = $('deckOptions'); options.innerHTML = '';
  for (const profile of profiles) {
    const option = document.createElement('button');
    option.type = 'button'; option.className = 'deckOption'; option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', String(profile.id === activeDeckId));
    option.textContent = profile.name;
    option.onclick = () => selectDeckProfile(profile.id);
    options.appendChild(option);
  }
  $('btnDeleteDeck').disabled = profiles.length <= 1;
  $('btnRenameDeck').disabled = !$('deckNameInput').value.trim();
  let emptySide = 0, filled = 0;
  const renderMember = (m, ids, rowIndex, columnIndex) => {
    const row = document.createElement('div'); row.className = 'mrow rpMem';
    row.style.setProperty('--mc', m ? MEMBER_COLOR[m] || '#888' : '#9a92a8');
    row.style.gridRow = rowIndex;
    row.style.gridColumn = columnIndex;
    row.innerHTML = `<div class="mname nm">${m ? esc(shortName(m)) : 'フリー枠'}${m === song.center ? '<small>センター</small>' : ''}${m && song.singers.includes(m) ? '<small>歌唱</small>' : ''}</div>`;
    const slots = document.createElement('div'); slots.className = 'slots cards';
    ids.forEach((id, i) => {
      if (CARD_DB[id]) filled++; else if (m) emptySide++;
      const label = m ? (i === 0 ? 'MAIN' : 'SIDE') : 'FREE';
      const d = CARD_DB[id];
      const el = document.createElement('div');
      el.className = `rpCard deckCard${d ? '' : ' empty'}${deck.ace === id && d ? ' ace' : ''}`;
      el.setAttribute('role', 'button'); el.tabIndex = 0;
      el.setAttribute('aria-label', `${m || 'フリー枠'}／${label}${d ? `：${d.name} AP${d.cost}` : '：空き'}`);
      el.title = d ? `${d.name}（AP${d.cost}）` : `${label}：空き`;
      el.innerHTML = `${d ? `${img(d.image)}<span class="cost">AP${d.cost}</span>${deck.ace === id ? '<span class="deckAce">★</span>' : ''}` : ''}<span class="lb">${label}</span>`;
      el.onclick = () => openPicker(m, i);
      el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(m, i); } };
      slots.appendChild(el);
    });
    row.appendChild(slots); box.appendChild(row);
  };
  (MEMBER_GRID_LAYOUT[song.term] || MEMBER_GRID_LAYOUT.T1).forEach((members, rowIndex) => {
    members.forEach((member, columnIndex) => {
      if (deck.members[member]) renderMember(member, deck.members[member], rowIndex + 1, columnIndex + 1);
    });
  });
  if (deck.free.length && song.term === 'T3') renderMember(null, deck.free, 1, 3);
  const all = [...Object.values(deck.members).flat(), ...deck.free];
  const aceOk = deck.ace && all.includes(deck.ace);
  $('deckInfo').innerHTML = `${filled}枚　空き${emptySide}（AP回復速度 ${Math.max(5, 100 - emptySide * 10)}%）　エース：${aceOk ? esc(CARD_DB[deck.ace].name) : '<span class="warn">未設定</span>'}`;
  $('btnStart').disabled = filled === 0 || !aceOk;
}
function storeDeckAsNew() {
  if (!song) return;
  saveDeck();
  const profiles = deckProfiles(song.term);
  const currentProfile = profiles.find(p => p.id === activeDeckId);
  let defaultIndex = profiles.length + 1;
  while (profiles.some(p => p.name === `編成 ${defaultIndex}`)) defaultIndex++;
  const enteredName = $('deckNameInput').value.trim();
  const name = !enteredName || enteredName === currentProfile?.name ? `編成 ${defaultIndex}` : enteredName;
  const profile = { id: newDeckId(), name, deck: JSON.parse(JSON.stringify(deck)) };
  profiles.push(profile);
  localStorage.setItem(deckProfilesKey(song.term), JSON.stringify(profiles));
  activeDeckId = profile.id;
  localStorage.setItem(activeDeckKey(song.term), activeDeckId);
  $('deckNameInput').value = profile.name;
  deck = profile.deck;
  renderDeck();
}
function renameDeckProfile() {
  if (!song) return;
  const input = $('deckNameInput');
  const name = input.value.trim();
  if (!name) return;
  const profiles = deckProfiles(song.term);
  const profile = profiles.find(p => p.id === activeDeckId);
  if (!profile) return;
  profile.name = name;
  profile.deck = deck;
  localStorage.setItem(deckProfilesKey(song.term), JSON.stringify(profiles));
  input.value = profile.name;
  renderDeck();
}
function deleteDeckProfile() {
  if (!song) return;
  const profiles = deckProfiles(song.term);
  if (profiles.length <= 1 || !confirm('選択中の編成を削除しますか？')) return;
  const remaining = profiles.filter(p => p.id !== activeDeckId);
  localStorage.setItem(deckProfilesKey(song.term), JSON.stringify(remaining));
  activeDeckId = remaining[0].id;
  localStorage.setItem(activeDeckKey(song.term), activeDeckId);
  deck = remaining[0].deck;
  $('deckNameInput').value = remaining[0].name;
  renderDeck();
}
const UNPARSED_OF = { skill: d => d.skill.unparsed.length > 0, sa: d => !!d.sa?.unparsed?.length, trait: d => d.traitUnparsed.length > 0 };
const UNPARSED_JP = { skill: 'スキル', sa: 'SP', trait: '特性' };
const unparsedParts = d => Object.keys(UNPARSED_OF).filter(k => UNPARSED_OF[k](d));
const hasEst = d => !!(d.skill.est || d.sa?.est);
const pickOpt = JSON.parse(localStorage.getItem('hs4_pickopt') || '{}');
// 旧形式（noWarn: true/false）からの移行
if (typeof pickOpt.noWarn !== 'object') pickOpt.noWarn = { skill: !!pickOpt.noWarn, sa: !!pickOpt.noWarn, trait: !!pickOpt.noWarn };
function openPicker(member, idx) {
  const arr = member ? deck.members[member] : deck.free;
  const cur = arr[idx];
  let focus = cur;
  const used = new Set([...Object.values(deck.members).flat(), ...deck.free]);
  const cands = CARD_LIST.filter(d => slotOk(d, member, idx) && (!used.has(d.id) || d.id === cur))
    .sort((a, b) => rarityRank(a.rarity) - rarityRank(b.rarity) || b.srcId - a.srcId);
  const box = $('pickerBox');
  box.innerHTML = `<div class="pickHead"><b>${member ? esc(member) + '／' + (idx === 0 ? 'メイン' : 'サイド') : 'フリー枠'}</b>
    <input type="search" id="pickFilter" placeholder="カード名・効果で絞り込み">
    <span title="自動解釈できない効果を含むカードを隠す">未対応(<span class="warn">⚠</span>)を除く：${Object.keys(UNPARSED_OF).map(k => `<label><input type="checkbox" id="pickNoWarn_${k}"${pickOpt.noWarn[k] ? ' checked' : ''}>${UNPARSED_JP[k]}</label>`).join(' ')}</span>
    <label title="数値が書かれておらず推定値で動くカードを隠す"><input type="checkbox" id="pickNoEst"${pickOpt.noEst ? ' checked' : ''}>推定値(<span class="est">≈</span>)を除く</label>
    <span style="flex:1"></span>
    ${cur ? `<button id="pickAce">${deck.ace === cur ? '★ エース解除' : '★ エースにする'}</button><button id="pickRemove">外す</button>` : ''}
    <button id="pickClose">閉じる</button></div>
    <div class="pickBody"><div class="pickGrid" id="pickList"></div><div class="pickDetail" id="pickDetail"></div></div>`;
  const close = () => { $('picker').classList.remove('show'); saveDeck(); renderDeck(); };
  $('pickClose').onclick = close;
  if (cur) {
    $('pickAce').onclick = () => { deck.ace = deck.ace === cur ? null : cur; close(); };
    $('pickRemove').onclick = () => { arr[idx] = null; if (deck.ace === cur) deck.ace = null; close(); };
  }
  const choose = id => { const prev = arr[idx]; arr[idx] = id; if (!deck.ace || deck.ace === prev) deck.ace = id; close(); };
  const renderDetail = () => {
    const d = CARD_DB[focus], pd = $('pickDetail');
    if (!d) { pd.innerHTML = '<div class="muted">カードをクリックすると詳細を表示します</div>'; return; }
    pd.innerHTML = `<div class="pdTop">${img(d.image)}<div><b>[${d.rarity}] ${esc(d.name)}</b> ${cardMarks(d)}<br>${esc(d.members.map(shortName).join('＆'))}<br>
      <span class="${MOOD_CLS[d.mood]}">${MOOD_JP[d.mood]}</span>／${STYLE_JP[d.style]}／メンタル${d.mental}<br>
      ${d.id === cur ? '<button disabled>選択中</button>' : '<button class="primary" id="pickChoose">このカードにする</button>'}</div></div>${cardDetail(d)}`;
    if (d.id !== cur) $('pickChoose').onclick = () => choose(d.id);
  };
  const render = () => {
    const q = $('pickFilter').value.trim();
    // 編成中のカードはフィルターに関わらず表示する
    const list = cands.filter(d => d.id === cur || ((!q || (d.name + d.skill.text + (d.sa?.text || '') + d.traitText + d.members.join('')).includes(q))
      && !unparsedParts(d).some(k => pickOpt.noWarn[k]) && !(pickOpt.noEst && hasEst(d))));
    const pl = $('pickList'); pl.innerHTML = '';
    for (const d of list) {
      const el = document.createElement('div'); el.className = 'pg' + (d.id === cur ? ' cur' : '') + (d.id === focus ? ' sel' : '');
      const parts = unparsedParts(d);
      el.title = `[${d.rarity}] ${d.name}（${d.members.map(shortName).join('＆')}）${parts.length ? '\n未対応あり：' + parts.map(k => UNPARSED_JP[k]).join('・') : ''}`;
      el.innerHTML = `${img(d.image)}<span class="rar">${d.rarity}</span><span class="mk">${parts.length ? `<span class="warn">⚠${parts.map(k => UNPARSED_JP[k][0]).join('')}</span>` : ''}${hasEst(d) ? '<span class="est">≈</span>' : ''}</span><div class="cap">${d.id === cur ? '✔ ' : ''}${esc(d.name)}</div>`;
      el.onclick = () => { focus = d.id; pl.querySelectorAll('.pg.sel').forEach(x => x.classList.remove('sel')); el.classList.add('sel'); renderDetail(); };
      pl.appendChild(el);
    }
    if (!list.length) pl.innerHTML = '<div class="muted">該当するカードがありません</div>';
  };
  const saveOpt = () => {
    for (const k of Object.keys(UNPARSED_OF)) pickOpt.noWarn[k] = $('pickNoWarn_' + k).checked;
    pickOpt.noEst = $('pickNoEst').checked; localStorage.setItem('hs4_pickopt', JSON.stringify(pickOpt)); render();
  };
  $('pickFilter').oninput = render;
  for (const k of Object.keys(UNPARSED_OF)) $('pickNoWarn_' + k).onchange = saveOpt;
  $('pickNoEst').onchange = saveOpt;
  render(); renderDetail();
  $('picker').classList.add('show');
  $('pickList').querySelector('.pg.cur')?.scrollIntoView({ block: 'center' });
}
$('picker').onclick = e => { if (e.target.id === 'picker') { $('picker').classList.remove('show'); renderDeck(); } };
$('btnDefault').onclick = () => {
  if (!confirm('おすすめ編成に変更しますか？現在の編成内容は上書きされます。')) return;
  deck = autoDeck(song.term); saveDeck(); renderDeck();
};
$('btnClear').onclick = () => {
  if (!confirm('現在の編成カードをすべて外しますか？')) return;
  deck = emptyDeck(song.term); saveDeck(); renderDeck();
};
$('btnDeckOptions').onclick = () => setDeckOptionsOpen($('deckOptions').hidden);
$('deckOptions').onkeydown = e => {
  if (e.key === 'Escape') { setDeckOptionsOpen(false); $('btnDeckOptions').focus(); }
};
document.addEventListener('click', e => {
  if (!e.target.closest('.deckCombo')) setDeckOptionsOpen(false);
});
$('btnSaveDeck').onclick = storeDeckAsNew;
$('btnRenameDeck').onclick = renameDeckProfile;
$('deckNameInput').oninput = () => {
  setDeckOptionsOpen(false);
  $('btnRenameDeck').disabled = !$('deckNameInput').value.trim();
};
$('deckNameInput').onkeydown = e => {
  if (e.key === 'Enter') { e.preventDefault(); renameDeckProfile(); }
  if (e.key === 'ArrowDown') { e.preventDefault(); setDeckOptionsOpen(true); $('deckOptions').querySelector('[aria-selected="true"]')?.focus(); }
  if (e.key === 'Escape') setDeckOptionsOpen(false);
};
$('btnDeleteDeck').onclick = deleteDeckProfile;
$('btnStart').onclick = startLive;

function renderReport() {
  const r = BUILT.report; if (!r) return;
  $('parseReport').innerHTML = `カード自動解釈：${r.cards}枚中 スキル${r.skillOk}／SA${r.saOk}／特性${r.traitOk}枚が全文解釈、すべて解釈 ${r.allOk}枚。推定値を含む ${r.est}枚。生成カード ${r.tokens}種。`;
}
function renderAll() { renderSongSelect(); renderSongInfo(); renderDeck(); renderReport(); }

/* ---------------- ライブ ---------------- */
const HEART_DISPLAY_LIMIT = 30, SKILL_HEART_SPAWN_COUNT = 10;
let g = null, paused = false, selCard = -1, lastTs = 0, popups = [], heartBirths = new WeakMap(), heartPositions = new WeakMap(), visibleHearts = [], heartFades = [], heartSpawns = [], heartBursts = [], flash = 0, handSig = '';
let prevAuto = { c: false, s: false, w: false, ...JSON.parse(localStorage.getItem('hs4_auto') || '{}') };
let waiting = false, waitAfterUse = false, lastPlayable = new Set(), rpEvents = [];
let bornCards = new Set();
const handElements = new Map();
let drag = null;
let rafId = 0, cdTimer = 0;
function stopLiveLoop() {
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  if (cdTimer) { clearTimeout(cdTimer); cdTimer = 0; }
}
function deckEntries() {
  const entries = [];
  let emptySide = 0;
  for (const [m, ids] of Object.entries(deck.members)) ids.forEach((id, i) => { if (CARD_DB[id]) entries.push({ id, role: i === 0 ? 'main' : 'side' }); else emptySide++; });
  deck.free.forEach(id => { if (CARD_DB[id]) entries.push({ id, role: 'free' }); });
  return { term: song.term, entries, emptySide, ace: deck.ace };
}
function startLive() {
  stopLiveLoop();
  saveDeck();
  g = new Live({ song, deck: deckEntries(), cardDb: CARD_DB });
  heartBirths = new WeakMap(); heartPositions = new WeakMap(); visibleHearts = []; heartFades = []; heartSpawns = []; heartBursts = [];
  g.autoCollect = prevAuto.c; g.autoSkill = prevAuto.s; g.autoWait = prevAuto.w;
  rpEvents = [];
  paused = true; selCard = -1; popups = []; flash = 0; handSig = ''; waiting = false; waitAfterUse = false; lastPlayable = new Set(); drag = null; bornCards.clear();
  handElements.clear(); $('hand').replaceChildren();
  $('pauseMenu').classList.remove('show'); $('pileView').classList.remove('show'); $('imitZone').innerHTML = '';
  $('usingCard').classList.remove('show'); $('usingCard').replaceChildren();
  $('waitBand').classList.remove('show'); $('log').textContent = '';
  renderExButtons();
  syncToggles(); show('liveScreen'); drawStage(0); drawAnalyzerTo(av); renderHand(true); drainEvents(); updateHud();
  // カウントダウン 3→2→1→START
  const cdEl = $('countdown'); cdEl.style.display = 'flex';
  const steps = ['3', '2', '1', 'START'];
  let si = 0;
  const tick = () => {
    cdTimer = 0;
    if (si < steps.length) {
      const isStart = steps[si] === 'START';
      cdEl.innerHTML = `<span class="${isStart ? 'start' : 'num'}">${steps[si]}</span>`;
      si++;
      cdTimer = setTimeout(tick, isStart ? 600 : 700);
    } else {
      cdEl.style.display = 'none'; cdEl.innerHTML = '';
      paused = false;
      lastTs = performance.now(); rafId = requestAnimationFrame(loop);
    }
  };
  tick();
}
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  for (const target of ['stage', 'analyzer', 'hand']) displaySizes.delete($(target));
}
function syncToggles() {
  prevAuto = { c: g.autoCollect, s: g.autoSkill, w: g.autoWait };
  localStorage.setItem('hs4_auto', JSON.stringify(prevAuto));
  $('btnAutoCollect').classList.toggle('on', g.autoCollect);
  $('btnAutoSkill').classList.toggle('on', g.autoSkill);
  $('btnAutoWait').classList.toggle('on', g.autoWait);
  $('btnAutoCollect').title = `ハートが${CONFIG.autoCollectHearts}個たまると自動で回収（${g.autoCollect ? 'ON' : 'OFF'}）`;
  $('btnAutoSkill').title = `スキルを自動で使用（${g.autoSkill ? 'ON' : 'OFF'}）`;
  $('btnAutoWait').title = g.autoSkill ? 'SKILLオート中は動作しません' : `カードが使えるようになると自動で止まります。タップで再開（${g.autoWait ? 'ON' : 'OFF'}）`;
}
$('btnAutoCollect').onclick = () => { g.autoCollect = !g.autoCollect; syncToggles(); };
$('btnAutoSkill').onclick = () => { g.autoSkill = !g.autoSkill; selCard = -1; if (g.autoSkill) waiting = false; syncToggles(); };
$('btnAutoWait').onclick = () => { g.autoWait = !g.autoWait; if (!g.autoWait) waiting = false; syncToggles(); };
$('btnSkip').onclick = () => { if (paused) return; waiting = false; g.autoCollect = true; g.autoSkill = true; while (!g.finished) g.update(0.05); drainEvents(); };
$('stage').addEventListener('pointerdown', () => {
  if (paused || g.finished) return;
  if (waiting) { waiting = false; return; }
  g.collect('tap'); drainEvents();
});
$('btnSA').onclick = () => { if (!paused && g.useSA()) { onManualUse(); drainEvents(); renderHand(true); } };
function renderExButtons() {
  const z = $('exZone'); z.innerHTML = '';
  for (const c of g.exCards) {
    const b = document.createElement('button'); b.className = 'exBtn';
    b.title = `EXスペシャルアピール「${c.def.sa.name}」（AP${c.def.sa.cost}）\n${c.def.sa.text}`;
    b.innerHTML = `${img(c.def.image)}<span>EX ${c.def.sa.cost}</span>`;
    b.onclick = e => { e.stopPropagation(); if (!paused && g.useEx(c)) { onManualUse(); drainEvents(); renderHand(true); } };
    b._card = c; z.appendChild(b);
  }
}
window.addEventListener('resize', () => { if (g && $('liveScreen').classList.contains('active')) renderHand(true); });

/* 一時停止メニュー */
function openMenu() {
  if (!g || g.finished) return;
  paused = true; $('pauseMenu').classList.add('show'); renderMenu();
}
function renderMenu() {
  $('pmHearts').innerHTML = `<div><span class="h">♥</span> × ${fmt(g.heartCount)} <small>/ ${fmt(g.heartCap)}</small></div><div><span class="h">♡</span> × ${fmt(g.attractPct)} <small>%</small></div>`;
  hudDials($('pmVolt'), $('pmMental'), $('pmAp'));
  drawAnalyzerTo($('pmAnalyzer'));
  $('pmDetail').innerHTML = detailHtml();
}
function closeMenu() { $('pauseMenu').classList.remove('show'); $('pmDetail').classList.remove('show'); paused = false; lastTs = performance.now(); }
$('btnMenu').onclick = openMenu;
$('pmResume').onclick = closeMenu;
$('pmRetry').onclick = () => { closeMenu(); startLive(); };
$('pmRetire').onclick = () => { stopLiveLoop(); closeMenu(); g.finished = true; show('deckScreen'); renderDeck(); };
$('pmDetailBtn').onclick = () => $('pmDetail').classList.toggle('show');
$('pmCards').onclick = () => openPiles(true);
function detailHtml() {
  const cd = Math.max(0, g.cooldownUntil - g.time);
  const chips = [
    ...g.stageZone.map(s => `<span class="chip stage">STAGE ${esc(s.card.def.name)}：${CAT_JP[s.p.absorb]} ${Math.round(s.absorbed)}/${s.p.cond.amount ?? '-'}</span>`),
    ...g.boosts.map(b => `<span class="chip boost">${whoText(b.who)}${CAT_JP[b.target]}+${b.pct}% ${b.count === Infinity ? SCOPE_JP[b.scope?.startsWith('hand') ? 'hand' : b.scope] || '' : '残' + b.count}</span>`),
    ...g.amps.map(a => `<span class="chip amp">${whoText(a.who)}増幅+${a.pct}% ${a.count === Infinity ? SCOPE_JP[a.scope?.startsWith('hand') ? 'hand' : a.scope] || '' : '残' + a.count}</span>`),
  ].join('') || '<span class="muted">なし</span>';
  return `<b>${esc(song.name)}</b>　${esc(g.section.name)}${g.fever ? '（FEVER）' : ''}　ムード ${Math.round(g.mood)}<br>
    AP ${g.ap.toFixed(1)} / ${g.apMax}（+${g.apRegenPerSec().toFixed(2)}/秒）　メンタル ${Math.ceil(g.mental)} / ${g.mentalMax}${g.protect ? `　プロテクト${Math.ceil(g.protect)}` : ''}${g.guard ? `　ガード${Math.ceil(g.guard)}` : ''}<br>
    ボルテージLv.${g.voltLv}（上限${g.voltLvCap}）　ヒートアップ ${Math.round(Math.min(CONFIG.heatUpCap, g.modSum('heatUp')) * 100)}%　ビートハート ${g.beatHeartCount()}個/小節<br>
    手札 ${g.hand.length} / 上限${g.handLimit}　山札 ${g.drawPile.length}　捨札 ${g.discard.length}　除外 ${g.excluded.length}<br>
    1ハート ${fmt(g.perHeartLove(g.rank))}　LOVE上限 ${ENGINE.loveCapUnits(g.heartCount, g.attractPct, g.effVolt).toFixed(1)}×INT　${g.cooldown ? (cd > 0 ? `クールタイム ${cd.toFixed(2)}秒` : 'スキル使用可') : 'クールタイムなし'}<br>
    <div style="margin-top:4px">ステージ・ブースト・増幅：${chips}</div>`;
}

/* カード確認（手札・捨札・山札） */
let pileFromMenu = false, pileWasPaused = false;
function openPiles(fromMenu) {
  if (!g) return;
  pileFromMenu = fromMenu;
  if (!fromMenu) { pileWasPaused = paused; paused = true; }
  $('pauseMenu').classList.remove('show');
  // 山札は引く順番が分からないように並べ替える
  const sorted = list => [...list].sort((a, b) => g.costOf(a) - g.costOf(b) || String(a.def.id).localeCompare(String(b.def.id)));
  const groups = [['手札確認', g.hand], ['捨札確認', g.discard], ['山札確認', sorted(g.drawPile)], ['ステージ', g.stageZone.map(s => s.card)], ['除外', g.excluded]];
  const all = [];
  $('pileBody').innerHTML = groups.filter(([t, l], i) => i < 3 || l.length).map(([t, l]) =>
    `<h4>${t}（${l.length}枚）</h4><div class="pileGrid">${l.length ? l.map(c => { all.push(c); return `<div class="pcard" data-i="${all.length - 1}"><span class="cost">${g.costOf(c)}</span>${img(c.def.image)}<span class="nm">${esc(c.def.name)}</span></div>`; }).join('') : '<div class="empty">なし</div>'}</div>`).join('');
  $('pileBody').querySelectorAll('.pcard').forEach(el => { el.onclick = () => showPileCard(all[+el.dataset.i]); });
  $('pileCardInfo').style.display = 'none';
  $('pileView').classList.add('show');
}
function showPileCard(c) {
  const d = c.def, box = $('pileCardInfo');
  box.innerHTML = `<div class="pdTop">${img(d.image)}<div><b>${d.rarity ? `[${d.rarity}] ` : ''}${esc(d.name)}</b> ${cardMarks(d)}<br>${c.token ? '生成カード' : esc(c.members.map(shortName).join('＆'))}${c.role === 'side' ? '（サイド）' : c.role === 'free' ? '（フリー）' : ''}<br>
    <span class="${MOOD_CLS[d.mood]}">${MOOD_JP[d.mood]}</span>／消費AP ${g.costOf(c)}（基本${d.cost}）<br><button id="pileInfoClose">説明を閉じる</button></div></div>${cardDetail(d)}`;
  box.style.display = 'block';
  $('pileInfoClose').onclick = () => { box.style.display = 'none'; };
}
function closePiles() {
  $('pileView').classList.remove('show');
  if (pileFromMenu) { $('pauseMenu').classList.add('show'); renderMenu(); }
  else { paused = pileWasPaused; lastTs = performance.now(); }
}
$('pileClose').onclick = closePiles;
$('btnPiles').onclick = () => openPiles(false);
$('btnDeckAll').onclick = () => openPiles(false);

// AUTO WAIT：カードを使ったら再開し、クールタイム明けに使えるカードがあればまた止める
function onManualUse() { waiting = false; waitAfterUse = true; }
function checkWait() {
  const now = new Set(g.hand.filter(c => g.canPlay(c)).map(c => c.uid));
  if (g.autoWait && !g.autoSkill && !waiting && !g.finished && now.size) {
    if ((waitAfterUse && !g.coolingDown) || [...now].some(u => !lastPlayable.has(u))) waiting = true;
  }
  if (!g.coolingDown) waitAfterUse = false;
  lastPlayable = now;
}

/* 手札（扇形）。タップで選択→もう一度タップか上スワイプで使用 */
const MOOD_COLOR = { happy: '#ffd23f', mellow: '#4aa3ff', neutral: '#cccccc' };
const SWIPE_PX = 50;
const cardHeight = el => Math.round(parseFloat(el.style.getPropertyValue('--w')) * 1.4) || 120;
const heldTransform = (el, dy = 0) => `translateY(${dy - cardHeight(el) / 4}px) ${el.dataset.base || 'translateY(0)'}`;
function renderHand(force) {
  const sig = g.hand.map(c => c.uid + ':' + g.costOf(c)).join() + '|' + selCard + '|' + g.handLimit + '|' + g.hand.map(c => g.canPlay(c) ? 1 : 0).join('') + Math.round(g.mood / 10) + (bornCards.size ? '|' + [...bornCards].join() : '');
  if (drag || (!force && sig === handSig)) return; handSig = sig;
  const h = $('hand');
  const n = g.hand.length, W = displaySize(h).width || 360, pad = 14;
  const active = new Set(g.hand.map(c => c.uid));
  for (const el of [...h.children]) if (!active.has(el._uid)) {
    el.remove();
    if (g.excluded.some(c => c.uid === el._uid)) handElements.delete(el._uid);
  }
  // 常に「8枚時」のカード幅を基準にし、現在のサイズから約10%小さくした上で、手札全体を3%拡大する。
  const overlap = 0.3175;
  const referenceCardCount = 8;
  const cw = Math.min(100.116, (W - pad * 2) / (1 + (referenceCardCount - 1) * (1 - overlap)));
  const step = cw * (1 - overlap);
  const x0 = (W - (cw + step * (n - 1))) / 2;
  g.hand.forEach((c, i) => {
    const d = c.def;
    let entry = handElements.get(c.uid);
    if (!entry) {
      const el = document.createElement('div'); el.className = 'hcard'; el._uid = c.uid;
      el.innerHTML = `<div class="cost"></div>${img(d.image)}<span class="moodDot" style="background:${MOOD_COLOR[d.mood]}"></span><div class="nm">${esc(d.name)}</div>`;
      el.addEventListener('animationend', event => {
        if (event.target === el && event.animationName === 'hcardEnter') el.classList.remove('enter');
      });
      bindCardGesture(el, c.uid);
      entry = { el, cost: el.querySelector('.cost') }; handElements.set(c.uid, entry);
    }
    const { el } = entry;
    const off = i - (n - 1) / 2, rot = off * Math.min(4, 18 / Math.max(n, 1)), lift = off * off * 2;
    const cost = g.costOf(c), costCls = cost < d.cost ? ' down' : cost > d.cost ? ' up' : '';
    const isBorn = bornCards.has(c.uid);
    toggleClass(el, 'sel', i === selCard); toggleClass(el, 'drag', false);
    toggleClass(el, 'cant', !g.canPlay(c)); toggleClass(el, 'glow', g.moodMult(d.mood) > 1.1);
    toggleClass(el, 'over', i >= g.handLimit); toggleClass(el, 'token', !!c.token);
    if (isBorn) {
      if (el.classList.contains('enter')) { el.classList.remove('enter'); void el.offsetWidth; }
      el.classList.add('enter'); bornCards.delete(c.uid);
    }
    setDomValue(el.dataset, 'base', `translateY(${lift}px) rotate(${rot}deg)`);
    setStyle(el, '--w', `${cw}px`); setStyle(el, 'left', `${x0 + step * i}px`);
    setStyle(el, 'z-index', String(i === selCard ? 50 : i + 1));
    setStyle(el, 'transform', i === selCard ? heldTransform(el) : el.dataset.base);
    if (isBorn || el.classList.contains('enter')) setStyle(el, '--enter-transform', el.dataset.base);
    setDomValue(el, 'title', `${d.name}（消費AP ${cost}）\n${d.skill.text}`);
    setDomValue(entry.cost, 'className', 'cost' + costCls); setDomValue(entry.cost, 'textContent', String(cost));
    if (h.children[i] !== el) h.insertBefore(el, h.children[i] || null);
  });
  const sc = g.hand[selCard];
  setHtml($('selInfo'), sc ? `<b>${esc(sc.def.name)}</b>［AP${g.costOf(sc)}］ ${effsText(sc.def.skill.effects)}` : '<span class="muted">タップで選択・もう一度タップか上にスワイプで使用</span>');
}
function useCard(uid) {
  const i = g.hand.findIndex(c => c.uid === uid);
  if (i < 0) return;
  if (g.playCard(i)) { selCard = -1; onManualUse(); }
  else $('log').textContent = '使用できません（AP不足・クールタイム中など）';
  drainEvents();
}
function bindCardGesture(el, uid) {
  el.onpointerdown = e => {
    if (paused || g.finished) return;
    const i = g.hand.findIndex(c => c.uid === uid);
    if (i < 0) return;
    drag = { uid, el, x: e.clientX, y: e.clientY, dy: 0, moved: false, pointerId: e.pointerId, selBeforeUid: g.hand[selCard]?.uid ?? null };
    selCard = i;
    try { el.setPointerCapture(e.pointerId); } catch { /* 合成イベントなど */ }
    el.classList.add('drag');
    updateHeldCard(i);
  };
  el.onpointermove = e => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) drag.moved = true;

    const hand = $('hand');
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.hcard');
    if (target?.parentElement === hand) {
      const i = g.hand.findIndex(c => c.uid === target._uid);
      if (i >= 0 && g.hand[i].uid !== drag.uid) updateHeldCard(i);
    }

    const cardH = cardHeight(drag.el);
    const maxLift = -(cardH * 0.3);
    drag.dy = dy;
    const liftDy = Math.max(maxLift, Math.min(0, dy));
    if (selCard >= 0) {
      const held = [...hand.children].find(card => card._uid === drag.uid);
      if (held) held.style.transform = heldTransform(held, liftDy);
    }
  };
  el.onpointerup = e => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    const { uid: heldUid, moved, dy, selBeforeUid } = drag;
    drag = null;
    if (!paused && !g.finished) {
      const i = g.hand.findIndex(c => c.uid === heldUid);
      if (i < 0) selCard = -1;
      else if (dy < -SWIPE_PX) useCard(heldUid);
      else if (!moved) {
        if (selBeforeUid === heldUid) useCard(heldUid);
        else selCard = i;
      } else selCard = i;
    }
    renderHand(true);
  };
  el.onpointercancel = () => { if (drag) { drag = null; selCard = -1; renderHand(true); } };
}

function updateHeldCard(i) {
  const c = g.hand[i]; if (!c) return;
  selCard = i;
  if (drag) drag.uid = c.uid;
  const cards = $('hand').children;
  for (let j = 0; j < cards.length; j++) {
    const el = cards[j], base = el.dataset.base || 'translateY(0)';
    const selected = el._uid === c.uid;
    el.classList.toggle('sel', selected);
    el.classList.toggle('drag', selected && !!drag);
    el.style.zIndex = selected ? 50 : String(j + 1);
    el.style.transform = selected ? heldTransform(el) : base;
  }
  setHtml($('selInfo'), `<b>${esc(c.def.name)}</b>［AP${g.costOf(c)}］ ${effsText(c.def.skill.effects)}`);
}
function renderImitations() {
  const html = g.stageZone.map(s => `<div class="imit" title="${esc(s.card.def.name)}">${img(s.card.def.image)}${CAT_JP[s.p.absorb]}<br>${fmt(s.absorbed)}/${s.p.cond.amount ?? '-'}</div>`).join('');
  if ($('imitZone').innerHTML !== html) $('imitZone').innerHTML = html;
}
function showUsing(c) {
  if (!c) return;
  const u = $('usingCard');
  u.innerHTML = `${img(c.def.image)}<div>${esc(c.def.name)}</div>`;
  u.classList.remove('show'); void u.offsetWidth; u.classList.add('show');
}
function createVisualHeart(born, sizeScale, index, count) {
  const x = 0.1 + (index + 0.5) / count * 0.8 + (Math.random() - 0.5) * 0.09;
  const y = 0.69 + (Math.random() - 0.5) * 0.12;
  return { born, sizeScale, x, y, ph: Math.random() * 6.28 };
}
function heartCountSizeScale(count) { return 1 + 2 * count / (count + 100); }
function drainEvents() {
  for (const e of g.uiEvents) {
    if (e.type === 'heartsAdded') {
      const count = e.source === 'skill' ? SKILL_HEART_SPAWN_COUNT : Math.min(e.n, HEART_DISPLAY_LIMIT);
      const sizeScale = 0.85 * heartCountSizeScale(e.n);
      const incoming = Array.from({ length: count }, (_, i) => createVisualHeart(g.time, sizeScale, i, count));
      for (const heart of incoming) heartBirths.set(heart, { t: 0 });
      const overflow = Math.max(0, visibleHearts.length + incoming.length - HEART_DISPLAY_LIMIT);
      for (const heart of visibleHearts.splice(0, overflow)) heartFades.push({ heart, t: 0 });
      visibleHearts.push(...incoming);
      heartFades = heartFades.slice(-HEART_DISPLAY_LIMIT);
      heartSpawns.push({ t: 0, n: e.n, color: g.rank.color });
      heartSpawns = heartSpawns.slice(-4);
    }
    if (e.type === 'collect') {
      if (e.reason !== 'end') {
        popups.push({ text: `${e.rank.name}  +${fmt(e.gain)}`, color: e.rank.color, t: 0 });
        if (visibleHearts.length) {
          const hearts = visibleHearts.map(heart => heartPositions.get(heart) || heart);
          heartBursts.push({ hearts, color: e.rank.color, rank: e.rank, t: 0 });
        }
        visibleHearts = [];
        heartFades = [];
        heartBursts = heartBursts.slice(-3);
      }
      flash = 0.25;
    }
    if (e.type === 'overflow') popups.push({ text: `OVERFLOW ${e.n}`, color: '#aaa', t: 0 });
    if (e.type === 'sa') { popups.push({ text: `★ ${e.name} ★`, color: '#ffd23f', t: 0 }); showUsing(e.card || g.centerCard); rpEvents.push({ type: 'sa', time: e.time }); }
    if (e.type === 'play') { showUsing(e.card); rpEvents.push({ type: 'play', time: e.time }); }
    if (e.type === 'imitation') popups.push({ text: `IMITATION! ${e.name}`, color: '#5ee6ff', t: 0 });
    if (e.type === 'trait') popups.push({ text: `${e.why}：${e.name}`, color: '#5ee6ff', t: 0 });
    if (e.type === 'mentalDown') popups.push({ text: 'MENTAL DOWN', color: '#999', t: 0 });
    if (e.type === 'section') popups.push({ text: e.fever ? `FEVER! ${e.name}` : e.name, color: e.fever ? '#ff5fc8' : '#fff', t: 0 });
    if (e.type === 'log') $('log').textContent = e.msg;
    if (e.type === 'finish') {
      const finishedLive = g;
      setTimeout(() => { if (g === finishedLive && $('liveScreen').classList.contains('active')) showResult(); }, 500);
    }
    if (e.type === 'draw') bornCards.add(e.card.uid);
  }
  g.uiEvents = [];
}
function loop(ts) {
  rafId = 0;
  if (!g || !$('liveScreen').classList.contains('active')) { stopLiveLoop(); return; }
  const dt = Math.min(0.1, (ts - lastTs) / 1000); lastTs = ts;
  if (!paused && !waiting && !g.finished) {
    const before = g.hand.map(c => c.uid).join();
    g.update(dt);
    if (before !== g.hand.map(c => c.uid).join()) {
      if (drag) {
        selCard = g.hand.findIndex(c => c.uid === drag.uid);
        if (selCard < 0) drag = null;
      } else selCard = -1;
    }
    drainEvents();
  }
  if (!paused && !g.finished) checkWait();
  drawStage(dt); drawAnalyzerTo(av);
  if ($('waitBand').classList.contains('show') !== (waiting && !paused)) $('waitBand').classList.toggle('show', waiting && !paused);
  renderHand(); renderImitations(); updateHud();
  if (!g.finished) rafId = requestAnimationFrame(loop);
  else stopLiveLoop();
}
function updateHud() {
  setDomValue($('sectionName'), 'textContent', g.section.name + (g.fever ? '（FEVER）' : ''));
  const m = g.mood; setDomValue($('moodVal'), 'textContent', (m >= 0 ? 'ハッピー ' : 'メロウ ') + Math.round(Math.abs(m)) + (g.modSum('mood') ? '（補正あり）' : ''));
  setDomValue($('moodVal'), 'className', m >= 0 ? 'mood-h' : 'mood-m');
  setHtml($('love'), loveHtml(g.love));
  const s = starsOf(song);
  setStyle($('starFill'), 'width', (starProgress(g.love, s) * 100).toFixed(1) + '%');
  starIcons.forEach((el, i) => toggleClass(el, 'got', g.love >= s[i]));
  setDomValue($('heartNum'), 'textContent', fmt(g.heartCount)); setDomValue($('heartCapTxt'), 'textContent', fmt(g.heartCap));
  setDomValue($('attractTxt'), 'textContent', fmt(g.attractPct));
  hudDials($('voltDial'), $('mentalDial'), $('apDial'));
  const c = g.centerCard, sa = c?.def.sa;
  const saHtml = sa ? `${img(c.def.image)}<span>SA AP${sa.cost}${g.saUsed ? ' 使用済' : ''}</span>` : '<span>SAなし</span>';
  if ($('btnSA').dataset.sig !== saHtml) { $('btnSA').innerHTML = saHtml; $('btnSA').dataset.sig = saHtml; $('btnSA').title = sa ? `${sa.name}：${sa.text}` : 'センターのメインカード未編成'; }
  setDomValue($('btnSA'), 'disabled', !g.canSA());
  for (const b of $('exZone').children) { setDomValue(b, 'disabled', !g.canEx(b._card)); toggleClass(b, 'used', !!b._card.exUsed); }
  setDomValue($('deckCount'), 'textContent', String(g.deckCards().length));
  setDomValue($('discardCount'), 'textContent', String(g.discard.length).padStart(2, '0'));
  setDomValue($('drawCount'), 'textContent', String(g.drawPile.length).padStart(2, '0'));
}
const starIcons = [...$('starBar').querySelectorAll('i')];
const htmlValues = new WeakMap(), dialContents = new WeakMap();
function setDomValue(target, key, value) { if (target[key] !== value) target[key] = value; }
function toggleClass(el, name, value) { if (el.classList.contains(name) !== value) el.classList.toggle(name, value); }
function setStyle(el, name, value) { if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value); }
function setHtml(el, html) {
  if (htmlValues.get(el) !== html) { el.innerHTML = html; htmlValues.set(el, html); }
}
// 先頭の0を薄く表示する（本家のLOVEカウンタ風）
function loveHtml(v) {
  if (v >= 1e15) return `${v.toExponential(3)}<small>LOVE</small>`;
  const s = Math.floor(v).toString().padStart(12, '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const k = s.search(/[1-9]/);
  return (k < 0 ? `<span class="z">${s}</span>` : `<span class="z">${s.slice(0, k)}</span>${s.slice(k)}`) + '<small>LOVE</small>';
}
// ★ゲージ：0→★1→★2→★3 を3等分して進める
function starProgress(v, s) {
  let lo = 0;
  for (let i = 0; i < 3; i++) {
    if (v < s[i]) return (i + Math.max(0, (v - lo) / (s[i] - lo))) / 3;
    lo = s[i];
  }
  return 1;
}
function setDial(el, pct, html, down) {
  setStyle(el, '--p', Math.max(0, Math.min(100, pct)).toFixed(1));
  let content = dialContents.get(el);
  if (!content) { content = el.querySelector('div'); dialContents.set(el, content); }
  setHtml(content, html);
  toggleClass(el, 'down', !!down);
}
function hudDials(v, m, a) {
  setDial(v, g.voltProgress() * 100, g.modSum('inf_volt') ? '∞' : `${g.effVolt}${g.fever ? '<small>FEVER×2</small>' : ''}`);
  const pct = g.mental / g.mentalMax * 100;
  setDial(m, g.mentalInf ? 100 : g.mental / g.mentalCap * 100, g.mentalInf ? '∞' : g.mentalDown ? `DOWN<small>${Math.round(pct)}%</small>` : `${Math.round(pct)}<small>%</small>`, g.mentalDown);
  setDial(a, g.apInf ? 100 : g.ap / g.apMax * 100, g.apInf ? '∞' : `${Math.floor(g.ap)}<small>/${g.apMax}</small>`);
}

/* ステージ描画（キャンバスは表示サイズ×devicePixelRatio に合わせる） */
const displaySizes = new WeakMap();
const effectiveDpr = () => Math.min(window.devicePixelRatio || 1, 2);
function displaySize(el) {
  const cached = displaySizes.get(el);
  if (cached?.width && cached?.height) return cached;
  const size = { width: el.clientWidth, height: el.clientHeight };
  if (size.width && size.height) displaySizes.set(el, size);
  return size;
}
const sizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(entries => {
  let handChanged = false;
  for (const entry of entries) {
    const previous = displaySizes.get(entry.target);
    const size = { width: entry.contentRect.width, height: entry.contentRect.height };
    displaySizes.set(entry.target, size);
    if (entry.target === $('hand') && (previous?.width !== size.width || previous?.height !== size.height)) handChanged = true;
  }
  if (handChanged && g && $('liveScreen').classList.contains('active')) renderHand(true);
});
if (sizeObserver) for (const id of ['stage', 'analyzer', 'hand']) sizeObserver.observe($(id));
function fitCanvas(c) {
  const dpr = effectiveDpr(), { width: w, height: h } = displaySize(c);
  if (!w || !h) return null;
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
  if (c.width !== pw) c.width = pw;
  if (c.height !== ph) c.height = ph;
  const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { W: w, H: h, dpr };
}
const cv = $('stage'), ctx = cv.getContext('2d');
function heartSizeScale(rank) { return 2.4 * (1 + Math.max(0, RANKS.indexOf(rank)) * 0.35); }
function heartPath(x, y, s, target = ctx) {
  target.beginPath(); target.moveTo(x, y + s * 0.35);
  target.lineTo(x - s * 0.4125, y - s * 0.0625);
  target.bezierCurveTo(x - s * 0.6875, y - s * 0.3375, x - s * 0.234, y - s * 0.92, x, y - s * 0.42);
  target.bezierCurveTo(x + s * 0.234, y - s * 0.92, x + s * 0.6875, y - s * 0.3375, x + s * 0.4125, y - s * 0.0625);
  target.lineTo(x, y + s * 0.35); target.closePath();
}
let heartSpriteDpr = 0;
const heartSprites = new Map();
function spritesFor(rank) {
  const dpr = effectiveDpr();
  if (heartSpriteDpr !== dpr) {
    heartSprites.clear(); heartSpriteDpr = dpr;
  }
  if (!heartSprites.has(rank)) {
    const baseSize = 11 * heartSizeScale(rank), sprites = { baseSize };
    for (const [kind, blur, pad] of [['normal', 12, 26], ['burst', 14, 28], ['glow', 24, 44]]) {
      const ax = Math.ceil(baseSize + pad), ay = Math.ceil(baseSize * 0.85 + pad);
      const lw = ax * 2, lh = ay + Math.ceil(baseSize * 0.4 + pad);
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(lw * dpr); canvas.height = Math.ceil(lh * dpr);
      const target = canvas.getContext('2d'); target.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (kind === 'burst') target.globalCompositeOperation = 'lighter';
      target.globalAlpha = 0.14; target.fillStyle = rank.color;
      target.shadowColor = rank.color; target.shadowBlur = blur * dpr;
      heartPath(ax, ay, baseSize, target); target.fill();
      target.shadowBlur = 0;
      if (kind !== 'glow') {
        target.globalAlpha = kind === 'burst' ? 0.85 : 0.8;
        target.lineWidth = 2; target.strokeStyle = rank.color;
        target.shadowColor = rank.color; target.shadowBlur = 12 * dpr;
        target.stroke();
        target.globalAlpha = kind === 'burst' ? 0.95 : 0.9;
        target.shadowBlur = 4 * dpr;
        target.stroke();
        target.save();
        heartPath(ax, ay, baseSize, target); target.clip();
        const innerGradient = target.createRadialGradient(
          ax, ay - baseSize * 0.25, 0,
          ax, ay - baseSize * 0.25, baseSize * 0.72
        );
        innerGradient.addColorStop(0, 'rgba(255,255,255,0)');
        innerGradient.addColorStop(0.55, 'rgba(255,255,255,0)');
        innerGradient.addColorStop(1, 'rgba(255,255,255,0.3)');
        target.globalAlpha = 1; target.shadowBlur = 0; target.fillStyle = innerGradient;
        target.fillRect(ax - baseSize, ay - baseSize, baseSize * 2, baseSize * 2);
        target.restore();
        target.globalAlpha = kind === 'burst' ? 0.95 : 1;
        target.lineWidth = 1; target.strokeStyle = 'rgba(255,255,255,0.65)';
        target.shadowBlur = 0; target.stroke();
      }
      sprites[kind] = { canvas, ax, ay, lw, lh };
    }
    heartSprites.set(rank, sprites);
  }
  return heartSprites.get(rank);
}
function drawHeartSprite(sprites, kind, x, y, size) {
  const { canvas, ax, ay, lw, lh } = sprites[kind], scale = size / sprites.baseSize;
  ctx.drawImage(canvas, x - ax * scale, y - ay * scale, lw * scale, lh * scale);
}
function outlinedText(text, x, y, color, width = 3) {
  ctx.lineJoin = 'round'; ctx.lineWidth = width; ctx.strokeStyle = '#160b26'; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function drawStage(dt) {
  const f = fitCanvas(cv); if (!f) return;
  const { W, H } = f, r = g.rank, sprites = spritesFor(r);
  ctx.clearRect(0, 0, W, H);
  if (g.fever) { ctx.fillStyle = `rgba(255,95,200,${0.10 + 0.05 * Math.sin(g.time * 6)})`; ctx.fillRect(0, 0, W, H); }
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash})`; ctx.fillRect(0, 0, W, H); flash = Math.max(0, flash - dt); }
  for (const spawn of heartSpawns) {
    drawHeartSpawn(spawn, W, H);
    spawn.t += dt;
  }
  heartSpawns = heartSpawns.filter(spawn => spawn.t < 0.3);
  visibleHearts = visibleHearts.filter(h => g.time - h.born < CONFIG.heartLife);
  for (const fade of heartFades) {
    const progress = Math.min(1, fade.t / 0.2), h = fade.heart;
    const position = heartPositions.get(h) || h;
    const size = (9 + (Math.sin(h.ph) + 1) * 2) * heartSizeScale(r) * h.sizeScale * (1 - progress * 0.45);
    ctx.globalAlpha = 1 - progress;
    drawHeartSprite(sprites, 'normal', position.x * W, position.y * H, size);
    fade.t += dt;
  }
  heartFades = heartFades.filter(fade => fade.t < 0.2);
  for (const h of visibleHearts) {
    const age = g.time - h.born, left = CONFIG.heartLife - age;
    if (left < 2 && Math.floor(age * 8) % 2 === 0) continue;
    const birth = heartBirths.get(h);
    let x = h.x * W, y = h.y * H + Math.sin(g.time * 2 + h.ph) * 4;
    let size = (9 + (Math.sin(h.ph) + 1) * 2) * heartSizeScale(r) * h.sizeScale, alpha = 1, glow = 0;
    if (birth) {
      birth.t += dt;
      const p = Math.min(1, birth.t / 0.3), ease = 1 - (1 - p) ** 3;
      const angle = h.ph, cx = W * (0.5 + Math.cos(angle) * 0.035), cy = H * (0.88 + Math.sin(angle) * 0.035);
      x = cx + (h.x * W - cx) * ease;
      y = cy + (h.y * H - cy) * ease;
      size *= 0.45 + 0.55 * Math.min(1, p * 2) + Math.sin(p * Math.PI) * 0.3;
      alpha *= Math.min(1, p * 4);
      glow = 1 - p;
      if (p === 1) heartBirths.delete(h);
    }
    heartPositions.set(h, { x: x / W, y: y / H, ph: h.ph, sizeScale: h.sizeScale });
    ctx.globalAlpha = alpha;
    drawHeartSprite(sprites, 'normal', x, y, size);
    if (glow > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * glow;
      drawHeartSprite(sprites, 'glow', x, y, size); ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
  for (const burst of heartBursts) {
    drawHeartBurst(burst, W, H);
    burst.t += dt;
  }
  heartBursts = heartBursts.filter(burst => burst.t < 0.45);
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px sans-serif'; outlinedText(g.heartCount ? r.name : '', W / 2, 54, r.color, 5);
  ctx.font = '11px sans-serif';
  const next = RANKS[RANKS.indexOf(r) + 1];
  outlinedText(`ハート ${fmt(g.heartCount)} × VOLT ${g.effVolt} = ${fmt(g.rankValue)}${next ? `（次 ${next.name}: ${next.min}）` : ''}`, W / 2, 72, '#fff', 3);
  if (g.mentalDown) { ctx.font = 'bold 34px sans-serif'; outlinedText('MENTAL DOWN', W / 2, H / 2, '#aaa', 5); }
  popups = popups.filter(p => (p.t += dt) < 1.4).slice(-6);
  popups.forEach((p, i) => {
    ctx.globalAlpha = 1 - p.t / 1.4; ctx.font = 'bold 18px sans-serif';
    outlinedText(p.text, W / 2, H / 2 + 40 - p.t * 60 - i * 26, p.color, 4);
  });
  ctx.globalAlpha = 1;
}
function drawHeartBurst(burst, W, H) {
  const progress = Math.min(1, burst.t / 0.45);
  const ease = 1 - (1 - progress) ** 3;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const sprites = spritesFor(burst.rank);
  ctx.globalAlpha = (1 - progress) ** 1.2;
  for (let i = 0; i < burst.hearts.length; i++) {
    const h = burst.hearts[i], x0 = h.x * W, y0 = h.y * H;
    const x = x0 + (W / 2 - x0) * ease;
    const y = y0 + (-H * 0.08 - y0) * ease;
    const size = (9 + (Math.sin(h.ph) + 1) * 2) * heartSizeScale(burst.rank) * h.sizeScale * (1 - progress * 0.4);
    drawHeartSprite(sprites, 'burst', x, y, size);
  }
  ctx.restore();
}
function drawHeartSpawn(spawn, W, H) {
  const progress = Math.min(1, spawn.t / 0.3);
  const radius = 8 + progress * Math.min(W, H) * (0.22 + Math.min(0.18, Math.log10(spawn.n + 1) * 0.08));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath(); ctx.arc(W / 2, H * 0.88, radius, 0, Math.PI * 2);
  const alpha = (1 - progress) * 0.45, width = 2 + (1 - progress) * 3;
  ctx.strokeStyle = spawn.color;
  ctx.globalAlpha = alpha * 0.12; ctx.lineWidth = width + 24; ctx.stroke();
  ctx.globalAlpha = alpha * 0.3; ctx.lineWidth = width + 10; ctx.stroke();
  ctx.globalAlpha = alpha; ctx.strokeStyle = '#fff'; ctx.lineWidth = width; ctx.stroke();
  ctx.restore();
}
/* ライブアナライザ（ムード・セクション・現在位置） */
const av = $('analyzer');
const analyzerBackgrounds = new WeakMap();
function drawAnalyzerTo(canvas) {
  const f = fitCanvas(canvas); if (!f) return;
  const actx = canvas.getContext('2d');
  const { W, H, dpr } = f, D = song.duration, X = t => t / D * W, Y = m => H / 2 - m / 100 * (H / 2 - 10);
  const key = JSON.stringify([song.id, W, H, dpr]);
  let background = analyzerBackgrounds.get(canvas);
  if (!background || background.key !== key) {
    const image = document.createElement('canvas'); image.width = canvas.width; image.height = canvas.height;
    const target = image.getContext('2d'); target.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const section of song.sections) if (section.fever) { target.fillStyle = '#ffd23f22'; target.fillRect(X(section.start), 0, X(section.end) - X(section.start), H); }
    target.strokeStyle = '#ffffff33'; target.beginPath(); target.moveTo(0, H / 2); target.lineTo(W, H / 2); target.stroke();
    target.strokeStyle = '#ff5fc8'; for (const section of song.sections.slice(1)) { target.beginPath(); target.moveTo(X(section.start), 0); target.lineTo(X(section.start), H); target.stroke(); }
    target.strokeStyle = '#fff'; target.lineWidth = 2; target.beginPath();
    for (let px = 0; px <= W; px += 2) { const py = Y(g.baseMoodAt(px / W * D)); px === 0 ? target.moveTo(0, py) : target.lineTo(px, py); }
    target.stroke();
    background = { key, image }; analyzerBackgrounds.set(canvas, background);
  }
  actx.clearRect(0, 0, W, H);
  actx.drawImage(background.image, 0, 0, background.image.width / dpr, background.image.height / dpr);
  actx.fillStyle = '#ffd23f'; actx.beginPath(); actx.arc(X(g.time), Y(g.mood), 4, 0, 6.3); actx.fill();
  actx.fillStyle = '#4aa3ffaa'; actx.fillRect(X(g.time) - 2, 0, 4, H);
}

/* ---------------- リザルト（プレイレポート） ---------------- */
const MEMBER_COLOR = { '日野下花帆': '#f5a623', '村野さやか': '#3a6fd8', '大沢瑠璃乃': '#e8559a', '乙宗梢': '#3fae5a', '夕霧綴理': '#c8384a',
  '藤島慈': '#b8b8b8', '百生吟子': '#7fc7e6', '徒町小鈴': '#f2c94c', '安養寺姫芽': '#9b6fd8', '桂城泉': '#1fa5a5', 'セラス': '#e2504a' };
function showResult() {
  stopLiveLoop();
  if ($('resultScreen').classList.contains('active')) return;
  const s = starsOf(song), stars = s.filter(v => g.love >= v).length;
  $('resultTitle').textContent = g.love >= s[0] ? 'LIVE CLEAR!' : 'LIVE FAILED...';
  $('resultStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  $('resultLove').textContent = g.love >= 1e18 ? g.love.toExponential(3) : Math.floor(g.love).toLocaleString();
  const st = g.stats;
  $('resultTable').innerHTML = [
    ['回収回数', st.collects], ['最大回収LOVE', fmt(st.maxCollect)], ['最高ランク', st.maxRank], ['スキル使用', st.skills],
    ['スペシャルアピール', g.saUsed ? '使用' : '未使用'], ['特性発動', st.traits], ['イミテーション発動', st.imitations], ['最終ボルテージLv.', g.voltLv],
    ['ビートハート回数', st.beats], ['あふれたハート', fmt(st.overflow)], ['消滅ハート', fmt(st.expired)], ['LOVE上限到達', st.capped], ['メンタルダウン', st.mentalDowns],
  ].map(([k, v]) => `<tr><td class="muted">${k}</td><td><b>${v}</b></td></tr>`).join('');
  renderReportGrid();
  show('resultScreen');
  drawReportGraph($('rpGraph'));
}
// 学年ごとの行とメンバーごとの列に並べ、カード使用回数を編成カードと対応づけて表示する
function renderReportGrid() {
  const cardHtml = (id, label) => {
    const d = CARD_DB[id];
    if (!d) return `<div class="rpCard empty"><span class="lb">${label}</span></div>`;
    const c = g.cards.find(x => !x.token && x.def.id === id);
    return `<div class="rpCard" title="${esc(d.name)}">${img(d.image)}<span class="lb">${label}</span><span class="cost">${d.cost}</span><span class="cnt">${c?.uses ?? 0}回</span></div>`;
  };
  const rows = MEMBER_GRID_LAYOUT[song.term] || MEMBER_GRID_LAYOUT.T1;
  const blocks = [];
  rows.forEach((row, rowIndex) => {
    row.forEach((m, columnIndex) => {
      const ids = deck.members[m];
      if (!ids) return;
      const tags = [m === song.center ? 'センター' : '', song.singers.includes(m) ? '歌唱' : ''].filter(Boolean).join('・');
      blocks.push(`<div class="rpMem" style="--mc:${MEMBER_COLOR[m] || '#888'};grid-row:${rowIndex + 1};grid-column:${columnIndex + 1}"><div class="nm">${esc(shortName(m))}${tags ? `<small>${tags}</small>` : ''}</div>
      <div class="cards">${ids.map((id, i) => cardHtml(id, i === 0 ? 'MAIN' : 'SIDE')).join('')}</div></div>`);
    });
  });
  if (deck.free.length && song.term === 'T3') {
    blocks.push(`<div class="rpMem free" style="--mc:#9a92a8;grid-row:1;grid-column:3"><div class="nm">フリー枠</div><div class="cards">${deck.free.map(id => cardHtml(id, 'FREE')).join('')}</div></div>`);
  }
  const tokens = g.cards.filter(c => c.token).reduce((sum, c) => sum + c.uses, 0);
  $('rpGrid').innerHTML = blocks.join('');
  $('rpTokens').textContent = tokens ? `生成カードの使用：計${tokens}回` : '';
}
// ムード推移（白）・LOVE推移（ピンク）・SA使用（黄）・スキル使用（下端の目盛り）
function drawReportGraph(canvas) {
  const f = fitCanvas(canvas); if (!f) return;
  const x = canvas.getContext('2d'), { W, H } = f, D = song.duration, X = t => t / D * W, Y = m => H / 2 - m / 100 * (H / 2 - 10);
  x.fillStyle = '#2a1838'; x.fillRect(0, 0, W, H);
  for (const s of song.sections) if (s.fever) { x.fillStyle = '#ffd23f22'; x.fillRect(X(s.start), 0, X(s.end) - X(s.start), H); }
  x.strokeStyle = '#ffffff33'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.stroke(); x.setLineDash([]);
  x.strokeStyle = '#ff3fd0'; x.lineWidth = 2; for (const s of song.sections.slice(1)) { x.beginPath(); x.moveTo(X(s.start), 0); x.lineTo(X(s.start), H); x.stroke(); }
  x.strokeStyle = '#ffffffcc'; x.beginPath();
  for (let px = 0; px <= W; px += 2) { const y = Y(g.baseMoodAt(px / W * D)); px === 0 ? x.moveTo(0, y) : x.lineTo(px, y); }
  x.stroke();
 x.lineWidth = 1;
  const curve = [...g.stats.loveCurve, [D, g.love]], max = Math.max(1, g.love);
  x.strokeStyle = '#ff7a9a'; x.beginPath();
  curve.forEach(([t, v], i) => { const px = X(t), py = H - 6 - v / max * (H - 12); i ? x.lineTo(px, py) : x.moveTo(px, py); });
  x.stroke(); x.lineWidth = 1;
  x.fillStyle = '#ffb347'; for (const e of rpEvents) if (e.type === 'play') x.fillRect(X(e.time) - 0.5, H - 8, 1.5, 8);
  x.font = 'bold 10px sans-serif'; x.textAlign = 'center';
  for (const e of rpEvents) if (e.type === 'sa') { x.fillStyle = '#ffd23f'; x.fillRect(X(e.time) - 1, 0, 2, H); x.fillText('SP', X(e.time), 10); }
}
$('btnRetry').onclick = startLive;
$('btnBack').onclick = () => { show('deckScreen'); renderDeck(); };

if (!HAS_DATA) {
  $('dataNotice').innerHTML = `<div class="notice">カードデータが読み込めません。<code>DataSource/cards.json</code>・<code>songs.json</code> を置いて、
    PowerShell で <code>powershell -ExecutionPolicy Bypass -File tools\\build-data.ps1</code> を実行してください（DataSource/cards.js・songs.js が生成されます）。</div>`;
  $('btnStart').disabled = true;
} else renderAll();
