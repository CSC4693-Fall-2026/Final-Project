// AI assistance: OpenAI Codex helped implement and test this explorer.

'use strict';

const el = (id) => document.getElementById(id);
const chart = el('chart');
const tooltip = el('tooltip');
const system = el('system');
const campus = el('campus');
const department = el('department');
const horizon = el('horizon');
const controls = document.querySelector('.controls');
const viewOptions = document.querySelector('.view-options');
const chartFooter = document.querySelector('.chart-footer');

const systemColors = { CSU: '#6250d6', UC: '#eb6834' };
const palette = ['#6250d6', '#b94d25', '#17736b', '#2c649a', '#963762', '#6b631b'];
const facultyColor = '#555';
const graduateColor = '#b94d25';
const pageSize = 10;
const years = [1, 5];
const currency = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
});
const number = new Intl.NumberFormat('en-US');
const money = (value) => currency.format(value).replace('-', '−');
const signed = (value) => value > 0 ? `+${money(value)}` : money(value);
const tickMoney = (value) => value === 0 ? '$0' : `${value < 0 ? '−' : ''}$${Math.abs(value) / 1000}k`;
const selectedRadio = (name) => document.querySelector(`input[name="${name}"]:checked`).value;
const groupId = ({ level, system, campus, department }) => JSON.stringify([level, system, campus, department]);
const groupLabel = (group) => group.label;
const trendColor = (group, index) => systemColors[groupLabel(group)] ?? palette[index];
const byLabel = (a, b) => groupLabel(a).localeCompare(groupLabel(b));

let groups;
let currentPage = 0;
let selectionScope;
let selected = new Set();
let lastWidth = 0;

function updateSelect(select, values, initialLabel) {
  const previous = select.value;
  const options = Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
  select.replaceChildren(new Option(initialLabel, ''), ...options.map((value) => new Option(value, value)));
  if (options.includes(previous)) select.value = previous;
}

function filteredGroups() {
  const split = selectedRadio('split');
  const cells = groups.filter((group) => group.level === 'campus-department');
  el('system-filter').hidden = split === 'system';
  el('campus-filter').hidden = split !== 'department';
  el('department-filter').hidden = split === 'department';

  updateSelect(system, split === 'system' ? [] : cells.map((group) => group.system), 'UC and CSU');
  const systemCells = cells.filter((group) => !system.value || group.system === system.value);
  updateSelect(campus, split === 'department' ? systemCells.map((group) => group.campus) : [], 'All campuses');
  updateSelect(department, split === 'department' ? [] : systemCells.map((group) => group.department), 'All departments');

  if (split === 'system') {
    return department.value
      ? groups.filter((group) => group.level === 'department' && group.system && group.department === department.value)
        .map((group) => ({ ...group, label: group.system }))
      : groups.filter((group) => group.level === 'system');
  }
  if (split === 'campus') {
    const matches = department.value
      ? systemCells.filter((group) => group.department === department.value)
      : groups.filter((group) => group.level === 'campus' && (!system.value || group.system === system.value));
    return matches.map((group) => ({ ...group, label: group.campus }));
  }
  return campus.value
    ? systemCells.filter((group) => group.campus === campus.value)
    : groups.filter((group) => group.level === 'department' && (group.system || '') === system.value);
}

function updateSeries(available, view) {
  const scope = JSON.stringify([selectedRadio('split'), system.value, campus.value, department.value]);
  if (scope !== selectionScope) {
    const ranked = available.slice().sort((a, b) => b.cells - a.cells || b.programs - a.programs || byLabel(a, b));
    selected = new Set(ranked.slice(0, 4).map(groupId));
    selectionScope = scope;
  }
  el('series-picker').hidden = view !== 'trend' || available.length === 0;
  if (view !== 'trend') return;

  const picker = el('series-options');
  const focused = picker.contains(document.activeElement) ? document.activeElement.value : null;
  const oldScroll = picker.scrollTop;
  el('series-hint').textContent = available.length > palette.length ? `Choose up to ${palette.length} groups.` : '';
  const choices = available.map((group) => {
    const id = groupId(group);
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'series';
    input.value = id;
    input.checked = selected.has(id);
    input.disabled = !input.checked && selected.size >= palette.length;
    label.append(input, document.createTextNode(groupLabel(group)));
    return label;
  });
  picker.replaceChildren(...choices);
  picker.scrollTop = oldScroll;
  if (focused) Array.from(picker.querySelectorAll('input')).find((input) => input.value === focused)?.focus({ preventScroll: true });
}

function makeSvg(width, height) {
  return d3.select(chart).append('svg').attr('viewBox', `0 0 ${width} ${height}`).attr('role', 'group');
}

function placeTooltip(x, y) {
  const margin = 8;
  tooltip.style.left = `${Math.max(margin, Math.min(x + 12, innerWidth - tooltip.offsetWidth - margin))}px`;
  const top = y + 12 + tooltip.offsetHeight > innerHeight ? y - tooltip.offsetHeight - 12 : y + 12;
  tooltip.style.top = `${Math.max(margin, top)}px`;
}

function mark(selection, describe) {
  return selection.classed('mark', true).attr('tabindex', 0).attr('role', 'img').attr('aria-label', describe)
    .on('pointerenter focus', function (event, datum) {
      tooltip.textContent = describe(datum);
      tooltip.hidden = false;
      const bounds = this.getBoundingClientRect();
      const x = event.type === 'focus' ? bounds.left + bounds.width / 2 : event.clientX;
      const y = event.type === 'focus' ? bounds.top + bounds.height / 2 : event.clientY;
      placeTooltip(x, y);
    })
    .on('pointermove', (event) => placeTooltip(event.clientX, event.clientY))
    .on('pointerleave blur', () => { tooltip.hidden = true; });
}

function drawTrend(width, rows) {
  const height = width < 500 ? 248 : 315;
  const margin = { top: 18, right: 36, bottom: 37, left: 62 };
  const svg = makeSvg(width, height);
  const values = rows.flatMap((group) => years.map((year) => group.horizons[year].gap));
  const y = d3.scaleLinear()
    .domain([Math.min(0, ...values), Math.max(0, ...values) || 1]).nice(5)
    .range([height - margin.bottom, margin.top]);
  const markInset = Math.min(72, width * 0.13);
  const x = d3.scalePoint().domain(years).range([margin.left + markInset, width - margin.right - markInset]);
  svg.append('g').attr('class', 'grid').attr('transform', `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat(tickMoney).tickSize(margin.left + margin.right - width).tickPadding(8));
  svg.append('line').attr('class', 'zero-line').attr('x1', margin.left).attr('x2', width - margin.right)
    .attr('y1', y(0)).attr('y2', y(0));
  svg.append('g').attr('class', 'chart-axis').attr('transform', `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).tickSize(0).tickPadding(12).tickFormat((year) => `Year ${year}`));

  const line = d3.line().x((point) => x(point.year)).y((point) => y(point.gap));
  rows.forEach((group, index) => {
    const points = years.map((year) => ({ year, ...group.horizons[year] }));
    const color = trendColor(group, index);
    svg.append('path').datum(points).attr('d', line).attr('fill', 'none').attr('stroke', color).attr('stroke-width', 3);
    const dots = svg.append('g').selectAll('circle').data(points).join('circle')
      .attr('cx', (point) => x(point.year)).attr('cy', (point) => y(point.gap))
      .attr('r', 5.5).attr('fill', color).attr('stroke', '#fff').attr('stroke-width', 2);
    mark(dots, (point) => `${groupLabel(group)} · Year ${point.year}\nGap ${signed(point.gap)}\n${number.format(group.cells)} matched campus–department pairs`);
  });
}

function drawRows(width, rows, allRows, view, year) {
  const box = view === 'box';
  const left = Math.min(width < 500 ? 136 : 205, Math.round(width * 0.4));
  const right = width < 500 ? 25 : 49;
  const rowHeight = width < 500 ? 37 : 38;
  const top = 27;
  const bottom = top + rows.length * rowHeight;
  const height = bottom + 32;
  const svg = makeSvg(width, height);
  const values = allRows.flatMap((group) => box
    ? [group.facultyBox.high, group.horizons[year].graduate]
    : [group.horizons[year].gap]);
  const x = d3.scaleLinear().domain([Math.min(0, ...values), Math.max(0, ...values) || 1]).nice(5)
    .range([left, width - right]);
  const y = d3.scaleBand().domain(rows.map(groupId)).range([top, bottom]).padding(0.22);
  const centeredY = (group) => y(groupId(group)) + y.bandwidth() / 2;
  const ticks = width < 500 ? 3 : 5;
  svg.append('g').attr('class', 'grid').attr('transform', `translate(0,${bottom})`)
    .call(d3.axisBottom(x).ticks(ticks).tickFormat(tickMoney).tickSize(top - bottom).tickPadding(8));
  if (!box) svg.append('line').attr('class', 'zero-line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', top).attr('y2', bottom);

  const labels = svg.append('g').selectAll('text').data(rows).join('text')
    .attr('class', 'axis-label').attr('x', left - 8).attr('y', centeredY)
    .attr('text-anchor', 'end').attr('dominant-baseline', 'middle').text(groupLabel);
  labels.each(function (group) {
    const label = groupLabel(group);
    let prefix = label;
    while (this.getComputedTextLength() > left - 13 && prefix.length > 1) {
      prefix = prefix.slice(0, -1);
      this.textContent = `${prefix.trimEnd()}…`;
    }
    if (prefix !== label) {
      d3.select(this).append('title').text(label);
      mark(d3.select(this), () => label);
    }
  });

  const marks = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (group) => `translate(0,${centeredY(group)})`);
  marks.append('rect').attr('x', left).attr('y', -rowHeight / 2).attr('width', width - left - right)
    .attr('height', rowHeight).attr('fill', 'transparent');
  if (box) {
    marks.append('line').attr('x1', (g) => x(g.facultyBox.low)).attr('x2', (g) => x(g.facultyBox.high)).attr('stroke', facultyColor);
    for (const bound of ['low', 'high']) {
      marks.append('line').attr('x1', (g) => x(g.facultyBox[bound])).attr('x2', (g) => x(g.facultyBox[bound]))
        .attr('y1', -6).attr('y2', 6).attr('stroke', facultyColor);
    }
    marks.append('rect').attr('x', (g) => x(g.facultyBox.q1)).attr('y', -10).attr('height', 20)
      .attr('width', (g) => Math.max(1, x(g.facultyBox.q3) - x(g.facultyBox.q1))).attr('fill', '#ececec').attr('stroke', facultyColor);
    marks.append('line').attr('x1', (g) => x(g.facultyBox.median)).attr('x2', (g) => x(g.facultyBox.median))
      .attr('y1', -10).attr('y2', 10).attr('stroke', facultyColor).attr('stroke-width', 2);
    marks.append('circle').attr('cx', (g) => x(g.horizons[year].graduate)).attr('r', 5.5)
      .attr('fill', graduateColor).attr('stroke', '#fff').attr('stroke-width', 1.5);
    mark(marks, (g) => `${groupLabel(g)}\nFaculty median ${money(g.facultyBox.median)} · ${number.format(g.facultyBox.count)} payroll records\n10th–90th percentile ${money(g.facultyBox.low)} to ${money(g.facultyBox.high)}\nYear ${year} graduate earnings ${money(g.horizons[year].graduate)}`);
  } else {
    const value = (group) => group.horizons[year].gap;
    marks.append('rect').attr('x', (g) => Math.min(x(0), x(value(g)))).attr('y', -8).attr('height', 16)
      .attr('width', (g) => Math.max(1, Math.abs(x(value(g)) - x(0))))
      .attr('rx', 2).attr('fill', (g) => value(g) < 0 ? graduateColor : facultyColor);
    mark(marks, (g) => `${groupLabel(g)} · Year ${year}\nGap ${signed(value(g))}\n${number.format(g.cells)} matched campus–department pairs`);
  }
}

function setLegend(entries) {
  const legend = el('chart-legend');
  legend.hidden = entries.length === 0;
  legend.replaceChildren(...entries.map(([color, label, shape]) => {
    const item = document.createElement('span');
    const swatch = document.createElement('i');
    swatch.style.backgroundColor = color;
    if (shape === 'box') swatch.className = 'box-key';
    swatch.setAttribute('aria-hidden', 'true');
    item.append(swatch, document.createTextNode(label));
    return item;
  }));
}

function updateTable(rows, view, year) {
  let headings;
  let values;
  if (view === 'box') {
    headings = ['Group', '10th percentile', '25th percentile', 'Faculty median', '75th percentile', '90th percentile', `Year ${year} graduate earnings`, 'Faculty records'];
    values = rows.map((g) => [groupLabel(g), ...['low', 'q1', 'median', 'q3', 'high'].map((key) => money(g.facultyBox[key])),
      money(g.horizons[year].graduate), number.format(g.facultyBox.count)]);
  } else {
    const chartYears = view === 'trend' ? years : [year];
    headings = ['Group', ...chartYears.map((y) => `Year ${y} gap`), 'Matched pairs', 'Programs'];
    values = rows.map((g) => [groupLabel(g), ...chartYears.map((y) => signed(g.horizons[y].gap)), number.format(g.cells), number.format(g.programs)]);
  }
  const table = document.createElement('table');
  const header = table.createTHead().insertRow();
  for (const label of headings) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = label;
    header.append(cell);
  }
  const body = table.createTBody();
  for (const row of values) {
    const tr = body.insertRow();
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = row[0];
    tr.append(name);
    for (const value of row.slice(1)) tr.insertCell().textContent = value;
  }
  el('data-table').replaceChildren(table);
}

function render(refreshControls = true) {
  const available = filteredGroups().sort(byLabel);
  const view = selectedRadio('view');
  const year = Number(horizon.value);
  if (refreshControls) updateSeries(available, view);
  const viewCopy = {
    trend: ['The gap after graduation', 'Median faculty pay minus median graduate earnings, in 2024 dollars. The dashed line marks equal pay.'],
    bars: ['Graduate and faculty pay gaps', 'Median faculty pay minus median graduate earnings, ranked from lowest to highest in 2024 dollars.'],
    box: ['How faculty pay varies', '2024 gross pay across matched faculty records, with graduate earnings marked for comparison.'],
  };
  el('chart-title').textContent = viewCopy[view][0];
  el('chart-caption').textContent = viewCopy[view][1];
  el('horizon-filter').hidden = view === 'trend';

  let rows = available;
  if (view === 'trend') rows = available.filter((group) => selected.has(groupId(group)));
  if (view === 'bars') rows.sort((a, b) => a.horizons[year].gap - b.horizons[year].gap || byLabel(a, b));
  if (view === 'box') rows.sort((a, b) => a.facultyBox.median - b.facultyBox.median || byLabel(a, b));
  const start = currentPage * pageSize;
  const visible = view === 'trend' ? rows : rows.slice(start, start + pageSize);
  const hasRows = visible.length > 0;
  el('chart-status').hidden = hasRows;
  el('chart-status').textContent = available.length ? 'Choose a group to show its trend.' : 'There are no matched records for these filters.';
  el('data-details').hidden = !hasRows;
  chartFooter.hidden = !hasRows;
  tooltip.hidden = true;
  chart.replaceChildren();

  if (!hasRows) {
    setLegend([]);
    return;
  }
  const width = Math.max(230, Math.round(chart.getBoundingClientRect().width));
  if (view === 'trend') {
    drawTrend(width, visible);
    setLegend(visible.map((group, index) => [trendColor(group, index), groupLabel(group)]));
  } else {
    drawRows(width, visible, rows, view, year);
    setLegend(view === 'bars'
      ? [[graduateColor, 'Graduates earn more'], [facultyColor, 'Faculty earn more']]
      : [[facultyColor, 'Faculty pay distribution', 'box'], [graduateColor, `Year ${year} graduate earnings`]]);
  }
  el('pagination').hidden = view === 'trend' || rows.length <= pageSize;
  el('prev-page').disabled = currentPage === 0;
  el('next-page').disabled = start + pageSize >= rows.length;
  el('chart-context').textContent = view === 'trend'
    ? `${number.format(visible.length)} of ${number.format(available.length)} groups shown`
    : `Showing ${start + 1}–${start + visible.length} of ${number.format(rows.length)} groups`;
  updateTable(visible, view, year);
}

async function start() {
  try {
    if (!window.d3) throw new Error('D3 could not load.');
    const response = await fetch('pay-gap-data.json');
    if (!response.ok) throw new Error(`Data request returned ${response.status}.`);
    const payload = await response.json();
    groups = payload.groups.map((group) => ({ ...group, label: group.department || group.campus || group.system }));
    el('coverage').textContent = `The Scorecard figures cover federally aided graduates with reportable earnings. Each matched campus–department pair needs at least ${payload.minFacultyRecords} eligible faculty payroll records and one program with reported earnings at both horizons. The two program medians can describe different groups of graduates.`;

    controls.addEventListener('change', (event) => {
      if (event.target.name === 'series') {
        if (event.target.checked) selected.add(event.target.value);
        else selected.delete(event.target.value);
      }
      currentPage = 0;
      render();
    });
    for (const control of [viewOptions, horizon]) {
      control.addEventListener('change', () => { currentPage = 0; render(); });
    }
    el('prev-page').addEventListener('click', () => { currentPage -= 1; render(false); });
    el('next-page').addEventListener('click', () => { currentPage += 1; render(false); });
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (width && width !== lastWidth) {
        lastWidth = width;
        render(false);
      }
    }).observe(chart);
    render();
  } catch (error) {
    console.error(error);
    el('chart-status').textContent = location.protocol === 'file:'
      ? 'Open this folder through a local web server to load the charts.'
      : 'The chart could not load. Check that the data file and D3 are available.';
  }
}

start();
