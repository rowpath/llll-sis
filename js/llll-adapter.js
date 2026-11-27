/* =====================================================================
 *  LLLL adapter：DataSource（cards.json / songs.json）→ エンジン形式
 *  カード効果は日本語テキストを規則ベースで解釈する。解釈できない文は
 *  unparsed に残し、UI で「未対応」と表示する。仕様は docs/spec.md。
 * ===================================================================== */
const LLLL = (function () {
'use strict';

/* ---------- メンバー・ユニット・期 ---------- */
const SHORT = {
  '花帆': '日野下花帆', 'さやか': '村野さやか', '瑠璃乃': '大沢瑠璃乃', '梢': '乙宗梢', '綴理': '夕霧綴理', '慈': '藤島慈',
  '吟子': '百生吟子', '小鈴': '徒町小鈴', '姫芽': '安養寺姫芽', '泉': '桂城泉', 'セラス': 'セラス', '沙知': '大賀美沙知',
};
const FULL = new Set(Object.values(SHORT));
const UNITS = {
  'スリーズブーケ': ['日野下花帆', '乙宗梢', '百生吟子'],
  'DOLLCHESTRA': ['村野さやか', '夕霧綴理', '徒町小鈴'],
  'みらくらぱーく!': ['大沢瑠璃乃', '藤島慈', '安養寺姫芽'],
  'EdelNote': ['桂城泉', 'セラス'],
  '102期生': ['乙宗梢', '夕霧綴理', '藤島慈'],
  '103期生': ['日野下花帆', '村野さやか', '大沢瑠璃乃'],
  '104期生': ['百生吟子', '徒町小鈴', '安養寺姫芽'],
  '105期生': ['桂城泉', 'セラス'],
  '蓮ノ空': [...FULL].filter(n => n !== '大賀美沙知'),
};
const TERM_MEMBERS = {
  T1: ['乙宗梢', '日野下花帆', '夕霧綴理', '村野さやか', '藤島慈', '大沢瑠璃乃'],
  T2: ['乙宗梢', '日野下花帆', '百生吟子', '夕霧綴理', '村野さやか', '徒町小鈴', '藤島慈', '大沢瑠璃乃', '安養寺姫芽'],
  T3: ['日野下花帆', '百生吟子', '村野さやか', '徒町小鈴', '大沢瑠璃乃', '安養寺姫芽', '桂城泉', 'セラス'],
};
const DECK_RULE = { T1: { perMember: 3, free: 0 }, T2: { perMember: 2, free: 0 }, T3: { perMember: 2, free: 2 } };
function termOfCategory(cat) { return /^10[23]期/.test(cat) ? 'T1' : /^104期/.test(cat) ? 'T2' : 'T3'; }

const MOOD = { 'ハッピー': 'happy', 'メロウ': 'mellow', 'ニュートラル': 'neutral' };
const STYLE = { 'パフォーマー': 'performer', 'ムードメーカー': 'moodmaker', 'チアリーダー': 'cheerleader', 'トリックスター': 'trickster' };
const ATTR = { 'スマイル': 'smile', 'ピュア': 'pure', 'クール': 'cool' };

/* ---------- テキスト正規化 ---------- */
function normalize(s) {
  return String(s || '')
    .replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))
    .replace(/％/g, '%').replace(/＋/g, '+').replace(/[−–]/g, '-').replace(/！/g, '!').replace(/．/g, '.')
    .replace(/[ \t\u3000]+/g, '')
    .replace(/ぱ一く/g, 'ぱーく').replace(/DOLLECHSTRA/g, 'DOLLCHESTRA')
    .replace(/ボルテージ値/g, 'ボルテージPt.').replace(/ボルテージPt(?!\.)/g, 'ボルテージPt.').replace(/ボルテージLv(?!\.)/g, 'ボルテージLv.')
    .replace(/MemberFanLv/g, 'MemberFanLv.').replace(/\.\.+/g, '.')
    .replace(/捨て札/g, '捨札').replace(/ムード値が/g, 'ムードが').replace(/フィーバーを除く|フィーバーセクションを除いた/g, 'Feverを除く').replace(/[～〜~]/g, '～')
    // データ上の誤字・表記ゆれ
    .replace(/をを/g, 'を').replace(/DOLLCHESTSRA/g, 'DOLLCHESTRA').replace(/メンタル最大値/g, 'メンタルの最大値').replace(/手札上限までカードを引/g, '手札上限までスキルを引').replace(/デッキから上限までスキルを引/g, 'デッキから手札上限までスキルを引')
    .replace(/、\r?\n/g, '、').replace(/\r?\n/g, '。')
    // モードは未対応のため「通常時：」の文をそのまま使う
    .replace(/(^|。)通常時：/g, '$1');
}
const NUM = '(\\d+(?:\\.\\d+)?)';

/* ---------- 対象メンバー（"花帆、さやか" "DOLLCHESTRAのメンバー" "ドレスカード" など） ---------- */
function nameToMembers(tok) {
  tok = tok.replace(/のメンバー$/, '').replace(/^(?:この|それぞれ|次に|\d+回の間)+/, '');
  if (SHORT[tok]) return [SHORT[tok]];
  if (FULL.has(tok)) return [tok];
  if (UNITS[tok]) return UNITS[tok];
  if (/^ドレスカード$/.test(tok)) return ['dress'];
  if (/カード$/.test(tok)) return [tok];
  return null;
}
// 末尾から連続して読める名前だけを採用する
function parseWho(phrase) {
  if (!phrase) return null;
  const toks = phrase.split(/[、・/]/);
  const out = [];
  for (let i = toks.length - 1; i >= 0; i--) { const m = nameToMembers(toks[i]); if (!m) break; out.unshift(...m); }
  return out.length ? [...new Set(out)] : null;
}

/* ---------- 条件 ---------- */
function parseCondPart(p) {
  let m;
  p = p.replace(/^さらに/, '').replace(/だった$/, '').replace(/で(?:ドロー|使用)した$/, '').replace(/(?:の|に)$/, '');
  if (/MemberFanLv\./.test(p)) return { k: 'true', note: 'Fan Lv.は最大扱い' };
  if ((m = p.match(/^ムードが(?:ハッピー、メロウ|メロウ、ハッピー)(?:いずれか)?(\d+)未満$/))) return { k: 'mood', side: 'either', lt: +m[1] };
  if ((m = p.match(/^ムードが(?:ハッピー、メロウ|メロウ、ハッピー)(?:いずれか)?(\d+)?(?:以上)?$/))) return { k: 'mood', side: 'either', min: +(m[1] || 1) };
  if ((m = p.match(/^ムードが(ハッピー|メロウ)(\d+)?(?:以上)?$/))) return { k: 'mood', side: m[1] === 'ハッピー' ? 'happy' : 'mellow', min: +(m[2] || 1) };
  if (/^ムードが0$/.test(p)) return { k: 'mood', side: 'zero' };
  if ((m = p.match(/^ムードが(\d+)(?:以上)?$/))) return { k: 'mood', side: 'either', min: +m[1] };
  if (/^メンタル(?:が)?0%?$/.test(p)) return { k: 'mental', op: 'zero' };
  if ((m = p.match(/^(ハッピー|メロウ|いずれか)(\d+)(?:以上)?$/))) return { k: 'mood', side: m[1] === 'ハッピー' ? 'happy' : m[1] === 'メロウ' ? 'mellow' : 'either', min: +m[2] };
  if ((m = p.match(/^このスキルの使用回数が(\d+)回(以上|以下|未満)?$/))) return { k: 'uses', op: m[2] === '以上' ? '>=' : m[2] === '未満' ? '<' : '<=', n: +m[1] };
  if ((m = p.match(new RegExp(`^(?:現在の)?メンタルが?(?:最大値の)?${NUM}%(以上|以下|未満)?$`)))) return { k: 'mental', op: m[2] === '以下' ? '<=' : m[2] === '未満' ? '<' : '>=', pct: +m[1] };
  if ((m = p.match(/^(?:使用時の?)?ボルテージLv\.が?(\d+)(以上|以下)$/))) return { k: 'volt', op: m[2] === '以上' ? '>=' : '<=', lv: +m[1] };
  if ((m = p.match(/^デッキ(?:枚数|数)が(\d+)枚?(以上|以下|より少ない)?$/))) return { k: 'deck', op: m[2] === '以上' ? '>=' : m[2] === '以下' ? '<=' : m[2] ? '<' : '==', n: +m[1] };
  if ((m = p.match(/^適用されているラブアトラクト効果量が(\d+)%以上$/))) return { k: 'attract', op: '>=', pct: +m[1] };
  if ((m = p.match(/^(?:Feverを除く)?(\d+)～(\d+)セクション目(?:で使用した)?$/))) return { k: 'sectionRange', a: +m[1], b: +m[2] };
  if ((m = p.match(/^(?:Feverを除く)?(\d+)セクション目(?:で使用した)?$/))) return { k: 'section', n: +m[1] };
  if ((m = p.match(/^(\d+)セクション目まで$/))) return { k: 'sectionUpTo', n: +m[1] };
  if ((m = p.match(/^(\d+)セクション目以降$/))) return { k: 'sectionFrom', n: +m[1] };
  if (/^(?:フィーバーセクション|Fever(?:セクション)?中?)$/.test(p)) return { k: 'fever' };
  if (/^最終セクション(?:で使用した)?$/.test(p)) return { k: 'lastSection' };
  if (/^それ以外のセクション$/.test(p)) return { k: 'else' };
  return null;
}
function parseCond(s) {
  const parts = s.split('かつ').map(parseCondPart);
  if (parts.some(x => !x)) return null;
  return parts.length === 1 ? parts[0] : { k: 'and', list: parts };
}
const COND_RE = /(?:^|(?<=、))(?:さらに)?((?:(?:ムード|現在のメンタル|メンタル|使用時の?ボルテージLv\.|デッキ枚数|デッキ数|適用されているラブアトラクト効果量|このスキルの使用回数|[^、。を]{1,6}のMemberFanLv\.)が[^、。を]*?(?:、[^、。を]*?(?:いずれか|かつ)[^、。を]*?)?|(?:ボルテージLv\.|メンタル)が?\d+%?(?:以上|以下|未満)?(?:かつ[^、。を]*?)?|(?:ハッピー|メロウ|いずれか)\d+(?:以上)?)|(?:Feverを除く)?\d+(?:～\d+)?セクション目(?:で使用した)?|フィーバーセクション|最終セクション(?:で使用した)?|それ以外のセクション)(?:のとき|の時|とき|時|だった場合|場合)、?/g;

/* ---------- 効果の規則 ---------- */
const BOOST_TARGETS = [
  [/スキルハート獲得効果(?:による獲得(?:数|量))?/, 'heart'], [/ラブアトラクト効果/, 'attract'], [/ボルテージゲイン効果/, 'volt'],
  [/メンタル(?:リカバー|回復)効果/, 'mental'], [/メンタルプロテクト効果/, 'protect'], [/ハート上限(?:個数)?(?:増加)?効果(?:の効果量)?/, 'wide'],
  [/ムード(?:値)?変動効果/, 'ambience'], [/AP回復速度増加効果/, 'heatUp'],
];
const BOOST_RE = new RegExp(`(${BOOST_TARGETS.map(([r]) => r.source).join('|')})を\\+?${NUM}%`, 'g');
// ボルテージLv.の下限 → ビートハート回数（低い順）
const VOLT_HEART_TIERS = [[1, 16], [4, 32], [8, 64], [16, 128], [32, 256], [48, 384], [64, 512], [80, 640], [96, 1024]];
const EST = { heart: 30, volt: 300, attract: 300, mental: 50, amp: 50, hand: 2, wide: 200, vibes: 2, mood: 30, ap: 5 };

// 直前の「N回の間 / 次に / このステージ中 / このセクション中」から回数と期限を決める
function countScope(prefix, defaultScope) {
  const marks = [];
  let m;
  const re = /(\d+)回の間|次(?:に|の)|(この)?(ステージ|セクション)中/g;
  while ((m = re.exec(prefix))) marks.push(m);
  const last = marks.at(-1);
  if (!last) return defaultScope === 'hand' ? { count: Infinity, scope: 'hand' } : { count: 1 };
  if (last[1]) return { count: +last[1] };
  if (last[3]) return { count: Infinity, scope: last[3] === 'ステージ' ? 'stage' : 'section' };
  return { count: 1, scope: defaultScope === 'hand' ? 'hand' : undefined };
}
function whoBefore(prefix) {
  const m = prefix.match(/([^。]*?)(?:のメンバー)?(?:が(?:それぞれ(\d+)回の間)?使用する|の使用による)$/);
  if (!m) return { who: null };
  return { who: parseWho(m[1].replace(/のメンバー$/, '')), count: m[2] ? +m[2] : undefined };
}
function scopeBefore(prefix, def) {
  const m = [...prefix.matchAll(/(この)?(ステージ|セクション)中/g)].at(-1);
  return m ? (m[2] === 'ステージ' ? 'stage' : 'section') : def;
}

// 各規則：re（g付き）と、マッチ→効果 の変換。est=true は数値が書かれていない推定値
function rules(opt) {
  const sc = (pre, d = 'stage') => opt.scope === 'hand' ? scopeBefore(pre, 'hand') : scopeBefore(pre, opt.scope || d);
  return [
    { re: /カード(?:が)?ステージにセットされ§(\d+)§/g, f: m => opt.imit[+m[1]] },
    // 「デッキ内のレターカード1枚につき…」：枚数に比例。中の効果より先に判定する
    { re: /デッキ内?の([^、。を]+?カード)(\d+)枚につき([^。]+?)(?=、|$)/g, f: m => {
      const inner = parseEffects(m[3], { ...opt, scope: undefined });
      return inner.effects.length && !inner.unparsed.length ? { t: 'perCount', who: [m[1]], per: +m[2], then: inner.effects } : null;
    } },
    { re: /手札を(?:山札)?リセットシャッフル|手札を全て捨てて、捨札を(?:全て)?山札に戻した後、デッキから手札上限までスキルを引/g, f: () => ({ t: 'resetShuffle', search: opt.search }) },
    { re: /手札を(?:全て|すべて)?捨てて、(?:デッキから)?手札上限までスキルを引|手札をシャッフル/g, f: () => ({ t: 'reshuffle', search: opt.search }) },
    { re: /(?:この時|このとき)、?[^。]*?をドローする確率(?:が)?(?:大幅)?アップ|[^、。]*?(?:のスキル|のカード)をドローする確率(?:が)?(?:大幅)?アップ/g, f: () => ({ t: 'noop' }) },
    // 「ボルテージLv.に応じて最大ビートハート1024回分」（ニャオシグニャル）：Lv.帯ごとの段階表
    { re: /ボルテージLv\.に応じて最大ビートハート1024回分のスキルハートを獲得/g, f: () => VOLT_HEART_TIERS.reduce((els, [lv, beats]) => {
      const then = [{ t: 'heartCapture', beats }];
      return els ? [{ t: 'if', cond: { k: 'volt', op: '>=', lv }, then, else: els }] : then;
    }, null)[0] },
    { re: new RegExp(`ビートハート${NUM}回分のスキルハートを(\\d+)回獲得`, 'g'), f: m => Array.from({ length: +m[2] }, () => ({ t: 'heartCapture', beats: +m[1] })) },
    { re: new RegExp(`ビートハート${NUM}回分のスキルハートを(?:さらに)?(?:追加で)?(?:獲得|整得|引)`, 'g'), f: m => ({ t: 'heartCapture', beats: +m[1] }) },
    { re: /スキルハートを(?:獲得|整得)/g, est: true, f: () => ({ t: 'heartCapture', beats: EST.heart }) },
    { re: /ボルテージPt\.を0に(?:し|する)/g, f: () => ({ t: 'voltLoss', pt: Infinity }) },
    { re: new RegExp(`ボルテージPt\\.を([+-]?${NUM.slice(1, -1)})`, 'g'), f: m => +m[1] >= 0 ? { t: 'voltGain', pt: +m[1] } : { t: 'voltLoss', pt: -m[1] } },
    { re: /ボルテージPt\.を獲得/g, est: true, f: () => ({ t: 'voltGain', pt: EST.volt }) },
    { re: new RegExp(`獲得(?:する)?LOVEを\\+?${NUM}%?`, 'g'), f: (m, pre) => ({ t: 'loveAttract', pct: +m[1], scope: sc(pre) }) },
    { re: /獲得(?:する)?LOVEを増加/g, est: true, f: (m, pre) => ({ t: 'loveAttract', pct: EST.attract, scope: sc(pre) }) },
    { re: /APを0に(?:する|し)/g, f: () => ({ t: 'apSet', ap: 0 }) },
    { re: new RegExp(`AP(?:を|が)\\+?${NUM}回復`, 'g'), f: m => ({ t: 'apGain', ap: +m[1] }) },
    { re: new RegExp(`(?<!消費)APを\\+${NUM}`, 'g'), f: m => ({ t: 'apGain', ap: +m[1] }) },
    { re: new RegExp(`(?<!消費)APを-${NUM}|(?<!消費)AP(?:が|を)${NUM}減少`, 'g'), f: m => ({ t: 'apLoss', ap: +(m[1] || m[2]) }) },
    { re: /APを回復/g, est: true, f: () => ({ t: 'apGain', ap: EST.ap }) },
    { re: new RegExp(`メンタルを(?:最大値の)?${NUM}%回復`, 'g'), f: m => ({ t: 'mentalRecover', pct: +m[1] }) },
    { re: /メンタルを回復/g, est: true, f: () => ({ t: 'mentalRecover', pct: EST.mental }) },
    { re: new RegExp(`メンタルを(最大値|現在値)の${NUM}%(?:固定で)?減少`, 'g'), f: m => ({ t: 'mentalDamage', pct: +m[2], of: m[1] === '現在値' ? 'current' : 'max' }) },
    { re: /手札の上限枚数を(\d+)枚(増加|追加|減少)/g, f: (m, pre) => ({ t: 'handLimit', n: m[2] === '減少' ? -m[1] : +m[1], scope: sc(pre, 'section') }) },
    { re: /手札の上限枚数を増加/g, est: true, f: (m, pre) => ({ t: 'handLimit', n: EST.hand, scope: sc(pre, 'section') }) },
    { re: new RegExp(`ハート上限を\\+?${NUM}`, 'g'), f: (m, pre) => ({ t: 'wideHeart', n: +m[1], scope: sc(pre, 'section') }) },
    { re: /ハート上限を増加/g, est: true, f: (m, pre) => ({ t: 'wideHeart', n: EST.wide, scope: sc(pre, 'section') }) },
    { re: new RegExp(`AP回復速度を([+-]?${NUM.slice(1, -1)})%`, 'g'), f: (m, pre) => ({ t: 'heatUp', pct: +m[1], scope: sc(pre) }) },
    { re: new RegExp(`ムード(?:値)?を(?:(ハッピー|メロウ)方向に)?([+-]?${NUM.slice(1, -1)})`, 'g'), f: (m, pre) => ({ t: 'ambience', v: m[1] === 'メロウ' ? -Math.abs(+m[2]) : m[1] ? Math.abs(+m[2]) : +m[2], dir: m[1] ? undefined : 'auto', scope: sc(pre) }) },
    { re: /ムード値を増加/g, est: true, f: (m, pre) => ({ t: 'ambience', v: EST.mood, dir: 'auto', scope: sc(pre) }) },
    { re: /ビートハートの出現(?:個数|効果)を\+?(\d+)/g, f: (m, pre) => ({ t: 'vibes', n: +m[1], scope: sc(pre) }) },
    { re: /ビートハートの出現個数を増加/g, est: true, f: (m, pre) => ({ t: 'vibes', n: EST.vibes, scope: sc(pre) }) },
    { re: new RegExp(`それぞれメンタルの最大値の${NUM}%のメンタルの自然減少とメンタル直接ダメージを無効`, 'g'), f: m => [{ t: 'mentalProtect', pct: +m[1] }, { t: 'mentalGuard', pct: +m[1] }] },
    { re: new RegExp(`メンタルの最大値の${NUM}%分?のメンタル(?:の)?(自然減少|直接ダメージ|ダメージ)を無効`, 'g'), f: m => ({ t: m[2] === '直接ダメージ' ? 'mentalGuard' : 'mentalProtect', pct: +m[1] }) },
    { re: /メンタルの自然減少とメンタル直接ダメージを無効/g, f: () => [{ t: 'mentalProtect', pct: 9999 }, { t: 'mentalGuard', pct: 9999 }] },
    { re: /メンタルの自然減少を無効/g, f: () => ({ t: 'mentalProtect', pct: 9999 }) },
    { re: /メンタルが0になってもメンタルダウンしなくな(?:る|り)/g, f: (m, pre) => ({ t: 'noDown', scope: sc(pre, 'section') }) },
    { re: new RegExp(`ボルテージPt\\.が(\\d+)秒ごとに${NUM}pt`, 'g'), f: (m, pre) => ({ t: 'voltPerSec', pt: +m[2] / +m[1], scope: sc(pre) }) },
    { re: new RegExp(`メンタルが1秒ごとに最大値の${NUM}%回復`, 'g'), f: (m, pre) => ({ t: 'mentalPerSec', pct: +m[1], scope: sc(pre) }) },
    { re: /APの上限値を([+-]\d+)/g, f: (m, pre) => ({ t: 'apMax', n: +m[1], scope: sc(pre) }) },
    { re: /ボルテージLv\.の上限値を([+-]\d+)/g, f: (m, pre) => ({ t: 'voltCap', n: +m[1], scope: sc(pre) }) },
    { re: /スペシャルアピール(?:、EXスペシャルアピール)?を再使用可能にする/g, f: (m, pre) => {
      const who = parseWho(pre.replace(/^.*[、。]/, '').replace(/(?:のメンバー)?の$/, ''));
      return { t: 'saReset', who };
    } },
    { re: /((?:AP|ボルテージLv\.|メンタル)(?:、(?:AP|ボルテージLv\.|メンタル))*)を無限に/g, f: (m, pre) => m[1].split('、')
      .map(w => ({ t: 'infinite', what: w === 'AP' ? 'ap' : w === 'メンタル' ? 'mental' : 'volt', scope: sc(pre) })) },
    { re: /メンタルの上限値を([+-]\d+)%?/g, f: (m, pre) => ({ t: 'mentalCap', pct: +m[1], scope: sc(pre) }) },
    // 「AカードをN種類(合計N枚)、Bカードを…山札に追加」のように複数種類を列挙する形
    { re: /((?:[^、。を]*?カード(?:《[^》]*》)?を\d+種類[（(]合計\d+枚[)）]、)+[^、。を]*?カード(?:《[^》]*》)?を\d+種類[（(]合計\d+枚[)）])(?:山札|山礼|デッキ)に追加/g, f: m => {
      const items = [...m[1].matchAll(/([^、。を]*?カード(?:《[^》]*》)?)を(\d+)種類[（(]合計(\d+)枚[)）]/g)]
        .map(x => opt.dress(x[1].replace(/^(?:さらに|この(?:ステージ|セクション)中)+/, ''), +x[2], +x[3]));
      return items.every(Boolean) ? items.flat() : null;
    } },
    { re: /([^、。を]*?)カード(?:追加)?(《[^》]*》|［[^］]*］[^を、。]*)?を(\d+)種類[（(]合計(\d+)枚[)）](?:山札|山礼|デッキ)に追加/g,
      f: m => opt.dress(m[1].replace(/^(?:さらに|この(?:ステージ|セクション)中)+/, '') + 'カード' + (m[2] || ''), +m[3], +m[4]) },
    { re: /(?<![^、。]カード)(《[^》]*》)を(\d+)種類[（(]合計(\d+)枚[)）](?:山札|山礼|デッキ)に追加/g, f: m => opt.dress(m[1], +m[2], +m[3]) },
    // 「カード」も《》も付かない名前（例：PoupéeenLotus/Kosuzu）
    { re: /([^、。を]+?)を(\d+)種類[（(]合計(\d+)枚[)）](?:山札|山礼|デッキ)に追加/g, f: m => opt.dress(m[1].replace(/^(?:さらに|この(?:ステージ|セクション)中)+/, ''), +m[2], +m[3]) },
    { re: /(デッキ内にある|デッキ内|デッキにある|デッキの|山札にある|手札にある|手札)の?([^。を]*?)消費AP(?:を)?-(\d+)((?:、[^、。を]+?のスキルの消費AP(?:を)?-\d+)*)/g, f: m => {
      const target = /^手札/.test(m[1]) ? 'hand' : m[1] === '山札にある' ? 'drawPile' : 'deck';
      const one = (mid, n) => {
        mid = mid.replace(/^全ての/, '');
        if (/このスキル/.test(mid)) return { t: 'selfCost', n, until: opt.selfUntil || 'use' };
        const core = mid.replace(/(?:の)?(?:全ての)?スキルの?$/, '').replace(/の$/, '');
        if (!core) return { t: 'blessing', n, target, who: null };
        const who = parseWho(core);
        return who ? { t: 'blessing', n, target, who } : null;
      };
      // 「Aの消費APを-1、Bのスキルの消費APを-2…」と並ぶ形
      const list = [one(m[2], +m[3]), ...[...(m[4] || '').matchAll(/、([^、。を]+?のスキルの)消費AP(?:を)?-(\d+)/g)].map(x => one(x[1], +x[2]))];
      return list.every(Boolean) ? list : null;
    } },
    { re: /このスキルの消費AP(?:を)?-(\d+)/g, f: m => ({ t: 'selfCost', n: +m[1], until: opt.selfUntil || 'use' }) },
    ...(opt.trait ? [{ re: /消費AP(?:を)?-(\d+)/g, f: m => ({ t: 'selfCost', n: +m[1], until: opt.selfUntil || 'use' }) }] : []),
    { re: new RegExp(`あらゆる(?:スキル)?の?(?:スキル)?効果(?:量|値)?を\\+?${NUM}%増幅`, 'g'), f: (m, pre) => {
      const w = whoBefore(pre.replace(/あらゆる$/, ''));
      const cs = countScope(pre, opt.scope);
      return { t: 'amplify', pct: +m[1], count: w.count ?? cs.count, scope: cs.scope, who: w.who };
    } },
    { re: BOOST_RE, f: (m, pre) => {
      const target = BOOST_TARGETS.find(([r]) => r.test(m[1]))[1];
      const w = whoBefore(pre);
      const cs = countScope(pre, opt.scope);
      return { t: 'boost', target, pct: +m[2], count: w.count ?? cs.count, scope: cs.scope, who: w.who };
    } },
  ];
}

// 解釈済み部分を除いた残りに、意味のある語が残っていないか
const FILLER = [
  /さらに/g, /この(?:ステージ|セクション)中/g, /(?:ステージ|セクション)中/g, /それぞれ/g, /\d+回の間/g, /次に使用する/g, /次に/g,
  /(?:[^、。]*?)(?:のメンバー)?(?:が(?:それぞれ\d+回の間)?使用する|の使用による)/g,
  /スキルのLvと.*?(?:高いほど|が高い).*?(?:増加|上昇)する/g, /。/g, /、/g, /する|させる|させ|され|し|る/g, /で|を|に|が|の|と|た|て|です/g,
  /あらゆる/g, /《[^》]*》/g, /[()（）]/g, /[+-]?\d+(?:\.\d+)?%?/g, /手札/g, /スキル/g, /ずつ|pt/g,
  new RegExp([...Object.keys(SHORT), ...FULL, ...Object.keys(UNITS), 'ドレスカード', 'メンバー'].sort((a, b) => b.length - a.length).join('|'), 'g'),
];
function residual(text) { let r = text; for (const f of FILLER) r = r.replace(f, ''); return r; }

/**
 * 効果テキスト → { effects, unparsed[], est }
 * opt: { scope:'hand'|'section'|..., trait:bool, selfUntil, dress(ref, kinds, total) }
 */
function parseEffects(text, opt = {}) {
  let src = normalize(text);
  const out = { effects: [], unparsed: [], est: false };
  if (!src) return out;
  // イミテーション（複数文にまたがる）を先に取り出す
  const imit = [];
  const absorbOf = what => /アトラクト/.test(what) ? 'attract' : /AP回復速度/.test(what) ? 'heatUp' : /AP回復/.test(what) ? 'ap'
    : /ボルテージ/.test(what) ? 'volt' : /ムード/.test(what) ? 'ambience' : /メンタル(?:リカバー|回復)/.test(what) ? 'mental'
    : /メンタルプロテクト/.test(what) ? 'protect' : /手札/.test(what) ? null : /ハート/.test(what) ? 'heart' : null;
  // 「Nセクションの間〜を吸収し、セクションが変わったとき吸収量のN倍を発動」する形
  src = src.replace(/カード(?:が)?ステージにセットされ、\d+セクションの間(?:獲得する)?(.+?)を吸収する。セクションが変わった(?:とき|時)、(?:このセクション(?:の間|中)、)?吸収した効果量の(\d+(?:\.\d+)?)倍の(.+?)を発動(?:し|、)?(.*?)、?捨札に移動する。?/g,
    (all, what, mult, what2, rest) => {
      const absorb = absorbOf(what);
      if (!absorb || absorbOf(what2) !== absorb) return all;
      const inner = parseEffects(rest.replace(/^、|(?:し|、)$/g, ''), { ...opt, scope: 'section' });
      imit.push({ t: 'imitation', absorb, cond: { type: 'sectionEnd' }, mult: +mult, scope: 'section', then: inner.effects });
      out.unparsed.push(...inner.unparsed);
      return `カードがステージにセットされ§${imit.length - 1}§。`;
    });
  src = src.replace(/カード(?:が)?ステージにセットされ、(.+?)を吸収する。(?:.+?)を(\d+(?:\.\d+)?)(%|個)?吸収したとき、(.+?)(?:し|、)?、?捨札に移動する。?/g,
    (all, what, n, unit, then) => {
      const absorb = absorbOf(what);
      if (!absorb) return all;
      const inner = parseEffects(then, opt);
      imit.push({ t: 'imitation', absorb, cond: { type: 'absorbed', amount: +n }, unit: unit === '個' ? 'hearts' : undefined, mult: 0, then: inner.effects });
      out.unparsed.push(...inner.unparsed);
      return `カードがステージにセットされ§${imit.length - 1}§。`;
    });
  const search = (() => {
    const m = src.match(/(?:この時|このとき)、?([^。]*?)をドローする確率(?:が)?(大幅)?アップ/);
    if (!m) return undefined;
    const who = parseWho(m[1].replace(/(?:のスキル|のカード)$/, ''));
    return who ? { who, strong: !!m[2] } : undefined;
  })();
  const R = rules({ ...opt, imit, search, dress: opt.dress || (() => null) });
  let lastCond = null;

  for (const sentence of src.split('。')) {
    if (!sentence) continue;
    if (/高いほど|が高い|に応じて|多いほど|少ないほど/.test(sentence.replace(/ボルテージLv\.に応じて最大ビートハート1024回分/g, ''))) out.est = true;
    // 条件で区切る（「それ以外のセクション」は直前の条件の否定）
    const segs = []; let last = 0, cond = null, m;
    COND_RE.lastIndex = 0;
    while ((m = COND_RE.exec(sentence))) {
      segs.push({ cond, text: sentence.slice(last, m.index) });
      cond = parseCond(m[1]) || { bad: m[1] };
      if (cond.k === 'else') cond = lastCond ? { k: 'not', c: lastCond } : { bad: m[1] };
      else if (!cond.bad) lastCond = cond;
      last = m.index + m[0].length;
    }
    segs.push({ cond, text: sentence.slice(last) });
    for (const seg of segs) {
      if (!seg.text) continue;
      if (seg.cond?.bad) { out.unparsed.push(seg.cond.bad + '…' + seg.text); continue; }
      const found = []; const taken = [];
      for (const r of R) {
        r.re.lastIndex = 0;
        let mm;
        while ((mm = r.re.exec(seg.text))) {
          const s = mm.index, e = s + mm[0].length;
          if (taken.some(([a, b]) => s < b && e > a)) { r.re.lastIndex = s + 1; continue; }
          const eff = r.f(mm, seg.text.slice(0, s));
          taken.push([s, e]);
          if (!eff) { out.unparsed.push(mm[0]); continue; }
          if (r.est) out.est = true;
          found.push([s, ...[].concat(eff).filter(x => x.t !== 'noop')]);
        }
      }
      found.sort((a, b) => a[0] - b[0]);
      const effs = found.flatMap(([, ...e]) => e);
      let rest = seg.text;
      for (const [a, b] of taken.sort((x, y) => y[0] - x[0])) rest = rest.slice(0, a) + '、' + rest.slice(b);
      if (residual(rest).length > 3) out.unparsed.push(seg.text);
      if (!effs.length) continue;
      out.effects.push(...(seg.cond ? [{ t: 'if', cond: seg.cond, then: effs }] : effs));
    }
  }
  return out;
}

/* ---------- 特性 ---------- */
// 「メイン効果が〇〇」の〇〇 → 効果の種類（engine の mainType と同じ表記）
const MAIN_KIND = {
  シャッフル: 'reshuffle', リシャッフル: 'reshuffle', ラブアトラクト: 'loveAttract', 獲得LOVE増加: 'loveAttract', ボルテージゲイン: 'voltGain',
  メンタルリカバー: 'mentalRecover', メンタル回復: 'mentalRecover', メンタルプロテクト: 'mentalProtect', メンタルガード: 'mentalGuard',
  イミテーション: 'imitation', ムード変化: 'ambience', アンビエンス: 'ambience', ハートキャプチャ: 'heartCapture', スキルハート獲得: 'heartCapture',
  ワイドハート: 'wideHeart', ヒートアップ: 'heatUp', APゲイン: 'apGain',
};
function mainKinds(s) {
  const list = s.split(/[、・]/).map(x => MAIN_KIND[x.replace(/効果$/, '')]);
  return list.every(Boolean) ? [...new Set(list)] : null;
}
function parseTraits(text, opt = {}) {
  const res = { traits: [], unparsed: [], est: false };
  const src = normalize(text);
  if (!src) return res;
  const fx = (t, o = {}) => { const r = parseEffects(t, { ...opt, ...o, trait: true }); res.unparsed.push(...r.unparsed); if (r.est) res.est = true; return r.effects; };
  const add = (tr) => { res.traits.push(tr); return true; };
  const cond = s => s ? parseCond(s.replace(/(?:の時|のとき|時|とき)$/, '')) : null;
  // 各パターン：一致しなければ undefined を返して次へ。一致したが読めない部分があれば false
  const P = [
    [/^[（(].*[)）]$|この特性で生成される|の(?:効果|性能)はスペシャルアピールで生成されるものと同|(?:スキル)?使用時にデッキから除外されない|をドローする確率(?:が)?(?:大幅)?アップ$/, () => true],
    [/^(?:このスキルを)?使用する(?:度|たび)に消費APが(?:低下する|(-\d+)される)$/, m => add({ t: 'costGrow', n: m[1] ? +m[1] : -1 })],
    [/^(?:この)?スキルを使用するたび、手札のこのスキルの消費APが増加する[(（]最大\+(\d+)[)）]$/, m => add({ t: 'costGrow', n: 1, max: +m[1] })],
    [/^(?:現在の)?残りメンタルが多いほど.*?スキル(?:の)?(?:消費)?AP(?:が)?(?:ダウン|減少する|増加する)[^0-9+-]*[（(]最大([+-]?\d+)[）)]$/, m => add({ t: 'costMental', n: +m[1] })],
    [/^.*?残りメンタルが多いほど.*?[（(]最大([+-]?\d+)[）)]$/, m => add({ t: 'costMental', n: +m[1] })],
    [/^このスキルを(\d+)回(?:発動|使用)(?:すると|した(?:とき|時))、(.*?)デッキから除外される$/, m => add({ t: 'limit', n: +m[1], effects: m[2] ? fx(m[2].replace(/(?:し|、)$/, '')) : [] })],
    [/^(?:N回)?このスキルを(?:発動|使用)(?:すると|した(?:とき|時))、(.*?)デッキから除外される$/, m => add({ t: 'limit', n: 1, effects: m[1] ? fx(m[1].replace(/(?:し|、)$/, '')) : [] })],
    [/^(\d+)回このスキルを(?:発動|使用)(?:すると|した(?:とき|時)|する(?:と|とき|時))、(.+)デッキから除外される$/, m => add({ t: 'limit', n: +m[1], effects: fx(m[2].replace(/(?:し|、)$/, '')) })],
    [/^.*?このスキルを(?:発動|使用)(?:すると|した(?:とき|時))、(.*?)デッキから除外される$/, m => add({ t: 'limit', n: 1, effects: m[1] ? fx(m[1].replace(/(?:し|、)$/, '')) : [] })],
    [/^このスキルを(\d+)回使用(?:する|した)(?:と|とき|時)、デッキから除外され(?:る)?(?:、(.+))?$/, m => add({ t: 'limit', n: +m[1], effects: m[2] ? fx(m[2]) : [] })],
    [/^このカードは(?:スキル)?使用時にデッキから除外される$/, () => add({ t: 'limit', n: 1 })],
    [/^(?:この)?スキル使用時、山札に戻(?:る|り)(?:、(.+))?$/, m => { add({ t: 'encore' }); return m[1] ? add({ t: 'onSelfPlay', effects: fx(m[1]) }) : true; }],
    [/^(.+?)以外(?:のメンバー)?のスキル使用時(?:に)?ドローされ(?:ない|ず)(?:、(.+))?$/, m => {
      const after = parseWho(m[1]); if (!after) return undefined;
      add({ t: 'noDraw', after });
      return m[2] ? one(m[2]) : true;
    }],
    [/^(?:(.+?)のスキル使用後以外(?:に|は)?)?ドローされ(?:ない|ず)(?:、(.+))?$/, m => {
      const after = m[1] ? parseWho(m[1]) : null;
      if (m[1] && !after) return false;
      add({ t: 'noDraw', after });
      return m[2] ? one(m[2]) : true;
    }],
    [/^(?:(.+?)で、?)?ハートを(\d+)個(?:回収|獲得)(?:したとき|した時|し)、(.+)$/, m => {
      const c = m[1] ? cond(m[1]) : null; if (m[1] && !c) return undefined;
      return add({ t: 'heartCollect', n: +m[2], cond: c, effects: fx(m[3]) });
    }, s => s.replace('手札にある状態で', '')],
    [/^(?:(.+?)で)?手札にある状態でセクションが変わ(?:る|った)(?:たび|時|とき)、(.+)$/, m => {
      const c = m[1] ? cond(m[1]) : null; if (m[1] && !c) return undefined;
      return add({ t: 'overSection', cond: c, effects: fx(m[2]) });
    }],
    [/^(.+?)のスキル(?:を)?使用(?:した)?(?:後|時|とき|際)、ドロー(?:され|させ)る確率が(大幅に)?増加(?:する)?(?:し、(.+))?$/, m => {
      const who = parseWho(m[1]); if (!who) return undefined;
      add({ t: 'chain', who, strong: !!m[2] });
      return m[3] ? one(m[3]) : true;
    }],
    [/^メイン効果が(.+?)のスキルを使用した(?:とき|時|後)、ドローされる確率が(大幅に)?増加(?:する)?$/, m => {
      const kinds = mainKinds(m[1]); return kinds ? add({ t: 'chainMain', kinds, strong: !!m[2] }) : undefined;
    }],
    [/^(?:Feverを除く)?(\d+)(?:～(\d+))?セクション目でドローされる確率が(大幅に)?増加(し、それ以外のセクションのときドローされない)?/, m => {
      const c = m[2] ? { k: 'sectionRange', a: +m[1], b: +m[2] } : { k: 'section', n: +m[1] };
      add({ t: 'favorite', cond: c, strong: !!m[3] });
      if (m[4]) add({ t: 'noDraw', allow: c });
      return true;
    }],
    [/^フィーバーセクションでドローされる確率が(大幅に)?増加/, m => add({ t: 'favorite', cond: { k: 'fever' }, strong: !!m[1] })],
    [/^初期手札に加わる確率が(?:大幅に)?増加/, () => add({ t: 'favoriteStart' })],
    [/^このスキルを使用する(?:たび|度)、(.+)$/, m => add({ t: 'onSelfPlay', effects: fx(m[1]) })],
    [/^(?:手札にある(?:状態|間)で?、?)?(.+?)のスキルを使用(?:する(?:たび|度)|した(?:時|とき|際))、(.+)$/, m => {
      let who = parseWho(m[1]), c = null;
      // 「ムードが〜で〇〇のスキルを使用したとき」のように条件が付く形
      if (!who) { const k = m[1].lastIndexOf('で'); if (k > 0 && (c = cond(m[1].slice(0, k)))) who = parseWho(m[1].slice(k + 1)); }
      return who ? add({ t: 'onMemberPlay', who, cond: c, effects: fx(m[2]) }) : undefined;
    }],
    [/^(?:(.+?)のとき、)?手札にある(.+?)の(?:スキル|カード)1枚につき、(?:手札の)?このスキルの消費AP-(\d+)$/, m => {
      const c = m[1] ? cond(m[1]) : null; if (m[1] && !c) return undefined;
      const who = parseWho(m[2]); return who ? add({ t: 'costPerHand', who, cond: c, n: -m[3] }) : undefined;
    }],
    [/^手札にあるメイン効果に(.+?)効果を持つスキル1枚につき、(?:手札の)?このスキルの消費AP-(\d+)$/, m => {
      const kinds = mainKinds(m[1]); return kinds ? add({ t: 'costPerHand', kinds, n: -m[2] }) : undefined;
    }],
    [/^(?:手札にある(?:状態|間)で?、?)?(.+?)(で手札にある間|の間|のとき|の時)、(?:手札の)?(?:このスキルの)?消費AP(?:を)?-(\d+)(?:する)?(?:(?:し|、)(.+))?$/, m => {
      const c = cond(m[1]); if (!c) return undefined;
      add({ t: 'costCond', cond: c, n: -m[3] });
      if (!m[4]) return true;
      // 「〜で手札にある間、消費AP-Nし、手札上限+N」は手札にある間の効果
      return m[2] === 'で手札にある間' ? add({ t: 'whileInHand', cond: c, effects: fx(m[4], { scope: 'hand' }) }) : one(m[4]);
    }],
    [/^(?:この)?スキル(?:を)?使用時(?:(\d+)回まで)?、?(?:(\d+)回まで)?(.+?)(?:[（(]ステージ中、(\d+)回まで発動[)）])?$/, m => {
      const max = m[1] || m[2] || m[4];
      return add({ t: 'onSelfPlay', max: max ? +max : undefined, effects: fx(m[3]) });
    }],
    [/^(.+?)でスキル(?:を)?使用(?:時|した(?:とき|時))、(.+)$/, m => {
      const c = cond(m[1]); return c ? add({ t: 'onSelfPlay', cond: c, effects: fx(m[2]) }) : undefined;
    }],
    [/^(?:(.+?)で)?このスキルを(?:(\d+)回)?使用し(?:た|て)(?:とき|時)、(.+)$/, m => {
      if (/回使用し/.test(m[3])) return undefined;
      const c = m[1] ? cond(m[1]) : null; if (m[1] && !c) return undefined;
      return add({ t: 'onSelfPlay', cond: c, nth: m[2] ? +m[2] : undefined, effects: fx(m[3]) });
    }],
    [/^ドローしたセクションの間、(.+)$/, m => add({ t: 'onDraw', effects: fx(m[1], { selfUntil: 'section', scope: 'section' }) })],
    [/^(?:(.+?)(?:で|に|の時に|のときに))?ドロー(?:した|する)(?:時|とき|際|と)?、?(.+)$/, m => {
      const c = m[1] ? cond(m[1].replace(/(?:の時|のとき)$/, '')) : null; if (m[1] && !c) return false;
      return add({ t: 'onDraw', cond: c, effects: fx(m[2]) });
    }],
    [/^手札にある間、(.+)$/, m => add({ t: 'whileInHand', effects: fx(m[1], { scope: 'hand' }) })],
  ];
  function one(s) {
    s = s.replace(/^(?:さらに|また、?)/, '');
    if (!s) return true;
    for (const [re, f, pre] of P) {
      const m = (pre ? pre(s) : s).match(re);
      if (!m) continue;
      const r = f(m);
      if (r !== undefined) return r;
    }
    return false;
  }
  for (const s of src.split('。')) {
    if (!s || one(s)) continue;
    // 条件で始まる文は直前の特性の続き（「〜のとき、…」）として扱う
    const prev = res.traits.at(-1);
    COND_RE.lastIndex = 0;
    const cm = COND_RE.exec(s.replace(/^さらに/, ''));
    if (prev?.effects && cm && cm.index === 0) { prev.effects.push(...fx(s)); continue; }
    res.unparsed.push(s);
  }
  // 中身が空の特性（効果を1つも読めなかった）は除く
  res.traits = res.traits.filter(t => !('effects' in t) || t.effects.length || ['limit'].includes(t.t));
  return res;
}

/* ---------- カード ---------- */
const RARITY_ORDER = ['LR', 'UR', 'mUR', 'SR', 'mSR', 'BR', 'R', 'DR'];
function accKey(s) { return normalize(s).replace(/\s*-\s*.*$/, '').replace(/[!\[\]［］《》]/g, '').replace(/^ドレス(?!カード)/, 'ドレスカード'); }
// 表記ゆれ用（「ドレスカード - 17th Birthday」と「《17thBirthday》」など）
function accLoose(s) { return normalize(s).replace(/[!\[\]［］《》\-]/g, '').replace(/^ドレス(?:カード)?/, '').replace(/カード$/, ''); }

function buildCards(raw, ov = {}) {
  const db = {}, list = [];
  const report = { cards: 0, skillOk: 0, saOk: 0, traitOk: 0, allOk: 0, est: 0, tokens: 0 };
  for (const r of raw) {
    const d = r.detail || {};
    const members = String(r.characterName || '').split(/[＆&]/).map(s => s.trim()).filter(Boolean);
    const special = members.length !== 1 || !FULL.has(members[0]) || members[0] === '大賀美沙知';
    const id = 'c' + r.id;
    const mood = MOOD[d.favoriteMode] || 'neutral';
    // 付属トークン（ドレス等）
    const accs = (r.accessories || []).map(a => ({ a, id: `${id}-a${a.id}`, key: accKey(a.name) }));
    const dress = (ref, kinds, total) => {
      const key = accKey(ref);
      let hit = accs.filter(x => x.key.startsWith(key) || key.startsWith(x.key));
      if (!hit.length) { const lk = accLoose(ref); hit = lk ? accs.filter(x => accLoose(x.a.name) === lk) : []; }
      if (!hit.length) return null;
      const use = hit.slice(0, Math.max(1, kinds));
      return use.map((x, i) => ({ t: 'dress', card: x.id, count: Math.floor(total / use.length) + (i < total % use.length ? 1 : 0), to: 'drawRandom' }));
    };
    const opt = { dress };
    const sk = parseEffects(d.skillEffect, opt);
    const hasSa = !!(d.specialAppealName || d.specialAppealEffect);
    const sa = hasSa ? parseEffects(d.specialAppealEffect, opt) : null;
    const tr = parseTraits(d.traitEffect, opt);
    const o = ov.cards?.[r.id] || {};
    const def = {
      id, srcId: r.id, name: r.cardName, rarity: r.rarity, limited: r.limited, member: members[0], members, special,
      mood, style: STYLE[r.styleType] || 'trickster', cost: o.cost ?? (parseInt(d.skillAp, 10) || 0),
      appeal: { smile: +d.smileMaxLevel || 0, pure: +d.pureMaxLevel || 0, cool: +d.coolMaxLevel || 0 },
      mental: +d.mentalMaxLevel || 0,
      image: d.awakeAfterUrl || d.awakeBeforeUrl || '',
      skill: { name: d.skillName, text: d.skillEffect || '', effects: o.skill ?? sk.effects, unparsed: o.skill ? [] : sk.unparsed, est: !o.skill && sk.est },
      sa: hasSa ? { name: d.specialAppealName, text: d.specialAppealEffect || '', cost: parseInt(d.specialAppealAp, 10) || 0,
        effects: o.sa ?? sa.effects, unparsed: o.sa ? [] : sa.unparsed, est: !o.sa && sa.est } : null,
      traitName: d.traitName || '', traitText: d.traitEffect || '',
      traits: o.traits ?? tr.traits, traitUnparsed: o.traits ? [] : tr.unparsed,
      tokens: accs.map(x => x.id),
    };
    db[id] = def; list.push(def);
    report.cards++;
    if (!def.skill.unparsed.length) report.skillOk++;
    if (!def.sa || !def.sa.unparsed.length) report.saOk++;
    if (!def.traitUnparsed.length) report.traitOk++;
    if (!def.skill.unparsed.length && (!def.sa || !def.sa.unparsed.length) && !def.traitUnparsed.length) report.allOk++;
    if (def.skill.est || def.sa?.est) report.est++;
    for (const x of accs) {
      const a = x.a;
      const ae = parseEffects(a.effect, opt), at = parseTraits(a.traitEffect, opt);
      const name = String(a.name).replace(/\s*-\s*.*$/, '');
      db[x.id] = {
        id: x.id, srcId: r.id, name: a.name, rarity: 'TOKEN', member: null, members: [], token: true,
        tokenKind: /ドレス/.test(a.name) ? 'dress' : 'token', tokenName: name.replace(/[《］].*$/, ''),
        mood, style: def.style, cost: parseInt(a.ap, 10) || 0, appeal: {}, mental: 0, image: '',
        skill: { name: a.name, text: a.effect || '', effects: ae.effects, unparsed: ae.unparsed, est: ae.est }, sa: null,
        traitName: a.traitName || '', traitText: a.traitEffect || '', traits: at.traits, traitUnparsed: at.unparsed,
      };
      report.tokens++;
    }
  }
  return { db, list, report };
}

/* ---------- 楽曲 ---------- */
const DEFAULT_SECTION_BARS = 16;
// "0 → 0(9小節) → +35(8小節)"：値(長さ) の列。長さの無い値はその時点の初期値
function parseProgression(p) {
  const s = normalize(p).replace(/\*\d+/g, '');
  if (!s || /^-+$/.test(s)) return null;
  const steps = []; let bars = 0, prev = 0, m;
  const re = /([+-]?\d+(?:\.\d+)?|※)(?:\((\d+(?:\.\d+)?)(小節|拍)\))?/g;
  while ((m = re.exec(s))) {
    const v = m[1] === '※' ? prev : +m[1];
    const len = m[2] ? (+m[2]) / (m[3] === '拍' ? 4 : 1) : 0;
    steps.push([bars, Math.max(-100, Math.min(100, v))]);
    bars += len; prev = v;
  }
  return bars > 0 ? { bars, steps } : null;
}
function expandSingers(str, term) {
  const out = new Set();
  for (const tok of normalize(str).split(/[,、]/)) {
    const t = tok.replace(/Edel Note/, 'EdelNote');
    if (UNITS[t]) UNITS[t].forEach(m => out.add(m));
    else if (SHORT[t]) out.add(SHORT[t]);
    else if (FULL.has(t)) out.add(t);
  }
  return [...out];
}
function buildSongs(raw, ov = {}) {
  const songs = [];
  for (const r of raw) {
    if (!r || !r.songName) continue;
    const term = termOfCategory(r.category || '');
    const o = ov.songs?.[r.songName] || {};
    const bpm = o.bpm ?? ov.defaultBpm ?? 150;
    const barSec = 240 / bpm;
    const secs = [...(r.moodProgressions || [])].sort((a, b) => a.sectionOrder - b.sectionOrder);
    let cum = 0, estimated = false; const sections = [], mood = [];
    for (const x of secs) {
      const fever = /フィーバー|Fever/i.test(x.section);
      const pr = parseProgression(x.progression);
      if (!pr) estimated = true;
      const bars = o.sectionBars?.[x.section] ?? (pr ? pr.bars : DEFAULT_SECTION_BARS);
      const start = cum * barSec;
      for (const [b, v] of pr ? pr.steps : [[0, 0]]) mood.push([start + b * barSec, v]);
      sections.push({ name: fever ? 'フィーバー' : `セクション${x.section}`, no: fever ? null : parseInt(x.section, 10) || null, fever,
        bars, start, end: (cum + bars) * barSec, effects: [], estimated: !pr, progression: x.progression });
      cum += bars;
    }
    if (!sections.length) { sections.push({ name: 'セクション1', no: 1, fever: false, bars: 64, start: 0, end: 64 * barSec, effects: [], estimated: true }); cum = 64; estimated = true; }
    const participants = expandSingers(r.participations || r.singers || '', term);
    const center = r.centerCharacter;
    songs.push({
      id: 's' + r.id, srcId: r.id, name: r.songName, category: r.category, term, attr: ATTR[r.attribute] || 'smile',
      bpm, bpmEstimated: o.bpm == null, bars: cum, duration: cum * barSec, center,
      singers: participants.length ? participants : [center], mood, sections, estimated,
      mentalDrain: o.mentalDrain, stars: o.stars || null, image: r.jacketImageUrl || '', analyzer: r.liveAnalyzerImageUrl || '',
    });
  }
  return songs;
}

return { SHORT, UNITS, TERM_MEMBERS, DECK_RULE, RARITY_ORDER, termOfCategory, normalize, parseCond, parseWho, parseEffects, parseTraits, parseProgression, buildCards, buildSongs };
})();
if (typeof module !== 'undefined') module.exports = LLLL;
