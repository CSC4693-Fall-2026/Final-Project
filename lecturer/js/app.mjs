// Generated with the support of codex
// Page controller: load the export, manage each chart's controls, and redraw views.
import {
  sum, observedFaculty, estimateCsuFaculty, buildComparisonRows, sortRows,
} from './model.mjs';
import {
  drawChart, renderDetails, rowDetails, campusLabel, formatMoney, formatNumber,
} from './chart.mjs';

const tooltip = document.querySelector('#tooltip');
// UC and CSU keep separate control state but share the tooltip and dollar scale.
const views = [];
let data;

function addOptions(select, options) {
  select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
}

function defaultAssumptions(year) {
  // The CSV supplies share recommendations; lecturer pay defaults to $65,000.
  // These defaults are replaced by reader edits until the Reset button is used.
  const pay = 65000;
  const totalLadder = sum(data.headcounts, 'tenure_track_total');
  const totalLecturers = sum(data.headcounts, 'lecturer_total');
  return {
    uniform: { share: 100 * totalLecturers / (totalLadder + totalLecturers), pay },
    campuses: Object.fromEntries(data.headcounts.map(row => [row.campus, {
      share: 100 * row.lecturer_total / (row.tenure_track_total + row.lecturer_total),
      pay,
    }])),
  };
}

function currentScenario(view) {
  // Campus mode edits one campus at a time without discarding the uniform settings.
  if (view.state.mode === 'uniform') return view.assumptions.uniform;
  return view.assumptions.campuses[view.root.querySelector('.edit-campus').value];
}

function syncScenarioInputs(view) {
  // Copy saved assumptions into the form when switching modes or edited campuses.
  const inputs = currentScenario(view);
  view.root.querySelector('.share').value = Number(inputs.share.toFixed(4));
  view.root.querySelector('.pay').value = inputs.pay;
  view.root.querySelector('.input-error').textContent = '';
  view.root.querySelectorAll('[aria-invalid]').forEach(input => input.removeAttribute('aria-invalid'));
}

function setupScenario(view) {
  // Only CSU receives this template. UC's panel displays observed values directly.
  const controls = view.root.querySelector('.scenario-controls');
  controls.append(document.querySelector('#scenario-template').content.cloneNode(true));
  addOptions(controls.querySelector('.edit-campus'), data.headcounts.map(row => [
    row.campus, campusLabel(row.campus, 'csu'),
  ]));
  view.assumptions = defaultAssumptions(view.state.year);
  view.assumptionsEdited = false;

  controls.querySelector('.scenario-mode').addEventListener('change', event => {
    view.state.mode = event.target.value;
    controls.querySelector('.campus-picker').hidden = view.state.mode === 'uniform';
    syncScenarioInputs(view);
    updateAll();
  });
  controls.querySelector('.edit-campus').addEventListener('change', () => syncScenarioInputs(view));

  function updateInputs() {
    const shareInput = controls.querySelector('.share');
    const payInput = controls.querySelector('.pay');
    const share = shareInput.valueAsNumber;
    const pay = payInput.valueAsNumber;
    const validShare = Number.isFinite(share) && share >= 0 && share <= 99.9;
    const validPay = Number.isFinite(pay) && pay >= 0;
    // Invalid or unfinished input leaves the chart on its last valid assumptions.
    // A 100% lecturer share is incompatible with a positive retained ladder count.
    shareInput.setAttribute('aria-invalid', String(!validShare));
    payInput.setAttribute('aria-invalid', String(!validPay));
    controls.querySelector('.input-error').textContent = validShare && validPay
      ? '' : 'Share: 0-99.9%. Annual pay: a finite, nonnegative amount.';
    if (!validShare || !validPay) return;
    Object.assign(currentScenario(view), { share, pay });
    view.assumptionsEdited = true;
    updateAll();
  }
  controls.querySelector('.share').addEventListener('input', updateInputs);
  controls.querySelector('.pay').addEventListener('input', updateInputs);
  controls.querySelector('.headcount-button').addEventListener('click', () => {
    const defaults = defaultAssumptions(view.state.year);
    for (const [campus, inputs] of Object.entries(view.assumptions.campuses)) {
      inputs.share = defaults.campuses[campus].share;
    }
    view.state.mode = 'campus';
    controls.querySelector('.scenario-mode').value = 'campus';
    controls.querySelector('.campus-picker').hidden = false;
    view.assumptionsEdited = true;
    syncScenarioInputs(view);
    updateAll();
  });
  controls.querySelector('.reset-button').addEventListener('click', () => {
    view.assumptions = defaultAssumptions(view.state.year);
    view.assumptionsEdited = false;
    syncScenarioInputs(view);
    updateAll();
  });
  syncScenarioInputs(view);
}

function fillFilters(view) {
  // University rows can be filtered by department, and department rows by campus.
  // Include labels from either dataset so groups with a missing side remain usable.
  const field = view.state.group === 'university' ? 'department' : 'campus';
  const cells = [...data.faculty[view.system], ...view.students];
  const values = [...new Set(cells.map(cell => cell[field]))];
  const label = value => field === 'campus'
    ? campusLabel(value, view.system) : value ?? 'Unspecified department';
  values.sort((a, b) => label(a).localeCompare(label(b)));
  view.root.querySelector('.filter-label').textContent = field === 'campus'
    ? 'University filter' : 'Department filter';
  addOptions(view.root.querySelector('.filter'), [
    ['all', field === 'campus' ? 'All universities' : 'All departments'],
    ...values.map(value => [value ?? '__unspecified__', label(value)]),
  ]);
}

function createView(system) {
  // Clone the same HTML component twice rather than maintaining separate chart markup.
  const root = document.querySelector('#comparison-template').content.firstElementChild.cloneNode(true);
  root.id = system;
  const heading = root.querySelector('.system-title');
  heading.id = `${system}-title`;
  heading.textContent = system === 'uc' ? 'University of California' : 'California State University';
  root.setAttribute('aria-labelledby', heading.id);
  root.querySelector('.count-label').textContent = system === 'uc' ? 'Lecturer pay records' : 'Modeled lecturers';
  root.querySelector('.pay-label').textContent = system === 'uc' ? 'Observed lecturer mean pay' : 'Estimated lecturer mean pay';
  const analysis = system === 'uc' ? [
    'At UC Berkeley, the departments where students out-earn faculty (Computer Science & Public Administration) also have the highest percentages of lecturers (61% lecturers & 77% lecturers)',
    'The higher the percentage of lecturers in a department, the smaller the gap is between faculty and graduate pay, and some departments rely more heavily on lecturers ',
    'Some universities rely much more heavily on lecturers (Berkeley 49% vs. UCSB 26.7%), and this is also directly related to gaps',
  ] : [
    'At the CSU level, we were not able to robustly collect lecturer data for each campus. Thus, we created this tool that allows you to see how gaps change when the percentages of lecturers and their mean vary. ',
  ];
  const list = document.createElement('ul');
  for (const text of analysis) {
    const item = document.createElement('li');
    item.textContent = text;
    list.append(item);
  }
  root.querySelector('.analysis').append(list);
  document.querySelector('#charts').append(root);

  const view = {
    system,
    root,
    students: data.students.filter(cell => cell.system === system),
    state: {
      year: 2024,
      horizon: 1,
      group: 'university',
      filter: 'all',
      order: 'gap',
      mode: 'uniform',
    },
    selectedKey: undefined,
    rows: [],
  };
  addOptions(root.querySelector('.year'), [...data.years].reverse().map(year => [year, year]));
  root.querySelector('.year').value = view.state.year;
  fillFilters(view);
  if (system === 'csu') setupScenario(view);

  for (const field of ['group', 'filter', 'year', 'horizon', 'sort']) {
    root.querySelector(`.${field}`).addEventListener('change', event => {
      let value = event.target.value;
      if (field === 'year' || field === 'horizon') value = Number(value);
      if (value === '__unspecified__') value = null;
      view.state[field === 'sort' ? 'order' : field] = value;
      view.selectedKey = undefined;
      if (field === 'group') {
        view.state.filter = 'all';
        fillFilters(view);
      }
      if (field === 'year' && system === 'csu' && !view.assumptionsEdited) {
        // Changing year refreshes the reference pay only if the reader has not edited it.
        view.assumptions = defaultAssumptions(view.state.year);
        syncScenarioInputs(view);
      }
      updateAll();
    });
  }
  return view;
}

function calculateRows(view) {
  // First resolve faculty pay for a complete year; only then apply display filters.
  const cells = data.faculty[view.system].filter(cell => cell.year === view.state.year);
  let faculty;
  if (view.system === 'uc') {
    faculty = observedFaculty(cells);
  } else {
    const inputsForCampus = campus => view.state.mode === 'uniform'
      ? view.assumptions.uniform : view.assumptions.campuses[campus];
    const headcounts = data.headcounts.map(row => ({
      ...row,
      // Changing share retains the supplied tenure-track headcount.
      // Solving share = lecturers / (ladder + lecturers) gives this lecturer count.
      lecturer_total: row.tenure_track_total * inputsForCampus(row.campus).share
        / (100 - inputsForCampus(row.campus).share),
    }));
    const pay = Object.fromEntries(data.headcounts.map(row => [
      row.campus, inputsForCampus(row.campus).pay,
    ]));
    faculty = estimateCsuFaculty(cells, headcounts, pay);
  }
  // The model aggregates each side independently; missing student data never drops pay.
  const rows = buildComparisonRows(
    faculty, view.students, view.state.group, view.state.filter, view.state.horizon,
  );
  for (const row of rows) {
    row.label = view.state.group === 'university'
      ? campusLabel(row.key, view.system) : row.key ?? 'Unspecified department';
  }
  view.rows = sortRows(rows, view.state.order);
}

function selectedRow(view) {
  return view.rows.find(row => row.key === view.selectedKey);
}

function renderPanel(view, hoveredRow) {
  // Hover/focus takes precedence over a pinned row; otherwise summarize all faculty rows.
  const row = hoveredRow ?? selectedRow(view);
  const rows = row ? [row] : view.rows;
  const count = sum(rows, 'count');
  const lecturers = sum(rows, 'lecturerCount');
  const lecturerPay = sum(rows, 'lecturerPaySum');
  view.root.querySelector('.panel-context').textContent = row ? row.label : 'All displayed faculty groups';
  view.root.querySelector('.lecturer-count').textContent = count > 0 ? formatNumber(lecturers) : 'No data';
  view.root.querySelector('.lecturer-share').textContent = count > 0 ? `${formatNumber(100 * lecturers / count)}%` : 'No data';
  view.root.querySelector('.lecturer-pay').textContent = formatMoney(lecturers > 0 ? lecturerPay / lecturers : null);
}

function renderSelection(view) {
  // A clicked row stays selected after the pointer leaves the chart.
  const row = selectedRow(view);
  const details = view.root.querySelector('.row-detail');
  details.hidden = !row;
  if (row) renderDetails(details, rowDetails(row, view.system));
  renderPanel(view);
}

function showTooltip(view, event, row) {
  renderDetails(tooltip, rowDetails(row, view.system));
  tooltip.hidden = false;
  const bounds = event.currentTarget.getBoundingClientRect();
  // Keyboard focus has no pointer coordinates, so fall back to the row's position.
  const x = event.clientX || bounds.left + bounds.width / 2;
  const y = event.clientY || bounds.top;
  tooltip.style.left = `${Math.max(8, Math.min(x + 12, innerWidth - tooltip.offsetWidth - 8))}px`;
  tooltip.style.top = `${Math.max(8, Math.min(y + 12, innerHeight - tooltip.offsetHeight - 8))}px`;
  renderPanel(view, row);
}

function renderView(view, maximum) {
  // Rendering receives already-calculated rows and callbacks for page interactions.
  const svg = view.root.querySelector('.chart');
  svg.setAttribute('aria-label', `${view.system.toUpperCase()} faculty gross pay (${view.state.year}) and ${view.state.horizon}-year student earnings, US dollars`);
  drawChart(svg, view.rows, maximum, view.selectedKey, {
    hover: (event, row) => showTooltip(view, event, row),
    leave: () => {
      tooltip.hidden = true;
      renderPanel(view);
    },
    select: row => {
      view.selectedKey = view.selectedKey === row.key ? undefined : row.key;
      renderSelection(view);
    },
    selectedKey: () => view.selectedKey,
  });
  const missing = view.rows.filter(row => row.gap === null).length;
  const unavailable = sum(view.rows, 'unavailableCells');
  view.root.querySelector('.status').textContent = `${view.rows.length} groups | Faculty: ${view.state.year} | Earnings: ${view.state.horizon} year(s) after graduation`;
  view.root.querySelector('.missing-status').textContent = `${missing} groups without a complete comparison${unavailable ? ` | ${unavailable} CSU department estimates unavailable` : ''}`;
  renderSelection(view);
}

function updateAll() {
  tooltip.hidden = true;
  views.forEach(calculateRows);
  // A common axis makes dollar distances comparable between the UC and CSU charts.
  const values = views.flatMap(view => view.rows.flatMap(row => [row.faculty, row.student]))
    .filter(value => value !== null);
  const maximum = d3.scaleLinear().domain([0, Math.max(100000, ...values) * 1.08]).nice(4).domain()[1];
  views.forEach(view => renderView(view, maximum));
}

async function init() {
  try {
    if (!window.d3) throw new Error('D3 could not load. Check your internet connection.');
    const response = await fetch(new URL('../data/chart-data.json', import.meta.url), {
      // Re-exporting local source data should become visible on the next page reload.
      cache: 'no-store',
    });
    if (!response.ok) throw new Error(`Data request failed (${response.status}).`);
    data = await response.json();
    // Exclude UCSF from rows, filters, and aggregates without changing source data.
    data.faculty.uc = data.faculty.uc.filter(cell => cell.campus !== 'san francisco');
    data.students = data.students.filter(cell => cell.system !== 'uc' || cell.campus !== 'san francisco');
    views.push(createView('uc'), createView('csu'));
    updateAll();
    document.querySelector('#load-status').hidden = true;
    let frame;
    let previousWidth;
    new ResizeObserver(entries => {
      const width = entries[0].contentRect.width;
      // Redrawing changes chart height; react only to width to avoid a resize loop.
      if (width === previousWidth) return;
      previousWidth = width;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateAll);
    }).observe(document.querySelector('#charts'));
    window.addEventListener('scroll', () => {
      tooltip.hidden = true;
    }, { passive: true });
  } catch (error) {
    document.querySelector('#load-status').textContent = `Unable to load charts. ${error.message}`;
    console.error(error);
  }
}

// Wait for the deferred D3 CDN script as well as this module.
if (document.readyState === 'complete') init();
else window.addEventListener('load', init, { once: true });
