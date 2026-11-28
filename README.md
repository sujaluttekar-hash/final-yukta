# StayVista Expense Automation

Python + Selenium automation for logging expense rows from Google Sheets into the StayVista admin portal.

## Execution

This repository is configured for **manual GitHub Actions execution only**. Add the `GOOGLE_SERVICE_ACCOUNT_JSON` repository secret, then run **Actions → StayVista Expense Sheet Runner → Run workflow**.

See [GITHUB_ACTIONS_SETUP.md](GITHUB_ACTIONS_SETUP.md) for setup instructions and the Google Sheet credential layout.

## Main files

- `expense_sheet_runner.py` — expense submission automation.
- `.github/workflows/expense-sheet-runner.yml` — manual GitHub Actions workflow.
- `requirements.txt` — Python dependencies.

Never commit service-account JSON, admin passwords, or Gmail app passwords.
