(function () {
  "use strict";
  const dataUrl = new URL("../department-pay-ratio/faculty_student_pay_by_department.csv", document.currentScript.src);
  const root = document.getElementById("faculty-growth");
  const chart = root.querySelector("#fg-chart");
  const status = root.querySelector("#fg-status");
  const tooltip = root.querySelector("#fg-tooltip");
  const caption = root.querySelector("#fg-caption");
  const system = root.querySelector("#fg-system");
  const legend = root.querySelector("#fg-legend");
  const table = root.querySelector("#fg-table");
  const money = d3.format("$,.0f");
  const percent = d3.format("+.1%");
  const names = ["Business, Economics & Finance", "Engineering", "Computer Science", "Science & Mathematics", "Agriculture, Food & Animal", "Social Sciences & Communication", "Public Administration & Law", "Humanities & Languages", "Education", "Architecture & Environmental Design"];
  const colors = ["#f28e2b", "#8cd17d", "#ffbe7d", "#86bcb6", "#4e79a7", "#e15759", "#4e9994", "#b69d2b", "#59a14f", "#a0cbe8"];
  const color = d3.scaleOrdinal().domain(names).range(colors);
  let input = [], selectedDepartment = null;

  function showDetails(d, target, event) {
    caption.textContent = `${d.department} · ${d.year} · ${money(d.pay)} · ${percent(d.change)} since 2013`;
    tooltip.replaceChildren();
    const title = document.createElement("strong");
    title.textContent = `${d.department} · ${d.year}`;
    tooltip.append(title);
    [`Base pay: ${money(d.pay)}`, `Change since 2013: ${percent(d.change)}`, `System: ${system.options[system.selectedIndex].text}`].forEach(value => {
      const line = document.createElement("div"); line.textContent = value; tooltip.append(line);
    });
    tooltip.hidden = false;
    const rect = target.getBoundingClientRect();
    const x = event.type.startsWith("pointer") ? event.clientX : rect.right;
    const y = event.type.startsWith("pointer") ? event.clientY : rect.top;
    const tip = tooltip.getBoundingClientRect();
    tooltip.style.left = `${Math.max(8, Math.min(x + 12, window.innerWidth - tip.width - 8))}px`;
    tooltip.style.top = `${Math.max(8, Math.min(y + 12, window.innerHeight - tip.height - 8))}px`;
  }

  function draw() {
    tooltip.hidden = true;
    caption.textContent = "Hover over a line or focus on a point for details.";
    chart.replaceChildren(); table.replaceChildren();
    const filtered = input.filter(d => system.value === "all" || d.system === system.value);
    const byDepartment = d3.groups(filtered, d => d.department).map(([name, records]) => {
      const values = d3.rollups(records, values => d3.mean(values, d => d.pay), d => d.year)
        .map(([year, pay]) => ({ year, pay, department: name })).sort((a, b) => a.year - b.year);
      const base = values.find(d => d.year === 2013)?.pay;
      if (!base) return null;
      values.forEach(d => { d.change = d.pay / base - 1; });
      return { name, values };
    }).filter(d => d && (!selectedDepartment || selectedDepartment === d.name))
      .sort((a, b) => d3.ascending(names.indexOf(a.name), names.indexOf(b.name)));
    legend.querySelectorAll("button").forEach(button => {
      const selected = button.dataset.department === selectedDepartment;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("is-muted", !!selectedDepartment && !selected);
    });
    if (!byDepartment.length) { status.textContent = "No matching pay records with a 2013 baseline."; return; }
    status.textContent = `${byDepartment.length} ${byDepartment.length === 1 ? "department" : "departments"} · ${system.options[system.selectedIndex].text} · Change from 2013`;
    const allValues = byDepartment.flatMap(d => d.values);
    const width = Math.max(700, chart.clientWidth), height = 520;
    const left = 75, right = width - 24, top = 32, panelHeight = 185, bottomTop = 286;
    const x = d3.scaleLinear().domain([2013, 2024]).range([left, right]);
    const changeExtent = d3.extent(allValues, d => d.change);
    const yChange = d3.scaleLinear().domain([Math.min(-0.05, changeExtent[0]), Math.max(0.05, changeExtent[1])]).nice().range([top + panelHeight, top]);
    const payExtent = d3.extent(allValues, d => d.pay);
    const yPay = d3.scaleLinear().domain([Math.max(0, payExtent[0] * .85), payExtent[1] * 1.05]).nice().range([bottomTop + panelHeight, bottomTop]);
    const svg = d3.select(chart).append("svg").attr("viewBox", `0 0 ${width} ${height}`)
      .attr("role", "group").attr("aria-label", "Two line charts show percentage change since 2013 and faculty base pay by department. Focus a data point for details.");
    const years = d3.range(2013, 2025);
    const xAxis = d3.axisBottom(x).tickValues(years).tickFormat(d3.format("d")).tickSizeOuter(0);
    svg.append("g").attr("transform", `translate(0,${bottomTop + panelHeight})`).call(xAxis).selectAll("text").attr("fill", "#555").attr("font-size", 12);
    [{ y: yChange, title: "Change since 2013", format: d3.format(".0%"), key: "change" },
      { y: yPay, title: "Faculty base pay", format: d => `$${Math.round(d / 1000)}k`, key: "pay" }].forEach(panel => {
      svg.append("text").attr("x", left).attr("y", panel.key === "change" ? 15 : bottomTop - 15).attr("font-size", 14).attr("font-weight", 600).text(panel.title);
      const axis = svg.append("g").attr("transform", `translate(${left},0)`).call(d3.axisLeft(panel.y).ticks(4).tickFormat(panel.format).tickSize(-(right - left)));
      axis.select(".domain").remove(); axis.selectAll(".tick line").attr("stroke", "#e5e5e5"); axis.selectAll(".tick text").attr("fill", "#555").attr("font-size", 12);
      if (panel.key === "change") svg.append("line").attr("x1", left).attr("x2", right).attr("y1", panel.y(0)).attr("y2", panel.y(0)).attr("stroke", "#777").attr("stroke-dasharray", "6,4");
      const line = d3.line().x(d => x(d.year)).y(d => panel.y(d[panel.key]));
      byDepartment.forEach(series => {
        const group = svg.append("g");
        const path = group.append("path").datum(series.values).attr("class", "fg-line").attr("stroke", color(series.name)).attr("d", line);
        group.append("path").datum(series.values).attr("class", "fg-hit").attr("d", line)
          .on("pointermove", function (event) {
            const yr = Math.round(x.invert(d3.pointer(event, svg.node())[0]));
            const nearest = series.values.reduce((best, d) => Math.abs(d.year - yr) < Math.abs(best.year - yr) ? d : best);
            path.style("stroke-width", 4); showDetails(nearest, this, event);
          }).on("pointerleave", () => { path.style("stroke-width", null); tooltip.hidden = true; });
        group.selectAll("circle").data(series.values).join("circle").attr("class", "fg-point")
          .attr("cx", d => x(d.year)).attr("cy", d => panel.y(d[panel.key])).attr("r", 3)
          .attr("fill", color(series.name)).attr("tabindex", 0).attr("role", "img")
          .attr("aria-label", d => `${d.department}, ${d.year}, base pay ${money(d.pay)}, ${percent(d.change)} since 2013`)
          .on("pointerenter focus", function (event, d) { path.style("stroke-width", 4); showDetails(d, this, event); })
          .on("pointermove", function (event, d) { showDetails(d, this, event); })
          .on("pointerleave", function () { if (document.activeElement !== this) { path.style("stroke-width", null); tooltip.hidden = true; } })
          .on("blur", function () { if (!this.matches(":hover")) { path.style("stroke-width", null); tooltip.hidden = true; } });
      });
    });
    byDepartment.forEach(series => {
      series.values.forEach(d => {
        const tr = document.createElement("tr");
        [d.department, d.year, money(d.pay), percent(d.change)].forEach(value => { const td = document.createElement("td"); td.textContent = value; tr.append(td); });
        table.append(tr);
      });
    });
  }

  async function init() {
    try {
      const csv = await d3.csv(dataUrl.href);
      input = csv.filter(d => d.faculty_base_pay !== "" && d.department.trim().toLowerCase() !== "other" && ["UC", "CSU"].includes(d.system))
        .map(d => ({ department: d.department, system: d.system, year: +d.year, pay: +d.faculty_base_pay }))
        .filter(d => d.year >= 2013 && d.year <= 2024 && Number.isFinite(d.pay));
      const extra = [...new Set(input.map(d => d.department))].filter(d => !names.includes(d)).sort();
      names.push(...extra); color.domain(names);
      names.filter(name => input.some(d => d.department === name)).forEach(name => {
        const button = document.createElement("button"), swatch = document.createElement("i");
        button.type = "button"; button.dataset.department = name;
        button.setAttribute("aria-pressed", "false");
        swatch.style.backgroundColor = color(name);
        button.append(swatch, document.createTextNode(name));
        button.addEventListener("click", () => {
          selectedDepartment = selectedDepartment === name ? null : name;
          draw();
        });
        legend.append(button);
      });
      system.addEventListener("change", draw);
      draw();
      if (root.dataset.static === "true") {
        let timer; window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(draw, 150); });
        return;
      }
      const scroller = scrollama();
      scroller.setup({ step: "#faculty-growth .fg-step", offset: .6 }).onStepEnter(({ element }) => {
        root.querySelectorAll(".fg-step").forEach(step => step.classList.toggle("is-active", step === element));
      });
      let timer;
      window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => { draw(); scroller.resize(); }, 150); });
    } catch (error) {
      status.textContent = `Unable to load chart data: ${error.message}. Serve the site through a local web server.`;
    }
  }
  init();
})();
