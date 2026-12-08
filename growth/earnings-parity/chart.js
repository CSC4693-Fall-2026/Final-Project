(function () {
  "use strict";
  const root = document.getElementById("parity-chart-section");
  const chart = root.querySelector("#parity-chart"), status = root.querySelector("#parity-status"), tip = root.querySelector("#parity-tooltip");
  const system = root.querySelector("#parity-system"), horizon = root.querySelector("#parity-horizon");
  const colors = { CSU: "#4e79a7", UC: "#f28e2b" }, money = d3.format("$,.0f");
  const source = new URL("../department-pay-ratio/faculty_student_pay_by_department.csv", document.currentScript.src);
  let rows = [];
  function showTip(d, el) {
    tip.replaceChildren();
    const title = document.createElement("strong"); title.textContent = `${d.department} · ${d.system}`; tip.append(title);
    [`Faculty base pay: ${money(d.faculty)}`, `Graduate earnings: ${money(d.student)}`, `Graduate − faculty: ${d.student - d.faculty >= 0 ? "+" : "−"}${money(Math.abs(d.student - d.faculty))}`, d.period].forEach(t => { const line = document.createElement("div"); line.textContent = t; tip.append(line); });
    tip.hidden = false;
    const r = el.getBoundingClientRect(), box = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(r.right + 10, innerWidth - box.width - 8))}px`;
    tip.style.top = `${Math.max(8, Math.min(r.top, innerHeight - box.height - 8))}px`;
  }
  function render() {
    tip.hidden = true; chart.replaceChildren();
    const visible = rows.filter(d => d.year === horizon.value && (system.value === "all" || d.system === system.value));
    const ahead = visible.filter(d => d.student > d.faculty);
    status.textContent = `${ahead.length} of ${visible.length} displayed comparisons have graduate earnings above faculty base pay.`;
    root.querySelector("#parity-count").textContent = `${ahead.length} of ${visible.length}`;
    root.querySelector("#parity-count-note").textContent = `displayed department–system comparisons show graduate earnings above faculty base pay in the ${horizon.value}-labeled data.`;
    const strongest = visible.length ? visible.reduce((a,b) => b.student - b.faculty > a.student - a.faculty ? b : a) : null;
    root.querySelector("#parity-largest").textContent = strongest ? `${strongest.department} · ${strongest.system}` : "No comparison";
    root.querySelector("#parity-largest-note").textContent = strongest ? `Largest graduate minus faculty difference in this selection: ${strongest.student - strongest.faculty >= 0 ? "+" : "−"}${money(Math.abs(strongest.student - strongest.faculty))}.` : "Choose another filter.";
    if (!visible.length) return;
    const width = Math.max(520, chart.clientWidth), height = 440, margin = { left: 75, right: 26, top: 20, bottom: 55 };
    const ceiling = Math.ceil(d3.max(rows, d => Math.max(d.faculty, d.student)) / 20000) * 20000;
    const x = d3.scaleLinear().domain([0, ceiling]).range([margin.left, width - margin.right]);
    const y = d3.scaleLinear().domain([0, ceiling]).range([height - margin.bottom, margin.top]);
    const svg = d3.select(chart).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "group").attr("aria-label", "Faculty base pay and graduate earnings by field. Points above the equality line show graduate earnings above faculty pay.");
    const axis = svg.append("g").attr("transform", `translate(${margin.left},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(width - margin.left - margin.right)).tickFormat(d => `$${d / 1000}k`));
    axis.select(".domain").remove(); axis.selectAll(".tick line").attr("stroke", "#e8e8e8");
    svg.append("g").attr("transform", `translate(0,${height - margin.bottom})`).call(d3.axisBottom(x).ticks(5).tickFormat(d => `$${d / 1000}k`).tickSizeOuter(0));
    svg.append("line").attr("x1", x(0)).attr("y1", y(0)).attr("x2", x(ceiling)).attr("y2", y(ceiling)).attr("stroke", "#333").attr("stroke-width", 1.5).attr("stroke-dasharray", "5 4");
    svg.append("text").attr("x", (margin.left + width - margin.right) / 2).attr("y", height - 8).attr("text-anchor", "middle").attr("font-size", 13).text("Faculty base pay");
    svg.append("text").attr("transform", `translate(18,${height / 2}) rotate(-90)`).attr("text-anchor", "middle").attr("font-size", 13).text("Graduate earnings");
    svg.selectAll("circle.parity-point").data(visible).join("circle").attr("class", "parity-point").attr("cx", d => x(d.faculty)).attr("cy", d => y(d.student)).attr("r", 6).attr("fill", d => colors[d.system]).attr("stroke", "#222").attr("stroke-width", .8).attr("tabindex", 0).attr("role", "img").attr("aria-label", d => `${d.department}, ${d.system}, faculty base pay ${money(d.faculty)}, graduate earnings ${money(d.student)}, ${d.period}`)
      .on("pointerenter focus", function(event, d) { showTip(d, this); }).on("pointerleave", function() { if (document.activeElement !== this) tip.hidden = true; }).on("blur", function() { if (!this.matches(":hover")) tip.hidden = true; });
  }
  async function init() {
    try {
      const csv = await d3.csv(source.href);
      const joined = new Map();
      csv.filter(d => ["2019", "2023"].includes(d.year) && ["CSU", "UC"].includes(d.system) && d.department && d.department.trim().toLowerCase() !== "other").forEach(d => {
        const key = JSON.stringify([d.year, d.system, d.department]);
        if (!joined.has(key)) joined.set(key, { year: d.year, system: d.system, department: d.department });
        const item = joined.get(key);
        if (d.faculty_base_pay !== "") item.faculty = +d.faculty_base_pay;
        if (d.student_earnings !== "") { item.student = +d.student_earnings; item.period = d.student_period; }
      });
      rows = [...joined.values()].filter(d => Number.isFinite(d.faculty) && Number.isFinite(d.student));
      system.addEventListener("change", render); horizon.addEventListener("change", render); render();
      let timer; window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(render, 150); });
    } catch (error) { status.textContent = `Unable to load the comparison: ${error.message}.`; }
  }
  init();
})();
