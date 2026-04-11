from flask import Blueprint, Response, jsonify
from data.session_store import get_download

download_bp = Blueprint("download", __name__)

@download_bp.route("/api/download/patch/<download_key>", methods=["GET"])
def download_patch(download_key):
    content = get_download(download_key)
    if not content:
        return jsonify({"error": "Download key not found"}), 404
        
    return Response(
        content,
        mimetype="application/x-jsonlines",
        headers={"Content-Disposition": f"attachment;filename={download_key}.jsonl"}
    )
