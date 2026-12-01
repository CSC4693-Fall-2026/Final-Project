// Generated with the support of codex
// Run with node --test lecturer/tests/model.test.mjs. Synthetic examples check formulas;
// exported-data cases check real coverage and invariance across years/horizons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  sum, observedFaculty, estimateCsuFaculty, studentBenchmark, buildComparisonRows, sortRows,
} from '../js/model.mjs';

const data = JSON.parse(readFileSync(new URL('../data/chart-data.json', import.meta.url)));
const close = (actual, expected) => assert.ok(
  Math.abs(actual - expected) < 1e-8 * Math.max(1, Math.abs(expected)),
  `${actual} != ${expected}`,
);
const facultyCell = (department, count, pay) => ({
  year: 2024, campus: 'test', department,
  ladderCount: count, ladderSum: count * pay, lecturerCount: 0, lecturerSum: 0,
});
const studentCell = (department, oneYear, fiveYear) => ({
  campus: 'test', department, '1': oneYear, '5': fiveYear,
});
const earnings = (mean, count) => ({ sum: mean * count, count, programs: count ? 1 : 0 });
const empty = earnings(0, 0);

test('student earnings use counts, not equal department weights', () => {
  const cells = [
    studentCell('Engineering', earnings(80000, 100), empty),
    studentCell('Humanities', earnings(100000, 20), empty),
    studentCell('Other', empty, empty),
  ];
  assert.deepEqual(studentBenchmark(cells, 1), { mean: 10000000 / 120, count: 120, programs: 2 });
  assert.equal(studentBenchmark(cells, 5).mean, null);
});

test('university faculty totals include departments without student earnings', () => {
  const faculty = observedFaculty([
    facultyCell('Engineering', 10, 120000), facultyCell('Humanities', 10, 80000),
  ]);
  const students = [
    studentCell('Engineering', earnings(80000, 100), earnings(100000, 100)),
    studentCell('Humanities', empty, earnings(60000, 100)),
  ];
  const one = buildComparisonRows(faculty, students, 'university', 'all', 1)[0];
  const five = buildComparisonRows(faculty, students, 'university', 'all', 5)[0];
  assert.equal(one.faculty, 100000);
  assert.equal(five.faculty, 100000);
  assert.equal(one.count, 20);
  assert.equal(one.student, 80000);
  assert.equal(five.student, 80000);
});

test('frozen department labels stay separate and missing sides have no gap', () => {
  const faculty = observedFaculty([
    facultyCell('Education', 2, 90000), facultyCell('Public Administration & Law', 3, 100000),
  ]);
  const students = [studentCell('Education & Public Administration', earnings(70000, 10), empty)];
  const rows = buildComparisonRows(faculty, students, 'department', 'all', 1);
  assert.equal(rows.length, 3);
  assert.ok(rows.every(row => row.gap === null));
  assert.equal(rows.find(row => row.key === 'Education').student, null);
  assert.equal(rows.find(row => row.key === 'Education & Public Administration').faculty, null);
});

test('missing department earnings remain in university totals and have their own department row', () => {
  const students = [studentCell(null, earnings(60000, 100), empty)];
  const university = buildComparisonRows([], students, 'university', 'all', 1)[0];
  const department = buildComparisonRows([], students, 'department', 'all', 1)[0];
  assert.equal(university.student, 60000);
  assert.equal(department.key, null);
  assert.equal(buildComparisonRows([], students, 'university', null, 1)[0].studentCount, 100);
});

test('department aggregation does not require matching faculty and student campuses', () => {
  const faculty = observedFaculty([facultyCell('Engineering', 2, 90000)]);
  const students = [{ ...studentCell('Engineering', earnings(70000, 10), empty), campus: 'other' }];
  const row = buildComparisonRows(faculty, students, 'department', 'all', 1)[0];
  assert.equal(row.gap, 20000);
  assert.equal(buildComparisonRows(faculty, students, 'department', 'test', 1)[0].student, null);
});

test('CSU estimates preserve campus headcounts in every frozen faculty year', () => {
  for (const year of data.years) {
    const cells = estimateCsuFaculty(data.faculty.csu.filter(cell => cell.year === year), data.headcounts, 50000);
    for (const counts of data.headcounts) {
      const campus = cells.filter(cell => cell.campus === counts.campus);
      close(sum(campus, 'count'), counts.tenure_track_total + counts.lecturer_total);
      close(sum(campus, 'lecturerCount'), counts.lecturer_total);
    }
  }
});

test('CSU pay changes move the faculty mean by lecturer share times the pay change', () => {
  const cells = data.faculty.csu.filter(cell => cell.year === 2024);
  const low = estimateCsuFaculty(cells, data.headcounts, 40000);
  const high = estimateCsuFaculty(cells, data.headcounts, 60000);
  const count = sum(low, 'count');
  close((sum(high, 'paySum') - sum(low, 'paySum')) / count, 20000 * sum(low, 'lecturerCount') / count);
});

test('zero lecturers, unavailable departments, and invalid CSU inputs', () => {
  const cells = [facultyCell('Engineering', 2, 100000), facultyCell('Other', 0, 0)];
  const counts = [{ campus: 'test', tenure_track_total: 4, lecturer_total: 0 }];
  const rows = estimateCsuFaculty(cells, counts, 999999);
  assert.equal(rows[0].paySum / rows[0].count, 100000);
  assert.equal(rows[0].lecturerCount, 0);
  assert.equal(rows[1].unavailable, true);
  assert.equal(rows[1].count, 0);
  assert.throws(() => estimateCsuFaculty(cells, counts, -1));
  assert.throws(() => estimateCsuFaculty(cells, [], 50000));
  assert.throws(() => estimateCsuFaculty(cells, [...counts, ...counts], 50000));
  assert.throws(() => estimateCsuFaculty([...cells, { ...cells[0], year: 2023 }], counts, 50000));
});

test('all real faculty means and lecturer totals are independent of student horizon', () => {
  for (const system of ['uc', 'csu']) {
    for (const year of data.years) {
      const source = data.faculty[system].filter(cell => cell.year === year);
      const faculty = system === 'uc' ? observedFaculty(source) : estimateCsuFaculty(source, data.headcounts, 50000);
      const students = data.students.filter(cell => cell.system === system);
      for (const group of ['university', 'department']) {
        const one = buildComparisonRows(faculty, students, group, 'all', 1);
        const five = buildComparisonRows(faculty, students, group, 'all', 5);
        assert.deepEqual(one.map(row => [row.key, row.faculty, row.count, row.lecturerCount, row.lecturerPaySum]),
          five.map(row => [row.key, row.faculty, row.count, row.lecturerCount, row.lecturerPaySum]));
      }
    }
  }
});

test('updated education and law buckets have both comparison values across each system', () => {
  for (const system of ['uc', 'csu']) {
    const cells = data.faculty[system].filter(cell => cell.year === 2024);
    const faculty = system === 'uc'
      ? observedFaculty(cells) : estimateCsuFaculty(cells, data.headcounts, 50000);
    const students = data.students.filter(cell => cell.system === system);
    assert.ok(students.every(cell => cell.department !== 'Education & Public Administration'));
    for (const horizon of [1, 5]) {
      const rows = buildComparisonRows(faculty, students, 'department', 'all', horizon);
      for (const department of ['Education', 'Public Administration & Law']) {
        const row = rows.find(item => item.key === department);
        assert.ok(row, `${system}: missing ${department}`);
        assert.ok(Number.isFinite(row.faculty), `${system}: missing faculty ${department}`);
        assert.ok(Number.isFinite(row.student), `${system}: missing earnings ${department}`);
        assert.ok(Number.isFinite(row.gap), `${system}: missing gap ${department}`);
      }
    }
  }
});

test('missing comparisons sort last in either gap ordering', () => {
  const rows = [{label:'A',gap:null}, {label:'B',gap:-100}, {label:'C',gap:200}];
  assert.deepEqual(sortRows(rows, 'gap').map(row => row.label), ['C','B','A']);
  assert.deepEqual(sortRows(rows, 'reverse').map(row => row.label), ['B','C','A']);
});

test('lecturer percentage sorts by share, including rows without student earnings', () => {
  const rows = [
    { label: 'Many lecturers', count: 100, lecturerCount: 40, gap: 200 },
    { label: 'Higher share', count: 10, lecturerCount: 8, gap: null },
    { label: 'No faculty', count: 0, lecturerCount: 0, gap: null },
    { label: 'Zero share', count: 10, lecturerCount: 0, gap: 100 },
  ];
  assert.deepEqual(sortRows(rows, 'lecturer-share').map(row => row.label),
    ['Higher share', 'Many lecturers', 'Zero share', 'No faculty']);
  assert.equal(rows[0].label, 'Many lecturers');
});
