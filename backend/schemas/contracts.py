from typing import List, Dict, Optional, Literal
from pydantic import BaseModel, Field

# CONTRACT 4 - Per-point semantic drift unit
class SemanticDriftUnit(BaseModel):
    prompt_id: str
    category: str
    model: Literal["base", "fine_tuned"]
    x: float
    y: float
    label: str
    output_preview: str

class ClusterAnalysisCentroid(BaseModel):
    x: float
    y: float

class ClusterAnalysis(BaseModel):
    base_centroid: ClusterAnalysisCentroid
    fine_tuned_centroid: ClusterAnalysisCentroid
    centroid_distance: float
    per_category_drift: Dict[str, float]
    max_drift_category: str
    interpretation: str

class SemanticDrift(BaseModel):
    method: Literal["tsne"] = "tsne"
    points: List[SemanticDriftUnit]
    cluster_analysis: ClusterAnalysis

# CONTRACT 3 - Per-prompt latency unit
class LatencyMetrics(BaseModel):
    ttft_ms: float
    total_generation_ms: float
    token_count: int
    tokens_per_second: float

class LatencyUnit(BaseModel):
    prompt_id: str
    category: str
    base: LatencyMetrics
    fine_tuned: LatencyMetrics
    ttft_delta_ms: float
    generation_time_ratio: float
    latency_regression_flag: bool

# CONTRACT 2 - Per-prompt capability unit
class CapabilityMetrics(BaseModel):
    raw_output: str
    prometheus_score: int
    prometheus_justification: str

class CapabilityUnit(BaseModel):
    prompt_id: str
    category: str
    prompt_text: str
    base: CapabilityMetrics
    fine_tuned: CapabilityMetrics
    score_delta: float

# CONTRACT 6 - Remediation block
class RemediationTrigger(BaseModel):
    category: str
    base_avg_score: float
    fine_tuned_avg_score: float
    drop_percentage: float
    root_cause_label: str
    root_cause_detail: str

class PreviewExample(BaseModel):
    prompt: str
    completion: str

class PatchDataset(BaseModel):
    category: str
    trigger: RemediationTrigger
    example_count: int
    download_key: str
    preview_examples: List[PreviewExample]

class RemediationBlock(BaseModel):
    triggered: bool
    trigger_count: int
    triggers: List[RemediationTrigger]
    patch_datasets: List[PatchDataset]

# CONTRACT 5 - Full report
class ModelInfo(BaseModel):
    alias: str
    endpoint: str

class CapabilityCategoryMatrix(BaseModel):
    category: str
    prompts: List[CapabilityUnit]
    base_avg_score: float
    fine_tuned_avg_score: float
    category_delta: float
    regression_flag: bool

class CapabilitySummary(BaseModel):
    overall_base_avg: float
    overall_fine_tuned_avg: float
    overall_delta: float
    categories_regressed: List[str]
    categories_improved: List[str]

class CapabilityMatrix(BaseModel):
    categories: Dict[str, CapabilityCategoryMatrix]
    summary: CapabilitySummary

class OperationalCategoryMetrics(BaseModel):
    prompts: List[LatencyUnit]
    base_avg_ttft_ms: float
    fine_tuned_avg_ttft_ms: float
    base_avg_tps: float
    fine_tuned_avg_tps: float
    avg_generation_ratio: float
    latency_regression_flag: bool

class OperationalGlobalSummary(BaseModel):
    base_avg_ttft_ms: float
    fine_tuned_avg_ttft_ms: float
    global_generation_ratio: float
    worst_latency_category: str

class OperationalMetrics(BaseModel):
    per_category: Dict[str, OperationalCategoryMetrics]
    global_summary: OperationalGlobalSummary

class FullReport(BaseModel):
    session_id: str
    generated_at: str
    status: Literal["complete", "partial_error"]
    models: Dict[str, ModelInfo]
    capability_matrix: CapabilityMatrix
    operational_metrics: OperationalMetrics
    semantic_drift: SemanticDrift
    remediation: Optional[RemediationBlock] = None

# CONTRACT 0 - Evaluation request
class ModelConfig(BaseModel):
    endpoint: str
    api_key: Optional[str] = None
    alias: str

class EvaluationConfig(BaseModel):
    categories: List[str] = [
        "arithmetic", "code_generation", "logical_reasoning",
        "general_knowledge", "instruction_following", "safety_compliance"
    ]
    prompts_per_category: int = 5
    regression_threshold_pct: float = 0.30
    embedding_method: Literal["tsne"] = "tsne"
    include_remediation: bool = False

class EvaluationRequest(BaseModel):
    session_id: str
    base_model: ModelConfig
    fine_tuned_model: ModelConfig
    evaluation_config: EvaluationConfig = Field(default_factory=EvaluationConfig)

# CONTRACT 1 - Status response
class ProgressState(BaseModel):
    total_prompts: int
    completed_prompts: int
    current_stage: Literal["capability_matrix", "embedding_extraction", "dimensionality_reduction", "remediation", "done"]

class ErrorState(BaseModel):
    code: str
    message: str

class StatusResponse(BaseModel):
    session_id: str
    status: Literal["pending", "running", "complete", "error"]
    progress: ProgressState
    error: Optional[ErrorState] = None

# CONTRACT 7 - Patch download format
class PatchLine(BaseModel):
    prompt: str
    completion: str
    category: str
    source: Literal["synthetic_remediation"] = "synthetic_remediation"
    session_id: str

