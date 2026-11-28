# GitHub Actions setup — Expense Sheet Runner

The workflow is **manual-only**. It does not run on a cron schedule.

## 1. Add the Google service-account secret

Open **Settings → Secrets and variables → Actions → New repository secret**.

- Name: `GOOGLE_SERVICE_ACCOUNT_JSON`
- Value: complete JSON contents of the Google service-account key file.

The workflow writes the secret to a temporary `credentials.json` file and removes it after the job. The file is excluded by `.gitignore`.

The service-account email must have access to the configured Google spreadsheet and the bill Drive folder.

## 2. Check the credential sheet

The runner reads cells B1:B4 of the `id` tab:

| Cell | Value |
|---|---|
| B1 | StayVista admin username |
| B2 | StayVista admin password |
| B3 | Gmail address |
| B4 | Gmail app password |

Enable IMAP for the Gmail account and use an app password where supported. If Gmail confirmation polling is unavailable, the expense can still submit; the Logs tab will use `SUBMITTED` as the fallback Expense ID.

## 3. Run manually

1. Open the repository's **Actions** tab.
2. Select **StayVista Expense Sheet Runner**.
3. Click **Run workflow** on branch `main`.

There is no scheduled trigger. Each run processes the rows currently present in the `Main` tab.

## 4. Processing behaviour

- Chrome runs headlessly on an Ubuntu GitHub-hosted runner.
- Source rows are processed bottom-up because successful rows are deleted from `Main`.
- Successful submissions are written to `Logs`, then the corresponding `Main` row is deleted.
- Failed rows remain in `Main` for review.
- The workflow fails if one or more rows fail.
- Bills are downloaded only when the `Drive` cell contains a matching Drive URL or exact file name.

## 5. Security

Never commit `credentials.json`, Gmail app passwords, admin passwords, or service-account keys. If a real key or password was ever committed to a public repository, rotate it; removing it from the latest commit does not remove it from Git history.
