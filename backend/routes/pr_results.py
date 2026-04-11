"""
pr_results.py — Flask Blueprint for serving saved PR evaluation results.
Two routes: full report retrieval and lightweight status polling.
"""

from flask import Blueprint, jsonify
from data import pr_store

pr_results_bp = Blueprint("pr_results", __name__)


@pr_results_bp.route("/api/results/<int:pr_id>", methods=["GET"])
def get_pr_report(pr_id: int):
    """
    Fetch the full saved report for a given PR.
    Returns 404 if not found, 202 if still in progress, 200 with full report if complete.
    """
    record = pr_store.get_pr_record(pr_id)

    if record is None:
        return jsonify({"error": "PR not found"}), 404

    if record["status"] != "complete":
        return jsonify({
            "status": record["status"],
            "message": "evaluation in progress"
        }), 202

    # Return the full deserialized report
    return jsonify(record["report_json"]), 200


@pr_results_bp.route("/api/results/<int:pr_id>/status", methods=["GET"])
def get_pr_status(pr_id: int):
    """
    Lightweight status check for polling.
    Returns 404 if not found, otherwise returns status metadata.
    """
    record = pr_store.get_pr_record(pr_id)

    if record is None:
        return jsonify({"error": "PR not found"}), 404

    return jsonify({
        "pr_id": pr_id,
        "status": record["status"],
        "created_at": record["created_at"],
        "completed_at": record.get("completed_at")
    }), 200
