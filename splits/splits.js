// Splits page: UC vs CSU, by field, by campus.
// Reads GAP (data.js) and CAPTIONS (captions.js). All numbers shown on the page are computed here.
(function () {
"use strict";

// ---------------------------------------------------------------- constants
const SYS = ["CSU", "UC"], COL = { CSU: "#6250d6", UC: "#eb6834" }, NEUTRAL = "#8a8a8a";
const SHORT = {
  "Science & Mathematics": "Science & Math", "Agriculture, Food & Animal": "Agriculture",
  "Humanities & Languages": "Humanities", "Business, Economics & Finance": "Business",
  "Social Sciences & Communication": "Social Sciences", "Computer Science": "Computer Science", "Engineering": "Engineering",
  "Education": "Education",
};
// Fields where the frozen buckets still put the same subject in different fields on the two sides:
// electrical & computer engineering (faculty mostly Computer Science, students Engineering) and
// social work (faculty Public Administration & Law, students Social Sciences).
const PROVISIONAL = new Set(["Computer Science", "Engineering", "Social Sciences & Communication"]);
const THIN = new Set(["Agriculture, Food & Animal"]);
const pct = d3.format(".0%"), k = v => "$" + Math.round(v / 1000) + "k";
const short = d => SHORT[d] || d;
const fieldLabel = d => short(d) + (PROVISIONAL.has(d) ? " " + CAPTIONS.provisionalMark : "");
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const dur = animate => (animate && !reduced() ? 750 : 0);

// ---------------------------------------------------------------- numbers
// Share = grads' pay / professors' gross pay for one campus + field pair.
// Every summary share is the MEDIAN of pair shares (same rule as the field growth story).
const rows = GAP.map(r => Object.assign({}, r, { r1: r.g1 != null ? r.g1 / r.fg : null, r5: r.g5 / r.fg }));
function summ(rs) {
  const w1 = rs.filter(r => r.r1 != null);
  return {
    n: new Set(rs.map(r => r.c)).size, pairs: rs.length,
    fg: d3.median(rs, r => r.fg), g1: d3.median(w1, r => r.g1), g5: d3.median(rs, r => r.g5),
    s1: d3.median(w1, r => r.r1), s5: d3.median(rs, r => r.r5), gap5: d3.median(rs, r => r.fg - r.g5),
  };
}
const N = { short };
const depts = Array.from(new Set(rows.map(r => r.d)));
// UC vs CSU only uses fields that have pairs in BOTH systems (Education has CSU pairs only),
// so the two systems are compared on the same fields.
const bothDepts = depts.filter(d => SYS.every(s => rows.some(r => r.s === s && r.d === d)));
const rowsA = rows.filter(r => bothDepts.includes(r.d));
N.sys = Object.fromEntries(SYS.map(s => [s, summ(rowsA.filter(r => r.s === s))]));
N.byField = Object.fromEntries(bothDepts.map(d => [d, Object.fromEntries(SYS.map(s => [s, summ(rows.filter(r => r.s === s && r.d === d))]))]));
N.order = bothDepts.slice().sort((a, b) => (N.byField[b].CSU.s5 - N.byField[b].UC.s5) - (N.byField[a].CSU.s5 - N.byField[a].UC.s5));
N.first = N.order[0]; N.last = N.order[N.order.length - 1]; N.nFields = N.order.length;
N.csuAhead = N.order.filter(d => N.byField[d].CSU.s5 > N.byField[d].UC.s5).length;

N.fields = depts.map(d => Object.assign({ d }, summ(rows.filter(r => r.d === d)))).sort((a, b) => b.s5 - a.s5);
N.fields.forEach(f => { f.share = f.s5; });
N.fieldHi = N.fields[0]; N.fieldLo = N.fields[N.fields.length - 1];
N.fieldHi1 = d3.greatest(N.fields, f => f.s1); N.fieldLo1 = d3.least(N.fields, f => f.s1);
N.facTopField = d3.greatest(N.fields, f => f.fg); N.gradTopField = d3.greatest(N.fields, f => f.g5);
N.fields.forEach(f => { const rs = rows.filter(r => r.d === f.d); f.min = d3.min(rs, r => r.r5); f.max = d3.max(rs, r => r.r5); f.rows = rs; });
N.med1 = d3.median(rows.filter(r => r.r1 != null), r => r.r1); N.med5 = d3.median(rows, r => r.r5);
N.out = rows.filter(r => r.r5 >= 1).sort((a, b) => b.r5 - a.r5);
N.low = rows.slice().sort((a, b) => a.r5 - b.r5).slice(0, 2);
// "How we measure the gap": one typical worked example and one above 100%.
// Falls back to the pair closest to the median / the highest pair if a named one is missing after a data refresh.
const findPair = (campus, field) => rows.find(r => r.c === campus && r.d === field);
N.S = {
  ex: findPair("San Diego State", "Social Sciences & Communication") || d3.least(rows, r => Math.abs(r.r5 - N.med5)),
  ex2: findPair("Cal Poly San Luis Obispo", "Computer Science") || N.out[0] || d3.greatest(rows, r => r.r5),
  pairs: rows.length,
};

N.campuses = d3.groups(rows, r => r.s + "|" + r.c).map(([, rs]) => ({
  s: rs[0].s, c: rs[0].c, share: d3.median(rs, r => r.r5), fg: d3.median(rs, r => r.fg), g5: d3.median(rs, r => r.g5), nf: rs.length, rows: rs,
})).sort((a, b) => b.share - a.share);
N.camTop = N.campuses[0]; N.camBot = N.campuses[N.campuses.length - 1];
const ucC = N.campuses.filter(c => c.s === "UC"), csuC = N.campuses.filter(c => c.s === "CSU");
N.nUC = ucC.length;
N.ucBest = d3.greatest(ucC, c => c.share); N.csuWorst = d3.least(csuC, c => c.share);
N.clean = N.ucBest.share < N.csuWorst.share;
N.csuBelowBestUC = csuC.filter(c => c.share < N.ucBest.share).length;
N.topFac = d3.greatest(N.campuses, c => c.fg); N.topGrad = d3.greatest(N.campuses, c => c.g5);
N.lowGrad = d3.least(N.campuses, c => c.g5); N.lowFac = d3.least(N.campuses, c => c.fg);

// ---------------------------------------------------------------- helpers
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const tt = document.getElementById("tt");
const trow = (l, v) => { const r = el("div", "row"); r.append(el("span", null, l), el("b", null, v)); return r; };
const big = (v, sub) => { const b = el("div", "big", v + " "); b.appendChild(el("small", null, sub)); return b; };
function tip(ev, nodes) {
  tt.replaceChildren(...nodes); tt.style.opacity = 1;
  const w = tt.offsetWidth, h = tt.offsetHeight; let xx = ev.clientX + 14, yy = ev.clientY - h - 12;
  if (xx + w > innerWidth - 8) xx = ev.clientX - w - 14; if (xx < 8) xx = 8; if (yy < 8) yy = ev.clientY + 18;
  tt.style.left = xx + "px"; tt.style.top = yy + "px";
}
const hideTip = () => { tt.style.opacity = 0; };
// nearest-point hover over a list of {x, y, on, show(ev)} targets
function nearestHover(svg, overlay, getPts, radius) {
  overlay.on("pointermove", ev => {
    const [mx, my] = d3.pointer(ev, svg.node());
    let best = null, bd = radius * radius;
    getPts().forEach(p => { if (!p.on) return; const d = (p.x - mx) ** 2 + (p.y - my) ** 2; if (d < bd) { bd = d; best = p; } });
    if (best) best.show(ev); else hideTip();
  }).on("pointerleave", hideTip);
}

// ---------------------------------------------------------------- static text
document.querySelectorAll("[data-text]").forEach(e => { e.textContent = CAPTIONS[e.dataset.text]; });
const cav = document.getElementById("caveats");
CAPTIONS.caveats.forEach(t => cav.appendChild(el("li", null, t)));
(function table() {
  const t = document.getElementById("dataTable");
  const head = ["System", "Campus", "Field", "Professors", "Grads 1 yr", "Grads 5 yrs", "Share 1 yr", "Share 5 yrs"];
  const thead = el("thead"), hr = el("tr"); head.forEach(h => hr.appendChild(el("th", null, h))); thead.appendChild(hr);
  const tb = el("tbody");
  rows.slice().sort((a, b) => d3.ascending(a.s, b.s) || d3.ascending(a.c, b.c) || d3.ascending(a.d, b.d)).forEach(r => {
    const tr = el("tr");
    [r.s, r.c, short(r.d), k(r.fg), r.g1 != null ? k(r.g1) : "n/a", k(r.g5), r.r1 != null ? pct(r.r1) : "n/a", pct(r.r5)].forEach(v => tr.appendChild(el("td", null, v)));
    tb.appendChild(tr);
  });
  t.append(thead, tb);
})();

// ---------------------------------------------------------------- scroll wiring
function scrolly(secId, steps, chart) {
  const sec = document.getElementById(secId), stepsEl = sec.querySelector(".steps"), box = sec.querySelector(".chart");
  steps.forEach((s, i) => {
    const d = el("div", "step"); d.dataset.step = i;
    const c = el("div", "card"); const html = s.cap(N, pct, k);
    c.innerHTML = html.startsWith("<p>") ? html : `<p>${html}</p>`;
    d.appendChild(c); stepsEl.appendChild(d);
  });
  let cur = 0, width = 0;
  function build() {
    const w = Math.round(box.clientWidth); if (!w || w === width) return;
    width = w; box.replaceChildren(); chart.build(box, w); chart.render(steps[cur].st, false);
  }
  build();
  const sc = scrollama();
  sc.setup({ step: `#${secId} .step`, offset: 0.6 }).onStepEnter(({ element, index }) => {
    cur = index; hideTip();
    stepsEl.querySelectorAll(".step").forEach(s => s.classList.toggle("is-active", s === element));
    chart.render(steps[index].st, true);
  });
  let to; addEventListener("resize", () => { clearTimeout(to); to = setTimeout(() => { build(); sc.resize(); }, 150); });
  return { rerender: () => chart.render(steps[cur].st, false) };
}

// ================================================================ A: UC vs CSU
const chartA = (function () {
  let svg, gD, gS, bands, sep, x, ctx;
  return {
    build(box, W) {
      const narrow = W < 560;
      const M = { top: 64, left: narrow ? 44 : 184, right: narrow ? 46 : 60 };
      const BAND = narrow ? 58 : 50, OFF = narrow ? { CSU: 26, UC: 44 } : { CSU: 18, UC: 38 }, SUM_H = narrow ? 84 : 76, GAP_AFTER = 16;
      const yTop = { all: 0 }; let acc = SUM_H + GAP_AFTER; N.order.forEach(d => { yTop[d] = acc; acc += BAND; });
      const H = M.top + acc + 24, pw = W - M.left - M.right;
      svg = d3.select(box).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img")
        .attr("aria-label", "Professors' and graduates' median pay, and graduates' pay as a share of their professors' pay, CSU vs UC");

      // ---- dollars view
      const DL = narrow ? 92 : 160, dpw = W - DL - (narrow ? 50 : 70);
      gD = svg.append("g").attr("transform", `translate(${DL},${M.top})`);
      const xmax = d3.max(SYS, s => N.sys[s].fg);
      const xd = d3.scaleLinear().domain([0, xmax]).nice().range([0, dpw]);
      xd.ticks(4).forEach(t => {
        gD.append("line").attr("x1", xd(t)).attr("x2", xd(t)).attr("y1", -6).attr("y2", 230).attr("stroke", "#ececec");
        gD.append("text").attr("class", "tick").attr("x", xd(t)).attr("y", -12).attr("text-anchor", "middle").text(t === 0 ? "$0" : k(t));
      });
      const blocks = SYS.map((s, i) => ({ s, y: i * 120 }));
      const BH = 22;
      const kinds = [{ key: "fg", lab: "Professors", dy: 22 }, { key: "g5", lab: "Grads, 5 yrs", dy: 52 }];
      blocks.forEach(b => {
        gD.append("text").attr("class", "lab").attr("x", -DL + 8).attr("y", b.y + 8).text(b.s);
        kinds.forEach(kd => {
          const v = N.sys[b.s][kd.key], yy = b.y + kd.dy;
          gD.append("text").attr("class", "lab2").attr("x", -10).attr("y", yy + BH / 2 + 4).attr("text-anchor", "end").text(kd.lab);
          gD.append("rect").attr("class", `bar ${kd.key}`).attr("x", 0).attr("y", yy).attr("height", BH).attr("width", xd(v))
            .attr("fill", COL[b.s]).attr("fill-opacity", kd.key === "fg" ? 0.22 : 1).attr("stroke", COL[b.s]).attr("stroke-width", kd.key === "fg" ? 1.5 : 0);
          gD.append("text").attr("class", `val bv ${kd.key}`).attr("x", xd(v) + 8).attr("y", yy + BH / 2 + 5).text(k(v));
          gD.append("rect").attr("x", -DL).attr("y", yy - 3).attr("width", DL + dpw + 50).attr("height", BH + 6).attr("fill", "transparent")
            .attr("class", `hit ${kd.key}`)
            .on("pointermove", ev => { const m = N.sys[b.s];
              tip(ev, [el("div", "h", `${b.s} · ${m.n} campuses, ${m.pairs} campus-field pairs`), big(k(kd.key === "fg" ? m.fg : m.g5), kd.key === "fg" ? "professors' median pay" : "grads' median pay at 5 yrs"),
                trow("Professors", k(m.fg)), trow("Grads at 1 yr", k(m.g1)), trow("Grads at 5 yrs", k(m.g5))]); })
            .on("pointerleave", hideTip);
        });
      });

      // ---- share view (CSU vs UC dumbbell, from the field growth story)
      x = d3.scaleLinear().domain([0, 1]).range([0, pw]);
      gS = svg.append("g").attr("transform", `translate(${M.left},${M.top})`);
      [0, .25, .5, .75].forEach(t => {
        gS.append("line").attr("x1", x(t)).attr("x2", x(t)).attr("y1", -6).attr("y2", acc).attr("stroke", "#ececec");
        gS.append("text").attr("class", "tick").attr("x", x(t)).attr("y", -12).attr("text-anchor", "middle").text(pct(t));
      });
      gS.append("line").attr("x1", x(1)).attr("x2", x(1)).attr("y1", -6).attr("y2", acc).attr("stroke", "#111").attr("stroke-width", 1.5);
      gS.append("text").attr("class", "colh").attr("x", x(1)).attr("y", -34).attr("text-anchor", "end").text("100% = their professors' pay");
      sep = gS.append("line").attr("x1", -M.left + 8).attr("x2", pw + M.right - 8).attr("y1", SUM_H + GAP_AFTER / 2).attr("y2", SUM_H + GAP_AFTER / 2).attr("stroke", "#d6d6d6");
      const keys = ["all"].concat(N.order);
      bands = gS.selectAll("g.band").data(keys).join("g").attr("class", "band").attr("transform", d => `translate(0,${yTop[d]})`);
      bands.append("text").attr("class", "lab").attr("x", narrow ? 0 : -M.left + 8).attr("y", narrow ? 8 : (OFF.CSU + OFF.UC) / 2 + 5)
        .text(d => d === "all" ? "All fields" : short(d));
      SYS.forEach(s => {
        const yy = OFF[s];
        bands.append("text").attr("class", "lab2").attr("x", -10).attr("y", yy + 4).attr("text-anchor", "end").text(s);
        bands.append("line").attr("x1", 0).attr("x2", x(1)).attr("y1", yy).attr("y2", yy).attr("stroke", "#e4e4e4");
        bands.append("rect").attr("class", "wash " + s).attr("y", yy - 4).attr("height", 8).attr("rx", 4).attr("fill", COL[s]).attr("fill-opacity", 0.15);
        bands.append("line").attr("class", "path " + s).attr("y1", yy).attr("y2", yy).attr("stroke", COL[s]).attr("stroke-width", 2.5).attr("stroke-linecap", "round");
        bands.append("circle").attr("class", "o " + s).attr("cy", yy).attr("r", d => d === "all" ? 5 : 4.5).attr("fill", "#fff").attr("stroke", COL[s]).attr("stroke-width", 2);
        bands.append("circle").attr("class", "f " + s).attr("cy", yy).attr("r", d => d === "all" ? 7.5 : 6.5).attr("fill", COL[s]).attr("stroke", "#fff").attr("stroke-width", 2);
        bands.append("text").attr("class", "val v " + s).attr("x", pw + 12).attr("y", yy + 5);
        bands.append("rect").attr("x", -4).attr("y", yy - 9).attr("width", pw + 40).attr("height", 18).attr("fill", "transparent")
          .on("pointermove", (ev, d) => { const m = d === "all" ? N.sys[s] : N.byField[d][s];
            tip(ev, [el("div", "h", `${s} · ${d === "all" ? "all fields" : short(d)} · ${m.n} campuses`), big(pct(m.s5), "of professors' pay at 5 yrs"),
              trow("At 1 yr", pct(m.s1)), trow("Professors", k(m.fg)), trow("Grads at 5 yrs", k(m.g5)), trow("Typical gap at 5 yrs", k(m.gap5))]); })
          .on("pointerleave", hideTip);
      });
      ctx = { xd };
    },
    render(st, animate) {
      const t = () => d3.transition().duration(dur(animate)).ease(d3.easeCubicInOut);
      const dollars = st.view === "dollars";
      gD.transition(t()).style("opacity", dollars ? 1 : 0); gD.style("pointer-events", dollars ? "all" : "none");
      gS.transition(t()).style("opacity", dollars ? 0 : 1); gS.style("pointer-events", dollars ? "none" : "all");
      SYS.forEach(s => {
        const v = N.sys[s].g5;
        gD.selectAll(".bar.g5").filter((_, i, n) => n[i].getAttribute("fill") === COL[s]).transition(t()).attr("width", st.grads ? ctx.xd(v) : 0);
      });
      gD.selectAll(".bv.g5").transition(t()).style("opacity", st.grads ? 1 : 0);
      gD.selectAll(".hit.g5").style("pointer-events", st.grads ? "all" : "none");
      const B = d => (d === "all" ? N.sys : N.byField[d]);
      const cur = (d, s) => (st.year === 5 ? B(d)[s].s5 : B(d)[s].s1);
      bands.transition(t()).style("opacity", d => d === "all" ? (st.focus ? 0.25 : 1) : !st.depts ? 0 : (st.focus && st.focus !== d) ? 0.2 : 1);
      bands.style("pointer-events", d => (d === "all" || st.depts ? "all" : "none"));
      sep.transition(t()).style("opacity", st.depts ? 1 : 0);
      SYS.forEach(s => {
        bands.select(".wash." + s).transition(t()).attr("x", d => x(Math.min(cur(d, s), 1))).attr("width", d => Math.max(0, x(1) - x(Math.min(cur(d, s), 1))));
        bands.select(".path." + s).transition(t()).attr("x1", d => x(B(d)[s].s1)).attr("x2", d => x(cur(d, s)));
        bands.select(".o." + s).transition(t()).attr("cx", d => x(B(d)[s].s1)).style("opacity", st.year === 5 ? 1 : 0);
        bands.select(".f." + s).transition(t()).attr("cx", d => x(cur(d, s)));
        bands.select(".v." + s).text(d => pct(cur(d, s)));
      });
      document.querySelectorAll("#secA .lg-path").forEach(e => { e.style.opacity = !dollars && st.year === 5 ? 1 : 0; });
    },
  };
})();

// ================================================================ B: by field
// Three views on one chart:
//   "share"   one dot per campus at grads' pay / professors' pay (1 or 5 years)
//   "dollars" per field, grads' 5-yr pay (dots) and professors' pay (rings), one of each per campus
//   "detail"  one picked field, one row per campus: grads 1 yr -> 5 yrs, dashed gap to professors
// Dots get a small fixed vertical spread (seeded by campus + field, so it is the same on every load)
// so overlapping campuses stay visible. The spread carries no data.
const JITTER = 13;
const jit = r => {
  let h = 2166136261;
  for (const ch of r.c + "|" + r.d) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) / 4294967295 * 2 - 1) * JITTER;
};
const DOT = "#8a8a8a", DOT_HI = "#111", PROF = "#111", G1 = "#c4c4c4", G5 = "#555";
let pickedField = N.fieldHi.d;
const legendB = {
  share: `<span><svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="${DOT}"/></svg>One campus</span>
          <span><svg width="4" height="14"><rect x="0.5" width="3" height="14" fill="#111"/></svg>Median, all campuses</span>`,
  dollars: `<span><svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="${DOT}"/></svg>Grads, 5 yrs (one campus)</span>
            <span><svg width="12" height="12"><circle cx="6" cy="6" r="4.5" fill="#fff" stroke="${PROF}" stroke-width="1.5"/></svg>Professors (one campus)</span>
            <span><svg width="4" height="14"><rect x="0.5" width="3" height="14" fill="#111"/></svg>Median</span>`,
  detail: `<span><svg width="12" height="12"><circle cx="6" cy="6" r="3.5" fill="${G1}"/></svg>Grads, 1 yr</span>
           <span><svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="${G5}"/></svg>Grads, 5 yrs</span>
           <span><svg width="14" height="14"><circle cx="7" cy="7" r="5.5" fill="#fff" stroke="${PROF}" stroke-width="2"/></svg>Their professors</span>`,
};
const chartB = (function () {
  let svg, W, H0, narrow, M, pw, x, xd, y, gShareAx, gDollarAx, colsG, rowsG, vals, dots, rings, ticksG, ticksP, notes, gDet, overlay, pts = [];
  const shortCam = c => (narrow ? c.replace("Cal Poly San Luis Obispo", "Cal Poly SLO").replace("San Francisco State", "SF State").replace(/^CSU /, "") : c);
  function drawDetail() {
    gDet.selectAll("*").remove();
    const f = N.fields.find(ff => ff.d === pickedField) || N.fieldHi;
    const rs = f.rows.slice().sort((a, b) => b.r5 - a.r5);
    const RD = 18, top = M.top, L = narrow ? 104 : 190, R = narrow ? 46 : 76;
    const Hd = top + rs.length * RD + 34;
    const xx = d3.scaleLinear().domain([0, d3.max(rs, r => Math.max(r.fg, r.g5))]).nice().range([L, W - R]);
    xx.ticks(narrow ? 2 : 5).forEach(t => {
      gDet.append("line").attr("x1", xx(t)).attr("x2", xx(t)).attr("y1", top - 8).attr("y2", Hd - 26).attr("stroke", "#ececec");
      gDet.append("text").attr("class", "tick").attr("x", xx(t)).attr("y", top - 14).attr("text-anchor", t === xx.domain()[1] ? "end" : "middle").text(t === 0 ? "$0" : k(t));
    });
    gDet.append("text").attr("class", "lab").attr("x", 8).attr("y", top - 34).text(fieldLabel(f.d));
    gDet.append("text").attr("class", "colh").attr("x", W - R + 10).attr("y", top - 14).text("Share");
    const yy = i => top + i * RD + RD / 2;
    rs.forEach((r, i) => {
      const g = gDet.append("g"), Y = yy(i);
      g.append("text").attr("class", "lab2").attr("x", L - 10).attr("y", Y + 4).attr("text-anchor", "end").style("font-size", narrow ? "11.5px" : "12.5px").text(shortCam(r.c));
      g.append("line").attr("x1", xx(r.g5)).attr("x2", xx(r.fg)).attr("y1", Y).attr("y2", Y).attr("stroke", PROF).attr("stroke-opacity", 0.55).attr("stroke-dasharray", "2,3");
      if (r.g1 != null) {
        g.append("line").attr("x1", xx(r.g1)).attr("x2", xx(r.g5)).attr("y1", Y).attr("y2", Y).attr("stroke", G1).attr("stroke-width", 2.5);
        g.append("circle").attr("cx", xx(r.g1)).attr("cy", Y).attr("r", 3.5).attr("fill", G1);
      }
      g.append("circle").attr("cx", xx(r.fg)).attr("cy", Y).attr("r", 5.5).attr("fill", "#fff").attr("stroke", PROF).attr("stroke-width", 2);
      g.append("circle").attr("cx", xx(r.g5)).attr("cy", Y).attr("r", 5).attr("fill", G5).attr("stroke", "#fff").attr("stroke-width", 1);
      g.append("text").attr("class", "val").attr("x", W - R + 10).attr("y", Y + 4.5).style("font-size", "12.5px").style("font-weight", r.r5 >= 1 ? 600 : 400).text(pct(r.r5));
    });
    pts = [];
    rs.forEach((r, i) => {
      const show = ev => tip(ev, [el("div", "h", `${r.c} (${r.s}) · ${short(r.d)}`), big(pct(r.r5), "of professors' pay at 5 yrs"),
        trow("Grads at 1 yr", r.g1 != null ? k(r.g1) : "n/a"), trow("Grads at 5 yrs", k(r.g5)), trow("Professors", k(r.fg))]);
      [r.g5, r.fg, r.g1].forEach(v => { if (v != null) pts.push({ x: xx(v), y: yy(i), on: true, show }); });
    });
    return Hd;
  }
  return {
    build(box, w) {
      W = w; narrow = W < 560;
      M = { top: 52, left: narrow ? 108 : 150, right: narrow ? 44 : 200 };
      const ROW = 56;
      H0 = M.top + N.fields.length * ROW + 16; pw = W - M.left - M.right;
      x = d3.scaleLinear().domain([0, 1.2]).range([M.left, M.left + pw]);
      xd = d3.scaleLinear().domain([0, d3.max(rows, r => Math.max(r.fg, r.g5))]).nice().range([M.left, M.left + pw]);
      y = d => M.top + N.fields.findIndex(f => f.d === d) * ROW + ROW / 2;
      svg = d3.select(box).append("svg").attr("viewBox", `0 0 ${W} ${H0}`).attr("role", "img")
        .attr("aria-label", "Graduates' pay compared with their professors' pay, one dot per campus, by field");

      gShareAx = svg.append("g");
      [0, .25, .5, .75].forEach(t => {
        gShareAx.append("line").attr("x1", x(t)).attr("x2", x(t)).attr("y1", M.top - 8).attr("y2", H0 - 10).attr("stroke", "#ececec");
        gShareAx.append("text").attr("class", "tick").attr("x", x(t)).attr("y", M.top - 14).attr("text-anchor", "middle").text(pct(t));
      });
      gShareAx.append("line").attr("x1", x(1)).attr("x2", x(1)).attr("y1", M.top - 8).attr("y2", H0 - 10).attr("stroke", "#111").attr("stroke-width", 1.5);
      gShareAx.append("text").attr("class", "tick").attr("x", x(1)).attr("y", M.top - 14).attr("text-anchor", "middle").attr("fill", "#111").text("100%");
      gShareAx.append("text").attr("class", "colh").attr("x", x(1)).attr("y", M.top - 32).attr("text-anchor", "middle").text("= their professors' pay");

      gDollarAx = svg.append("g").style("opacity", 0);
      xd.ticks(narrow ? 2 : 4).forEach(t => {
        gDollarAx.append("line").attr("x1", xd(t)).attr("x2", xd(t)).attr("y1", M.top - 8).attr("y2", H0 - 10).attr("stroke", "#ececec");
        gDollarAx.append("text").attr("class", "tick").attr("x", xd(t)).attr("y", M.top - 14).attr("text-anchor", t === xd.domain()[1] ? "end" : "middle").text(t === 0 ? "$0" : k(t));
      });

      colsG = svg.append("g");
      if (!narrow) {
        [["Median", 14], ["Professors", 78], ["Grads, 5 yrs", 148]].forEach(([h, dx]) =>
          colsG.append("text").attr("class", "colh").attr("x", M.left + pw + dx).attr("y", M.top - 14).text(h));
      }
      rowsG = svg.selectAll("g.frow").data(N.fields).join("g").attr("class", "frow");
      rowsG.append("line").attr("x1", M.left).attr("x2", M.left + pw).attr("y1", f => y(f.d)).attr("y2", f => y(f.d)).attr("stroke", "#e4e4e4");
      rowsG.append("text").attr("class", "lab").attr("x", 8).attr("y", f => y(f.d) - 2).style("font-size", narrow ? "13px" : null).text(f => fieldLabel(f.d));
      rowsG.append("text").attr("class", "lab2").attr("x", 8).attr("y", f => y(f.d) + 14).style("font-size", narrow ? "12px" : null)
        .text(f => `${f.pairs} campuses` + (THIN.has(f.d) ? " (few)" : ""));
      vals = rowsG.append("text").attr("class", "val").attr("x", M.left + pw + 14).attr("y", f => y(f.d) + 5);
      if (!narrow) {
        rowsG.append("text").attr("class", "val").attr("x", M.left + pw + 78).attr("y", f => y(f.d) + 5).style("font-weight", 400).text(f => k(f.fg));
        rowsG.append("text").attr("class", "val").attr("x", M.left + pw + 148).attr("y", f => y(f.d) + 5).style("font-weight", 400).text(f => k(f.g5));
      }
      rings = svg.append("g").selectAll("circle").data(rows).join("circle")
        .attr("r", 4.5).attr("fill", "#fff").attr("stroke", PROF).attr("stroke-width", 1.5)
        .attr("cx", r => xd(r.fg)).attr("cy", r => y(r.d) + 10 + jit(r) * 0.45).style("opacity", 0);
      dots = svg.append("g").selectAll("circle").data(rows).join("circle")
        .attr("r", 4.5).attr("fill", DOT).attr("stroke", "#fff").attr("stroke-width", 1.25)
        .attr("cy", r => y(r.d) + jit(r)).attr("cx", r => x(r.r1 != null ? r.r1 : r.r5)).style("opacity", 0);
      // median marks drawn after the dots so they stay visible on top of them
      const tickG = svg.append("g");
      ticksG = tickG.selectAll("rect.mg").data(N.fields).join("rect").attr("class", "mg").attr("width", 3).attr("fill", "#111").attr("stroke", "#fff").attr("stroke-width", 1);
      ticksP = tickG.selectAll("rect.mp").data(N.fields).join("rect").attr("class", "mp").attr("width", 3).attr("fill", "#111").attr("stroke", "#fff").attr("stroke-width", 1).style("opacity", 0);
      notes = svg.append("g");
      gDet = svg.append("g").style("opacity", 0);
      overlay = svg.append("rect").attr("x", 0).attr("y", 0).attr("width", W).attr("height", 2000).attr("fill", "transparent");
      nearestHover(svg, overlay, () => pts, 14);
    },
    render(st, animate) {
      const t = () => d3.transition().duration(dur(animate)).ease(d3.easeCubicInOut);
      const view = st.view || "share";
      document.querySelector("#secB .g-legend").innerHTML = legendB[view];
      notes.selectAll("*").remove();
      if (view === "detail") {
        const Hd = drawDetail();
        svg.attr("viewBox", `0 0 ${W} ${Hd}`);
        [gShareAx, gDollarAx, colsG, rowsG, dots, rings, notes, ticksG, ticksP].forEach(s => s.interrupt().style("opacity", 0));
        gDet.style("opacity", 0).transition(t()).style("opacity", 1);
        return;
      }
      svg.attr("viewBox", `0 0 ${W} ${H0}`);
      gDet.interrupt().style("opacity", 0).selectAll("*").remove();
      colsG.style("opacity", 1);
      rowsG.transition(t()).style("opacity", 1);
      const dollars = view === "dollars";
      gShareAx.transition(t()).style("opacity", dollars ? 0 : 1);
      gDollarAx.transition(t()).style("opacity", dollars ? 1 : 0);
      const val = r => (st.year === 1 ? r.r1 : r.r5);
      const fval = f => (st.year === 1 ? f.s1 : f.s5);
      const isHi = r => !!st.hi && st.hi(r);
      const dotOp = r => (dollars ? 0.8 : val(r) == null ? 0 : st.hi ? (st.hi(r) ? 1 : 0.15) : 0.8);
      const dx = r => (dollars ? xd(r.g5) : x(val(r) != null ? val(r) : r.r5));
      const dy = r => (dollars ? y(r.d) - 10 + jit(r) * 0.45 : y(r.d) + jit(r));
      dots.transition(t()).attr("cx", dx).attr("cy", dy).style("opacity", dotOp)
        .attr("fill", r => (isHi(r) ? DOT_HI : DOT)).attr("r", r => (isHi(r) ? 5.5 : 4.5));
      rings.transition(t()).style("opacity", dollars ? 0.9 : 0);
      ticksG.transition(t())
        .attr("x", f => (dollars ? xd(f.g5) : x(fval(f))) - 1.5)
        .attr("y", f => (dollars ? y(f.d) - 19 : y(f.d) - JITTER - 5)).attr("height", dollars ? 17 : 2 * JITTER + 10)
        .style("opacity", st.hi ? 0.25 : 1);
      ticksP.transition(t()).attr("x", f => xd(f.fg) - 1.5).attr("y", f => y(f.d) + 2).attr("height", 17).style("opacity", dollars ? 1 : 0);
      vals.text(f => pct(dollars ? f.s5 : fval(f)));
      if (st.note === "out" && N.out.length) {
        const d = N.out[0].d;
        notes.append("text").attr("class", "note").attr("x", x(1.2)).attr("y", y(d) + 27).attr("text-anchor", "end").text(`${N.out.length} campuses past 100%`);
      }
      if (st.note === "low") {
        N.low.forEach(r => notes.append("text").attr("class", "note").attr("x", x(r.r5) + 9).attr("y", y(r.d) + jit(r) + 4)
          .text(`${r.c}, ${pct(r.r5)}`));
      }
      notes.style("opacity", 0).transition(t()).style("opacity", 1);
      const base = rows.map(r => ({
        x: dx(r), y: dy(r), on: dotOp(r) > 0.5,
        show: ev => tip(ev, [el("div", "h", `${r.c} (${r.s}) · ${short(r.d)}`), big(pct(r.r5), "of professors' pay at 5 yrs"),
          trow("At 1 yr", r.r1 != null ? pct(r.r1) : "n/a"), trow("Professors", k(r.fg)), trow("Grads at 1 yr", r.g1 != null ? k(r.g1) : "n/a"), trow("Grads at 5 yrs", k(r.g5))]),
      }));
      // in the dollars view the professors' ring of each campus shows the same tooltip as its grads' dot
      pts = dollars ? base.concat(rows.map((r, i) => ({ x: xd(r.fg), y: y(r.d) + 10 + jit(r) * 0.45, on: true, show: base[i].show }))) : base;
    },
  };
})();

// ================================================================ C: by campus
let picked = "";
const chartC = (function () {
  let svg, dots, stems, names, vals, rankG, scatG, scatLabels, pts = [], xr, xs, ys, yr;
  const camLabel = (c, narrow) => {
    let n = c.c;
    if (narrow) n = n.replace("Cal Poly San Luis Obispo", "Cal Poly SLO").replace("San Francisco State", "SF State").replace("CSU ", "");
    return n + (c.nf < 3 ? " *" : "");
  };
  return {
    build(box, W) {
      const narrow = W < 560, ROW = 17;
      const M = { top: 46, left: narrow ? 112 : 176, right: narrow ? 46 : 60, bottom: 46 };
      const H = M.top + N.campuses.length * ROW + M.bottom;
      xr = d3.scaleLinear().domain([0, 1]).range([M.left, W - M.right]);
      yr = i => M.top + i * ROW + ROW / 2;
      const SL = narrow ? 50 : 64, SR = narrow ? 14 : 24;
      xs = d3.scaleLinear().domain(d3.extent(N.campuses, c => c.fg)).nice().range([SL, W - SR]);
      ys = d3.scaleLinear().domain(d3.extent(N.campuses, c => c.g5)).nice().range([H - M.bottom, M.top]);
      svg = d3.select(box).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img")
        .attr("aria-label", "Campuses ranked by graduates' pay as a share of their professors' pay, then professors' pay vs graduates' pay by campus");

      rankG = svg.append("g");
      [0, .25, .5, .75].forEach(t => {
        rankG.append("line").attr("x1", xr(t)).attr("x2", xr(t)).attr("y1", M.top - 8).attr("y2", H - M.bottom + 4).attr("stroke", "#ececec");
        rankG.append("text").attr("class", "tick").attr("x", xr(t)).attr("y", M.top - 14).attr("text-anchor", "middle").text(pct(t));
      });
      rankG.append("line").attr("x1", xr(1)).attr("x2", xr(1)).attr("y1", M.top - 8).attr("y2", H - M.bottom + 4).attr("stroke", "#111").attr("stroke-width", 1.5);
      rankG.append("text").attr("class", "tick").attr("x", xr(1)).attr("y", M.top - 14).attr("text-anchor", "middle").attr("fill", "#111").text("100%");
      rankG.append("text").attr("class", "colh").attr("x", xr(1) + 4).attr("y", M.top - 30).attr("text-anchor", "end").text("= their professors' pay");
      stems = rankG.selectAll("line.stem").data(N.campuses).join("line").attr("class", "stem")
        .attr("x1", xr(0)).attr("y1", (c, i) => yr(i)).attr("y2", (c, i) => yr(i)).attr("x2", c => xr(c.share)).attr("stroke", "#dcdcdc");
      names = rankG.selectAll("text.cn").data(N.campuses).join("text").attr("class", "cn lab2").attr("x", M.left - 8).attr("y", (c, i) => yr(i) + 4)
        .attr("text-anchor", "end").style("font-size", narrow ? "11.5px" : "12.5px").text(c => camLabel(c, narrow));
      vals = rankG.selectAll("text.cv").data(N.campuses).join("text").attr("class", "cv val").attr("x", c => xr(c.share) + 10).attr("y", (c, i) => yr(i) + 4.5)
        .style("font-size", "12.5px").text(c => pct(c.share));

      scatG = svg.append("g");
      xs.ticks(narrow ? 4 : 6).forEach(t => {
        scatG.append("line").attr("x1", xs(t)).attr("x2", xs(t)).attr("y1", M.top).attr("y2", H - M.bottom).attr("stroke", "#ececec");
        scatG.append("text").attr("class", "tick").attr("x", xs(t)).attr("y", H - M.bottom + 16).attr("text-anchor", "middle").text(k(t));
      });
      ys.ticks(5).forEach(t => {
        scatG.append("line").attr("x1", SL).attr("x2", W - SR).attr("y1", ys(t)).attr("y2", ys(t)).attr("stroke", "#ececec");
        scatG.append("text").attr("class", "tick").attr("x", SL - 8).attr("y", ys(t) + 4).attr("text-anchor", "end").text(k(t));
      });
      scatG.append("text").attr("class", "colh").attr("x", W - SR).attr("y", H - M.bottom + 34).attr("text-anchor", "end").text("Professors' median pay →");
      scatG.append("text").attr("class", "colh").attr("x", SL).attr("y", M.top - 14).text("↑ Grads' median pay, 5 yrs");
      scatLabels = scatG.append("g");

      dots = svg.append("g").selectAll("circle").data(N.campuses).join("circle").attr("r", 5).attr("stroke", "#fff").attr("stroke-width", 1.5);
      const overlay = svg.append("rect").attr("width", W).attr("height", H).attr("fill", "transparent");
      nearestHover(svg, overlay, () => pts, 14);
      this._sx = c => xs(c.fg); this._sy = c => ys(c.g5);
    },
    render(st, animate) {
      const t = () => d3.transition().duration(dur(animate)).ease(d3.easeCubicInOut);
      const scatter = st.view === "scatter";
      const idx = new Map(N.campuses.map((c, i) => [c, i]));
      const fill = c => (st.color ? COL[c.s] : NEUTRAL);
      const edgeSet = new Set([N.camTop, N.camBot, N.ucBest, N.csuWorst]);
      const pickC = st.pick && picked ? N.campuses.find(c => c.s + "|" + c.c === picked) : null;
      rankG.transition(t()).style("opacity", scatter ? 0 : 1);
      scatG.transition(t()).style("opacity", scatter ? 1 : 0);
      vals.transition(t()).style("opacity", c => (st.edges && edgeSet.has(c) ? 1 : 0));
      names.style("font-weight", c => (st.edges && edgeSet.has(c) ? 600 : null)).style("fill", c => (st.edges && edgeSet.has(c) ? "#111" : null));
      const op = c => (pickC ? (c === pickC ? 1 : 0.2) : 1);
      dots.transition(t()).attr("fill", fill)
        .attr("cx", c => (scatter ? this._sx(c) : xr(c.share))).attr("cy", c => (scatter ? this._sy(c) : yr(idx.get(c)))).style("opacity", op)
        .attr("r", c => (c === pickC ? 7 : 5));
      document.querySelectorAll("#secC .lg-sys").forEach(e => { e.style.opacity = st.color ? 1 : 0; });
      // scatter labels: highest-paid professors, highest-paid grads, lowest-paid grads, plus the picked campus
      scatLabels.selectAll("*").remove();
      if (scatter) {
        const lab = pickC ? [pickC] : Array.from(new Set([N.topFac, N.topGrad, N.lowGrad, N.lowFac]));
        const W = +svg.attr("viewBox").split(" ")[2];
        lab.forEach(c => {
          const xx = this._sx(c), right = xx > W * 0.6;
          scatLabels.append("text").attr("class", "note").attr("x", xx + (right ? 4 : 10)).attr("y", this._sy(c) + (right ? -11 : 4))
            .attr("text-anchor", right ? "end" : "start").style("font-style", "normal").text(c.c);
        });
        scatLabels.style("opacity", 0).transition(t()).style("opacity", 1);
      }
      pts = N.campuses.map(c => ({
        x: scatter ? this._sx(c) : xr(c.share), y: scatter ? this._sy(c) : yr(idx.get(c)), on: op(c) > 0.5,
        show: ev => tip(ev, [el("div", "h", `${c.c} (${c.s}) · ${c.nf} fields`), big(pct(c.share), "of professors' pay at 5 yrs (median of its fields)"),
          trow("Professors", k(c.fg)), trow("Grads at 5 yrs", k(c.g5))]),
      }));
    },
  };
})();

// ================================================================ S: how we measure the gap
// Steps: "dollars"  one pair, professors' and grads' pay as two bars in dollars
//        "formula"  grads' bar moves inside the professors' bar; the division is written out
//        "scale"    switch to percent of professors' pay; 100% line; a second pair above 100%
//        "all"      every campus + field pair as a dot on the same scale, median marked
const legendS = {
  bars: `<span><svg width="16" height="12"><rect x="1" y="1" width="14" height="10" fill="#fff" stroke="#111" stroke-width="1.5"/></svg>Professors' median pay</span>
         <span><svg width="16" height="12"><rect x="1" y="2" width="14" height="8" fill="#555"/></svg>Grads' median pay, 5 yrs</span>`,
  all: `<span><svg width="12" height="12"><circle cx="6" cy="6" r="4" fill="${DOT}"/></svg>One campus + field pair</span>
        <span><svg width="4" height="14"><rect x="0.5" width="3" height="14" fill="#111"/></svg>Median pair</span>`,
};
const chartS = (function () {
  let svg, W, xd, xp, gDollarAx, gPctAx, line100, lab100, ex1, ex2, formula, strip, dots, med, medLab, pts = [];
  const BH = 26, GH = 14;
  return {
    build(box, w) {
      W = w;
      const narrow = W < 560;
      const L = narrow ? 92 : 150, R = narrow ? 58 : 110, top = 46, H = narrow ? 250 : 300, FY = narrow ? 84 : 108, E2 = narrow ? 146 : 178;
      const { ex, ex2: e2 } = N.S;
      xd = d3.scaleLinear().domain([0, d3.max([ex.fg, ex.g5, e2.fg, e2.g5])]).nice().range([L, W - R]);
      xp = d3.scaleLinear().domain([0, 1.3]).range([L, W - R]);
      svg = d3.select(box).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img")
        .attr("aria-label", "How the pay share is calculated: graduates' median pay divided by their professors' median pay");

      gDollarAx = svg.append("g");
      xd.ticks(narrow ? 3 : 4).forEach(t => {
        gDollarAx.append("line").attr("x1", xd(t)).attr("x2", xd(t)).attr("y1", top - 8).attr("y2", H - 20).attr("stroke", "#ececec");
        gDollarAx.append("text").attr("class", "tick").attr("x", xd(t)).attr("y", top - 14).attr("text-anchor", "middle").text(t === 0 ? "$0" : k(t));
      });
      gPctAx = svg.append("g").style("opacity", 0);
      [0, .25, .5, .75, 1, 1.25].forEach(t => {
        gPctAx.append("line").attr("x1", xp(t)).attr("x2", xp(t)).attr("y1", top - 8).attr("y2", H - 20).attr("stroke", "#ececec");
        gPctAx.append("text").attr("class", "tick").attr("x", xp(t)).attr("y", top - 14).attr("text-anchor", "middle").text(pct(t));
      });
      line100 = svg.append("line").attr("x1", xp(1)).attr("x2", xp(1)).attr("y1", top - 8).attr("y2", H - 20).attr("stroke", "#111").attr("stroke-width", 1.5).style("opacity", 0);
      lab100 = svg.append("text").attr("class", "colh").attr("x", xp(1)).attr("y", top - 30).attr("text-anchor", "middle").text("100% = their professors' pay").style("opacity", 0);

      // one bar group per worked example
      const exGroup = (r, y0) => {
        const g = svg.append("g");
        g.append("text").attr("class", "lab").attr("x", 8).attr("y", y0 - 10).style("font-size", narrow ? "13px" : null).text(`${narrow ? r.c.replace("Cal Poly San Luis Obispo", "Cal Poly SLO") : r.c} · ${short(r.d)}`);
        g.append("text").attr("class", "lab2 rl1").attr("x", L - 10).attr("y", y0 + BH / 2 + 4).attr("text-anchor", "end").text("Professors");
        g.append("text").attr("class", "lab2 rl2").attr("x", L - 10).attr("y", y0 + BH + 14 + BH / 2 + 4).attr("text-anchor", "end").text("Grads, 5 yrs");
        g.append("rect").attr("class", "pb").attr("x", L).attr("y", y0).attr("height", BH).attr("fill", "#fff").attr("stroke", "#111").attr("stroke-width", 1.5);
        g.append("rect").attr("class", "gb").attr("x", L).attr("fill", "#555");
        g.append("text").attr("class", "val pv").attr("y", y0 + BH / 2 + 5);
        g.append("text").attr("class", "val gv");
        return { g, r, y0 };
      };
      ex1 = exGroup(ex, top + 26);
      ex2 = exGroup(e2, top + E2);
      formula = svg.append("g").style("opacity", 0);
      formula.append("text").attr("class", "colh").attr("x", L).attr("y", top + FY).text(narrow ? "Pay share = grads' pay ÷ professors' pay" : "Pay share = grads' median pay ÷ their professors' median pay");
      formula.append("text").attr("class", "val").attr("x", L).attr("y", top + FY + 24).style("font-size", narrow ? "17px" : "20px")
        .text(`${k(ex.g5)} ÷ ${k(ex.fg)} = ${pct(ex.r5)}`);

      // every pair, as a dot strip
      strip = svg.append("g").style("opacity", 0);
      const sy = top + 96;
      strip.append("text").attr("class", "lab").attr("x", 8).attr("y", sy - 34).text(`All ${N.S.pairs} campus + field pairs`);
      strip.append("line").attr("x1", xp(0)).attr("x2", xp(1.3)).attr("y1", sy).attr("y2", sy).attr("stroke", "#e4e4e4");
      dots = strip.selectAll("circle").data(rows).join("circle").attr("cx", r => xp(Math.min(r.r5, 1.3))).attr("cy", r => sy + jit(r) * 1.2)
        .attr("r", 3.8).attr("fill", DOT).attr("stroke", "#fff").attr("stroke-width", 1);
      dots.filter(r => r === ex || r === e2).attr("fill", "#111").attr("r", 5).raise();
      med = strip.append("rect").attr("x", xp(N.med5) - 1.5).attr("y", sy - 22).attr("width", 3).attr("height", 44).attr("fill", "#111").attr("stroke", "#fff").attr("stroke-width", 1);
      medLab = strip.append("text").attr("class", "note").attr("x", xp(N.med5)).attr("y", sy + 40).attr("text-anchor", "middle").style("font-style", "normal")
        .text(`Median pair: ${pct(N.med5)}`);
      const overlay = svg.append("rect").attr("width", W).attr("height", H).attr("fill", "transparent");
      nearestHover(svg, overlay, () => pts, 10);
      this._sy = sy;
    },
    render(st, animate) {
      const t = () => d3.transition().duration(dur(animate)).ease(d3.easeCubicInOut);
      const view = st.view;
      document.querySelector("#secS .g-legend").innerHTML = view === "all" ? legendS.all : legendS.bars;
      const pctView = view === "scale" || view === "all";
      gDollarAx.transition(t()).style("opacity", pctView ? 0 : 1);
      gPctAx.transition(t()).style("opacity", pctView ? 1 : 0);
      line100.transition(t()).style("opacity", pctView ? 1 : 0);
      lab100.transition(t()).style("opacity", pctView ? 1 : 0);
      formula.transition(t()).style("opacity", view === "formula" || view === "scale" ? 1 : 0);
      const place = (e, show) => {
        const r = e.r, merged = view !== "dollars";
        const pw = pctView ? xp(1) - xp(0) : xd(r.fg) - xd(0);
        const gw = pctView ? xp(r.r5) - xp(0) : xd(r.g5) - xd(0);
        const gy = merged ? e.y0 + (BH - GH) / 2 : e.y0 + BH + 14, gh = merged ? GH : BH;
        e.g.transition(t()).style("opacity", show ? (view === "all" ? 0 : 1) : 0);
        e.g.select(".pb").transition(t()).attr("width", pw);
        e.g.select(".gb").transition(t()).attr("y", gy).attr("height", gh).attr("width", gw);
        e.g.select(".rl2").transition(t()).style("opacity", merged ? 0 : 1);
        e.g.select(".pv").transition(t()).attr("x", xd(0) + Math.max(pw, merged ? gw : 0) + 8)
          .attr("y", merged ? e.y0 + BH / 2 + 5 : e.y0 + BH / 2 + 5);
        e.g.select(".pv").text(pctView ? pct(r.r5) : merged ? `${k(r.g5)} of ${k(r.fg)}` : k(r.fg));
        e.g.select(".gv").transition(t()).attr("x", xd(0) + gw + 8).attr("y", gy + gh / 2 + 5).style("opacity", merged ? 0 : 1);
        e.g.select(".gv").text(k(r.g5));
      };
      place(ex1, true);
      place(ex2, view === "scale");
      strip.transition(t()).style("opacity", view === "all" ? 1 : 0);
      pts = view !== "all" ? [] : rows.map(r => ({
        x: xp(Math.min(r.r5, 1.3)), y: this._sy + jit(r) * 1.2, on: true,
        show: ev => tip(ev, [el("div", "h", `${r.c} (${r.s}) · ${short(r.d)}`), big(pct(r.r5), "pay share at 5 yrs"),
          trow("Grads at 5 yrs", k(r.g5)), trow("Professors", k(r.fg))]),
      }));
    },
  };
})();

// ================================================================ steps
const A = CAPTIONS.A, Bc = CAPTIONS.B, Cc = CAPTIONS.C, Sc = CAPTIONS.S;
scrolly("secS", [
  { cap: Sc.onePair, st: { view: "dollars" } },
  { cap: Sc.formula, st: { view: "formula" } },
  { cap: Sc.scale, st: { view: "scale" } },
  { cap: Sc.allPairs, st: { view: "all" } },
], chartS);
scrolly("secA", [
  { cap: A.profPay, st: { view: "dollars", grads: false } },
  { cap: A.gradPay, st: { view: "dollars", grads: true } },
  { cap: A.share1, st: { view: "share", year: 1, depts: false } },
  { cap: A.share5, st: { view: "share", year: 5, depts: false } },
  { cap: A.byField, st: { view: "share", year: 5, depts: true } },
  { cap: A.biggest, st: { view: "share", year: 5, depts: true, focus: N.first } },
  { cap: A.closest, st: { view: "share", year: 5, depts: true, focus: N.last } },
], chartA);

const secB = scrolly("secB", [
  { cap: Bc.year1, st: { view: "share", year: 1 } },
  { cap: Bc.year5, st: { view: "share", year: 5 } },
  { cap: Bc.outEarn, st: { view: "share", year: 5, hi: r => r.r5 >= 1, note: "out" } },
  { cap: Bc.lowest, st: { view: "share", year: 5, hi: r => N.low.includes(r), note: "low" } },
  { cap: Bc.dollars, st: { view: "dollars" } },
  { cap: Bc.pick, st: { view: "detail" } },
], chartB);

// field picker (lives in the last card of section B); starts on the field with the highest share
(function fieldPicker() {
  const sel = document.getElementById("fieldPick"), out = document.getElementById("fieldTable");
  if (!sel) return;
  N.fields.slice().sort((a, b) => d3.ascending(short(a.d), short(b.d))).forEach(f => sel.appendChild(new Option(fieldLabel(f.d), f.d)));
  sel.value = pickedField;
  const summary = () => {
    const f = N.fields.find(ff => ff.d === pickedField);
    out.replaceChildren();
    if (f) { const p = el("p"); p.innerHTML = CAPTIONS.B.pickSummary(f, pct, k); out.appendChild(p); }
  };
  summary();
  sel.addEventListener("change", () => { pickedField = sel.value; summary(); secB.rerender(); });
})();

const secC = scrolly("secC", [
  { cap: Cc.rank, st: { view: "rank", color: false } },
  { cap: Cc.system, st: { view: "rank", color: true } },
  { cap: Cc.edges, st: { view: "rank", color: true, edges: true } },
  { cap: Cc.dollars, st: { view: "scatter", color: true } },
  { cap: Cc.pick, st: { view: "scatter", color: true, pick: true } },
], chartC);

// campus picker (lives in the last card of section C)
(function picker() {
  const sel = document.getElementById("campusPick"), out = document.getElementById("campusTable");
  if (!sel) return;
  sel.appendChild(new Option(CAPTIONS.pickPrompt, ""));
  SYS.forEach(s => {
    const og = document.createElement("optgroup"); og.label = s;
    N.campuses.filter(c => c.s === s).sort((a, b) => d3.ascending(a.c, b.c)).forEach(c => og.appendChild(new Option(c.c, c.s + "|" + c.c)));
    sel.appendChild(og);
  });
  sel.addEventListener("change", () => {
    picked = sel.value; out.replaceChildren();
    const c = N.campuses.find(cc => cc.s + "|" + cc.c === picked);
    if (c) {
      const tb = el("table"), hr = el("tr");
      ["Field", "Share", "Professors", "Grads 5 yrs"].forEach(h => hr.appendChild(el("th", null, h)));
      tb.appendChild(hr);
      c.rows.slice().sort((a, b) => b.r5 - a.r5).forEach(r => {
        const tr = el("tr"); [fieldLabel(r.d), pct(r.r5), k(r.fg), k(r.g5)].forEach(v => tr.appendChild(el("td", null, v))); tb.appendChild(tr);
      });
      out.appendChild(tb);
    }
    secC.rerender();
  });
})();
})();
