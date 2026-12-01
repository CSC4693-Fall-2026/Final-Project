# Generated with the support of codex
"""Check compact CSU calculations against the supplied Python function.

Compare the exported JavaScript means/headcounts with calculations on frozen
source records, independently of the browser and its controls.
"""
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from csu_pay_summary import summarize_csu_pay
from scripts.prepare_data import campus_key

payload = json.loads((ROOT / "data/chart-data.json").read_text())
script = """
import {readFileSync} from 'node:fs';
import {estimateCsuFaculty} from './js/model.mjs';
const data = JSON.parse(readFileSync(0, 'utf8'));
console.log(JSON.stringify(data.years.map(year => estimateCsuFaculty(
  data.faculty.csu.filter(cell => cell.year === year), data.headcounts, 50000
))));
"""
result = subprocess.run(
    ['node', '--input-type=module', '-e', script], input=json.dumps(payload),
    text=True, capture_output=True, check=True, cwd=ROOT,
)
actual = json.loads(result.stdout)
# Read the original observations rather than reconstructing them from exported sums.
source = pd.read_parquet(ROOT / 'data/frozen_golden_csu_2013-2024.parquet')
source['campus'] = source.campus.map(campus_key)
counts = pd.DataFrame(payload['headcounts'])
checked = 0
for year, cells in zip(payload['years'], actual):
    frame = source[source.year.eq(year)]
    supported = set(frame.loc[frame.title.eq('tenure_track'), ['campus', 'department']].itertuples(index=False, name=None))
    # The reference rejects lecturer-only cells; JS reports them as unavailable.
    frame = frame[[key in supported for key in zip(frame.campus, frame.department)]]
    expected = summarize_csu_pay(frame, counts, 50000, group_by='university-department')
    lookup = {(cell['campus'], cell['department']): cell for cell in cells if not cell['unavailable']}
    assert len(expected) == len(lookup)
    for _, row in expected.iterrows():
        cell = lookup[(row.university, row.department)]
        for actual_value, expected_value in [
            (cell['count'], row['count']),
            (cell['paySum'] / cell['count'], row['mean']),
            (cell['lecturerCount'], row['lecturer_headcount']),
            (100 * cell['lecturerCount'] / cell['count'], row['lecturer_pct']),
            (cell['lecturerPaySum'], row['lecturer_headcount'] * 50000),
        ]:
            np.testing.assert_allclose(actual_value, expected_value, rtol=1e-9, atol=1e-5)
        checked += 1
print(f'Python/JavaScript parity passed: {checked} frozen campus/department summaries across all 12 years.')
