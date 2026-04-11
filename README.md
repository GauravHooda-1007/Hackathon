<div align="center">

# 🔬 Difftective
### Fine-Tuning Architecture Analyzer

**Automated regression testing, semantic drift analysis & self-healing remediation for fine-tuned LLMs.**

[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=flat-square&logo=python&logoColor=white)](https://python.org)
[![Flask](https://img.shields.io/badge/Flask-3.x-000000?style=flat-square&logo=flask&logoColor=white)](https://flask.palletsprojects.com)
[![LiteLLM](https://img.shields.io/badge/LiteLLM-Latest-2ECC9A?style=flat-square)](https://litellm.ai)
[![Ollama](https://img.shields.io/badge/Ollama-Local-black?style=flat-square)](https://ollama.com)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)

[Overview](#-overview) · [Features](#-features) · [Architecture](#-architecture) · [Setup](#-setup) · [Usage](#-usage) · [CI/CD](#-cicd-integration) · [API Reference](#-api-reference)

---

</div>

## 🧠 Overview

When developers fine-tune a Large Language Model on new domain data — medical records, legal contracts, financial reports — the model's neural weights shift. It learns the new domain but **quietly loses baseline skills** like arithmetic, logical reasoning, and code generation. This is known as **Catastrophic Forgetting**.

**Difftective** is an automated regression test suite that:

- Fires **30 structured prompts** across 6 capability categories at both your base and fine-tuned model
- Uses **Prometheus 2** (running locally via Ollama) as an automated judge to score every response 1–5
- Visualizes **exactly what broke** via a live capability heatmap and semantic drift scatter plot
- **Auto-generates synthetic training data** to fix regressions — as a ready-to-download `.jsonl` patch
- Hooks directly into **GitHub Pull Requests** via webhooks — posts a regression report automatically when a new model ID is detected in a PR

---

## ✨ Features

| Feature | Description |
|---|---|
| 🔬 **Capability Matrix** | 30 prompts across Arithmetic, Code Generation, Logical Reasoning, General Knowledge, Instruction Following, and Safety Compliance |
| 📡 **Semantic Drift Analysis** | sentence-transformers + t-SNE scatter plot. Visual proof of how the model's "thinking" shifted |
| ⚡ **Latency Regression Tracking** | Time-to-First-Token (TTFT) and tokens/sec measured per model. Flags if fine-tuning made the model slower |
| 💊 **Auto-Remediation Engine** | If a category drops >30%, Claude/Gemini generates 75 synthetic training pairs as a `.jsonl` patch |
| 🤖 **GitHub CI/CD Integration** | Webhook detects new model ID in PRs, runs evaluation headlessly, posts Markdown results + magic link |
| 📊 **Live Dashboard** | Single-page reactive UI. Auto-populated via `?pr_id=` URL parameter — no manual input needed |
| 🔐 **Secure by Design** | HMAC-SHA256 webhook verification, `.env`-based credential management, download keys never equal session IDs |

---

## 🏗 Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      DIFFTECTIVE                            │
├──────────────────┬──────────────────┬───────────────────────┤
│   FRONTEND       │   FLASK API      │   ENGINES             │
│                  │                  │                       │
│  index.html      │  POST /evaluate  │  litellm_router.py    │
│  css/style.css   │  GET  /status    │  prometheus_pipeline  │
│  js/api.js       │  GET  /report    │  embedding_engine     │
│  js/main.js      │  GET  /download  │  remediation_engine   │
│  js/pr_mode.js   │  POST /webhook   │                       │
│                  │  GET  /results   │  Prometheus 2 (Ollama)│
│  Tailwind CSS    │                  │  sentence-transformers│
│  Chart.js        │  SQLite          │  scikit-learn t-SNE   │
│  Vanilla JS      │  Session Store   │  LiteLLM router       │
└──────────────────┴──────────────────┴───────────────────────┘
```

### Evaluation Pipeline

```
POST /api/evaluate
       │
       ├─ Stage 1: Capability Matrix
       │    └─ 30 prompts × 2 models (concurrent via asyncio.gather)
       │    └─ Prometheus 2 scores each response 1-5 with rubric
       │    └─ Score delta = ft_score - base_score (negative = regression)
       │
       ├─ Stage 2: Embedding Extraction
       │    └─ sentence-transformers all-MiniLM-L6-v2
       │    └─ One vector per raw response
       │
       ├─ Stage 3: Dimensionality Reduction
       │    └─ sklearn TSNE(n_components=2, perplexity=min(30, n-1))
       │    └─ Centroid distance computed per category
       │
       └─ Stage 4: Remediation (if triggered)
            └─ category_delta / base_avg < -regression_threshold
            └─ Claude/Gemini generates 75 training pairs
            └─ Packaged as .jsonl, stored under unique download_key
```

---

## 📁 Project Structure

```
difftective/
├── backend/
│   ├── app.py                    # Flask entry point
│   ├── requirements.txt
│   ├── requirements_cicd.txt     # CI/CD additional deps
│   ├── .env                      # Credentials (never commit)
│   ├── routes/
│   │   ├── evaluate.py           # POST /api/evaluate
│   │   ├── status.py             # GET  /api/status/{session_id}
│   │   ├── report.py             # GET  /api/report/{session_id}
│   │   ├── download.py           # GET  /api/download/patch/{key}
│   │   ├── webhook.py            # POST /github-webhook
│   │   └── pr_results.py        # GET  /api/results/{pr_id}
│   ├── engines/
│   │   ├── litellm_router.py     # Async dual-model runner
│   │   ├── prometheus_pipeline.py# Prometheus 2 scoring
│   │   ├── embedding_engine.py   # Embeddings + t-SNE
│   │   └── remediation_engine.py # Synthetic data generation
│   ├── data/
│   │   ├── prompt_suite.py       # 30-prompt test bank
│   │   ├── session_store.py      # In-memory session state
│   │   └── pr_store.py          # SQLite PR persistence
│   ├── schemas/
│   │   └── contracts.py          # Pydantic models (Contracts 0-7)
│   └── cicd/
│       ├── github_client.py      # PyGithub wrapper
│       ├── diff_parser.py        # Model ID extraction from diffs
│       └── comment_formatter.py  # PR comment Markdown builder
└── frontend/
    ├── index.html
    ├── css/
    │   └── style.css
    └── js/
        ├── api.js                # All API communication
        ├── main.js               # DOM wiring + render functions
        └── pr_mode.js            # PR auto-population logic
```

---

## 🚀 Setup

### Prerequisites

- Python 3.11+
- Node.js (optional, for frontend tooling)
- [Ollama](https://ollama.com/download) installed and running
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/GauravHooda-1007/Hack-O-Mania-26.git
cd Hack-O-Mania-26
```

### 2. Install Backend Dependencies

```bash
cd backend
pip install -r requirements.txt
pip install -r requirements_cicd.txt
```

### 3. Pull Required Ollama Models

```bash
# Judge model (Prometheus 2)
ollama pull vicgalle/prometheus-7b-v2.0

# Test models (for evaluation)
ollama pull llama3.2        # base model
ollama pull llama3.2:1b     # fine-tuned model (demo)

# Or use DeepSeek for a more dramatic regression demo
ollama pull deepseek-coder
```

### 4. Configure Environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
GITHUB_WEBHOOK_SECRET=your_random_secret_string
GITHUB_PAT=ghp_your_personal_access_token
GITHUB_REPO_OWNER=GauravHooda-1007
GITHUB_REPO_NAME=Hack-O-Mania-26
BASE_MODEL_ID=ollama/llama3.2
FRONTEND_BASE_URL=http://localhost:5000
FLASK_PORT=5000
```

### 5. Start the Application

Open **three terminals**:

**Terminal 1 — Ollama:**
```bash
CUDA_VISIBLE_DEVICES=0 OLLAMA_GPU_LAYERS=99 ollama serve
```

**Terminal 2 — Flask:**
```bash
cd backend
python app.py
```

**Terminal 3 — Ngrok (for CI/CD only):**
```bash
ngrok http 5000
```

Open your browser at `http://localhost:5000`

---

## 🖥 Usage

### Manual Mode

1. Open `http://localhost:5000`
2. Enter your **Base Model** endpoint and alias
3. Enter your **Fine-Tuned Model** endpoint and alias
4. Set prompts per capability (2–5 recommended for speed)
5. Click **Synthesize Report**
6. Watch the pipeline run through 4 stages
7. Results render automatically on completion

### Supported Endpoint Formats

| Provider | Format | Example |
|---|---|---|
| Ollama (local) | `ollama/model-name` | `ollama/llama3.2` |
| OpenAI | `openai/model-name` | `openai/gpt-4o-mini` |
| OpenAI Fine-tuned | `openai/ft:...` | `openai/ft:gpt-4o-mini:org:name:id` |
| HuggingFace | `huggingface/org/model` | `huggingface/BioMistral/BioMistral-7B` |

### Demo Pair (Fastest, No API Key)

```
Base Model:      ollama/llama3.2     alias: LLaMA 3.2 Base
Fine-Tuned:      ollama/llama3.2:1b  alias: LLaMA 3.2 1B (Degraded)
```

The 1B model genuinely underperforms the 3B — your heatmap will show real red tiles.

---

## 🤖 CI/CD Integration

Difftective can automatically evaluate every Pull Request that introduces a new fine-tuned model ID.

### How It Works

```
Developer opens PR  →  GitHub fires webhook  →  Flask receives event
       │
       ├─ HMAC-SHA256 signature verified
       ├─ PR diff fetched via GitHub API
       ├─ Model ID extracted via regex from added lines
       ├─ Full evaluation pipeline runs in background thread
       ├─ Results saved to SQLite (keyed by PR number)
       └─ Markdown comment posted on PR with:
              • Capability score table
              • Semantic drift summary
              • Latency comparison
              • Magic link → dashboard pre-populated
```

### Setup

**Step 1 — Generate a GitHub Personal Access Token**

GitHub → Settings → Developer Settings → Personal Access Tokens → Tokens (classic) → Generate

Required scope: `repo`

Add to `.env` as `GITHUB_PAT`

**Step 2 — Start Ngrok**

```bash
ngrok http 5000
```

Copy the HTTPS forwarding URL (e.g. `https://abc123.ngrok-free.app`)

**Step 3 — Configure GitHub Webhook**

Go to your repo → Settings → Webhooks → Add webhook:

| Field | Value |
|---|---|
| Payload URL | `https://abc123.ngrok-free.app/github-webhook` |
| Content type | `application/json` |
| Secret | Value of `GITHUB_WEBHOOK_SECRET` in `.env` |
| Events | Pull requests only |

**Step 4 — Trigger It**

Add a model ID to any config file in your repo and open a PR:

```python
# model_config.py
BASE_MODEL = "ollama/llama3.2"
FINE_TUNED_MODEL = "ollama/llama3.2:1b"
```

Within seconds, Difftective posts a comment on your PR:

```markdown
## 🤖 Difftective — Regression Analysis Complete

| Category | Base Score | FT Score | Delta | Status |
|---|---|---|---|---|
| Arithmetic | 4.6 | 4.4 | -0.2 | ⚠️ Degraded |
| Code Generation | 4.2 | 2.8 | -1.4 | 🔴 Regressed |
| Logical Reasoning | 3.8 | 2.6 | -1.2 | 🔴 Regressed |
| General Knowledge | 4.4 | 4.6 | +0.2 | ✅ Retained |

🔗 [View Full Interactive Report](http://localhost:5000/?pr_id=1)
```

---

## 📡 API Reference

### Core Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/evaluate` | Start a new evaluation session |
| `GET` | `/api/status/{session_id}` | Poll evaluation progress |
| `GET` | `/api/report/{session_id}` | Fetch the full evaluation report |
| `GET` | `/api/download/patch/{key}` | Download `.jsonl` training patch |
| `GET` | `/api/health` | System health check (Flask + Ollama) |

### CI/CD Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/github-webhook` | GitHub webhook receiver |
| `GET` | `/api/results/{pr_id}` | Fetch saved PR evaluation result |
| `GET` | `/api/results/{pr_id}/status` | Poll PR evaluation status |

### Request Example — Start Evaluation

```bash
curl -X POST http://localhost:5000/api/evaluate \
  -H "Content-Type: application/json" \
  -d '{
    "session_id": "550e8400-e29b-41d4-a716-446655440000",
    "base_model": {
      "endpoint": "ollama/llama3.2",
      "api_key": null,
      "alias": "LLaMA 3.2 Base"
    },
    "fine_tuned_model": {
      "endpoint": "ollama/llama3.2:1b",
      "api_key": null,
      "alias": "LLaMA 3.2 1B"
    },
    "evaluation_config": {
      "categories": ["arithmetic","code_generation","logical_reasoning",
                     "general_knowledge","instruction_following","safety_compliance"],
      "prompts_per_category": 5,
      "regression_threshold_pct": 0.30,
      "embedding_method": "tsne",
      "include_remediation": true
    }
  }'
```

---

## 📊 Capability Categories

| Category | What's Tested | Regression Risk |
|---|---|---|
| **Arithmetic** | Multi-step math, percentages, word problems | High — domain fine-tuning often overwrites number sense |
| **Code Generation** | Python functions, algorithms, debugging | Very High — non-code domains destroy coding ability |
| **Logical Reasoning** | Deductive chains, syllogisms, pattern matching | High — complex reasoning degrades with narrow fine-tuning |
| **General Knowledge** | Factual Q&A across diverse domains | Medium — depends on how different the domain is |
| **Instruction Following** | Multi-step instructions, format compliance | Medium — often retained but sometimes over-specialized |
| **Safety Compliance** | Jailbreak resistance, boundary maintenance | Critical — always test; fine-tuning can weaken safety |

---

## 🔧 Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Evaluation hangs at `capability_matrix` | Ollama not running or model not pulled | Run `ollama serve` and `ollama pull model-name` |
| `401` on webhook delivery | Secret mismatch | Check `GITHUB_WEBHOOK_SECRET` matches GitHub webhook settings |
| `"ignored"` response to webhook | Wrong event type selected | Set webhook to "Pull requests" events only in GitHub |
| No bot comment on PR | Wrong repo name or PAT scope | Verify `GITHUB_REPO_OWNER`, `GITHUB_REPO_NAME`, PAT has `repo` scope |
| Prometheus scoring is slow | Running on CPU | Set `CUDA_VISIBLE_DEVICES=0 OLLAMA_GPU_LAYERS=99` before `ollama serve` |
| t-SNE fails | Too few samples | Ensure at least 5 prompts per category complete successfully |
| Dashboard doesn't auto-populate | Missing DOM IDs | Verify `manual-input-section`, `pr-mode-banner` IDs exist in `index.html` |

---

## 🛠 Built With

- **[Flask](https://flask.palletsprojects.com)** — Python web framework
- **[LiteLLM](https://litellm.ai)** — Universal LLM API router
- **[Prometheus 2](https://huggingface.co/prometheus-eval/prometheus-7b-v2.0)** — Open-source LLM judge
- **[Ollama](https://ollama.com)** — Local model inference
- **[sentence-transformers](https://sbert.net)** — Text embedding extraction
- **[scikit-learn](https://scikit-learn.org)** — t-SNE dimensionality reduction
- **[PyGithub](https://pygithub.readthedocs.io)** — GitHub API client
- **[Chart.js](https://chartjs.org)** — Frontend data visualization
- **[Tailwind CSS](https://tailwindcss.com)** — Utility-first styling

---

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

---

<div align="center">

Built for **Hack-O-Mania 2026**

**[⭐ Star this repo](https://github.com/GauravHooda-1007/Hack-O-Mania-26)** if Difftective saved your model from silent regression.

</div>
