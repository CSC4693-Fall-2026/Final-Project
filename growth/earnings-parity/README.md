# Graduate earnings and faculty pay

The Growth visualizations page embeds this D3 scatterplot. Each point compares the faculty base-pay and graduate-earnings values for a department and university system in the shared `../department-pay-ratio/faculty_student_pay_by_department.csv` file. The diagonal marks equality, and the controls select a system and one of the two available graduate earnings snapshots. “Other” is excluded without altering the source file.

The 2019-labeled values represent earnings one year after graduation; the 2023-labeled values represent five years after graduation. They do not form an annual student earnings series. The source does not document its aggregation or inflation treatment.

Run `python -m http.server 8000` from the repository root and visit `/growth/#parity-chart-section`. The Growth page is a directly interactive gallery; it does not use scroll-triggered storytelling.
