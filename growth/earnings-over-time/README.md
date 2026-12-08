# Faculty and graduate earnings over time

This standalone story uses the shared `department-pay-ratio/faculty_student_pay_by_department.csv`. It starts with the median of available field-level faculty values by system and year, then shows Architecture & Environmental Design, reveals graduate snapshots, highlights field-level comparisons, and ends with open exploration. The all-field figure gives each field equal weight; it is not a median of individual pay records. Graduate earnings appear as triangles, with their one- or five-year horizon preserved. Faculty lines connect the observed values for each system. The `Other` department is excluded.

The source provides aggregated faculty values; a median of a single source row does not make that value a median of faculty records. The source's aggregation and inflation treatment have not been verified. The student points are not a consistent annual earnings series. For these reasons this draft is not directly comparable to the report's matched campus-field pay share.

The vertical scale is calculated once from all eligible field-level values across both systems and both measures, with padding and rounded bounds. It stays fixed across scenes and filters; it can start above zero, which is stated on the page.

Run `python -m http.server 8000` at the repository root and open `http://localhost:8000/growth/earnings-over-time/`.

The scroll story appears in the main report and on this standalone page. The combined `growth/` page shows the same chart as a directly interactive visualization, followed by data-driven statistics. All three pages load this folder's script and styles and maintain separate HTML markup.
