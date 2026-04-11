import uuid

# In-memory stores
_sessions = {}
_reports = {}
_downloads = {}

def create_session() -> str:
    session_id = str(uuid.uuid4())
    _sessions[session_id] = {
        "status": "pending",
        "progress": {
            "total_prompts": 0,
            "completed_prompts": 0,
            "current_stage": "capability_matrix"
        },
        "error": None
    }
    return session_id

def get_session(session_id: str) -> dict:
    return _sessions.get(session_id)

def update_session_status(session_id: str, status: str, stage: str = None, 
                          completed: int = None, total: int = None, error: dict = None):
    if session_id in _sessions:
        _sessions[session_id]["status"] = status
        if stage is not None:
            _sessions[session_id]["progress"]["current_stage"] = stage
        if completed is not None:
            _sessions[session_id]["progress"]["completed_prompts"] = completed
        if total is not None:
            _sessions[session_id]["progress"]["total_prompts"] = total
        if error is not None:
            _sessions[session_id]["error"] = error

def store_report(session_id: str, report_data: dict):
    _reports[session_id] = report_data

def get_report(session_id: str) -> dict:
    return _reports.get(session_id)

def create_download(jsonl_data: str) -> str:
    download_key = str(uuid.uuid4())
    _downloads[download_key] = jsonl_data
    return download_key

def get_download(download_key: str) -> str:
    return _downloads.get(download_key)
