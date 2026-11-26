/* =====================================================================
 *  手動上書き（DataSource の JSON を変えずに補正する）
 *  ・songs: 楽曲名ごとに bpm / mentalDrain（1曲で減るメンタルの最大値比）/ stars（☆1〜3のLOVE）/
 *           sectionBars（{ '1': 16, 'フィーバー': 20 } のように小節数を上書き）
 *  ・cards: cards.json の id ごとに cost / skill / sa / traits を効果DSL（docs/spec.md）で上書き
 * ===================================================================== */
window.LLLL_OVERRIDES = {
  defaultBpm: 150,
  songs: {
    // 'Dream Believers': { bpm: 180 },
  },
  cards: {
    // 187: { skill: [{ t: 'heartCapture', beats: 13 }, { t: 'if', cond: { k: 'mood', side: 'happy', min: 1 }, then: [{ t: 'wideHeart', n: 103, scope: 'stage' }] }] },
  },
};
