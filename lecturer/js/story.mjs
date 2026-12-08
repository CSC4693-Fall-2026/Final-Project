import { buildStoryData, campusExtremes } from './story-data.mjs';
import { campusLabel, formatMoney, formatNumber, renderDetails } from './chart.mjs';

const section = document.querySelector('#lecturer-story');
const box = section.querySelector('#lecturer-story-chart');
const tooltip = document.querySelector('#lecturer-story-tooltip');
const status = document.querySelector('#lecturer-load-status');
const legend = document.querySelector('#lecturer-story-legend');
const heading = document.querySelector('#lecturer-scene-title');
const horizonControls = document.querySelector('#lecturer-horizon');
const pageControls = document.querySelector('#lecturer-chart-pages');
const estimateNote = document.querySelector('#lecturer-estimate-note');
const estimateButton = estimateNote.querySelector('button');
const estimateDisclaimer = document.querySelector('#lecturer-estimate-disclaimer');
let chartPage = 0;
let pageScene;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const percent = value => value === null ? 'No data' : `${formatNumber(value)}%`;
const gap = value => value === null ? 'Not available' : `${value < 0 ? '-' : '+'}${formatMoney(Math.abs(value))}`;
let scene = -1;
let story;
let gapDomain;
let modelGapDomain;
let payDomain;
let pinned;
let renderedScene;
let horizon = 'both';
let disclaimerPinned = false;
let disclaimerTimer;

function hideDisclaimer() {
  clearTimeout(disclaimerTimer);
  disclaimerPinned = false;
  estimateDisclaimer.hidden = true;
  estimateButton.setAttribute('aria-expanded', 'false');
}

function showDisclaimer() {
  if (estimateNote.hidden) return;
  clearTimeout(disclaimerTimer);
  estimateDisclaimer.hidden = false;
  estimateButton.setAttribute('aria-expanded', 'true');
  const bounds = estimateButton.getBoundingClientRect();
  estimateDisclaimer.style.left = `${Math.max(8, Math.min(bounds.left, innerWidth - estimateDisclaimer.offsetWidth - 8))}px`;
  const top = bounds.bottom + 8;
  estimateDisclaimer.style.top = `${Math.max(8, top + estimateDisclaimer.offsetHeight <= innerHeight - 8 ? top : bounds.top - estimateDisclaimer.offsetHeight - 8)}px`;
}

function scheduleDisclaimerHide() {
  if (!disclaimerPinned && document.activeElement !== estimateButton) disclaimerTimer = setTimeout(hideDisclaimer, 160);
}

estimateButton.addEventListener('pointerenter', showDisclaimer);
estimateButton.addEventListener('focus', showDisclaimer);
estimateButton.addEventListener('pointerleave', scheduleDisclaimerHide);
estimateButton.addEventListener('blur', () => { if (!disclaimerPinned) hideDisclaimer(); });
estimateButton.addEventListener('click', () => {
  disclaimerPinned = !disclaimerPinned;
  if (disclaimerPinned) showDisclaimer(); else hideDisclaimer();
});
estimateDisclaimer.addEventListener('pointerenter', () => clearTimeout(disclaimerTimer));
estimateDisclaimer.addEventListener('pointerleave', scheduleDisclaimerHide);
document.addEventListener('keydown', event => { if (event.key === 'Escape') hideDisclaimer(); });
document.addEventListener('pointerdown', event => {
  if (!estimateNote.contains(event.target) && !estimateDisclaimer.contains(event.target)) hideDisclaimer();
});
addEventListener('scroll', hideDisclaimer, { passive: true });
addEventListener('resize', hideDisclaimer);

function hideDetails() {
  tooltip.hidden = true;
  if (pinned) pinned.setAttribute('aria-pressed', 'false');
  pinned = null;
}

function details(event, row, system, sharesOnly = false) {
  const fields = [['Group', row.label], ['Lecturer share', percent(row.share)],
    [system === 'uc' ? 'Lecturer pay records' : 'Lecturers', formatNumber(row.lecturerCount)]];
  if (!sharesOnly) fields.push(
    ['Faculty mean gross pay', formatMoney(row.faculty)],
    ['1 year after graduation', formatMoney(row.student1)],
    ['Faculty - students · 1 year after graduation', gap(row.gap1)],
    ['5 years after graduation', formatMoney(row.student5)],
    ['Faculty - students · 5 years after graduation', gap(row.gap5)],
  );
  renderDetails(tooltip, fields);
  tooltip.hidden = false;
  const bounds = event.currentTarget.getBoundingClientRect();
  const x = event.clientX || bounds.left;
  const y = event.clientY || bounds.top;
  tooltip.style.left = `${Math.max(8, Math.min(x + 12, innerWidth - tooltip.offsetWidth - 8))}px`;
  tooltip.style.top = `${Math.max(8, Math.min(y + 12, innerHeight - tooltip.offsetHeight - 8))}px`;
}

function bindDetails(groups, system, sharesOnly = false) {
  groups.attr('tabindex', 0).attr('role', 'button').attr('aria-pressed', 'false')
    .attr('aria-label', row => `${row.label}. Lecturer share ${percent(row.share)}.${sharesOnly ? '' : ` Faculty mean gross pay ${formatMoney(row.faculty)}. 1 year after graduation ${formatMoney(row.student1)}. Faculty - students ${gap(row.gap1)}. 5 years after graduation ${formatMoney(row.student5)}. Faculty - students ${gap(row.gap5)}.`}`)
    .on('pointerenter focus', (event, row) => details(event, row, system, sharesOnly))
    .on('pointermove', (event, row) => { if (!pinned) details(event, row, system, sharesOnly); })
    .on('pointerleave blur', () => { if (!pinned) hideDetails(); })
    .on('click', function(event, row) {
      const wasPinned = pinned === this;
      section.querySelectorAll('[aria-pressed="true"]').forEach(node => node.setAttribute('aria-pressed', 'false'));
      pinned = wasPinned ? null : this;
      this.setAttribute('aria-pressed', String(!wasPinned));
      if (wasPinned) hideDetails(); else details(event, row, system, sharesOnly);
    })
    .on('keydown', function(event) {
      if (event.key === 'Escape') {
        pinned = null;
        this.setAttribute('aria-pressed', 'false');
        hideDetails();
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }
    });
}

function label(selection, text, x, limit) {
  const words = text.split(' ');
  const lines = [''];
  for (const word of words) {
    if (lines.at(-1).length + word.length + (lines.at(-1) ? 1 : 0) > limit && lines.at(-1)) lines.push('');
    lines[lines.length - 1] += `${lines.at(-1) ? ' ' : ''}${word}`;
  }
  selection.attr('x', x).attr('text-anchor', 'end');
  lines.forEach((line, index) => selection.append('tspan').attr('x', x)
    .attr('y', (index - (lines.length - 1) / 2) * 16 + 5).text(line));
}

// One SVG and one stable node per campus/department keep the story continuous.
// Hidden departments sit at Berkeley's aggregate geometry, ready to split or merge.
function render(animate = false) {
  hideDetails();
  hideDisclaimer();
  const sharesOnly = scene === 3, dotsOnly = scene === -1, department = scene === 1;
  const systemScene = scene === 4 || dotsOnly, rankingScene = scene === 5, modeled = scene >= 4 || dotsOnly;
  const focused = scene === 2 || systemScene;
  const enteringUc = animate && !reduced.matches && scene === 0 && [-1, 4, 5].includes(renderedScene);
  const enteringBerkeley = animate && !reduced.matches && department && renderedScene !== 1;
  const leavingBerkeley = animate && !reduced.matches && !department && !sharesOnly && renderedScene === 1;
  renderedScene = scene;
  section.classList.toggle('lecturer-focused', focused);
  section.classList.toggle('lecturer-share-view', sharesOnly);
  section.classList.toggle('lecturer-modeled-view', modeled);
  heading.textContent = department ? 'UC Berkeley' : scene === 2 ? 'UC Berkeley / UC Santa Barbara'
    : rankingScene ? '5 highest / 5 lowest gaps' : sharesOnly ? 'Lecturer share' : systemScene ? 'UC / CSU' : 'University of California';
  legend.style.visibility = sharesOnly ? 'hidden' : 'visible';
  legend.setAttribute('aria-hidden', String(sharesOnly));
  legend.classList.toggle('lecturer-dot-legend', dotsOnly);
  legend.querySelector('.lecturer-measure-label > span').textContent = dotsOnly ? 'Faculty mean gross pay' : 'Faculty - students';
  horizonControls.disabled = dotsOnly || sharesOnly;
  horizonControls.style.visibility = dotsOnly || sharesOnly ? 'hidden' : 'visible';
  document.querySelector('#lecturer-system-legend').hidden = !sharesOnly && !modeled;
  document.querySelector('#lecturer-share-source').hidden = !sharesOnly;
  document.querySelector('#lecturer-model-source').hidden = !modeled;
  estimateNote.hidden = !modeled;
  for (const key of legend.querySelectorAll('[data-horizon]')) key.classList.toggle('is-muted', !dotsOnly && horizon !== 'both' && key.dataset.horizon !== horizon);
  if (pageScene !== scene) { chartPage = 0; pageScene = scene; }
  pageControls.hidden = true;
  const graphic = section.querySelector('.graphic');
  function panelRoom() {
    let used = 0;
    for (const child of graphic.children) {
      if (child === box || child.hidden || getComputedStyle(child).display === 'none') continue;
      const style = getComputedStyle(child);
      used += child.getBoundingClientRect().height + parseFloat(style.marginTop || 0) + parseFloat(style.marginBottom || 0);
    }
    const style = getComputedStyle(graphic);
    return Math.max(100, Math.min(innerHeight * 0.7, graphic.clientHeight - used - parseFloat(style.paddingTop || 0) - parseFloat(style.paddingBottom || 0) - 2));
  }

  const width = Math.max(300, box.clientWidth), narrow = width < 560;
  const left = narrow ? 132 : 205, right = narrow ? 65 : 88;
  let rowHeight = systemScene && narrow ? 68 : focused ? (narrow ? 88 : 104) : (narrow ? 68 : 58);
  const top = rankingScene ? 78 : 54;
  const extremes = campusExtremes(story.gapCampuses, horizon);
  const rowCount = focused ? 2 : rankingScene ? extremes.length : department ? story.departments.length : story.campuses.length;
  const overhead = 20;
  const rankingGap = rankingScene ? 32 : 0;
  let room = panelRoom();
  if (!sharesOnly && (focused || !narrow)) {
    rowHeight = Math.min(rowHeight, Math.max(focused ? 56 : 48, Math.floor((room - top - overhead - rankingGap) / rowCount)));
  }
  let pageSize = Math.max(1, rowCount);
  if (!sharesOnly && top + rowCount * rowHeight + overhead + rankingGap > room) {
    pageControls.hidden = false;
    room = panelRoom();
    pageSize = Math.max(1, Math.floor((room - top - overhead) / rowHeight));
    if (rankingScene && pageSize >= 5 && pageSize < 10) pageSize = 5;
  }
  const highestCount = Math.min(5, rowCount);
  const highestPages = Math.ceil(highestCount / pageSize);
  const groupedPages = rankingScene && pageSize < rowCount;
  const pageCount = Math.max(1, groupedPages ? highestPages + Math.ceil((rowCount - highestCount) / pageSize) : Math.ceil(rowCount / pageSize));
  chartPage = Math.max(0, Math.min(chartPage, pageCount - 1));
  const pageStart = groupedPages && chartPage >= highestPages ? highestCount + (chartPage - highestPages) * pageSize : chartPage * pageSize;
  const pageEnd = Math.min(groupedPages && chartPage < highestPages ? highestCount : rowCount, pageStart + pageSize);
  pageControls.hidden = sharesOnly || pageCount <= 1;
  document.querySelector('#lecturer-chart-prev').disabled = chartPage === 0;
  document.querySelector('#lecturer-chart-next').disabled = chartPage === pageCount - 1;
  document.querySelector('#lecturer-chart-page').textContent = `${pageStart + 1}\u2013${pageEnd} / ${rowCount}`;
  const payHeight = top + (pageEnd - pageStart) * rowHeight + overhead + (rankingScene && pageStart < 5 && pageEnd > 5 ? rankingGap : 0);
  const shareHeight = Math.max(140, Math.min(narrow ? 320 : 430, panelRoom()));
  const height = sharesOnly ? shareHeight : payHeight;
  box.style.setProperty('--lecturer-chart-height', `${height}px`);
  const comparisonGaps = story.comparison.flatMap(row => [row.gap1, row.gap5]).filter(value => value !== null);
  const comparisonDomain = d3.scaleLinear().domain([
    Math.min(0, ...comparisonGaps) * 1.12, Math.max(0, ...comparisonGaps) * 1.12,
  ]).nice(4).domain();
  const x = d3.scaleLinear().domain(dotsOnly ? payDomain : modeled ? modelGapDomain : scene === 2 ? comparisonDomain : gapDomain).range([left, width - right]);
  const shareRows = story.gapCampuses.slice().sort((a, b) => b.share - a.share || `${a.system}:${a.key}`.localeCompare(`${b.system}:${b.key}`));
  const columns = d3.scaleBand().domain(shareRows.map(row => `${row.system}:${row.key}`)).range([44, width - 5]).padding(0.18);
  const labelDepth = Math.min(120, Math.max(72, shareHeight * 0.4));
  const shareBottom = shareHeight - labelDepth - 10;
  const shareY = d3.scaleLinear().domain([0, 100]).range([shareBottom, 20]);
  const campusRows = scene === 2 ? story.comparison : story.campuses;
  const berkeley = story.campuses.find(row => row.key === 'berkeley');
  const berkeleyY = top + Math.max(0, campusRows.findIndex(row => row.key === 'berkeley')) * rowHeight + rowHeight / 2;
  const duration = animate && !reduced.matches ? 900 : 0;
  const color = system => system === 'uc' ? '#eb6834' : '#6250d6';
  const svg = d3.select(box).selectAll('svg.lecturer-motion').data([null]).join('svg').attr('class', 'lecturer-motion');
  svg.interrupt('story');
  svg.selectAll('*').interrupt('story').interrupt('visibility');
  const transition = svg.transition('story').duration(duration).ease(d3.easeCubicInOut);
  svg.transition(transition).attr('viewBox', `0 0 ${width} ${height}`);
  const axis = svg.selectAll('g.dollar-axis').data([null]).join('g').attr('class', 'pay-axis dollar-axis').attr('transform', 'translate(0,48)');
  axis.transition(transition).call(d3.axisTop(x).ticks(narrow ? 2 : 4).tickFormat(value => `$${d3.format('~s')(value)}`).tickSize(-(payHeight - 56))).attr('opacity', sharesOnly ? 0 : 1);
  svg.selectAll('line.gap-zero').data([null]).join('line').attr('class', 'gap-zero').transition(transition)
    .attr('x1', x(0)).attr('x2', x(0)).attr('y1', 48).attr('y2', payHeight - 8).attr('opacity', sharesOnly || dotsOnly ? 0 : 1);
  const shareHeading = svg.selectAll('g.share-column-heading').data([null]).join('g').attr('class', 'share-column-heading');
  shareHeading.selectAll('text').data(['Lecturer', 'share']).join('text').attr('class', 'share-heading')
    .attr('x', width - 8).attr('y', (_, i) => 14 + i * 16).attr('text-anchor', 'end').text(value => value);
  shareHeading.transition(transition).attr('opacity', sharesOnly ? 0 : 1);
  const shareAxis = svg.selectAll('g.share-axis').data([null]).join('g').attr('class', 'pay-axis share-axis').attr('transform', 'translate(40,0)');
  shareAxis.transition(transition).call(d3.axisLeft(shareY).tickValues([0, 50, 100]).tickFormat(value => `${value}%`).tickSize(-(width - 46))).attr('opacity', sharesOnly ? 1 : 0);
  const rankingYear = horizon === '1' ? '1 year' : '5 years';
  const rankHeadings = [];
  if (rankingScene && pageStart < 5) rankHeadings.push({ text: `5 highest (${rankingYear})`, y: top - 10 });
  if (rankingScene && pageEnd > 5) rankHeadings.push({ text: `5 lowest (${rankingYear})`, y: pageStart >= 5 ? top - 10 : top + (5 - pageStart) * rowHeight + 22 });
  svg.selectAll('text.extreme-heading').data(rankHeadings).join('text').attr('class', 'extreme-heading')
    .attr('x', 4).attr('y', row => row.y).text(row => row.text);
  const rows = [
    ...story.gapCampuses.map(row => ({ ...row, id: `${row.system}:${row.key}`, kind: 'campus', label: campusLabel(row.key, row.system) })),
    ...story.departments.map(row => ({ ...row, id: `department:${row.key}`, system: 'uc', kind: 'department', label: row.key })),
    ...story.systems.map(row => ({ ...row, id: `system:${row.system}`, kind: 'system', label: row.system.toUpperCase() })),
  ];
  function layout(row) {
    if (sharesOnly && row.kind === 'campus') {
      const cx = columns(row.id) + columns.bandwidth() / 2;
      return { active: true, column: true, share: true, x: cx, y: 0, left: 0, end: 0, base: shareBottom, one: shareY(row.share ?? 0), five: shareBottom };
    }
    let active = false, index = 0, value = row, y;
    if (modeled) {
      const aggregate = story.systems.find(system => system.system === row.system);
      if (systemScene) {
        index = story.systems.findIndex(system => system.system === row.system);
        value = aggregate;
        active = row.kind === 'system';
      } else {
        index = extremes.findIndex(campus => `${campus.system}:${campus.key}` === row.id);
        active = row.kind === 'campus' && index >= 0;
        if (!active) { value = aggregate; index = story.systems.findIndex(system => system.system === row.system); }
      }
      y = top + Math.max(0, index) * rowHeight + rowHeight / 2 + (rankingScene && active && index >= 5 ? 32 : 0);
    } else {
      active = !sharesOnly && row.system === 'uc' && (department ? row.kind === 'department' : row.kind === 'campus' && campusRows.some(campus => campus.key === row.key));
      if (row.kind === 'department' && !department) value = berkeley;
      index = department && row.kind === 'department' ? story.departments.findIndex(dept => dept.key === row.key) : campusRows.findIndex(campus => campus.key === row.key);
      y = row.kind === 'department' && !department || department && row.id === 'uc:berkeley' ? berkeleyY : top + Math.max(0, index) * rowHeight + rowHeight / 2;
    }
    if (active) {
      active = index >= pageStart && index < pageEnd;
      y = top + (index - pageStart) * rowHeight + rowHeight / 2 + (rankingScene && index >= 5 && pageStart < 5 ? 32 : 0);
    }
    const payValues = [value.faculty, value.student1, value.student5].filter(pay => Number.isFinite(pay));
    return { active, x: 0, y, left, end: width - 8, base: x(0),
      one: x(dotsOnly ? value.student1 ?? 0 : value.gap1 ?? 0), five: x(dotsOnly ? value.student5 ?? 0 : value.gap5 ?? 0),
      dotBase: x(value.faculty ?? 0), trackStart: x(payValues.length ? Math.min(...payValues) : 0), trackEnd: x(payValues.length ? Math.max(...payValues) : 0) };
  }
  const groups = svg.selectAll('g.motion-row').data(rows, row => row.id).join(enter => {
    const group = enter.append('g').attr('class', 'motion-row').attr('opacity', 0).attr('transform', row => {
      const target = layout(row.kind === 'department' ? { ...berkeley, id: 'uc:berkeley', kind: 'campus', system: 'uc' } : row);
      return `translate(${target.x},${target.y})`;
    });
    group.append('rect').attr('class', 'story-hit');
    group.append('line').attr('class', 'pay-track');
    group.append('circle').attr('class', 'faculty-dot').attr('r', 0);
    group.append('text').attr('class', 'story-label');
    for (const kind of ['one', 'five']) {
      group.append('rect').attr('class', `pay-bar ${kind}-bar`).attr('x', x(0)).attr('width', 0).attr('height', 7);
      group.append('text').attr('class', `gap-value ${kind}-gap-value`).attr('text-anchor', 'middle');
    }
    group.append('text').attr('class', 'share-value').attr('text-anchor', 'end').attr('y', 5);
    return group;
  });
  groups.each(function(row) {
    const group = d3.select(this), target = layout(row);
    group.classed('story-row', target.active).classed('share-campus', !!target.column)
      .classed('story-highlight', target.active && department && ['Computer Science', 'Public Administration & Law'].includes(row.key))
      .attr('data-row-id', row.id).attr('data-system', row.system).attr('aria-hidden', String(!target.active)).style('pointer-events', target.active ? 'all' : 'none');
    let moveDelay = 0, moveDuration = duration, fadeDelay = 0, fadeDuration = duration;
    if (enteringBerkeley) {
      if (row.kind === 'department') { moveDelay = 500; moveDuration = 800; fadeDelay = 500; fadeDuration = 500; }
      else if (row.id === 'uc:berkeley') { fadeDelay = 500; fadeDuration = 320; }
      else fadeDuration = 260;
    } else if (leavingBerkeley) {
      if (row.kind === 'department') { moveDuration = 740; fadeDelay = 450; fadeDuration = 290; }
      else if (row.id === 'uc:berkeley') { fadeDelay = 450; fadeDuration = 290; }
      else { moveDelay = 740; moveDuration = 400; fadeDelay = 740; fadeDuration = 320; }
    } else if (enteringUc) {
      if (row.kind === 'campus' && row.system === 'uc') {
        moveDelay = 300; moveDuration = 800; fadeDelay = 300; fadeDuration = 500;
      } else fadeDuration = 260;
    }
    const motion = group.transition('story').delay(moveDelay).duration(moveDuration).ease(d3.easeCubicInOut).attr('transform', `translate(${target.x},${target.y})`);
    group.transition('visibility').delay(fadeDelay).duration(fadeDuration).ease(d3.easeCubicInOut).attr('opacity', target.active ? 1 : 0);
    group.select('.story-hit').attr('x', target.column ? -columns.step() / 2 : 0).attr('y', target.column ? 12 : -rowHeight / 2 + 2)
      .attr('width', target.column ? columns.step() : width).attr('height', target.column ? shareHeight - 12 : rowHeight - 4);
    const text = group.select('.story-label');
    const previousX = Number(text.attr('x')) || target.left - 10;
    text.text('');
    if (target.column) {
      text.text(campusLabel(row.key, row.system).replace(/^(UC|CSU) /, '')).attr('text-anchor', 'end')
        .style('font-size', `${Math.max(8.5, Math.min(13, columns.step() - 1))}px`);
      text.transition(motion).attr('x', 0).attr('y', 3).attr('transform', `translate(0,${shareBottom + 8}) rotate(-90)`);
    } else {
      text.style('font-size', null).attr('y', null);
      label(text, row.label, previousX, narrow ? 14 : 25);
      text.transition(motion).attr('x', target.left - 10).attr('transform', 'translate(0,0) rotate(0)');
      text.selectAll('tspan').transition(motion).attr('x', target.left - 10);
    }
    group.select('.pay-track').transition(motion).attr('x1', dotsOnly ? target.trackStart ?? target.base : target.base)
      .attr('x2', dotsOnly ? target.trackEnd ?? target.base : target.base).attr('opacity', dotsOnly ? 1 : 0);
    group.select('.faculty-dot').transition(motion).attr('cx', dotsOnly ? target.dotBase ?? target.base : target.base)
      .attr('r', dotsOnly && row.faculty != null ? 4.5 : 0).attr('opacity', dotsOnly ? 1 : 0);
    for (const [kind, value, offset] of [['one', row.gap1, focused ? -18 : -14], ['five', row.gap5, focused ? 15 : 9]]) {
      const shareBar = target.column && kind === 'one';
      const selected = horizon === 'both' || horizon === (kind === 'one' ? '1' : '5');
      const observation = dotsOnly ? kind === 'one' ? row.student1 : row.student5 : value;
      const endpoint = !dotsOnly && !target.column && !selected ? target.base : target[kind];
      const gapY = horizon === 'both' ? offset : -3.5;
      const seriesColor = modeled ? color(row.system) : '#6250d6';
      group.select(`.${kind}-bar`).transition(motion)
        .attr('x', target.column ? -columns.bandwidth() / 2 : dotsOnly ? endpoint - 4.5 : Math.min(target.base, endpoint))
        .attr('y', target.column ? target.one : dotsOnly ? -4.5 : gapY)
        .attr('width', target.column ? (shareBar ? columns.bandwidth() : 0) : dotsOnly ? 9 : Math.abs(endpoint - target.base))
        .attr('height', target.column ? (shareBar ? shareBottom - target.one : 0) : dotsOnly ? 9 : focused ? 10 : 7).attr('rx', dotsOnly ? 4.5 : 0)
        .attr('fill', shareBar ? color(row.system) : kind === 'one' ? 'white' : seriesColor)
        .attr('stroke', target.column ? 'none' : kind === 'one' ? seriesColor : 'none')
        .attr('opacity', target.column ? +shareBar : observation == null || !dotsOnly && !selected ? 0 : 1);
      const valueX = Math.max(left + 35, Math.min(width - right - 35, (target.base + target[kind]) / 2));
      group.select(`.${kind}-gap-value`).text(gap(value ?? null)).transition(motion).attr('x', valueX).attr('y', gapY - 4)
        .attr('opacity', dotsOnly || target.column || !selected || value == null ? 0 : 1);
    }
    group.select('.share-value').transition(motion).attr('x', target.end).attr('opacity', target.column ? 0 : 1)
      .tween('text', function() {
        const from = parseFloat(this.textContent), interpolate = d3.interpolateNumber(Number.isFinite(from) ? from : row.share ?? 0, row.share ?? 0);
        return t => { this.textContent = row.share === null ? 'No data' : percent(interpolate(t)); };
      });
    bindDetails(group, row.system, sharesOnly);
    group.attr('tabindex', target.active ? 0 : -1);
  });
}

async function init() {
  try {
    if (!window.d3) throw new Error('D3 could not load. Check your internet connection.');
    const response = await fetch(new URL('../data/chart-data.json', import.meta.url), { cache: 'no-store' });
    if (!response.ok) throw new Error(`Data request failed (${response.status}).`);
    story = buildStoryData(await response.json());
    const gaps = [...story.campuses, ...story.departments].flatMap(row => [row.gap1, row.gap5]).filter(value => value !== null);
    gapDomain = d3.scaleLinear().domain([Math.min(0, ...gaps) * 1.08, Math.max(0, ...gaps) * 1.08]).nice(4).domain();
    const modelGaps = [...story.gapCampuses, ...story.systems].flatMap(row => [row.gap1, row.gap5]).filter(value => value !== null);
    modelGapDomain = d3.scaleLinear().domain([Math.min(0, ...modelGaps) * 1.08, Math.max(0, ...modelGaps) * 1.08]).nice(4).domain();
    const pays = [...story.campuses, ...story.systems].flatMap(row => [row.faculty, row.student1, row.student5]).filter(value => value !== null);
    payDomain = d3.scaleLinear().domain([0, Math.max(...pays) * 1.08]).nice(4).domain();
    horizon = horizonControls.querySelector(':checked').value;
    horizonControls.addEventListener('change', event => {
      horizon = event.target.value;
      chartPage = 0;
      render(true);
    });
    document.querySelector('#lecturer-chart-prev').addEventListener('click', () => { chartPage--; render(true); });
    document.querySelector('#lecturer-chart-next').addEventListener('click', () => { chartPage++; render(true); });
    render();
    status.hidden = true;
    const scroller = scrollama().setup({ step: '#lecturer-story .step', offset: 0.6 })
      .onStepEnter(({ element }) => {
        scene = Number(element.dataset.scene);
        section.querySelectorAll('.step').forEach(step => step.classList.toggle('is-active', step === element));
        box.scrollTop = 0;
        render(true);
      });
    let previousWidth = box.clientWidth;
    new ResizeObserver(() => {
      if (box.clientWidth === previousWidth) return;
      previousWidth = box.clientWidth;
      render();
      scroller.resize();
    }).observe(box);
    addEventListener('resize', () => scroller.resize());
    addEventListener('scroll', hideDetails, { passive: true });
    box.addEventListener('scroll', hideDetails, { passive: true });
    document.addEventListener('pointerdown', event => {
      if (!event.target.closest('#lecturer-story-chart .story-row')) hideDetails();
    });
  } catch (error) {
    status.hidden = false;
    status.textContent = `Unable to load charts. ${error.message}`;
    console.error(error);
  }
}

if (document.readyState === 'complete') init();
else addEventListener('load', init, { once: true });
