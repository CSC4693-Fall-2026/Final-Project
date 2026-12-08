(function () {
  "use strict";
  const dataUrl = new URL("faculty_student_pay_by_department.csv", document.currentScript.src);
  const root = document.getElementById("pay-ratio");
  const chart = root.querySelector("#pr-chart");
  const status = root.querySelector("#pr-status");
  const tooltip = root.querySelector("#pr-tooltip");
  const caption = root.querySelector("#pr-caption");
  const system = root.querySelector("#pr-system");
  const year = root.querySelector("#pr-year");
  const department = root.querySelector("#pr-department");
  const money = d3.format("$,.0f");
  const ratio = d3.format(".3f");
  const years = ["2019", "2023"];
  const systems = ["CSU", "UC"];
  const palette = ["#59a14f", "#4e9994", "#ffbe7d", "#a0cbe8", "#8cd17d", "#b69d2b", "#f28e2b", "#e15759", "#4e79a7", "#86bcb6"];
  const preferredOrder = ["Education", "Public Administration & Law", "Computer Science", "Architecture & Environmental Design", "Engineering", "Humanities & Languages", "Business, Economics & Finance", "Social Sciences & Communication", "Agriculture, Food & Animal", "Science & Mathematics"];
  let rows = [];

  function showDetails(d, bar) {
    caption.textContent = `${d.system} · ${d.year} · ${d.department}: ${ratio(d.ratio)}×`;
    tooltip.replaceChildren();
    const title = document.createElement("strong");
    title.textContent = `${d.system} · ${d.year} · ${d.department}`;
    tooltip.append(title);
    [
      `Pay ratio: ${ratio(d.ratio)}×`,
      `Faculty base pay: ${money(d.faculty)}`,
      `Graduate earnings: ${money(d.student)}`,
      `Earnings: ${d.period}`,
      `Faculty records: ${d.facultyRecords} · Institutions: ${d.institutions}`,
    ].forEach(text => {
      const line = document.createElement("div");
      line.textContent = text;
      tooltip.append(line);
    });
    tooltip.hidden = false;
    const rect = bar.getBoundingClientRect();
    const tipRect = tooltip.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.right + 10, window.innerWidth - tipRect.width - 8));
    const top = Math.max(8, Math.min(rect.top, window.innerHeight - tipRect.height - 8));
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  function draw() {
    const visible = rows.filter(d => (system.value === "all" || d.system === system.value) &&
      (year.value === "all" || d.year === year.value) && (department.value === "all" || d.department === department.value));
    const shownYears = years.filter(y => year.value === "all" || y === year.value);
    const shownSystems = systems.filter(s => system.value === "all" || s === system.value);
    const departments = preferredOrder.filter(name => visible.some(d => d.department === name));
    tooltip.hidden = true;
    caption.textContent = "Hover over or focus on a bar for details.";
    chart.replaceChildren();
    status.textContent = `${visible.length} comparisons · 2019: 1 year after graduation · 2023: 5 years after graduation`;
    if (!visible.length) { status.textContent = "No matching comparisons."; return; }

    const width = Math.max(650, chart.clientWidth), margin = { top: 42, right: 16, bottom: 210, left: 60 };
    const innerWidth = width - margin.left - margin.right;
    const panelHeight = 165, height = margin.top + panelHeight * shownSystems.length + margin.bottom;
    const panelWidth = innerWidth / shownYears.length;
    const x = d3.scaleBand().domain(departments).range([0, panelWidth]).padding(0.18);
    const y = d3.scaleLinear().domain([0, Math.max(4, d3.max(visible, d => d.ratio) * 1.08)]).nice().range([panelHeight - 12, 12]);
    const color = d3.scaleOrdinal().domain(preferredOrder).range(palette);
    const svg = d3.select(chart).append("svg").attr("viewBox", `0 0 ${width} ${height}`)
      .attr("role", "group").attr("aria-label", "Faculty base pay divided by graduate earnings, by system, year, and department. Focus a bar for details.");
    const plot = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    shownYears.forEach((yr, col) => {
      plot.append("text").attr("x", col * panelWidth + panelWidth / 2).attr("y", -15).attr("text-anchor", "middle").attr("font-size", 15).text(yr);
    });
    shownSystems.forEach((sys, row) => {
      const group = plot.append("g").attr("transform", `translate(0,${row * panelHeight})`);
      const axis = group.append("g").call(d3.axisLeft(y).ticks(4).tickSize(-innerWidth));
      axis.select(".domain").remove();
      axis.selectAll(".tick line").attr("stroke", "#e7e7e7");
      axis.selectAll(".tick text").attr("fill", "#666").attr("font-size", 12);
      group.append("text").attr("x", -49).attr("y", 9).attr("font-size", 14).attr("font-weight", 600).text(sys);
      shownYears.forEach((yr, col) => {
        const panel = group.append("g").attr("transform", `translate(${col * panelWidth},0)`);
        panel.append("line").attr("x1", 0).attr("x2", panelWidth).attr("y1", y(1)).attr("y2", y(1)).attr("stroke", "#555").attr("stroke-dasharray", "5,4");
        const selected = visible.filter(d => d.system === sys && d.year === yr);
        panel.selectAll("rect.pr-bar").data(selected).join("rect").attr("class", "pr-bar")
          .attr("x", d => x(d.department)).attr("width", x.bandwidth()).attr("y", d => y(d.ratio))
          .attr("height", d => y(0) - y(d.ratio)).attr("fill", d => color(d.department))
          .attr("tabindex", 0).attr("role", "img")
          .attr("aria-label", d => `${d.system}, ${d.year}, ${d.department}. Pay ratio ${ratio(d.ratio)}. Faculty base pay ${money(d.faculty)}. Graduate earnings ${money(d.student)}, ${d.period}. Faculty records ${d.facultyRecords}; student institutions ${d.institutions}.`)
          .on("pointerenter focus", function (event, d) { showDetails(d, this); })
          .on("pointerleave", function () { if (document.activeElement !== this) tooltip.hidden = true; })
          .on("blur", function () { if (!this.matches(":hover")) tooltip.hidden = true; });
        panel.selectAll("text.pr-value").data(selected).join("text").attr("class", "pr-value")
          .attr("x", d => x(d.department) + x.bandwidth() / 2).attr("y", d => y(d.ratio) - 5)
          .attr("text-anchor", "middle").attr("font-size", departments.length > 6 ? 10 : 12)
          .attr("fill", "#333").text(d => ratio(d.ratio));
        if (row === shownSystems.length - 1) {
          panel.selectAll("text.pr-dept").data(departments).join("text")
            .attr("transform", d => `translate(${x(d) + x.bandwidth() / 2},${y(0) + 8}) rotate(-55)`)
            .attr("text-anchor", "end").attr("font-size", 11).attr("fill", "#555").text(d => d);
        }
      });
    });
  }

  async function init() {
    try {
      const input = await d3.csv(dataUrl.href);
      const joined = new Map();
      input.filter(d => years.includes(d.year) && systems.includes(d.system) && d.department.trim().toLowerCase() !== "other").forEach(d => {
        const key = JSON.stringify([d.system, d.year, d.department]);
        if (!joined.has(key)) joined.set(key, { system: d.system, year: d.year, department: d.department });
        const row = joined.get(key);
        if (d.faculty_base_pay !== "") { row.faculty = +d.faculty_base_pay; row.facultyRecords = d.faculty_records; }
        if (d.student_earnings !== "") { row.student = +d.student_earnings; row.institutions = d.student_institutions; row.period = d.student_period; }
      });
      rows = Array.from(joined.values()).filter(d => Number.isFinite(d.faculty) && Number.isFinite(d.student) && d.student > 0)
        .map(d => ({ ...d, ratio: d.faculty / d.student }));
      const extra = [...new Set(rows.map(d => d.department))].filter(d => !preferredOrder.includes(d)).sort();
      preferredOrder.push(...extra);
      preferredOrder.filter(name => rows.some(d => d.department === name)).forEach(name => department.add(new Option(name, name)));
      const table = root.querySelector("#pr-table");
      rows.slice().sort((a, b) => d3.ascending(a.system, b.system) || d3.ascending(a.year, b.year) || d3.ascending(a.department, b.department)).forEach(d => {
        const tr = document.createElement("tr");
        [d.system, d.year, d.department, money(d.faculty), money(d.student), ratio(d.ratio)].forEach(value => {
          const td = document.createElement("td"); td.textContent = value; tr.append(td);
        });
        table.append(tr);
      });
      [system, year, department].forEach(select => select.addEventListener("change", draw));
      draw();
      if (root.dataset.static === "true") {
        let timer; window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(draw, 150); });
        return;
      }
      const scroller = scrollama();
      scroller.setup({ step: "#pay-ratio .pr-step", offset: 0.6 }).onStepEnter(({ element }) => {
        root.querySelectorAll(".pr-step").forEach(step => step.classList.toggle("is-active", step === element));
      });
      let timer;
      window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => { draw(); scroller.resize(); }, 150); });
    } catch (error) {
      status.textContent = `Unable to load chart data: ${error.message}. Serve this folder through a local web server.`;
    }
  }
  init();
})();
