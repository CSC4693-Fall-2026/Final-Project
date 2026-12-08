// ============================================================================
// ALL PAGE TEXT FOR THE SPLITS PAGE LIVES IN THIS FILE.
// PLACEHOLDER WORDING ONLY: Sean will rewrite every line in his own words
// (class AI policy). Numbers are passed in from splits.js (object N), so the
// wording can change without touching any calculation.
// Helpers available inside each function: pct(x) -> "56%", k(x) -> "$72k".
// ============================================================================
const CAPTIONS = {
  // ---- Page header -------------------------------------------------------
  kicker: "How the gap changes by split",
  title: "UC or CSU, field, campus: where do grads get closest to their professors?",
  intro: "Each comparison pairs a campus's bachelor's grads with tenure-track professors in the same field at the same campus. Scroll to split the gap three ways.",

  // ---- Section S: how we measure the gap (defines "pay share") -----------
  sHeading: "How we measure the gap",
  sIntro: "Before splitting the gap, here is the one number we use to measure it.",
  S: {
    onePair: (N, pct, k) => `Start with one department. At <b>${N.S.ex.c}</b>, the typical (median) tenure-track professor in ${N.short(N.S.ex.d)} is paid <b class="num">${k(N.S.ex.fg)}</b> a year. That department's graduates, five years out, earn <b class="num">${k(N.S.ex.g5)}</b>.`,
    formula: (N, pct, k) => `Divide the two and you get the <b>pay share</b>: grads' median pay ÷ their own professors' median pay. Here, <span class="num">${k(N.S.ex.g5)} ÷ ${k(N.S.ex.fg)}</span> = <b class="num">${pct(N.S.ex.r5)}</b>. These grads earn ${pct(N.S.ex.r5)} of what their professors make.`,
    scale: (N, pct, k) => `At 100%, grads earn as much as their professors. Above 100%, they out-earn them: ${N.short(N.S.ex2.d)} grads at ${N.S.ex2.c} reach <b class="num">${pct(N.S.ex2.r5)}</b>.`,
    allPairs: (N, pct, k) => `Every campus and field gets its own pay share: <b>${N.S.pairs}</b> pairs in all, each with at least 5 tenure-track professors and 20 grads with earnings. The typical (median) pair is <b class="num">${pct(N.med5)}</b>. This is the number we split by system, field and campus.`,
  },

  // ---- Section A: UC vs CSU ---------------------------------------------
  aHeading: "UC vs CSU",
  aIntro: "Start with the two systems.",
  A: {
    profPay: (N, pct, k) => `Start with dollars. The typical (median) tenure-track professor in a CSU department is paid <b class="num">${k(N.sys.CSU.fg)}</b> a year. In a UC department, <b class="num">${k(N.sys.UC.fg)}</b>.`,
    gradPay: (N, pct, k) => `Their grads earn less five years out: <b class="num">${k(N.sys.CSU.g5)}</b> for CSU grads, <b class="num">${k(N.sys.UC.g5)}</b> for UC grads. UC grads earn more, but UC professors are paid far more.`,
    share1: (N, pct, k) => `Now the pay share. One year out, the typical CSU pair is at <b class="num">${pct(N.sys.CSU.s1)}</b> of professors' pay. The typical UC pair is at <b class="num">${pct(N.sys.UC.s1)}</b>.`,
    share5: (N, pct, k) => `Five years out, the CSU pay share reaches <b class="num">${pct(N.sys.CSU.s5)}</b>. UC reaches <b class="num">${pct(N.sys.UC.s5)}</b>, about <b class="num">${k(N.sys.UC.gap5)}</b> short of their professors, against <b class="num">${k(N.sys.CSU.gap5)}</b> at CSU.`,
    byField: (N, pct, k) => `It isn't one field pulling the average. CSU grads are closer to their professors in <b>${N.csuAhead} of ${N.nFields}</b> fields.`,
    biggest: (N, pct, k) => `The difference is biggest in <b>${N.short(N.first)}</b>: <b class="num">${pct(N.byField[N.first].CSU.s5)}</b> at CSU vs <b class="num">${pct(N.byField[N.first].UC.s5)}</b> at UC.`,
    closest: (N, pct, k) => `<b>${N.short(N.last)}</b> is the closest: <b class="num">${pct(N.byField[N.last].CSU.s5)}</b> vs <b class="num">${pct(N.byField[N.last].UC.s5)}</b>.`,
  },

  // ---- Section B: departments / fields ----------------------------------
  bHeading: "By field",
  bIntro: "Every dot is one campus's grads in one field, compared with that campus's professors in the same field.",
  B: {
    year1: (N, pct, k) => `One year after graduating, grads earn from <b class="num">${pct(N.fieldLo1.s1)}</b> of their professors' pay (${N.short(N.fieldLo1.d)}) to <b class="num">${pct(N.fieldHi1.s1)}</b> (${N.short(N.fieldHi1.d)}). Across every campus and field, the typical (median) pay share is <b class="num">${pct(N.med1)}</b>.`,
    year5: (N, pct, k) => `Five years out, every field moves right: from <b class="num">${pct(N.fieldLo.share)}</b> (${N.short(N.fieldLo.d)}) to <b class="num">${pct(N.fieldHi.share)}</b> (${N.short(N.fieldHi.d)}). The typical (median) campus and field reaches <b class="num">${pct(N.med5)}</b>.`,
    outEarn: (N, pct, k) => `Some grads do out-earn their professors. In <b>Computer Science</b>, grads at <b>${N.out.length}</b> campuses earn more than their own professors after five years: ${N.out.map(r => `${r.c} (<span class="num">${pct(r.r5)}</span>)`).join(", ")}.`,
    lowest: (N, pct, k) => `The widest gaps: ${N.low.map(r => `<b>${r.c}</b> ${N.short(r.d)} grads earn <b class="num">${pct(r.r5)}</b> of their professors' pay`).join("; ")}.`,
    dollars: (N, pct, k) => `Now in dollars. Each dot is one campus's grads five years out; each ring is the same campus's professors. <b>${N.short(N.facTopField.d)}</b> professors are paid the most (median <b class="num">${k(N.facTopField.fg)}</b>), while <b>${N.short(N.gradTopField.d)}</b> grads earn the most (<b class="num">${k(N.gradTopField.g5)}</b>).` +
      (N.facTopField.d === N.fieldLo.d ? ` ${N.short(N.fieldLo.d)} has both the best-paid professors and the lowest pay share (<span class="num">${pct(N.fieldLo.share)}</span>).` : ""),
    pick: (N, pct, k) => `<p>How does your field compare? Each row is one campus: grads' pay grows from year 1 to year 5, and the dashed line is what is left to reach their professors.</p><div class="explore"><label for="fieldPick">Field </label><select id="fieldPick"></select></div><div id="fieldTable" class="mini"></div>`,
    // text inside the field picker card; f = the chosen field's numbers
    pickSummary: (f, pct, k) => `${f.pairs} campuses. Typical pay share at 5 years: <b class="num">${pct(f.s5)}</b> (range <span class="num">${pct(f.min)}</span> to <span class="num">${pct(f.max)}</span>). Professors <span class="num">${k(f.fg)}</span>, grads <span class="num">${k(f.g5)}</span>.`,
  },
  provisionalMark: "†",

  // ---- Section C: campuses -----------------------------------------------
  cHeading: "By campus",
  cIntro: "Each campus's pay share is the typical (median) pay share across its fields.",
  C: {
    rank: (N, pct, k) => `Ranked by pay share, campuses run from <b class="num">${pct(N.camTop.share)}</b> at ${N.camTop.c} down to <b class="num">${pct(N.camBot.share)}</b> at ${N.camBot.c}.`,
    system: (N, pct, k) => N.clean
      ? `Color by system and the ranking splits cleanly: all <b>${N.nUC}</b> UC campuses sit below every CSU campus.`
      : `Color by system and UC campuses fill the bottom of the ranking: only <b>${N.csuBelowBestUC}</b> CSU campus${N.csuBelowBestUC === 1 ? "" : "es"} ranks below the best UC.`,
    edges: (N, pct, k) => (N.clean
      ? `The best UC, ${N.ucBest.c} (<span class="num">${pct(N.ucBest.share)}</span>), is still below the lowest CSU, ${N.csuWorst.c} (<span class="num">${pct(N.csuWorst.share)}</span>).`
      : `The two systems barely overlap: the best UC, ${N.ucBest.c} (<span class="num">${(N.ucBest.share * 100).toFixed(1)}%</span>), only just passes the lowest CSU, ${N.csuWorst.c} (<span class="num">${(N.csuWorst.share * 100).toFixed(1)}%</span>).`)
      + ` A campus's rank also depends on which fields it teaches; * marks campuses with fewer than 3 fields.`,
    dollars: (N, pct, k) => `The same campuses in dollars. UC campuses pay professors the most, led by ${N.topFac.c} at <b class="num">${k(N.topFac.fg)}</b>. The highest-paid grads come from ${N.topGrad.c} (<b class="num">${k(N.topGrad.g5)}</b> after five years).`,
    pick: (N, pct, k) => `<p>How does your campus compare?</p><div class="explore"><label for="campusPick">Campus </label><select id="campusPick"></select></div><div id="campusTable" class="mini"></div>`,
  },
  pickPrompt: "Choose a campus",

  // ---- Notes and sources ---------------------------------------------------
  notesHeading: "Notes",
  caveats: [
    "Grads: College Scorecard, class of 2017-18, bachelor's programs only, median earnings 1 and 5 years after graduating in 2024 dollars. Scorecard covers only students who received federal (Title IV) aid, and about 62-64% of program earnings are suppressed for privacy.",
    "Professors: tenure-track faculty in the same field and campus, 2024 gross pay (Transparent California). CSU faculty records cover roughly 65% of official counts.",
    "Grads are measured early in their careers; professors are mid- or late-career. The pay share compares the two, it does not say who is better paid at the same stage.",
    "Pay share = grads' median pay ÷ their professors' median pay, for one campus and field. Summaries are the median of those pair shares. A pair needs at least 5 tenure-track faculty and 20 grads with earnings.",
        "We grouped departments and degree programs into broad fields to compare campuses that use different department names. Fields marked † have some grouping differences: electrical and computer engineering falls under Computer Science for most faculty but Engineering for graduates. Social work falls under Public Administration & Law for faculty but Social Sciences for graduates. These differences can affect the pay comparisons.",
    "UC vs CSU uses only the fields with pairs in both systems. Education has CSU pairs only, so it appears in By field and By campus but not in UC vs CSU. Architecture, Public Administration & Law and Other are not compared (too few campuses or mixed programs), and health programs have no department in the frozen data.",
  ],
  tableSummary: "Show the data table",
};
