(function () {
  "use strict";
  const root = document.getElementById("program-growth"), chart = root.querySelector("#pg-chart"), status = root.querySelector("#pg-status"), tip = root.querySelector("#pg-tooltip"), details = root.querySelector("#pg-detail"), table = root.querySelector("#pg-table");
  const system = root.querySelector("#pg-system"), sort = root.querySelector("#pg-sort"), campus = root.querySelector("#pg-campus"), department = root.querySelector("#pg-department");
  const money = d3.format("$,.0f"), pct = d3.format("+.1%");
  function shortName(name) {
    return name.replace(/^University of California-/, "UC ").replace(/^California State University-/, "CSU ").replace(/^California State Polytechnic University-/, "Cal Poly ").replace(/^California Polytechnic State University-/, "Cal Poly ");
  }
  let mode = "campus";
  const data = (window.STORY_DATA?.students || []).filter(d => ["CSU", "UC"].includes(d.system) && d.department && d.department.trim().toLowerCase() !== "other" && Number.isFinite(d.y1) && d.y1 > 0 && Number.isFinite(d.y5) && d.y5 > 0);
  function show(d, el) {
    details.textContent = `${d.name} · ${money(d.y1)} → ${money(d.y5)} · ${pct(d.growth)}`;
    tip.replaceChildren(); const title = document.createElement("strong"); title.textContent = d.name; tip.append(title);
    [`1 year: ${money(d.y1)}`, `5 years: ${money(d.y5)}`, `Change between medians: ${pct(d.growth)}`, `Programs with both values: ${d.count}`].forEach(text => { const item = document.createElement("div"); item.textContent = text; tip.append(item); });
    tip.hidden = false; const r = el.getBoundingClientRect(), box = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(r.right + 10, innerWidth - box.width - 8))}px`; tip.style.top = `${Math.max(8, Math.min(r.top, innerHeight - box.height - 8))}px`;
  }
  function draw() {
    chart.replaceChildren(); table.replaceChildren(); tip.hidden = true; details.textContent = "Hover over or focus on a row for details.";
    const filtered = data.filter(d => system.value === "all" || d.system === system.value);
    const groups = d3.rollups(filtered, rows => ({ y1: d3.median(rows, d => d.y1), y5: d3.median(rows, d => d.y5), count: rows.length }), d => mode === "campus" ? d.institution : d.department)
      .map(([name, value]) => ({ name, ...value, growth: (value.y5 - value.y1) / value.y1 }))
      .sort((a,b) => sort.value === "endpoint" ? d3.descending(a.y5,b.y5) || d3.descending(a.growth,b.growth) : d3.descending(a.growth,b.growth) || d3.descending(a.y5,b.y5));
    status.textContent = `${groups.length} ${mode === "campus" ? "campuses" : "departments"} · ${filtered.length} program records with both earnings values`;
    if (!groups.length) { status.textContent = "No matching program records."; return; }
    root.querySelector("#pg-stat-top").textContent = groups[0].name;
    root.querySelector("#pg-stat-top-note").textContent = `${sort.value === "endpoint" ? `Highest five-year median: ${money(groups[0].y5)}` : `Largest change between medians: ${pct(groups[0].growth)}`}.`;
    root.querySelector("#pg-stat-count").textContent = `${groups.filter(d => d.y5 > d.y1).length} of ${groups.length}`;
    root.querySelector("#pg-stat-count-note").textContent = `${mode === "campus" ? "campuses" : "departments"} have a higher median program value at five years than at one year.`;
    const width = Math.max(700, chart.clientWidth), left = 235, right = 125, top = 38, rowHeight = 36, bottom = 42, height = top + groups.length * rowHeight + bottom;
    const max = Math.ceil(d3.max(groups, d => Math.max(d.y1,d.y5)) / 20000) * 20000;
    const x = d3.scaleLinear().domain([0, max]).range([left, width - right]);
    const svg = d3.select(chart).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "group").attr("aria-label", `One-year and five-year median program earnings by ${mode}, sorted by ${sort.value === "endpoint" ? "five-year earnings" : "percentage change"}. Focus a row for details.`);
    const axis = svg.append("g").attr("transform", `translate(0,${top - 12})`).call(d3.axisTop(x).ticks(5).tickSize(-(groups.length * rowHeight)).tickFormat(d => `$${Math.round(d / 1000)}k`)); axis.select(".domain").remove(); axis.selectAll(".tick line").attr("stroke", "#e9e9e9");
    const row = svg.selectAll("g.pg-row").data(groups).join("g").attr("class", "pg-row").attr("transform", (d,i) => `translate(0,${top + i * rowHeight})`).attr("tabindex", 0).attr("role", "img").attr("aria-label", d => `${d.name}: one year ${money(d.y1)}, five years ${money(d.y5)}, change ${pct(d.growth)}, ${d.count} program records`)
      .on("pointerenter focus", function(event,d) { show(d,this); }).on("pointerleave", function() { if (document.activeElement !== this) tip.hidden = true; }).on("blur", function() { if (!this.matches(":hover")) tip.hidden = true; });
    row.append("rect").attr("class", "pg-hit").attr("x", 0).attr("y", -15).attr("width", width).attr("height", rowHeight);
    row.append("text").attr("x", left - 12).attr("y", 4).attr("text-anchor", "end").attr("font-size", 12).text(d => { const name = shortName(d.name); return name.length > 29 ? `${name.slice(0, 28)}…` : name; });
    row.append("line").attr("x1", d => x(d.y1)).attr("x2", d => x(d.y5)).attr("stroke", "#8d89aa").attr("stroke-width", 3);
    row.append("circle").attr("cx", d => x(d.y1)).attr("r", 5).attr("fill", "white").attr("stroke", "#514994").attr("stroke-width", 2);
    row.append("circle").attr("cx", d => x(d.y5)).attr("r", 5).attr("fill", "#514994");
    row.append("text").attr("x", width - right + 12).attr("y", 4).attr("font-size", 12).text(d => `${pct(d.growth)} · ${money(d.y5)}`);
    groups.forEach(d => { const tr = document.createElement("tr"); [d.name, money(d.y1), money(d.y5), pct(d.growth), d.count].forEach(value => { const td = document.createElement("td"); td.textContent = value; tr.append(td); }); table.append(tr); });
  }
  function setMode(value) { mode = value; campus.setAttribute("aria-selected", String(value === "campus")); department.setAttribute("aria-selected", String(value === "department")); campus.tabIndex = value === "campus" ? 0 : -1; department.tabIndex = value === "department" ? 0 : -1; draw(); }
  campus.addEventListener("click", () => setMode("campus")); department.addEventListener("click", () => setMode("department"));
  [campus, department].forEach(tab => tab.addEventListener("keydown", event => { if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); const next = mode === "campus" ? "department" : "campus"; setMode(next); (next === "campus" ? campus : department).focus(); } }));
  system.addEventListener("change", draw); sort.addEventListener("change", draw);
  let timer; window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(draw, 150); });
  if (data.length) draw(); else status.textContent = "Unable to load program earnings data.";
})();
