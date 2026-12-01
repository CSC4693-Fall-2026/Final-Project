// Generated with the support of codex
// Pure calculations shared by the page and tests; this module does not access the DOM.
// A cell represents one campus/department (and one year for faculty).
export function sum(rows, field) {
  return rows.reduce((total, row) => total + row[field], 0);
}

export function observedFaculty(cells) {
  // Convert UC export fields into the same shape returned by the CSU model.
  return cells.map(cell => ({
    campus: cell.campus,
    department: cell.department,
    count: cell.ladderCount + cell.lecturerCount,
    paySum: cell.ladderSum + cell.lecturerSum,
    lecturerCount: cell.lecturerCount,
    lecturerPaySum: cell.lecturerSum,
    unavailable: false,
  }));
}

// Replace observed CSU lecturer pay with modeled lecturers and an estimated mean pay.
// Use a complete faculty year before chart filtering so campus weights stay fixed.
export function estimateCsuFaculty(cells, headcounts, estimatedPay) {
  if (!cells.length || new Set(cells.map(cell => cell.year)).size !== 1) {
    throw new Error('Select exactly one faculty year.');
  }
  const counts = new Map();
  for (const row of headcounts) {
    if (counts.has(row.campus)) throw new Error('Duplicate campus headcounts.');
    if (!Number.isFinite(row.tenure_track_total) || row.tenure_track_total <= 0 ||
        !Number.isFinite(row.lecturer_total) || row.lecturer_total < 0) {
      throw new Error('Invalid campus headcounts.');
    }
    counts.set(row.campus, row);
  }
  const campusSizes = new Map();
  for (const cell of cells) {
    campusSizes.set(cell.campus, (campusSizes.get(cell.campus) ?? 0) + cell.ladderCount);
  }
  return cells.map(cell => {
    const headcount = counts.get(cell.campus);
    const campusSize = campusSizes.get(cell.campus);
    const pay = typeof estimatedPay === 'number' ? estimatedPay : estimatedPay[cell.campus];
    if (!headcount || !campusSize) throw new Error(`Missing campus inputs: ${cell.campus}`);
    if (!Number.isFinite(pay) || pay < 0) throw new Error('Invalid lecturer pay.');
    if (!Number.isFinite(cell.ladderSum) || cell.ladderSum < 0 ||
        !Number.isInteger(cell.ladderCount) || cell.ladderCount < 0) {
      throw new Error('Invalid ladder faculty totals.');
    }

    // Scale observed ladder pay to the CSV tenure-track headcount. Allocate lecturers
    // using the same department proportions, rather than the observed lecturer mix.
    const ladderWeight = headcount.tenure_track_total / campusSize;
    const departmentShare = cell.ladderCount / campusSize;
    const lecturers = headcount.lecturer_total * departmentShare;
    return {
      campus: cell.campus,
      department: cell.department,
      count: cell.ladderCount * ladderWeight + lecturers,
      paySum: cell.ladderSum * ladderWeight + lecturers * pay,
      lecturerCount: lecturers,
      lecturerPaySum: lecturers * pay,
      // Without ladder records, this department has no basis for allocating headcount.
      unavailable: cell.ladderCount === 0,
    };
  });
}

export function studentBenchmark(cells, horizon) {
  // The export stores sum(program median * count) and sum(count), not student salaries.
  // Combine these totals before dividing so small and large departments retain their weights.
  // Null distinguishes missing earnings from a valid zero-dollar benchmark.
  const values = cells.map(cell => cell[String(horizon)]);
  const count = sum(values, 'count');
  return {
    mean: count > 0 ? sum(values, 'sum') / count : null,
    count,
    programs: sum(values, 'programs'),
  };
}

// Faculty and students are grouped independently. Missing earnings never filter pay.
export function buildComparisonRows(faculty, students, group, filter, horizon) {
  const groupField = group === 'university' ? 'campus' : 'department';
  const filterField = group === 'university' ? 'department' : 'campus';
  const groups = new Map();

  function addCells(cells, side) {
    for (const cell of cells) {
      if (filter !== 'all' && cell[filterField] !== filter) continue;
      const key = cell[groupField];
      if (!groups.has(key)) groups.set(key, { key, facultyCells: [], studentCells: [] });
      groups.get(key)[side].push(cell);
    }
  }
  addCells(faculty, 'facultyCells');
  addCells(students, 'studentCells');

  // Use the union of groups: a missing side produces a null mean and no gap,
  // while its available counterpart still appears as a single chart point.
  return [...groups.values()].map(row => {
    const count = sum(row.facultyCells, 'count');
    const facultyMean = count > 0 ? sum(row.facultyCells, 'paySum') / count : null;
    const student = studentBenchmark(row.studentCells, horizon);
    return {
      key: row.key,
      count,
      faculty: facultyMean,
      student: student.mean,
      studentCount: student.count,
      programs: student.programs,
      lecturerCount: sum(row.facultyCells, 'lecturerCount'),
      lecturerPaySum: sum(row.facultyCells, 'lecturerPaySum'),
      unavailableCells: row.facultyCells.filter(cell => cell.unavailable).length,
      gap: facultyMean !== null && student.mean !== null ? facultyMean - student.mean : null,
    };
  });
}

export function sortRows(rows, order) {
  // Return a sorted copy so changing presentation does not mutate the calculated input.
  return [...rows].sort((a, b) => {
    if (order === 'name') return a.label.localeCompare(b.label);
    if (order === 'lecturer-share') {
      if (!a.count && !b.count) return a.label.localeCompare(b.label);
      if (!a.count) return 1;
      if (!b.count) return -1;
      return b.lecturerCount / b.count - a.lecturerCount / a.count
        || a.label.localeCompare(b.label);
    }
    // Missing comparisons stay below calculated gaps in either numeric ordering.
    if (a.gap === null && b.gap === null) return a.label.localeCompare(b.label);
    if (a.gap === null) return 1;
    if (b.gap === null) return -1;
    return order === 'reverse' ? a.gap - b.gap : b.gap - a.gap;
  });
}
