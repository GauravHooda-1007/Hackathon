# 🤖 Difftective CI/CD — GitHub Webhook Setup Guide

This guide walks you through configuring the Difftective CI/CD pipeline to automatically evaluate fine-tuned models when a GitHub Pull Request is opened.

---

## Prerequisites

- Python 3.10+ with the backend virtual environment activated
- The existing Difftective pipeline running locally (`python app.py`)
- A GitHub repository where you manage model config files
- A GitHub account with admin access to the repository

---

## 1. Install CI/CD Dependencies

```bash
pip install -r requirements_cicd.txt
```

---

## 2. Create a GitHub Personal Access Token (PAT)

1. Go to [GitHub → Settings → Developer Settings → Personal Access Tokens → Tokens (classic)](https://github.com/settings/tokens)
2. Click **Generate new token (classic)**
3. Give it a descriptive name (e.g., `difftective-cicd`)
4. Select the **`repo`** scope (full control of private repositories)
5. Click **Generate token**
6. **Copy the token immediately** — you won't see it again

Add the token to your `.env` file:
```
GITHUB_PAT=ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

---

## 3. Configure the `.env` File

Edit `backend/.env` with your actual values:

```env
GITHUB_WEBHOOK_SECRET=a_random_secret_string_you_choose
GITHUB_PAT=ghp_your_actual_token_here
GITHUB_REPO_OWNER=your_github_username
GITHUB_REPO_NAME=your_repository_name
BASE_MODEL_ID=ollama/llama3.2
FRONTEND_BASE_URL=http://localhost:5000
FLASK_PORT=5000
```

> **Tip:** Generate a strong webhook secret with:
> ```bash
> python -c "import secrets; print(secrets.token_hex(32))"
> ```

---

## 4. Install and Configure ngrok

ngrok creates a secure tunnel so GitHub can reach your local Flask server.

1. **Download ngrok:** https://ngrok.com/download
2. **Authenticate** (sign up for a free account first):
   ```bash
   ngrok authtoken <your_ngrok_auth_token>
   ```

---

## 5. Start the Pipeline

### Terminal 1 — Flask Server
```bash
cd backend
python app.py
```

### Terminal 2 — ngrok Tunnel
```bash
ngrok http 5000
```

ngrok will display a forwarding URL like:
```
Forwarding  https://abc123.ngrok-free.app -> http://localhost:5000
```

**Copy the HTTPS URL** (e.g., `https://abc123.ngrok-free.app`)

---

## 6. Configure the GitHub Webhook

1. Go to your GitHub repository → **Settings** → **Webhooks** → **Add webhook**
2. Fill in:
   - **Payload URL:** `https://abc123.ngrok-free.app/github-webhook`
   - **Content type:** `application/json`
   - **Secret:** Same value as `GITHUB_WEBHOOK_SECRET` in your `.env`
3. Under **Which events would you like to trigger this webhook?**:
   - Select **"Let me select individual events"**
   - Check **"Pull requests"** only
   - Uncheck everything else
4. Ensure **"Active"** is checked
5. Click **Add webhook**

---

## 7. Test the Integration

1. Create a new branch in your repo
2. Add or modify a config file that contains a model ID (e.g., `ollama/llama3.2:latest` or `ft:gpt-4o-mini:org:name:id`)
3. Open a Pull Request targeting `main`
4. Watch the Flask terminal — you should see the webhook received and evaluation starting
5. After evaluation completes, a formatted comment will appear on the PR with a magic link
6. Click the magic link to open the Difftective dashboard pre-populated with results

---

## Architecture Overview

```
GitHub PR Event
    │
    ▼
POST /github-webhook
    │
    ├─ Verify HMAC-SHA256 signature
    ├─ Filter: only pull_request opened/synchronize/reopened
    ├─ Return 202 Accepted immediately
    │
    └─ Background Thread:
        ├─ Fetch PR diff via GitHub API
        ├─ Extract model IDs from added lines
        ├─ Run full evaluation pipeline (headless)
        ├─ Save results to SQLite (pr_results.db)
        ├─ Format Markdown comment with magic link
        └─ Post comment to PR via GitHub API

Frontend (?pr_id=N):
    ├─ Hide manual input section
    ├─ Poll GET /api/results/{pr_id}/status
    ├─ On complete: fetch full report
    └─ Render using existing dashboard components
```

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Webhook returns 401 | Check that `GITHUB_WEBHOOK_SECRET` matches between `.env` and GitHub webhook settings |
| "PR not found" error | Verify `GITHUB_REPO_OWNER` and `GITHUB_REPO_NAME` are correct |
| No model ID detected | Ensure the PR diff contains a recognizable model ID pattern on an added line (`+`) |
| ngrok tunnel expired | Free ngrok tunnels expire — restart ngrok and update the webhook URL in GitHub |
| Evaluation fails | Check that Ollama is running and the base model is available (`ollama list`) |
