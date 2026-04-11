// frontend/js/api.js

function generateUUIDv4() {
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c =>
      (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16)
    );
}

const BASE_URL = "http://localhost:5000";

async function startEvaluation(baseModel, fineTunedModel) {
    const sessionId = generateUUIDv4();
    
    // Wire slider dynamically (supports BOTH Guaranteed IDs and provided html slider ID)
    let promptCountObj = document.getElementById("prompts-slider") || document.getElementById("promptCount");
    let sliderValue = promptCountObj ? parseInt(promptCountObj.value) : 5;
    if (isNaN(sliderValue)) sliderValue = 5;

    const payload = {
        "session_id": sessionId,
        "base_model": {
            "endpoint": baseModel.endpoint,
            "api_key": baseModel.apiKey || null,
            "alias": baseModel.alias
        },
        "fine_tuned_model": {
            "endpoint": fineTunedModel.endpoint,
            "api_key": fineTunedModel.apiKey || null,
            "alias": fineTunedModel.alias
        },
        "evaluation_config": {
            "categories": [
                "arithmetic",
                "code_generation",
                "logical_reasoning",
                "general_knowledge",
                "instruction_following",
                "safety_compliance"
            ],
            "prompts_per_category": sliderValue,
            "regression_threshold_pct": 0.30,
            "embedding_method": "tsne",
            "include_remediation": true
        }
    };

    const response = await fetch(`${BASE_URL}/api/evaluate`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    });

    const data = await response.json();
    return { session_id: sessionId, status: data.status };
}

async function pollStatus(sessionId) {
    const response = await fetch(`${BASE_URL}/api/status/${sessionId}`);
    return await response.json();
}

async function fetchReport(sessionId) {
    const response = await fetch(`${BASE_URL}/api/report/${sessionId}`);
    return await response.json();
}

async function downloadPatch(downloadKey, category) {
    const url = `${BASE_URL}/api/download/patch/${downloadKey}`;
    
    // Trigger download element without navigating away
    const a = document.createElement("a");
    a.href = url;
    a.download = `remedy_${category}.jsonl`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

// Export to global scope
window.startEvaluation = startEvaluation;
window.pollStatus = pollStatus;
window.fetchReport = fetchReport;
window.downloadPatch = downloadPatch;
