(function () {
  "use strict";
  const url = new URL("../department-pay-ratio/faculty_student_pay_by_department.csv", document.currentScript.src);
  const chart = document.getElementById("et-chart"), field = document.getElementById("et-fields"), status = document.getElementById("et-status"), detail = document.getElementById("et-detail"), tip = document.getElementById("et-tooltip"), table = document.getElementById("et-table");
  const staticMode = document.getElementById("et-story").dataset.static === "true";
  const buttons = { CSU: document.getElementById("et-csu"), UC: document.getElementById("et-uc") };
  const colors = { CSU: "#4e79a7", UC: "#f28e2b" }, active = { CSU: true, UC: true };
  const money = d3.format("$,.0f");
  let data = [], scene = 0, yDomain = [0, 1], fields = [], rankedFields = [];
  const exploreScene = 8;
  const selectedFields = new Set();
  const shades = { CSU: ["#285886", "#83b5dc"], UC: ["#b85609", "#f6ad5a"] };
  const allLabel = "All fields (median of field values)";
  selectedFields.add(allLabel);
  let focusedField = allLabel;
  const architecture = "Architecture & Environmental Design";
  const computer = "Computer Science";
  function highlight(id, text, fragments) {
    const node = document.getElementById(id);
    node.replaceChildren();
    let remaining = text;
    fragments.forEach(fragment => {
      const index = remaining.indexOf(fragment);
      if (index < 0) return;
      node.append(document.createTextNode(remaining.slice(0, index)));
      const strong = document.createElement("strong"); strong.textContent = fragment; node.append(strong);
      remaining = remaining.slice(index + fragment.length);
    });
    node.append(document.createTextNode(remaining));
  }
  function comparisons2023() {
    const pairs = d3.groups(data.filter(d => d.year === 2023), d => d.department, d => d.system);
    return pairs.map(([department, systems]) => {
      const result = { department };
      systems.forEach(([system, values]) => {
        const faculty = values.find(d => d.kind === "faculty"), graduate = values.find(d => d.kind === "graduate");
        if (faculty && graduate) result[system] = graduate.amount - faculty.amount;
      });
      return result;
    });
  }
  function renderRanking(comparisons) {
    const ranked = comparisons.filter(d => Number.isFinite(d.CSU) || Number.isFinite(d.UC))
      .map(d => ({ ...d, average: d3.mean([d.CSU, d.UC].filter(Number.isFinite)) })).sort((a, b) => d3.descending(a.average, b.average));
    rankedFields = ranked;
    const formatGap = n => `${n >= 0 ? "+" : "−"}${money(Math.abs(n))}`;
    const root = d3.select("#et-ranking-list");
    const scale = d3.scaleLinear().domain([0, d3.max(ranked, d => Math.abs(d.average)) || 1]).range([0, 50]);
    const items = root.selectAll("li").data(ranked).join("li").attr("data-field", d => d.department);
    items.append("strong").text(d => d.department);
    items.append("div").attr("class", "et-rank-bar").attr("aria-hidden", "true").append("span").style("left", d => `${d.average < 0 ? 50 - scale(-d.average) : 50}%`).style("width", d => `${scale(Math.abs(d.average))}%`).classed("is-negative", d => d.average < 0);
    items.append("span").attr("class", "et-rank-average").text(d => `Average: ${formatGap(d.average)}`);
    items.append("span").attr("class", "et-rank-values").text(d => `CSU ${Number.isFinite(d.CSU) ? formatGap(d.CSU) : "unavailable"} · UC ${Number.isFinite(d.UC) ? formatGap(d.UC) : "unavailable"}`);
  }
  function aggregate(rows) {
    return d3.rollups(rows, values => ({ amount: d3.median(values, d => d.amount), fields: values.length, period: values[0].period || "" }), d => d.system, d => d.year, d => d.kind)
      .flatMap(([system, years]) => years.flatMap(([year, kinds]) => kinds.map(([kind, result]) => ({ system, year, kind, department: allLabel, ...result }))));
  }
  function yearPairs(kind, year) {
    const rows = data.filter(d => d.kind === kind && d.year === year);
    const grouped = d3.groups(rows, d => d.department);
    return grouped.map(([department, values]) => ({ department, UC: values.find(d => d.system === "UC"), CSU: values.find(d => d.system === "CSU") })).filter(d => d.UC && d.CSU);
  }
  function setStoryText() {
    const faculty = aggregate(data.filter(d => d.kind === "faculty"));
    const pairs = d3.groups(faculty, d => d.year).map(([year, values]) => ({ year, UC: values.find(d => d.system === "UC"), CSU: values.find(d => d.system === "CSU") })).filter(d => d.UC && d.CSU);
    const higher = pairs.filter(d => d.UC.amount > d.CSU.amount).length;
    const systemStat = `${higher} of ${pairs.length} comparable years`;
    highlight("et-story-systems", `Across all fields, the UC median of department values is higher than CSU's in ${systemStat}. These points give fields equal weight; they are not individual faculty medians.`, [systemStat]);
    const arch = yearPairsForField(architecture);
    const csuAhead = arch.filter(d => d.CSU.amount > d.UC.amount).map(d => d.year);
    const archStat = `${csuAhead.length} of ${arch.length} comparable years${csuAhead.length ? ` (${csuAhead.join(", ")})` : ""}`;
    highlight("et-story-architecture", arch.length ? `The pattern can change by field. In Architecture & Environmental Design, CSU faculty base pay is higher in ${archStat}. Other years favor UC.` : "Architecture & Environmental Design has no comparable faculty observations in this file.", arch.length ? [archStat] : []);
    const comparisons = comparisons2023();
    const uc = comparisons.filter(d => Number.isFinite(d.UC)), csu = comparisons.filter(d => Number.isFinite(d.CSU));
    const both = comparisons.filter(d => d.UC > 0 && d.CSU > 0).map(d => d.department);
    const ucStat = `only ${uc.filter(d => d.UC > 0).length} of ${uc.length} comparable UC fields`, csuStat = `${csu.filter(d => d.CSU > 0).length} of ${csu.length} CSU fields`, bothStat = both.join(" and ");
    highlight("et-story-out-earn", `Back to the question from the pay share section: when do graduates reach more than 100% of their professors' pay? In this dataset's 2023-labeled five-year comparison, graduates exceed faculty base pay in ${ucStat}, compared with ${csuStat}. ${bothStat} stand out: graduates earn more in both systems.${staticMode ? "" : " The chart shows Computer Science."}`, [ucStat, csuStat, bothStat]);
    renderRanking(comparisons);
    if (!staticMode && rankedFields.length) {
      const signed = value => `${value >= 0 ? "+" : "−"}${money(Math.abs(value))}`;
      const maximum = rankedFields[0], minimum = rankedFields[rankedFields.length - 1];
      highlight("et-story-largest", `${maximum.department} leads the displayed ranking: graduate earnings are ${signed(maximum.CSU)} relative to CSU faculty base pay and ${signed(maximum.UC)} relative to UC faculty base pay. The equally weighted average is ${signed(maximum.average)}.`, [maximum.department, signed(maximum.CSU), signed(maximum.UC), signed(maximum.average)]);
      const csuGap = Number.isFinite(minimum.CSU) ? signed(minimum.CSU) : "unavailable";
      const ucGap = Number.isFinite(minimum.UC) ? signed(minimum.UC) : "unavailable";
      highlight("et-story-smallest", `${minimum.department} has the lowest average graduate earnings relative to faculty base pay across the available systems. The difference is ${csuGap} at CSU and ${ucGap} at UC, averaging ${signed(minimum.average)}.`, [minimum.department, csuGap, ucGap, signed(minimum.average)]);
    }
    const gradPairs = yearPairs("graduate", 2023), gradHigher = gradPairs.filter(d => d.UC.amount > d.CSU.amount).length;
    const graduateStat = `${gradHigher} of ${gradPairs.length} fields`;
    highlight("et-story-graduates", `In the 2023-labeled five-year snapshot, UC graduate earnings are higher than CSU's in ${graduateStat} with values for both systems.${staticMode ? " Each field is counted separately." : " The points shown here summarize the available fields; the field-by-field count is calculated separately."}`, [graduateStat]);
  }
  function yearPairsForField(name) {
    return d3.groups(data.filter(d => d.kind === "faculty" && d.department === name), d => d.year).map(([year, values]) => ({ year, UC: values.find(d => d.system === "UC"), CSU: values.find(d => d.system === "CSU") })).filter(d => d.UC && d.CSU);
  }
  function sceneField() {
    if (scene === 2 || scene === 3) return architecture;
    if (scene === 4) return computer;
    if (scene === 5) return rankedFields[0]?.department || computer;
    if (scene === 6) return rankedFields.at(-1)?.department || computer;
    return "all";
  }
  function updateFieldButtons() {
    const selected = [...selectedFields];
    const selectedList = document.getElementById("et-selected-fields"), fieldList = document.getElementById("et-field-buttons");
    const allButton = document.getElementById("et-all-fields");
    allButton.setAttribute("aria-pressed", String(selectedFields.has(allLabel)));
    allButton.dataset.focused = String(focusedField === allLabel);
    allButton.textContent = `All fields${selectedFields.has(allLabel) ? focusedField === allLabel ? " · Highlighted" : " · Faded" : ""}`;
    field.querySelectorAll("button[data-field]").forEach(button => {
      const index = selected.indexOf(button.dataset.field);
      button.setAttribute("aria-pressed", String(index !== -1));
      const swatches = button.querySelectorAll(".et-field-swatch");
      swatches.forEach((swatch, i) => { swatch.style.backgroundColor = index === -1 ? "transparent" : shades[i ? "UC" : "CSU"][focusedField === button.dataset.field ? 0 : 1]; });
      button.dataset.focused = String(focusedField === button.dataset.field);
      button.querySelector(".et-field-shade").textContent = index < 0 ? "" : focusedField === button.dataset.field ? "Highlighted" : "Faded";
    });
    const allButtons = [...field.querySelectorAll("button[data-field]")];
    selected.filter(name => name !== allLabel).forEach(name => selectedList.append(allButtons.find(button => button.dataset.field === name)));
    fields.filter(name => !selectedFields.has(name)).forEach(name => fieldList.append(allButtons.find(button => button.dataset.field === name)));
  }
  function chooseField(name) {
    const previousPoints = motionSnapshot();
    if (selectedFields.has(name)) {
      if (focusedField !== name) focusedField = name;
      else { selectedFields.delete(name); focusedField = [...selectedFields].at(-1) || null; }
    } else {
      if (selectedFields.size >= 2) selectedFields.delete(selectedFields.values().next().value);
      selectedFields.add(name); focusedField = name;
    }
    updateFieldButtons(); render(previousPoints);
  }
  const pointKey = d => `${d.system}|${d.year}|${d.kind}`;
  const fieldPointKey = d => `${d.department}|${pointKey(d)}`;
  function motionSnapshot() {
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches && chart.childElementCount ? currentPoints() : null;
  }
  function currentPoints() {
    const points = new Map();
    const oldY = d3.scaleLinear().domain(yDomain).range([354, 20]);
    chart.querySelectorAll("g.et-data").forEach(element => {
      const d = d3.select(element).datum();
      const match = element.getAttribute("transform")?.match(/translate\([^,]+,\s*([^\)]+)\)/);
      if (!d || !match) return;
      const path = element.querySelector(".et-point");
      points.set(fieldPointKey(d), { ...d, amount: oldY.invert(+match[1]), color: path?.getAttribute("fill"), opacity: +(path?.getAttribute("opacity") ?? 1) });
    });
    return points;
  }
  function setScene(index) {
    const changed = index !== scene;
    if (!changed && chart.childElementCount) return;
    const previousPoints = changed ? motionSnapshot() : null;
    scene = index;
    const interactive = scene === exploreScene;
    field.hidden = !interactive;
    Object.entries(buttons).forEach(([system, button]) => { button.disabled = !interactive; button.setAttribute("aria-pressed", String(interactive ? active[system] : true)); });
    document.getElementById("et-graduate-key").hidden = scene < 3;
    const showRanking = scene >= 4 && scene <= 6;
    const ranking = document.getElementById("et-ranking");
    ranking.hidden = !staticMode && !showRanking;
    ranking.querySelectorAll("li").forEach(item => item.classList.toggle("is-focused", !staticMode && showRanking && item.dataset.field === sceneField()));
    if (!staticMode && showRanking) {
      const target = ranking.querySelector("li.is-focused");
      if (target) ranking.scrollTop += target.getBoundingClientRect().top - ranking.getBoundingClientRect().top - ranking.clientHeight * .55;
    }
    document.getElementById("et-story").classList.toggle("et-show-ranking", !staticMode && showRanking);
    document.getElementById("et-story").classList.toggle("et-explore", interactive);
    render(previousPoints);
  }
  function describe(d, element) {
    const kind = d.kind === "faculty" ? "Faculty base pay" : "Graduate earnings";
    detail.textContent = `${d.department} · ${d.system} · ${d.year} · ${kind}: ${money(d.amount)}`;
    tip.replaceChildren(); const title = document.createElement("strong"); title.textContent = `${d.system} · ${d.year} · ${d.department}`; tip.append(title);
    const line = document.createElement("div"); line.textContent = `${kind}: ${money(d.amount)}`; tip.append(line);
    if (d.period) { const note = document.createElement("div"); note.textContent = d.period; tip.append(note); }
    const count = document.createElement("div"); count.textContent = d.fields ? `Median of ${d.fields} available field values (equal weight)` : d.kind === "faculty" ? `Faculty records: ${d.count || "not reported"}` : `Student institutions: ${d.count || "not reported"}`; tip.append(count);
    tip.hidden = false; const rect = element.getBoundingClientRect(), box = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(rect.right + 10, innerWidth - box.width - 8))}px`;
    tip.style.top = `${Math.max(8, Math.min(rect.top, innerHeight - box.height - 8))}px`;
  }
  function render(previousPoints = null) {
    const previousFor = d => previousPoints?.get(fieldPointKey(d)) || [...(previousPoints?.values() || [])].find(old => pointKey(old) === pointKey(d) && old.department === focusedField) || [...(previousPoints?.values() || [])].find(old => pointKey(old) === pointKey(d));
    tip.hidden = true; chart.replaceChildren(); if (table) table.replaceChildren();
    detail.textContent = "Hover over or focus on a point to see its details.";
    const selectedField = sceneField(), selected = scene === exploreScene ? [...selectedFields] : selectedField === "all" ? [] : [selectedField];
    const colorFor = d => scene === exploreScene && selected.length ? shades[d.system][d.department === focusedField ? 0 : 1] : colors[d.system];
    const visibleSystem = system => scene === exploreScene ? active[system] : true;
    const matching = data.filter(d => visibleSystem(d.system) && (!selected.length || selected.includes(d.department)) && (scene >= 3 || d.kind === "faculty"));
    const rows = scene === exploreScene ? [...(selected.includes(allLabel) ? aggregate(data.filter(d => visibleSystem(d.system))) : []), ...matching.filter(d => selected.includes(d.department))] : selected.length ? matching : aggregate(matching);
    if (!rows.length) { chart.classList.remove("et-split-charts"); status.textContent = selected.length ? "No data for this selection. Select a system." : "Select a field to display its earnings."; return; }
    const faculty = rows.filter(d => d.kind === "faculty"), graduate = rows.filter(d => d.kind === "graduate");
    const displayName = name => name === allLabel ? "All fields" : name;
    const fadedField = selected.find(name => name !== focusedField);
    const selectionLabel = scene === exploreScene ? `${displayName(focusedField)}${fadedField ? ` vs. ${displayName(fadedField)}` : ""}` : !selected.length ? "All fields · median of field values" : selected[0];
    status.textContent = scene === exploreScene ? `${selectionLabel} · Fixed scale ${money(yDomain[0])}–${money(yDomain[1])}` : `${selectionLabel} · ${faculty.length} faculty points${scene >= 3 ? ` · ${graduate.length} graduate snapshots` : ""} · Fixed scale ${money(yDomain[0])}–${money(yDomain[1])}`;
    const split = false;
    chart.classList.toggle("et-split-charts", split);
    const panels = [{ name: selectionLabel, rows: rows.slice().sort((a, b) => Number(a.department === focusedField) - Number(b.department === focusedField)) }];
    panels.forEach(panel => {
    const series = d3.groups(panel.rows.filter(d => d.kind === "faculty"), d => d.system, d => d.department).flatMap(([system, groups]) => groups.map(([department, values]) => ({ system, department, values: values.sort((a, b) => d3.ascending(a.year, b.year)) }))).filter(d => d.values.length > 1);
    const container = d3.select(chart).append("div").attr("class", "et-chart-panel");
    if (split) container.append("h3").attr("class", "et-panel-title").text(panel.name);
    const width = split ? Math.max(235, (chart.clientWidth - 8) / 2) : Math.max((scene >= 4 && scene <= 6) || scene === exploreScene ? 400 : 650, chart.clientWidth), height = split ? 330 : 400, margin = { left: 55, right: 20, top: 20, bottom: 46 };
    const x = d3.scaleLinear().domain([2013, 2024]).range([margin.left, width - margin.right]);
    const y = d3.scaleLinear().domain(yDomain).range([height - margin.bottom, margin.top]);
    const svg = container.append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "group").attr("aria-label", `Faculty base pay${scene >= 3 ? " and graduate earnings" : ""} by year and system for ${panel.name}. Focus on points for details.`);
    const yTicks = d3.ticks(yDomain[0], yDomain[1], 6);
    if (!yTicks.includes(yDomain[0])) yTicks.unshift(yDomain[0]);
    const yAxis = svg.append("g").attr("transform", `translate(${margin.left},0)`).call(d3.axisLeft(y).tickValues(yTicks).tickSize(-(width - margin.left - margin.right)).tickFormat(d => `$${Math.round(d / 1000)}k`));
    yAxis.select(".domain").remove(); yAxis.selectAll(".tick line").attr("stroke", "#e6e6e6"); yAxis.selectAll(".tick text").attr("fill", "#555");
    svg.append("g").attr("transform", `translate(0,${height - margin.bottom})`).call(d3.axisBottom(x).tickValues(split ? [2013, 2017, 2021, 2023] : d3.range(2013, 2025)).tickFormat(d3.format("d")).tickSizeOuter(0)).selectAll("text").attr("fill", "#555");
    svg.append("text").attr("x", (width + margin.left - margin.right) / 2).attr("y", height - 8).attr("text-anchor", "middle").attr("font-size", 12).text("Year");
    const line = d3.line().x(d => x(d.year)).y(d => y(d.amount));
    const lines = svg.selectAll("path.et-faculty-line").data(series).join("path").attr("class", "et-faculty-line").attr("fill", "none").attr("stroke", colorFor).attr("stroke-width", 2.5).attr("opacity", d => scene === exploreScene && selected.length > 1 && d.department !== focusedField ? .25 : 1);
    if (previousPoints && previousPoints.size) {
      lines.attr("d", d => line(d.values.map(v => ({ ...v, amount: previousFor(v)?.amount ?? v.amount }))));
      lines.attr("stroke", d => previousPoints.get(fieldPointKey(d.values[0]))?.color || colorFor(d)).attr("opacity", d => previousPoints.get(fieldPointKey(d.values[0]))?.opacity ?? (scene === exploreScene && selected.length > 1 && d.department !== focusedField ? .25 : 1))
        .transition().duration(750).ease(d3.easeCubicInOut)
        .attr("stroke", colorFor).attr("opacity", d => scene === exploreScene && selected.length > 1 && d.department !== focusedField ? .25 : 1).attrTween("d", d => {
        const interpolators = d.values.map(v => d3.interpolateNumber(previousFor(v)?.amount ?? v.amount, v.amount));
        return t => line(d.values.map((v, i) => ({ ...v, amount: interpolators[i](t) })));
      });
    } else lines.attr("d", d => line(d.values));
    const currentKeys = new Set(panel.rows.map(fieldPointKey));
    if (previousPoints && previousPoints.size) {
      const exiting = [...previousPoints.values()].filter(d => !currentKeys.has(fieldPointKey(d)));
      svg.append("g").attr("aria-hidden", "true").selectAll("path").data(exiting).join("path")
        .attr("transform", d => `translate(${x(d.year)},${y(d.amount)})`).attr("d", d3.symbol().type(d => d.kind === "faculty" ? d3.symbolCircle : d3.symbolTriangle).size(90))
        .attr("fill", d => d.color || colors[d.system]).attr("opacity", d => d.opacity).attr("stroke", "#333").attr("stroke-width", .7).attr("pointer-events", "none")
        .transition().duration(450).attr("opacity", 0).remove();
    }
    const points = svg.selectAll("g.et-data").data(panel.rows).join("g").attr("class", "et-data")
      .attr("transform", d => `translate(${x(d.year)},${y(previousFor(d)?.amount ?? d.amount)})`)
      .attr("opacity", d => previousPoints && previousPoints.size && !previousPoints.has(fieldPointKey(d)) ? 0 : 1);
    const emphasized = d => scene >= 5 && scene <= 6 && d.year === 2023;
    points.append("path").attr("class", d => `et-point${emphasized(d) ? " et-emphasis" : ""}`).attr("d", d3.symbol().type(d => d.kind === "faculty" ? d3.symbolCircle : d3.symbolTriangle).size(d => emphasized(d) ? 150 : 90)).attr("fill", colorFor).attr("stroke", "#333").attr("stroke-width", d => emphasized(d) ? 2 : .7).attr("opacity", d => scene === exploreScene && selected.length > 1 && d.department !== focusedField ? .25 : 1).attr("tabindex", 0).attr("role", "img")
      .attr("aria-label", d => `${d.department}, ${d.system}, ${d.year}, ${d.kind === "faculty" ? "faculty base pay" : "graduate earnings"}, ${money(d.amount)}${d.period ? ", " + d.period : ""}`)
      .on("pointerenter focus", function (event, d) { describe(d, this); })
      .on("pointerleave", function () { if (document.activeElement !== this) tip.hidden = true; })
      .on("blur", function () { if (!this.matches(":hover")) tip.hidden = true; });
    const labels = points.filter(d => d.kind === "graduate" && (scene !== exploreScene || selected.length <= 1 || d.department === focusedField)).append("text").attr("x", 8).attr("y", d => d.system === "CSU" ? 16 : -8).attr("font-size", 11).attr("fill", "#333").text(d => money(d.amount));
    if (previousPoints && previousPoints.size) {
      points.select("path.et-point").attr("fill", d => previousPoints.get(fieldPointKey(d))?.color || colorFor(d)).attr("opacity", d => previousPoints.get(fieldPointKey(d))?.opacity ?? (scene === exploreScene && selected.length > 1 && d.department !== focusedField ? .25 : 1))
        .transition().duration(750).attr("fill", colorFor).attr("opacity", d => scene === exploreScene && selected.length > 1 && d.department !== focusedField ? .25 : 1);
      points.transition().duration(750).ease(d3.easeCubicInOut).attrTween("transform", d => {
        const from = previousFor(d)?.amount ?? d.amount, interpolate = d3.interpolateNumber(from, d.amount);
        return t => `translate(${x(d.year)},${y(interpolate(t))})`;
      }).attr("opacity", 1);
      labels.attr("opacity", 0).transition().delay(400).duration(350).attr("opacity", 1);
    }
    });
    if (table) rows.slice().sort((a, b) => d3.ascending(a.year, b.year) || d3.ascending(a.system, b.system) || d3.ascending(a.kind, b.kind)).forEach(d => {
      const tr = document.createElement("tr"); [d.department, d.system, d.year, d.kind === "faculty" ? "Faculty base pay" : "Graduate earnings", money(d.amount), d.period || "—", d.fields || 1].forEach(value => { const td = document.createElement("td"); td.textContent = value; tr.append(td); }); table.append(tr);
    });
  }
  async function init() {
    try {
      const csv = await d3.csv(url.href);
      csv.filter(r => r.department && r.department.trim().toLowerCase() !== "other" && ["UC", "CSU"].includes(r.system)).forEach(r => {
        const year = Number(r.year); if (!Number.isFinite(year) || year < 2013 || year > 2024) return;
        if (r.faculty_base_pay && Number.isFinite(+r.faculty_base_pay)) data.push({ system: r.system, department: r.department, year, kind: "faculty", amount: +r.faculty_base_pay, count: r.faculty_records });
        if (r.student_earnings && Number.isFinite(+r.student_earnings)) data.push({ system: r.system, department: r.department, year, kind: "graduate", amount: +r.student_earnings, count: r.student_institutions, period: r.student_period });
      });
      if (!data.length) throw new Error("No usable earnings values found");
      const extent = d3.extent(data, d => d.amount);
      const axisStep = 20000;
      yDomain = [Math.max(0, Math.floor(extent[0] * .95 / axisStep) * axisStep), Math.ceil(extent[1] * 1.05 / axisStep) * axisStep];
      fields = [...new Set(data.map(d => d.department))].sort(d3.ascending);
      const fieldList = document.getElementById("et-field-buttons");
      const pinned = document.createElement("div"); pinned.className = "et-field-pinned";
      const allButton = document.createElement("button"); allButton.type = "button"; allButton.id = "et-all-fields"; allButton.textContent = "All fields";
      allButton.addEventListener("click", () => chooseField(allLabel));
      const selectedList = document.createElement("div"); selectedList.id = "et-selected-fields"; selectedList.setAttribute("role", "group"); selectedList.setAttribute("aria-label", "Selected fields");
      pinned.append(allButton, selectedList); fieldList.before(pinned);
      fields.forEach(name => {
        const button = document.createElement("button"); button.type = "button"; button.dataset.field = name; button.title = name; button.setAttribute("aria-pressed", "false");
        const swatches = document.createElement("span"); swatches.className = "et-field-swatches"; swatches.setAttribute("aria-hidden", "true");
        for (let i = 0; i < 2; i++) { const swatch = document.createElement("i"); swatch.className = "et-field-swatch"; swatches.append(swatch); }
        const label = document.createElement("span"); label.className = "et-field-name"; label.textContent = name;
        const shade = document.createElement("span"); shade.className = "et-field-shade";
        button.append(swatches, label, shade);
        button.addEventListener("click", () => { chooseField(name); button.focus(); });
        fieldList.append(button);
      });
      updateFieldButtons();
      setStoryText();
      Object.entries(buttons).forEach(([system, button]) => button.addEventListener("click", () => { const previousPoints = motionSnapshot(); active[system] = !active[system]; button.setAttribute("aria-pressed", String(active[system])); render(previousPoints); }));
      if (staticMode) {
        setScene(exploreScene);
        let timer; window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(render, 150); });
        return;
      }
      setScene(0);
      const scroller = scrollama().setup({ step: "#et-story .et-step", offset: .6 }).onStepEnter(({ element, index }) => { document.querySelectorAll("#et-story .et-step").forEach(step => step.classList.toggle("is-active", step === element)); setScene(index); });
      // A fast jump can skip Scrollama's narrow intersection trigger. Keep the
      // displayed scene aligned with the most recently passed step on scroll.
      const steps = [...document.querySelectorAll("#et-story .et-step")];
      let scrollFrame = 0;
      const syncScene = () => {
        scrollFrame = 0;
        let index = 0;
        steps.forEach((step, i) => { if (step.getBoundingClientRect().top <= innerHeight * .6) index = i; });
        if (index !== scene) { steps.forEach((step, i) => step.classList.toggle("is-active", i === index)); setScene(index); }
      };
      window.addEventListener("scroll", () => { if (!scrollFrame) scrollFrame = requestAnimationFrame(syncScene); }, { passive: true });
      syncScene();
      let timer; window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => { render(); scroller.resize(); }, 150); });
    } catch (error) { status.textContent = `Unable to load chart data: ${error.message}. Serve the site through a local web server.`; }
  }
  init();
})();
