# CSC 4693 Final Project

Welcome to the central hub for the CSC 4693 capstone project. Our goal is to analyze and compare faculty compensation against post-graduation student earnings across academic departments in California public universities (UC and CSU systems).

## The site

This repo is where the webpage report will live. We're keeping the stack simple: HTML, CSS, and JavaScript, with D3 for the charts and Scrollama for the scrolling sections. No package manager. If a page needs D3 or Scrollama, pull them in with a script tag.

We're hosting it statically on GitHub Pages, and that deployment tracks the `main` branch. Whatever is on `main` is what the site shows.

The styling on the homepage right now is temporary. Fonts, spacing, and layout can all change later.

`index.html` is the report. `splits/` is the scrolling pay-gap story, `pay-gap-explorer/` is the earnings distribution tool, and `lecturer/` holds the UC and CSU comparison charts, their data export, and the scripts that rebuild it. The methodology draft is in `docs/methodology-draft.md`.

## Adding your work

When you have a visualization, push the HTML and JavaScript onto a new branch and ping us. We'll merge it in, and we'll adjust the page if it needs a tweak to fit. The repo is `CSC4693-Fall-2026/Final-Project`. We can rename it later if we want.

## Preview the comparison components

Run `python -m http.server 8000`, then open
`http://localhost:8000/lecturer/comparisons.html`. JavaScript modules and data loading
require HTTP. The components use D3 from its CDN; no package manager or
site build is needed.

## Refresh data and check calculations

The export uses only the frozen UC/CSU faculty files, the frozen student
program file, and `csu_faculty_count_by_campus.csv`. Department labels are
preserved. Faculty and student values are aggregated independently.
Student earnings use reported-count weights, with one- and five-year options.
UC SF Law, CSU Maritime, and records without a department are excluded from
the charts, filters, and aggregate values.
CSU estimates retain campus headcount weighting and the ladder department mix.

With pandas, numpy, and a Parquet engine in the Python environment:

```powershell
.venv/Scripts/python.exe lecturer/scripts/prepare_data.py
node --test lecturer/tests/model.test.mjs
.venv/Scripts/python.exe lecturer/tests/python_parity.py
```

The export contains anonymous counts and pay sums. Include `lecturer/data/chart-data.json`
in the site deployment; the Git ignore rules allow this generated asset while
keeping the source datasets ignored.
Python is needed to refresh the export, not to view the page.
