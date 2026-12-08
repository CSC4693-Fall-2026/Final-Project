(function () {
  "use strict";
  const rows = GAP.filter(r => r.d.trim().toLowerCase() !== "other" && Number.isFinite(r.g1) && Number.isFinite(r.g5) && Number.isFinite(r.fg) && r.fg > 0)
    .map(r => ({ ...r, change: (r.g5 - r.g1) / r.fg }));
  const chart = document.getElementById("psc-chart"), status = document.getElementById("psc-status"), detail = document.getElementById("psc-detail");
  const system = document.getElementById("psc-system"), field = document.getElementById("psc-field"), table = document.getElementById("psc-table");
  const fields = [...new Set(rows.map(r => r.d))].sort(d3.ascending);
  const points = value => `${d3.format("+.1f")(value * 100)} pp`;
  fields.forEach(name => field.add(new Option(name, name)));

  function render() {
    const filtered = rows.filter(r => (system.value === "all" || r.s === system.value) && (field.value === "all" || r.d === field.value));
    const groups = d3.groups(filtered, r => r.d).map(([name, pairs]) => ({ name, pairs, change: d3.median(pairs, r => r.change) })).sort((a, b) => d3.descending(a.change, b.change));
    chart.replaceChildren(); table.replaceChildren();
    detail.textContent = "Hover over or focus on a bar for the number of matched campuses.";
    status.textContent = `${filtered.length} matched campus–field pairs with both earnings measures`;
    if (!groups.length) { status.textContent = "No matched pairs for this selection."; return; }
    const width = Math.max(500, chart.clientWidth), height = 390, left = 190, right = 65, top = 26, bottom = 32;
    const x = d3.scaleLinear().domain([Math.min(0, d3.min(groups, d => d.change)), Math.max(.05, d3.max(groups, d => d.change))]).nice().range([left, width - right]);
    const y = d3.scaleBand().domain(groups.map(d => d.name)).range([top, height - bottom]).padding(.32);
    const svg = d3.select(chart).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "group").attr("aria-label", "Median change in graduate pay share from one to five years after graduation, by field.");
    svg.append("g").attr("transform", `translate(0,${height - bottom})`).call(d3.axisBottom(x).ticks(4).tickFormat(d => `${Math.round(d * 100)} pp`).tickSizeOuter(0));
    svg.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", top - 5).attr("y2", height - bottom).attr("stroke", "#888");
    const g = svg.selectAll("g.field").data(groups).join("g").attr("class", "field");
    g.append("text").attr("x", left - 9).attr("y", d => y(d.name) + y.bandwidth() / 2).attr("text-anchor", "end").attr("dominant-baseline", "middle").attr("font-size", 13).text(d => d.name.length > 23 ? d.name.slice(0, 21) + "…" : d.name).append("title").text(d => d.name);
    g.append("rect").attr("class", "psc-bar").attr("x", d => Math.min(x(0), x(d.change))).attr("y", d => y(d.name)).attr("width", d => Math.abs(x(d.change) - x(0))).attr("height", y.bandwidth()).attr("fill", "#6250d6").attr("tabindex", 0).attr("role", "img")
      .attr("aria-label", d => `${d.name}: median change ${points(d.change)}, based on ${d.pairs.length} matched campus-field pairs`)
      .on("pointerenter focus", (event, d) => { detail.textContent = `${d.name}: ${points(d.change)} median change across ${d.pairs.length} matched campus–field pairs.`; });
    g.append("text").attr("x", d => x(d.change) + (d.change < 0 ? -6 : 6)).attr("y", d => y(d.name) + y.bandwidth() / 2).attr("dominant-baseline", "middle").attr("text-anchor", d => d.change < 0 ? "end" : "start").attr("font-size", 13).text(d => points(d.change));
    groups.forEach(d => { const tr = document.createElement("tr"); [d.name, d.pairs.length, points(d.change)].forEach(value => { const td = document.createElement("td"); td.textContent = value; tr.append(td); }); table.append(tr); });
  }
  system.addEventListener("change", render); field.addEventListener("change", render);
  render();
  const scroller = scrollama().setup({ step: "#psc-story .psc-step", offset: .6 }).onStepEnter(({ element }) => {
    document.querySelectorAll("#psc-story .psc-step").forEach(step => step.classList.toggle("is-active", step === element));
  });
  let timer; window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => { render(); scroller.resize(); }, 150); });
})();
