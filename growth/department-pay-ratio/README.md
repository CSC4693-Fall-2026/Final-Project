# Department pay ratio

Open this folder through a local web server, for example from the repository root:

```powershell
python -m http.server 8000
```

Then visit `http://localhost:8000/growth/department-pay-ratio/`. The page loads D3 and Scrollama from CDNs and reads the included CSV. It joins faculty and student records on system, year, and department, and displays faculty base pay divided by student earnings. The 2019 earnings are one year after graduation; the 2023 earnings are five years after graduation.

The “Other” department is excluded from the chart, controls, and data table. The CSV remains unchanged.

The visualization also appears on the Growth visualizations page at `growth/`. Both pages share this folder's stylesheet, script, and CSV; their section markup is maintained separately. The script resolves the CSV relative to its own location.
