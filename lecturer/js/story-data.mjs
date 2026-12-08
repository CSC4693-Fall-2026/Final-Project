import { observedFaculty, estimateCsuFaculty, buildComparisonRows } from './model.mjs';

export const CSU_LECTURER_PAY = 65768;
export const CSU_SALARY_SOURCE = 'https://calmatters.org/wp-content/uploads/2022/06/CSU-BOT-Presentation-FINAL.pdf#page=16';

export function campusExtremes(campuses, horizon = 'both') {
  const key = horizon === '1' ? 'gap1' : 'gap5';
  const ranked = campuses.filter(row => Number.isFinite(row[key])).slice()
    .sort((a, b) => b[key] - a[key] || `${a.system}:${a.key}`.localeCompare(`${b.system}:${b.key}`));
  const highest = ranked.slice(0, 5);
  const highestIds = new Set(highest.map(row => `${row.system}:${row.key}`));
  const lowest = ranked.slice(-5).filter(row => !highestIds.has(`${row.system}:${row.key}`));
  return [...highest.map(row => ({ ...row, extreme: 'highest' })), ...lowest.map(row => ({ ...row, extreme: 'lowest' }))];
}

// Observed UC pay and modeled CSU pay retain independent graduate-earnings weights.
export function buildStoryData(data) {
  const faculty = observedFaculty(data.faculty.uc.filter(cell => cell.year === 2024 && cell.campus !== 'san francisco' && cell.department !== 'Other'));
  const students = data.students.filter(cell => cell.system === 'uc' && cell.campus !== 'san francisco' && cell.department !== 'Other');
  function rows(group, filter, facultyCells = faculty, studentCells = students) {
    const yearFive = new Map(buildComparisonRows(facultyCells, studentCells, group, filter, 5).map(row => [row.key, row]));
    return buildComparisonRows(facultyCells, studentCells, group, filter, 1).map(row => ({
      ...row,
      student1: row.student,
      student5: yearFive.get(row.key).student,
      gap1: row.gap,
      gap5: yearFive.get(row.key).gap,
      share: row.count > 0 ? 100 * row.lecturerCount / row.count : null,
    })).sort((a, b) => (b.share ?? -1) - (a.share ?? -1) || a.key.localeCompare(b.key));
  }
  const campuses = rows('university', 'all');
  const csuFaculty = estimateCsuFaculty(data.faculty.csu.filter(cell => cell.year === 2024 && cell.department !== 'Other'), data.headcounts, CSU_LECTURER_PAY);
  const csuStudents = data.students.filter(cell => cell.system === 'csu' && cell.department !== 'Other');
  const csuCampuses = rows('university', 'all', csuFaculty, csuStudents);
  const gapCampuses = [...campuses.map(row => ({ ...row, system: 'uc' })), ...csuCampuses.map(row => ({ ...row, system: 'csu' }))];
  const systems = [['uc', faculty, students], ['csu', csuFaculty, csuStudents]].map(([system, facultyCells, studentCells]) => ({
    ...rows('university', 'all', facultyCells.map(row => ({ ...row, campus: system })), studentCells.map(row => ({ ...row, campus: system })))[0],
    system,
  }));
  return {
    campuses,
    gapCampuses,
    systems,
    departments: rows('department', 'berkeley'),
    comparison: campuses.filter(row => ['berkeley', 'santa barbara'].includes(row.key)),
    ucShares: campuses.filter(row => row.count > 0),
    csuShares: data.headcounts.map(row => ({
      key: row.campus,
      lecturerCount: row.lecturer_total,
      count: row.lecturer_total + row.tenure_track_total,
      share: row.lecturer_total + row.tenure_track_total > 0
        ? 100 * row.lecturer_total / (row.lecturer_total + row.tenure_track_total) : null,
    })).sort((a, b) => (b.share ?? -1) - (a.share ?? -1) || a.key.localeCompare(b.key)),
  };
}
