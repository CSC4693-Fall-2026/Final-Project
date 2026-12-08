// Generated with the support of codex
// Presentation helpers and D3 drawing. Pay and earnings calculations live in model.mjs.
const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export function formatMoney(value) {
  return value === null ? 'No data' : currency.format(value);
}

export function formatNumber(value) {
  return decimal.format(value);
}

function formatGap(value) {
  if (value === null) return 'Not available';
  return `${value < 0 ? '-' : '+'}${currency.format(Math.abs(value))}`;
}

export function campusLabel(campus, system) {
  if (campus === 'uc sf law') return 'UC SF Law';
  if (campus === 'ucop') return 'UC Office of the President';
  const name = campus.replace(/\b\w/g, letter => letter.toUpperCase());
  return `${system.toUpperCase()} ${name}`;
}

export function rowDetails(row, system) {
  // Reuse these fields in both the temporary tooltip and the pinned detail panel.
  const fields = [
    ['Group', row.label],
    ['Faculty mean gross pay', formatMoney(row.faculty)],
    ['Student weighted program medians', formatMoney(row.student)],
    ['Faculty minus students', formatGap(row.gap)],
    [system === 'uc' ? 'Faculty pay records' : 'Modeled faculty headcount', formatNumber(row.count)],
    ['Reported earnings count', formatNumber(row.studentCount)],
    ['Usable program records', formatNumber(row.programs)],
  ];
  if (row.gap !== null && row.student > 0) {
    fields.push(['Gap / student benchmark', `${formatNumber(100 * row.gap / row.student)}%`]);
  }
  if (row.unavailableCells) {
    fields.push(['CSU department estimates unavailable', formatNumber(row.unavailableCells)]);
  }
  return fields;
}

export function renderDetails(element, fields) {
  // Insert text through DOM properties so dataset labels are not interpreted as HTML.
  element.replaceChildren();
  for (const [name, value] of fields) {
    const entry = document.createElement('div');
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = name;
    description.textContent = value;
    entry.append(term, description);
    element.append(entry);
  }
}

function wrapLabel(element, label, x) {
  // SVG does not wrap text automatically; place each line in its own tspan.
  const lines = [''];
  for (const word of label.split(' ')) {
    const index = lines.length - 1;
    if ((lines[index] + ' ' + word).trim().length > 30) {
      lines.push(word);
    } else {
      lines[index] += (lines[index] ? ' ' : '') + word;
    }
  }
  lines.forEach((line, index) => {
    d3.select(element).append('tspan')
      .attr('x', x)
      .attr('dy', index ? 13 : lines.length > 1 ? -4 : 3)
      .text(line);
  });
}

export function drawChart(element, rows, maximum, selectedKey, handlers) {
  // Fit the available panel; long row labels wrap rather than widening the page.
  const width = Math.max(280, element.parentElement.clientWidth);
  const narrow = width < 560;
  const left = narrow ? 126 : 200;
  const right = narrow ? 82 : 124;
  const top = 58;
  const rowHeight = narrow ? 54 : 44;
  const height = Math.max(130, top + rows.length * rowHeight + 16);
  const svg = d3.select(element);
  // Rebuild a modest number of rows on each control change; no animation state is needed.
  svg.selectAll('*').remove();
  svg.attr('viewBox', `0 0 ${width} ${height}`);
  svg.append('title').text(element.getAttribute('aria-label'));

  const x = d3.scaleLinear().domain([0, maximum]).range([left, width - right]);
  // Long axis ticks double as vertical dollar grid lines across the chart.
  svg.append('g')
    .attr('transform', 'translate(0,38)')
    .call(d3.axisTop(x).ticks(narrow ? 2 : 4).tickFormat(value => `$${d3.format('~s')(value)}`)
      .tickSize(-(height - top)));
  svg.append('text').attr('x', width - 8).attr('y', 16)
    .attr('text-anchor', 'end').attr('class', 'gap-label').text('Faculty - students');

  if (!rows.length) {
    svg.append('text').attr('x', 10).attr('y', 70).text('No data for this selection.');
    return;
  }

  const groups = svg.selectAll('.chart-row').data(rows).join('g')
    .attr('class', 'chart-row')
    .attr('transform', (_, index) => `translate(0,${top + index * rowHeight})`)
    .attr('tabindex', 0)
    .attr('role', 'button')
    .attr('aria-pressed', row => String(row.key === selectedKey))
    .attr('aria-label', row => `${row.label}. Faculty ${formatMoney(row.faculty)}. Student benchmark ${formatMoney(row.student)}. Gap ${formatGap(row.gap)}.`)
    .classed('selected', row => row.key === selectedKey);

  // The full-row rectangle provides a generous pointer and keyboard focus target.
  groups.append('rect').attr('class', 'row-background')
    .attr('x', 0).attr('y', -20).attr('width', width).attr('height', rowHeight - 2);
  groups.append('text').attr('x', left - 14).attr('text-anchor', 'end')
    .each(function(row) {
      wrapLabel(this, row.label, left - 14);
    });
  // Only connect complete pairs. Missing values must never become zero-dollar dots.
  groups.filter(row => row.gap !== null).append('line')
    .attr('x1', row => x(row.student)).attr('x2', row => x(row.faculty))
    .attr('stroke', '#d6d6d6').attr('stroke-width', 3);
  groups.filter(row => row.student !== null).append('circle')
    .attr('cx', row => x(row.student)).attr('r', 5)
    .attr('fill', 'var(--student)').attr('stroke', 'white');
  groups.filter(row => row.faculty !== null).append('circle')
    .attr('cx', row => x(row.faculty)).attr('r', 5)
    .attr('fill', 'var(--faculty)').attr('stroke', 'white');
  groups.append('text').attr('x', width - 8).attr('y', 4)
    .attr('text-anchor', 'end').attr('class', 'gap-label')
    .text(row => {
      if (row.gap !== null) return formatGap(row.gap);
      if (row.faculty === null && row.student === null) return 'No pay / earnings data';
      return row.faculty === null ? 'No faculty data' : 'No student data';
    });

  function selectRow(row) {
    // Page state owns the selection; update the SVG highlight without recalculating pay.
    handlers.select(row);
    const selected = handlers.selectedKey();
    groups.classed('selected', item => item.key === selected)
      .attr('aria-pressed', item => String(item.key === selected));
  }
  // Hover and keyboard focus share details; click, Enter, and Space pin a row.
  groups.on('pointerenter', handlers.hover)
    .on('pointermove', handlers.hover)
    .on('pointerleave', handlers.leave)
    .on('focus', handlers.hover)
    .on('blur', handlers.leave)
    .on('click', (_, row) => selectRow(row))
    .on('keydown', (event, row) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectRow(row);
      }
      if (event.key === 'Escape') handlers.leave();
    });
}
