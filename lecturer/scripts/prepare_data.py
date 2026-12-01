# Generated with the support of codex
"""Export anonymous chart totals from the frozen datasets.

Run this after editing a frozen source file. The browser reads chart-data.json,
not Parquet, and computes display groups from these campus/department totals.
"""
from pathlib import Path
import json
import re

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
FACULTY_FILES = {
    "uc": "frozen_golden_uc_2013-2024.parquet",
    "csu": "frozen_golden_csu_2013-2024.parquet",
}
STUDENT_FILE = "frozen_golden-student-earnings-with-buckets.parquet"
EXCLUDED_CAMPUSES = {"uc sf law", "maritime academy"}


def campus_key(name):
    """Match campus spellings without changing department assignments."""
    name = re.sub(r"[^a-z0-9]+", " ", name.lower()).strip()
    prefixes = [
        "university of california", "california state polytechnic university",
        "california polytechnic state university", "california state university",
        "state university", "cal poly", "csu",
    ]
    for prefix in prefixes:
        name = name.replace(prefix, " ")
    return " ".join(name.split())


def export_faculty(system):
    """Preserve counts and gross-pay sums separately for ladder faculty and lecturers."""
    frame = pd.read_parquet(ROOT / "data" / FACULTY_FILES[system])
    if not frame.title.isin(["tenure_track", "lecturer"]).all():
        raise ValueError("Unexpected frozen faculty title")
    if not (np.isfinite(frame.gross_pay) & frame.gross_pay.ge(0)).all():
        raise ValueError("Faculty gross pay must be finite and nonnegative")
    frame["campus"] = frame.campus.map(campus_key)
    frame = included_chart_records(frame)
    cells = []
    for (year, campus, department), part in frame.groupby(
        ["year", "campus", "department"], dropna=False
    ):
        ladder = part.loc[part.title.eq("tenure_track"), "gross_pay"]
        lecturers = part.loc[part.title.eq("lecturer"), "gross_pay"]
        cells.append(dict(
            year=int(year), campus=campus,
            department=None if pd.isna(department) else department,
            ladderCount=len(ladder), ladderSum=float(ladder.sum()),
            lecturerCount=len(lecturers), lecturerSum=float(lecturers.sum()),
        ))
    return cells


def export_students():
    """Keep weighted earnings totals for each system, campus, and department."""
    frame = pd.read_parquet(ROOT / "data" / STUDENT_FILE)
    frame["campus"] = frame.institution.map(campus_key)
    frame = included_chart_records(frame)
    cells = []
    for (system, campus, department), part in frame.groupby(
        ["system", "campus", "department"], dropna=False
    ):
        cell = dict(
            system=system.lower(), campus=campus,
            department=None if pd.isna(department) else department,
        )
        for horizon in [1, 5]:
            pay = part[f"earn_mdn_{horizon}yr"]
            count = part[f"earn_count_{horizon}yr"]
            valid = np.isfinite(pay) & np.isfinite(count) & pay.ge(0) & count.gt(0)
            # Store numerator and denominator separately so JavaScript can combine
            # departments without averaging their averages or losing program weights.
            cell[str(horizon)] = dict(
                sum=float((pay[valid] * count[valid]).sum()),
                count=float(count[valid].sum()), programs=int(valid.sum()),
            )
        cells.append(cell)
    return cells


def included_chart_records(frame):
    """Apply display exclusions before aggregation, including university totals."""
    has_department = frame.department.notna() & frame.department.str.strip().ne("")
    return frame.loc[has_department & ~frame.campus.isin(EXCLUDED_CAMPUSES)]


def build():
    """Validate campus coverage and write only the anonymous inputs the charts use."""
    faculty = {system: export_faculty(system) for system in FACULTY_FILES}
    counts = pd.read_csv(ROOT / "csu_faculty_count_by_campus.csv")
    headcounts = [dict(
        campus=campus_key(row.campus),
        tenure_track_total=int(row.tenure_track_total),
        lecturer_total=int(row.lecturer_total),
    ) for row in counts.itertuples()]
    if len({c["campus"] for c in headcounts}) != len(headcounts):
        raise ValueError("Duplicate campus headcounts")
    if any(c["tenure_track_total"] <= 0 or c["lecturer_total"] < 0 for c in headcounts):
        raise ValueError("Invalid campus headcounts")
    missing = {c["campus"] for c in faculty["csu"]} - {c["campus"] for c in headcounts}
    if missing:
        raise ValueError(f"Missing headcounts: {missing}")
    result = dict(
        faculty=faculty, students=export_students(), headcounts=headcounts,
        years=sorted({c["year"] for c in faculty["uc"]}),
    )
    target = ROOT / "data/chart-data.json"
    # Strict JSON rejects accidental NaN/Infinity values instead of hiding data errors.
    target.write_text(json.dumps(result, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    print(f"Wrote {target.name}: {target.stat().st_size:,} bytes")


if __name__ == "__main__":
    build()
