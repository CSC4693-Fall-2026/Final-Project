import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildStoryData, campusExtremes, CSU_LECTURER_PAY } from '../js/story-data.mjs';

const data = JSON.parse(readFileSync(new URL('../data/chart-data.json', import.meta.url)));
const story = buildStoryData(data);

test('story keeps both weighted earnings horizons on the same faculty population', () => {
  for (const row of story.campuses) {
    const faculty = data.faculty.uc.filter(cell => cell.year === 2024 && cell.campus === row.key && cell.department !== 'Other');
    const count = faculty.reduce((n, cell) => n + cell.ladderCount + cell.lecturerCount, 0);
    const total = faculty.reduce((n, cell) => n + cell.ladderSum + cell.lecturerSum, 0);
    assert.equal(row.faculty, count > 0 ? total / count : null);
    for (const horizon of [1, 5]) {
      const students = data.students.filter(cell => cell.system === 'uc' && cell.campus === row.key && cell.department !== 'Other');
      const weight = students.reduce((n, cell) => n + cell[horizon].count, 0);
      const sum = students.reduce((n, cell) => n + cell[horizon].sum, 0);
      assert.equal(row[`student${horizon}`], weight > 0 ? sum / weight : null);
      assert.equal(row[`gap${horizon}`], count > 0 && weight > 0 ? total / count - sum / weight : null);
    }
  }
  assert.ok(!story.campuses.some(row => row.key === 'san francisco'));
});

test('Berkeley comparison uses the included campus and department populations', () => {
  const share = (rows, key) => rows.find(row => row.key === key).share;
  assert.ok(Math.abs(share(story.campuses, 'berkeley') - 45.70) < 0.01);
  assert.ok(Math.abs(share(story.campuses, 'santa barbara') - 25.34) < 0.01);
  assert.ok(Math.abs(share(story.departments, 'Computer Science') - 61.45) < 0.01);
  assert.ok(Math.abs(share(story.departments, 'Public Administration & Law') - 77.2) < 0.01);
  assert.deepEqual(story.comparison.map(row => row.key), ['berkeley', 'santa barbara']);
  assert.ok(story.departments.find(row => row.key === 'Computer Science').gap1 < 0);
  assert.ok(story.departments.find(row => row.key === 'Engineering').gap1 > 0);
});

test('Other is excluded from department rows, campus calculations, and lecturer shares without changing source data', () => {
  const fixture = structuredClone(data);
  [...fixture.faculty.uc, ...fixture.faculty.csu].filter(cell => cell.department === 'Other').forEach(cell => {
    cell.ladderCount *= 100;
    cell.ladderSum *= 100;
    cell.lecturerCount *= 100;
    cell.lecturerSum *= 100;
  });
  fixture.students.filter(cell => cell.department === 'Other').forEach(cell => {
    for (const horizon of [1, 5]) { cell[horizon].sum *= 100; cell[horizon].count *= 100; }
  });
  const source = JSON.stringify(fixture);
  assert.deepEqual(buildStoryData(fixture), story);
  assert.equal(JSON.stringify(fixture), source);
  assert.ok(!story.departments.some(row => row.key === 'Other'));
});

test('final CSU shares use campus headcounts directly', () => {
  assert.equal(story.csuShares.length, data.headcounts.length);
  for (const row of story.csuShares) {
    const source = data.headcounts.find(cell => cell.campus === row.key);
    assert.equal(row.share, 100 * source.lecturer_total / (source.lecturer_total + source.tenure_track_total));
  }
  assert.ok(story.csuShares.every((row, index, rows) => !index || rows[index - 1].share >= row.share));
});

test('missing earnings remain missing independently for each horizon', () => {
  const fixture = structuredClone(data);
  fixture.students.filter(row => row.system === 'uc' && row.campus === 'berkeley')
    .forEach(row => { row['1'] = { sum: 0, count: 0, programs: 0 }; });
  const row = buildStoryData(fixture).campuses.find(row => row.key === 'berkeley');
  assert.equal(row.student1, null);
  assert.equal(row.gap1, null);
  assert.ok(row.student5 > 0);
  assert.ok(row.faculty > 0);
});

test('CSU gaps use campus headcount shares and the fixed $65,768 lecturer salary', () => {
  assert.equal(CSU_LECTURER_PAY, 65768);
  for (const row of story.gapCampuses.filter(row => row.system === 'csu')) {
    const source = data.faculty.csu.filter(cell => cell.year === 2024 && cell.campus === row.key && cell.department !== 'Other');
    const ladderCount = source.reduce((total, cell) => total + cell.ladderCount, 0);
    const ladderPay = source.reduce((total, cell) => total + cell.ladderSum, 0);
    const counts = data.headcounts.find(cell => cell.campus === row.key);
    const count = counts.tenure_track_total + counts.lecturer_total;
    const expected = (ladderPay / ladderCount * counts.tenure_track_total + 65768 * counts.lecturer_total) / count;
    assert.ok(Math.abs(row.faculty - expected) < 1e-8);
    assert.ok(Math.abs(row.count - count) < 1e-8);
    assert.ok(Math.abs(row.share - 100 * counts.lecturer_total / count) < 1e-8);
    for (const horizon of [1, 5]) {
      const students = data.students.filter(cell => cell.system === 'csu' && cell.campus === row.key && cell.department !== 'Other');
      const weight = students.reduce((total, cell) => total + cell[horizon].count, 0);
      const sum = students.reduce((total, cell) => total + cell[horizon].sum, 0);
      assert.equal(row[`student${horizon}`], weight ? sum / weight : null);
      assert.ok(Math.abs(row[`gap${horizon}`] - (expected - sum / weight)) < 1e-8);
    }
  }
});

test('system gaps aggregate pay and earnings independently with their own counts', () => {
  assert.equal(story.systems.length, 2);
  for (const system of story.systems) {
    const campuses = story.gapCampuses.filter(row => row.system === system.system);
    const count = campuses.reduce((total, row) => total + row.count, 0);
    const pay = campuses.reduce((total, row) => total + row.faculty * row.count, 0) / count;
    assert.ok(Math.abs(system.faculty - pay) < 1e-8);
    for (const horizon of [1, 5]) {
      const students = data.students.filter(cell => cell.system === system.system && cell.department !== 'Other' && (cell.system !== 'uc' || cell.campus !== 'san francisco'));
      const weight = students.reduce((total, cell) => total + cell[horizon].count, 0);
      const sum = students.reduce((total, cell) => total + cell[horizon].sum, 0);
      assert.equal(system[`student${horizon}`], sum / weight);
      assert.ok(Math.abs(system[`gap${horizon}`] - (pay - sum / weight)) < 1e-8);
    }
  }
});

test('campus extremes select five highest and five lowest signed gaps for the selected horizon', () => {
  for (const horizon of ['1', '5', 'both']) {
    const key = horizon === '1' ? 'gap1' : 'gap5';
    const expected = story.gapCampuses.filter(row => row[key] !== null).slice().sort((a, b) => b[key] - a[key]);
    const actual = campusExtremes(story.gapCampuses, horizon);
    assert.equal(actual.length, 10);
    assert.equal(new Set(actual.map(row => `${row.system}:${row.key}`)).size, 10);
    assert.deepEqual(actual.map(row => row[key]), [...expected.slice(0, 5), ...expected.slice(-5)].map(row => row[key]));
    assert.ok(actual.slice(0, 5).every(row => row.extreme === 'highest'));
    assert.ok(actual.slice(5).every(row => row.extreme === 'lowest'));
  }
  assert.deepEqual(campusExtremes(story.gapCampuses, 'both'), campusExtremes(story.gapCampuses, '5'));
});

test('ranking excludes missing gaps and avoids duplicates when fewer than ten campuses are available', () => {
  const rows = [{system:'uc',key:'a',gap1:-5,gap5:null},{system:'csu',key:'b',gap1:20,gap5:8},{system:'uc',key:'c',gap1:null,gap5:-3}];
  assert.deepEqual(campusExtremes(rows, '1').map(row => row.key), ['b', 'a']);
  assert.deepEqual(campusExtremes(rows, 'both').map(row => row.key), ['b', 'c']);
});
