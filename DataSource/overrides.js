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
  //   1: {
  //     cost: 0,
  //     skill: {
  //       name: "なし",
  //       text: "効果なし",
  //       effects: [
  //         // {
  //         //     "t": "wideHeart",
  //         //     "n": 9999900,
  //         //     "scope": "stage"
  //         // },
  //         // {
  //         //     "t": "voltGain",
  //         //     "pt": 999999
  //         // },
  //         // {
  //         //     "t": "loveAttract",
  //         //     "pct": 9999999,
  //         //     "scope": "stage"
  //         // },
  //         // {
  //         //     "t": "handLimit",
  //         //     "n": 9,
  //         //     "scope": "stage"
  //         // },
  //       ],
  //     },
  //     sa: {
  //       name: "なし",
  //       text: "効果なし",
  //       cost: 0,
  //       effects: [],
  //     },
  //     traitName: "フラワー！",
  //     traitText: "ハートを1個獲得した時、このステージ中、ハート上限を+9999999する。さらにボルテージPt.を+999999し、このステージ中、獲得するLOVEを+9999999%し、手札をリセットシャッフルする。",
  //     traits: [
  //       {
  //           "t": "heartCollect",
  //           "n": 1,
  //           "cond": null,
  //           "effects": [
  //               // {
  //               //     "t": "wideHeart",
  //               //     "n": 9999999,
  //               //     "scope": "stage"
  //               // },
  //               {
  //                   "t": "voltGain",
  //                   "pt": 99999
  //               },
  //               // {
  //               //     "t": "loveAttract",
  //               //     "pct": 9999999,
  //               //     "scope": "stage"
  //               // },
  //               // {
  //               //     "t": "handLimit",
  //               //     "n": 9,
  //               //     "scope": "stage"
  //               // },
  //               {
  //                   "t": "reshuffle"
  //               }
  //           ]
  //       },
  //       {
  //           "t": "onDraw",
  //           "cond": null,
  //           "effects": [
  //               {
  //                   "t": "heartCapture",
  //                   "beats": 99
  //               }
  //           ]
  //       }
  //     ],
  //   }
  },
};
