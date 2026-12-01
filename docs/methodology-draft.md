# Data and methodology draft
Prepared by Leila Torres from the class pipeline and validation notes.
Coverage figures still need checking against the final dataset.

## Sources
We use Transparent California and university faculty directories for
faculty pay, and College Scorecard for graduate earnings. The pipelines
standardize campus names, departments, and faculty roles for comparison.

## Faculty coverage
Coverage is uneven. The class validation reported roughly 65% coverage
of expected CSU tenure-track faculty and 90% for UC tenure-track faculty.
CSU lecturer coverage was only about 23%. UC lecturer counts exceeded
expected counts, suggesting remaining matching or classification issues.

Missing lecturers can affect the faculty pay comparison. Any modeled
lecturer pay should be clearly separated from observed pay and explain
the assumptions used.

## Graduate earnings
About 62% of one-year earnings values and 64% of five-year values were
privacy-suppressed, leaving roughly 3,000 usable rows. The data covers
Title IV aid recipients, so it does not represent all graduates.

The pipeline adjusts one-year earnings to 2024 dollars. Five-year
earnings are already in 2024 dollars. It is still unclear whether the
two measures cover the same graduating class, so we cannot describe
the difference as verified earnings growth for the same students.

## Remaining work
Check these figures against the final validation reports and integrate
this text into the website alongside the analysis sections.
