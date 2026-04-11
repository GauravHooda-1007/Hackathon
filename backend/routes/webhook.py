"""
webhook.py — GitHub webhook receiver and CI/CD pipeline orchestration.
Blueprint mounted at POST /github-webhook.
"""

import os
import hmac
import hashlib
import logging
import threading
from uuid import uuid4

from flask import Blueprint, request, jsonify

from data import pr_store
from data.session_store import get_report
from cicd import github_client, diff_parser, comment_formatter
from schemas.contracts import EvaluationRequest, ModelConfig, EvaluationConfig

logger = logging.getLogger(__name__)

webhook_bp = Blueprint("webhook", __name__)


def _verify_signature(raw_body: bytes, signature_header: str | None) -> bool:
    """
    Verify GitHub HMAC-SHA256 webhook signature.
    Returns True if valid, False otherwise.
    """
    if not signature_header:
        return False

    secret = os.getenv("GITHUB_WEBHOOK_SECRET", "")
    if not secret:
        logger.error("GITHUB_WEBHOOK_SECRET not set")
        return False

    expected = "sha256=" + hmac.new(
        secret.encode("utf-8"), raw_body, hashlib.sha256
    ).hexdigest()

    return hmac.compare_digest(expected, signature_header)


@webhook_bp.route("/github-webhook", methods=["POST"])
def github_webhook():
    # ── STEP 1: Signature verification ──
    raw_body = request.get_data()
    signature = request.headers.get("X-Hub-Signature-256")

    if not _verify_signature(raw_body, signature):
        logger.warning("Webhook signature verification failed")
        return jsonify({"error": "signature verification failed"}), 401

    # ── STEP 2: Event filtering ──
    event_type = request.headers.get("X-GitHub-Event", "")
    if event_type != "pull_request":
        return jsonify({"message": "ignored"}), 200

    payload = request.get_json(silent=True) or {}
    action = payload.get("action", "")
    if action not in ("opened", "synchronize", "reopened"):
        return jsonify({"message": "ignored"}), 200

    # ── STEP 3: Payload extraction ──
    pr_number = payload.get("number")
    repo_full_name = payload.get("repository", {}).get("full_name", "")
    head_sha = payload.get("pull_request", {}).get("head", {}).get("sha", "")

    if not pr_number:
        return jsonify({"error": "missing PR number"}), 400

    # ── STEP 4: Launch background thread and return 202 immediately ──
    thread = threading.Thread(
        target=run_cicd_pipeline,
        args=(pr_number, repo_full_name, head_sha),
        daemon=True
    )
    thread.start()

    return jsonify({"message": "accepted", "pr_id": pr_number}), 202


def run_cicd_pipeline(pr_number: int, repo_full_name: str, head_sha: str):
    """
    Full CI/CD pipeline — runs in a background daemon thread.
    Fetches diff, extracts model ID, runs evaluation, saves results,
    and posts a formatted comment back to the PR.
    """
    base_model_id = os.getenv("BASE_MODEL_ID", "ollama/llama3.2")

    try:
        # 5a. Create PR record
        pr_store.create_pr_record(
            pr_number, repo_full_name, base_model_id, "pending"
        )
        pr_store.update_pr_status(pr_number, "running")

        # 5b. Fetch diff from GitHub
        diff_text = github_client.get_pr_diff(pr_number)

        # 5c. Extract fine-tuned model ID
        ft_model_id = diff_parser.identify_ft_model(diff_text, base_model_id)
        if ft_model_id is None:
            github_client.post_pr_comment(
                pr_number,
                "⚠️ Difftective could not detect a model ID in this PR."
            )
            pr_store.update_pr_status(pr_number, "error")
            return

        # 5d. Update record with extracted model IDs
        # (update ft_model field via direct SQL since we now know it)
        import sqlite3 as _sqlite3
        with pr_store._lock:
            with pr_store._get_conn() as conn:
                conn.execute(
                    "UPDATE pr_results SET ft_model=? WHERE pr_id=?",
                    (ft_model_id, pr_number)
                )
                conn.commit()

        # 5e. Build evaluation config (CONTRACT 0)
        session_id = str(uuid4())
        config = EvaluationRequest(
            session_id=session_id,
            base_model=ModelConfig(
                endpoint=base_model_id,
                api_key=None,
                alias="Base Model"
            ),
            fine_tuned_model=ModelConfig(
                endpoint=ft_model_id,
                api_key=None,
                alias=f"PR #{pr_number} Model"
            ),
            evaluation_config=EvaluationConfig(
                categories=[
                    "arithmetic", "code_generation", "logical_reasoning",
                    "general_knowledge", "instruction_following",
                    "safety_compliance"
                ],
                prompts_per_category=5,
                regression_threshold_pct=0.30,
                embedding_method="tsne",
                include_remediation=True
            )
        )

        # 5f. Run evaluation by calling the internal pipeline directly
        from routes.evaluate import run_evaluation
        from data.session_store import _sessions

        # Seed the in-memory session store so the pipeline can find it
        _sessions[session_id] = {
            "status": "pending",
            "progress": {
                "total_prompts": 0,
                "completed_prompts": 0,
                "current_stage": "capability_matrix"
            },
            "error": None
        }

        # This blocks until evaluation is complete (we're already in a bg thread)
        run_evaluation(session_id, config)

        # 5g. Fetch the report from session_store
        report = get_report(session_id)
        if not report:
            raise RuntimeError(
                f"Evaluation completed but report not found for session {session_id}"
            )

        # 5h. Save to pr_store
        pr_store.save_pr_report(pr_number, report)

        # 5i. Format the comment
        magic_link = comment_formatter.build_magic_link(pr_number)
        comment = comment_formatter.format_pr_comment(
            pr_number, report, magic_link
        )

        # 5j. Post comment to GitHub
        posted = github_client.post_pr_comment(pr_number, comment)
        if posted:
            pr_store.mark_comment_posted(pr_number)

    except Exception as e:
        # 5k. Error handling
        logger.exception(f"CI/CD pipeline failed for PR #{pr_number}: {e}")
        pr_store.update_pr_status(pr_number, "error")
        github_client.post_pr_comment(
            pr_number,
            f"❌ Difftective evaluation failed for PR #{pr_number}.\n\nError: `{e}`"
        )
