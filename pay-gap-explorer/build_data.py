"""
Make the explorer's public aggregates from the project's local Parquets.
AI assistance: OpenAI Codex helped write this script
To test this build: run:
python3 -m http.server 8000 --bind 127.0.0.1
"""

import argparse
import csv
import json
from pathlib import Path

import polars as pl

# The paths here are relative to the origional repository structure, not the build_data.py location. 
# The processed Parquets are created by the data notebooks.
HERE = Path(__file__).resolve().parent
PROCESSED = HERE.parents[2] / "data" / "processed"
FACULTY_YEAR = 2024
MIN_FACULTY_RECORDS = 5
STUDENT_FILE = "golden-student-earnings-with-buckets.parquet"
FACULTY_FILES = {"CSU": "golden_csu_2013-2024.parquet", "UC": "golden_uc_2013-2024.parquet"}
EARNINGS_COLUMNS = {"1": "earn_mdn_1yr_2024", "5": "earn_mdn_5yr"}
MATCH_KEYS = ["system", "campus", "department"]

# The student and payroll sources name the same campuses differently. Keep the
# exceptions explicit, especially where both UC and CSU have a campus in one city.
STUDENT_CAMPUS_ALIASES = {
    "Cal Poly Maritime Academy": "cal poly maritime academy",
    "California Polytechnic State University-San Luis Obispo": "cal poly san luis obispo",
    "California State Polytechnic University-Humboldt": "cal poly humboldt",
    "California State Polytechnic University-Pomona": "cal poly pomona",
    "San Diego State University": "san diego",
    "San Francisco State University": "san francisco",
    "San Jose State University": "san jose",
    "Sonoma State University": "sonoma",
}
FACULTY_CAMPUS_ALIASES = {
    "california polytechnic state university san luis obispo": "cal poly san luis obispo",
    "california state polytechnic university humboldt": "cal poly humboldt",
    "california state polytechnic university pomona": "cal poly pomona",
    "humboldt": "cal poly humboldt",
    "san diego state": "san diego",
    "san francisco state": "san francisco",
    "san jose state": "san jose",
    "sonoma state": "sonoma",
}
CAMPUS_LABELS = {
    ("CSU", "cal poly humboldt"): "Cal Poly Humboldt",
    ("CSU", "cal poly pomona"): "Cal Poly Pomona",
    ("CSU", "cal poly san luis obispo"): "Cal Poly SLO",
    ("CSU", "san diego"): "San Diego State",
    ("CSU", "san francisco"): "San Francisco State",
    ("CSU", "san jose"): "San José State",
    ("CSU", "sonoma"): "Sonoma State",
}


def normalized_name(column):
    return column.str.to_lowercase().str.replace_all(r"[^a-z0-9]+", " ").str.strip_chars()


def usable_department():
    return pl.col("department").is_not_null() & ~pl.col("department").is_in(["", "Other"])


def positive_number(column):
    return pl.col(column).is_finite() & (pl.col(column) > 0)


def student_cells(processed):
    institution = pl.col("institution").str.strip_chars()
    campus = institution.replace_strict(
        STUDENT_CAMPUS_ALIASES,
        default=normalized_name(institution).str.replace(r"^(california state university|university of california) ", ""),
    )
    return (
        pl.scan_parquet(processed / STUDENT_FILE)
        .with_columns(campus.alias("campus"), pl.col("department").str.strip_chars())
        .filter(
            (pl.col("credlev") == 3)
            & usable_department()
            & pl.all_horizontal(positive_number(column) for column in EARNINGS_COLUMNS.values())
        )
        .group_by(MATCH_KEYS)
        .agg(
            pl.len().alias("programs"),
            *(pl.col(column).median().alias(f"graduate_{horizon}") for horizon, column in EARNINGS_COLUMNS.items()),
        )
        .collect()
    )


def faculty_cells(processed):
    frames = []
    for system, file in FACULTY_FILES.items():
        faculty = pl.scan_parquet(processed / file)
        role = "role" if "role" in faculty.collect_schema() else "title"
        campus = (
            normalized_name(pl.col("campus"))
            .str.replace(r"^(california state university|university of california|csu|uc) ", "")
            .str.replace(r" state university$", "")
        )
        frames.append(
            faculty.with_columns(
                pl.lit(system).alias("system"),
                campus.replace(FACULTY_CAMPUS_ALIASES).alias("campus"),
                pl.col("department").str.strip_chars(),
            )
            .filter(
                (pl.col("year") == FACULTY_YEAR)
                & pl.col(role).is_in(["tenure_track", "ladder_faculty"])
                & usable_department()
                & positive_number("gross_pay")
            )
            .select(*MATCH_KEYS, "gross_pay")
        )
    return (
        pl.concat(frames)
        .group_by(MATCH_KEYS)
        .agg(pl.col("gross_pay"), pl.col("gross_pay").median().alias("faculty"))
        .filter(pl.col("gross_pay").list.len() >= MIN_FACULTY_RECORDS)
        .collect()
    )


def matched_cells(processed):
    cells = faculty_cells(processed).join(student_cells(processed), on=MATCH_KEYS, how="inner")
    return cells.with_columns(
        (pl.col("faculty") - pl.col(f"graduate_{horizon}")).alias(f"gap_{horizon}")
        for horizon in EARNINGS_COLUMNS
    )


def campus_label(system, campus):
    if campus is None:
        return None
    prefix = "UC" if system == "UC" else "CSU"
    return CAMPUS_LABELS.get((system, campus), f"{prefix} {campus.title()}")


def summarize(cells, level, keys):
    summary = cells.group_by(keys).agg(
        pl.len().alias("cells"),
        pl.col("programs").sum(),
        pl.col("faculty").median(),
        *(
            pl.col(f"{measure}_{horizon}").median()
            for horizon in EARNINGS_COLUMNS
            for measure in ("graduate", "gap")
        ),
    )
    pay = pl.col("gross_pay")
    boxes = cells.select(*keys, "gross_pay").explode("gross_pay", empty_as_null=False).group_by(keys).agg(
        pl.len().alias("count"),
        pay.quantile(0.10, interpolation="linear").alias("low"),
        pay.quantile(0.25, interpolation="linear").alias("q1"),
        pay.median().alias("median"),
        pay.quantile(0.75, interpolation="linear").alias("q3"),
        pay.quantile(0.90, interpolation="linear").alias("high"),
    )
    for row in summary.join(boxes, on=keys).sort(keys).iter_rows(named=True):
        yield {
            "level": level,
            "system": row.get("system"),
            "campus": campus_label(row.get("system"), row.get("campus")),
            "department": row.get("department"),
            "cells": row["cells"],
            "programs": row["programs"],
            "horizons": {
                horizon: {
                    "faculty": round(row["faculty"]),
                    "graduate": round(row[f"graduate_{horizon}"]),
                    "gap": round(row[f"gap_{horizon}"]),
                }
                for horizon in EARNINGS_COLUMNS
            },
            "facultyBox": {key: round(row[key]) for key in ("count", "low", "q1", "median", "q3", "high")},
        }


def write_tableau_csv(path, groups):
    columns = [
        "level", "system", "campus", "department", "matched_pairs", "programs",
        "years_after_graduation", "faculty_benchmark_year", "graduate_earnings_2024_usd",
        "faculty_minus_graduate_gap_2024_usd", "faculty_records", "faculty_p10_2024_usd",
        "faculty_p25_2024_usd", "faculty_median_2024_usd", "faculty_p75_2024_usd", "faculty_p90_2024_usd",
    ]
    with path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(columns)
        for group in groups:
            box = group["facultyBox"]
            for year, horizon in group["horizons"].items():
                writer.writerow([
                    group["level"], group["system"], group["campus"], group["department"],
                    group["cells"], group["programs"], year, FACULTY_YEAR, horizon["graduate"], horizon["gap"],
                    box["count"], box["low"], box["q1"], box["median"], box["q3"], box["high"],
                ])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--processed-dir", type=Path, default=PROCESSED)
    parser.add_argument("--output", type=Path, default=HERE / "pay-gap-data.json")
    parser.add_argument("--tableau-csv", type=Path, help="Also write one row per group and graduate earnings horizon.")
    args = parser.parse_args()
    missing = [
        file for file in (STUDENT_FILE, *FACULTY_FILES.values())
        if not (args.processed_dir / file).is_file()
    ]
    if missing:
        parser.error(f"Missing processed Parquets in {args.processed_dir}: {', '.join(missing)}. Run the data notebooks first.")

    cells = matched_cells(args.processed_dir)
    if cells.is_empty():
        parser.error("No campus and department pairs matched in the processed Parquets.")

    groups = [
        group
        for level, keys in [
            ("system", ["system"]),
            ("campus", ["system", "campus"]),
            ("department", ["department"]),
            ("department", ["system", "department"]),
            ("campus-department", MATCH_KEYS),
        ]
        for group in summarize(cells, level, keys)
    ]
    payload = {
        "facultyYear": FACULTY_YEAR,
        "minFacultyRecords": MIN_FACULTY_RECORDS,
        "groups": groups,
    }
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(groups)} explorer groups from {cells.height} matched campus and department pairs to {args.output}.")
    if args.tableau_csv:
        write_tableau_csv(args.tableau_csv, groups)
        print(f"Wrote Tableau CSV to {args.tableau_csv}.")


if __name__ == "__main__":
    main()
