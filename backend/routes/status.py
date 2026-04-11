from flask import Blueprint, jsonify
from data.session_store import get_session
from schemas.contracts import StatusResponse, ProgressState, ErrorState

status_bp = Blueprint("status", __name__)

@status_bp.route("/api/status/<session_id>", methods=["GET"])
def status(session_id):
    session_data = get_session(session_id)
    if not session_data:
        return jsonify({"error": "Session not found"}), 404
        
    prog = session_data.get("progress", {})
    err = session_data.get("error")
    
    resp = StatusResponse(
        session_id=session_id,
        status=session_data.get("status", "pending"),
        progress=ProgressState(
            total_prompts=prog.get("total_prompts", 0),
            completed_prompts=prog.get("completed_prompts", 0),
            current_stage=prog.get("current_stage", "capability_matrix")
        ),
        error=ErrorState(code=err["code"], message=err["message"]) if err else None
    )
    
    return jsonify(resp.model_dump()), 200
