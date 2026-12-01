# Faculty pay growth

From the repository root, run `python -m http.server 8000` and open `http://localhost:8000/growth/faculty-pay-growth/`. D3 and Scrollama load from CDNs. The chart reads the shared CSV in `../department-pay-ratio/`.

The combined view uses the unweighted mean of the available system-level faculty base pay values for each department and year, matching Tableau's average of the source rows. Growth is relative to that department's 2013 value; the single-system views use their own baselines. The source does not specify whether pay is inflation adjusted. The Other department is excluded.

This page is also included at the bottom of the homepage. The standalone page and homepage share this folder's stylesheet and script; their section markup is maintained separately.
