"""Summarize one year of golden CSU faculty pay using lecturer headcounts."""

import re

import numpy as np
import pandas as pd


def _campus_key(name):
    name = re.sub(r'[^a-z0-9]+', ' ', name.lower()).strip()
    for prefix in ('california state university', 'state university', 'cal poly', 'csu'):
        name = name.replace(prefix, ' ')
    return ' '.join(name.split())


def summarize_csu_pay(faculty, headcounts, estimated_lecturer_pay,
                      group_by='total', *, pay_column='gross_pay'):
    """Drop observed lecturers and replace their pay with a weighted estimate.

    Pass one year of golden data and campus headcounts (tenure_track_total,
    lecturer_total) from data/raw/csu_faculty_count_by_campus.csv.
    Lecturer pay is a single annual pay estimate, on the same basis as pay_column.
    group_by: total, university, department, or university-department.

    Each remaining row represents an equal share of its campus's tenure-track
    faculty. Replacement lecturers follow the same department mix, so each
    department gets its campus's lecturer percentage. Pass all departments to
    preserve campus totals. Only campuses in faculty are included.
    Statistics use population variance and inverse-CDF weighted quantiles.
    Department headcounts may be fractional; lecturer pay has no modeled spread.
    """
    # Pick which columns define a summary row; total keeps everything together.
    groups = {'total': [], 'university': ['campus'], 'department': ['department'],
              'university-department': ['campus', 'department']}
    if group_by not in groups:
        raise ValueError(f'group_by must be one of {list(groups)}')
    if faculty.empty or faculty.year.isna().any() or faculty.year.nunique() != 1:
        raise ValueError('Filter faculty to exactly one nonmissing year first.')

    
    # Match names like "CSU Bakersfield" to "Bakersfield" in the headcounts.
    year = faculty.year.iloc[0]
    counts = headcounts.copy()
    counts = counts.assign(_campus=counts.campus.map(_campus_key)).set_index('_campus')
    data = faculty.assign(_campus=faculty.campus.map(_campus_key))
    counts = counts.loc[counts.index.isin(data._campus)]
    if counts.index.has_duplicates or not set(data._campus).issubset(counts.index):
        raise ValueError('Supply exactly one headcount row for each faculty campus.')
    if (counts.tenure_track_total.le(0).any() or counts.lecturer_total.lt(0).any()
            or not np.isfinite(counts[['tenure_track_total', 'lecturer_total']]).all().all()):
        raise ValueError('Headcounts must be finite, with tenure-track > 0 and lecturers >= 0.')

    # Discard the observed lecturer pay before adding our estimate.
    retained = data.loc[data.title.eq('tenure_track')].copy()
    cells = ['campus', 'department']
    if len(data[cells].drop_duplicates()) != len(retained[cells].drop_duplicates()):
        raise ValueError('Every campus/department needs at least one non-lecturer row.')
    if not np.isfinite(retained[pay_column]).all() or retained[pay_column].lt(0).any():
        raise ValueError('Retained pay must be finite and nonnegative.')

    
    # If we have 100 rows but the campus reports 200 faculty, each row counts as 2.
    campus_size = retained.groupby('_campus')[pay_column].transform('size')
    retained['_weight'] = retained._campus.map(counts.tenure_track_total) / campus_size
    retained['_lecturer_weight'] = 0.0
    # Copy the department mix and give these replacement rows the lecturer pay.
    synthetic = retained.copy()
    synthetic[pay_column] = estimated_lecturer_pay
    if not np.isfinite(synthetic[pay_column]).all() or synthetic[pay_column].lt(0).any():
        raise ValueError('Supply finite, nonnegative lecturer pay for every campus.')
    # Their weights add up to the campus's reported lecturer headcount.
    synthetic['_weight'] = synthetic._campus.map(counts.lecturer_total) / campus_size
    synthetic['_lecturer_weight'] = synthetic._weight
    points = pd.concat([retained, synthetic], ignore_index=True)

    keys = groups[group_by]
    grouped = points.groupby(keys, observed=True) if keys else [((), points)]
    rows = []

    for label, part in grouped:
        label = label if isinstance(label, tuple) else (label,)
        row = dict(zip(keys, label))

        # Keep the input row counts separate from the headcounts we represent.
        original = data
        for key, value in row.items():
            original = original.loc[original[key].eq(value)]

        # Zero-weight rows shouldn't affect even the minimum or maximum pay.
        positive = part.loc[part._weight.gt(0)].sort_values(pay_column)
        pay, weights = positive[pay_column].to_numpy(), positive._weight.to_numpy()
        count = weights.sum()
        mean = np.average(pay, weights=weights)
        variance = np.average((pay - mean)**2, weights=weights)
        
        # Read quartiles where the running headcount reaches 25%, 50%, and 75%.
        quartiles = pay[np.searchsorted(np.cumsum(weights) / count, [.25, .5, .75])]
        lecturers = part._lecturer_weight.sum()
        row.update(year=year, count=count,
                   observed_non_lecturer_count=int(original.title.eq('tenure_track').sum()),
                   dropped_lecturer_count=int(original.title.eq('lecturer').sum()),
                   non_lecturer_headcount=count - lecturers, lecturer_headcount=lecturers,
                   lecturer_pct=100 * lecturers / count, mean=mean, variance=variance,
                   std=np.sqrt(variance), min=pay[0], median=quartiles[1], max=pay[-1])
        row.update({'25%': quartiles[0], '75%': quartiles[2]})
        rows.append(row)
    return pd.DataFrame(rows).rename(columns={'campus': 'university'})
