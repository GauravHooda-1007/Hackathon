from flask import Blueprint, jsonify
from data.session_store import get_report

report_bp = Blueprint("report", __name__)

@report_bp.route("/api/report/<session_id>", methods=["GET"])
def report(session_id):
    report_data = get_report(session_id)
    if not report_data:
        return jsonify({"error": "Report not found or not yet complete."}), 404
        
    return jsonify(report_data), 200
