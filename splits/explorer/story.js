/* Earnings distribution story and interactive final step. */

(function () {
  "use strict";

  const DATA = window.STORY_DATA;
  const students = DATA.students;
  const faculty = DATA.faculty;

  const $ = (id) => document.getElementById(id);
  const money = d3.format("$,.0f");
  const number = d3.format(",");

  const SHORT = {
    "Agriculture, Food & Animal": "Agriculture",
    "Architecture & Environmental Design": "Architecture",
    "Business, Economics & Finance": "Business",
    "Science & Mathematics": "Science & Math",
    "Humanities & Languages": "Humanities",
    "Social Sciences & Communication": "Social Sciences",
    "Medicine & Health Sciences": "Health Sciences",
    "Education & Public Administration": "Education & Public Admin.",
    "Public Administration & Law": "Public Admin. & Law",
  };

  const chart = $("ee-story-chart");
  const legend = $("ee-story-legend");

  const system = $("ee-story-system");
  const campus = $("ee-story-campus");
  const metric = $("ee-story-metric");
  const outliers = $("ee-story-outliers");

  const steps = document.querySelectorAll("#secD .step");

  let active = 0;

  function groupsBy(records, key, measure = "y5") {
    return d3
      .groups(records, (r) => r[key])
      .map(([id, rows]) => ({
        id,
        name: SHORT[id] || id,
        system: key === "system" ? id : system.value,

        values: rows
          .map((r) => (measure === "faculty" ? r.pay : r[measure]))
          .filter(Number.isFinite),
      }));
  }

  function stats(groups) {
    return groups
      .map((g) => ({
        ...g,
        stats: EarningsBoxplot.summarize(g.values),
      }))
      .filter((g) => g.stats);
  }

  const systems = groupsBy(students, "system");
  const fields = groupsBy(students, "department");

  // Narrative stages always use the complete sample.
  fields.forEach((g) => (g.system = "all"));

  const systemStats = stats(systems);
  const fieldStats = stats(fields);

  const csu = systemStats.find((g) => g.id === "CSU").stats;
  const uc = systemStats.find((g) => g.id === "UC").stats;

  const highest = d3.greatest(fieldStats, (g) => g.stats.median);

  const widest = d3.greatest(fieldStats, (g) => g.stats.iqr);

  $("ee-caption-0").innerHTML = `
    Five years after graduation, median reported
    program earnings are <b>${money(csu.median)}</b>
    at CSU and <b>${money(uc.median)}</b> at UC.
    But a median hides the variation across programs.
  `;

  $("ee-caption-1").innerHTML = `
    The middle 50% of reported program earnings
    ranges from <b>${money(csu.q1)}</b> to
    <b>${money(csu.q3)}</b> at CSU, compared with
    <b>${money(uc.q1)}</b> to
    <b>${money(uc.q3)}</b> at UC.
    UC has a higher median and a wider
    middle-50% range.
  `;

  $("ee-caption-2").innerHTML = `
    <b>${highest.name}</b> has the highest median
    at <b>${money(highest.stats.median)}</b>.
    But <b>${widest.name}</b> has the widest
    middle-50% range
    (${money(widest.stats.iqr)}).
    The dots reveal unusually high or low
    reported program earnings.
  `;

  function sourceRecords() {
    return metric.value === "faculty" ? faculty : students;
  }

  function campusKey(r) {
    return `${r.system}|${r.campus}`;
  }

  function campusName(id) {
    const [s, c] = id.split("|");

    return `${s} ${c.replace(/\b\w/g, (x) => x.toUpperCase())}`;
  }

  function updateCampuses() {
    const previous = campus.value;

    const records = sourceRecords().filter(
      (r) => system.value === "all" || r.system === system.value,
    );

    const campuses = [...new Set(records.map(campusKey))].sort();

    campus.replaceChildren(new Option("All campuses", "all"));

    campuses.forEach((id) => {
      campus.add(new Option(campusName(id), id));
    });

    if (campuses.includes(previous)) {
      campus.value = previous;
    }
  }

  function renderExplore() {
    const records = sourceRecords().filter(
      (r) =>
        (system.value === "all" || r.system === system.value) &&
        (campus.value === "all" || campusKey(r) === campus.value),
    );

    const groups = groupsBy(records, "department", metric.value);

    const measure = {
      y1: "Graduates, 1 year",
      y5: "Graduates, 5 years",
      faculty: "Faculty gross pay",
    }[metric.value];

    legend.textContent =
      `${measure} · Box = middle 50% · Line = median` +
      (outliers.checked ? " · Dots = outliers" : "");

    const rows = EarningsBoxplot.render(chart, groups, {
      stage: 2,
      outliers: outliers.checked,
      scale: "linear",
      upperLimit: metric.value === "faculty" ? 1000000 : Infinity,
      animate: false,
    });

    if (metric.value === "faculty" && outliers.checked) {
      legend.textContent += " · Triangle = off-scale outliers";
    }

    const insight = $("ee-caption-3");

    if (!rows.length) {
      insight.textContent = "No available records for this selection.";
      return;
    }

    const count = d3.sum(rows, (r) => r.stats.n);
    const top = rows[0];

    const unit =
      metric.value === "faculty" ? "faculty records" : "program medians";

    insight.textContent =
      `${number(count)} ${unit}. ` +
      `${top.name} has the highest median ` +
      `(${money(top.stats.median)}).`;
  }

  function render(index, animate = true) {
    active = index;

    if (index === 3) {
      renderExplore();
      return;
    }

    const states = [
      {
        groups: systems,
        stage: 0,
        legend: "Median earnings · CSU and UC",
      },
      {
        groups: systems,
        stage: 1,
        legend: "Box = middle 50% · Line = median",
      },
      {
        groups: fields,
        stage: 2,
        focus: [highest.id, widest.id],
        legend: "Box = middle 50% · Dots = outliers",
      },
    ];

    const state = states[index];

    legend.textContent = state.legend;

    EarningsBoxplot.render(chart, state.groups, {
      stage: state.stage,
      focus: state.focus,
      outliers: true,
      scale: "linear",
      animate,
    });
  }

  [system, metric].forEach((control) => {
    control.addEventListener("change", () => {
      updateCampuses();
      if (active === 3) renderExplore();
    });
  });

  [campus, outliers].forEach((control) => {
    control.addEventListener("change", () => {
      if (active === 3) renderExplore();
    });
  });

  updateCampuses();

  steps[0].classList.add("is-active");
  render(0, false);

  const scroller = scrollama();

  scroller
    .setup({
      step: "#secD .step",
      offset: 0.6,
    })
    .onStepEnter(({ element, index }) => {
      steps.forEach((step) => {
        step.classList.toggle("is-active", step === element);
      });

      render(index);
    });

  window.addEventListener("resize", () => {
    scroller.resize();
  });
})();
