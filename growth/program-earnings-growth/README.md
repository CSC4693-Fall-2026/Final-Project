# Program earnings at one and five years

This D3 chart on the Growth page uses `splits/explorer/data.js` and its existing student program records. It excludes “Other” and keeps only records with both positive one- and five-year earnings values. Campus and department views group these records, giving each program record equal weight. Each endpoint is the median of the corresponding program-level medians. Percentage change is `(median five-year value − median one-year value) / median one-year value`; it is not the median of individual program growth rates or a measure of individual graduates' salary growth.

Rows are ranked by percentage change, breaking ties by the five-year endpoint; a control also ranks by the five-year endpoint. The available program records are a subset of all programs and do not represent individual graduates. The supplied report data labels the figures as 2024 dollars. Run a local web server from the repository root and visit `/growth/#program-growth`.
