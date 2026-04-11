import threading
import asyncio
import uuid
import datetime
from flask import Blueprint, request, jsonify

from schemas.contracts import (
    EvaluationRequest, CapabilityUnit, CapabilityMetrics, CapabilityCategoryMatrix,
    CapabilitySummary, CapabilityMatrix, OperationalCategoryMetrics,
    OperationalGlobalSummary, OperationalMetrics, FullReport,
    SemanticDrift, RemediationTrigger
)
from data.prompt_suite import get_prompts_for_category
from data.session_store import create_session, get_session, update_session_status, store_report
from engines.litellm_router import evaluate_prompt_concurrently
from engines.prometheus_pipeline import score_response
from engines.embedding_engine import compute_semantic_drift
from engines.remediation_engine import generate_remediation

evaluate_bp = Blueprint("evaluate", __name__)

def run_evaluation(session_id: str, config: EvaluationRequest):
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    try:
        loop.run_until_complete(evaluation_pipeline(session_id, config))
    finally:
        loop.close()

async def evaluation_pipeline(session_id: str, config: EvaluationRequest):
    try:
        update_session_status(session_id, status="running", stage="capability_matrix")
        
        cfg = config.evaluation_config
        base_model = config.base_model
        ft_model = config.fine_tuned_model
        
        # Collect prompts
        prompts_to_run = []
        for cat in cfg.categories:
            prompts = get_prompts_for_category(cat, count=cfg.prompts_per_category)
            for p_dict in prompts:
                prompts_to_run.append((p_dict["prompt_id"], p_dict["category"], p_dict["prompt_text"], p_dict["rubric"]))
                
        total_prompts = len(prompts_to_run)
        update_session_status(session_id, status="running", total=total_prompts, completed=0)
        
        completed = 0
        
        base_outputs_for_embed = []
        ft_outputs_for_embed = []
        
        structured_capability_units = []
        structured_latency_units = []
        
        # STAGE 1: Capability Matrix
        for pid, cat, p_text, rubric in prompts_to_run:
            # Litellm router
            base_output, ft_output, latency_unit = await evaluate_prompt_concurrently(pid, cat, p_text, base_model, ft_model)
            
            # Prometheus evaluations
            base_score, base_just = score_response(p_text, rubric, base_output)
            ft_score, ft_just = score_response(p_text, rubric, ft_output)
            
            cap_unit = CapabilityUnit(
                prompt_id=pid,
                category=cat,
                prompt_text=p_text,
                base=CapabilityMetrics(raw_output=base_output, prometheus_score=base_score, prometheus_justification=base_just),
                fine_tuned=CapabilityMetrics(raw_output=ft_output, prometheus_score=ft_score, prometheus_justification=ft_just),
                score_delta=float(ft_score - base_score)
            )
            
            structured_capability_units.append(cap_unit)
            structured_latency_units.append(latency_unit)
            
            base_outputs_for_embed.append((pid, cat, base_output))
            ft_outputs_for_embed.append((pid, cat, ft_output))
            
            completed += 1
            update_session_status(session_id, status="running", completed=completed)
            
        update_session_status(session_id, status="running", stage="embedding_extraction")
        
        # STAGE 2 & 3: Embeddings & Dimensionality Reduction
        update_session_status(session_id, status="running", stage="dimensionality_reduction")
        points, cluster_analysis = compute_semantic_drift(base_outputs_for_embed, ft_outputs_for_embed)
        
        # Prepare for Report Assembly
        categories_dict = {}
        for cat in cfg.categories:
            prompts_in_cat = [u for u in structured_capability_units if u.category == cat]
            if not prompts_in_cat: continue
            
            base_avg = sum(u.base.prometheus_score for u in prompts_in_cat) / len(prompts_in_cat)
            ft_avg = sum(u.fine_tuned.prometheus_score for u in prompts_in_cat) / len(prompts_in_cat)
            delta = ft_avg - base_avg
            
            categories_dict[cat] = CapabilityCategoryMatrix(
                category=cat,
                prompts=prompts_in_cat,
                base_avg_score=round(base_avg, 4),
                fine_tuned_avg_score=round(ft_avg, 4),
                category_delta=round(delta, 4),
                regression_flag=(delta / base_avg < -cfg.regression_threshold_pct) if base_avg > 0 else False
            )
            
        overall_base = sum(c.base_avg_score for c in categories_dict.values()) / len(categories_dict) if categories_dict else 0
        overall_ft = sum(c.fine_tuned_avg_score for c in categories_dict.values()) / len(categories_dict) if categories_dict else 0
        overall_delta = overall_ft - overall_base
        
        cats_regressed = [c.category for c in categories_dict.values() if c.regression_flag]
        cats_improved = [c.category for c in categories_dict.values() if c.category_delta > 0.1] # arbitrarily positive enough
        
        cap_matrix = CapabilityMatrix(
            categories=categories_dict,
            summary=CapabilitySummary(
                overall_base_avg=round(overall_base, 4),
                overall_fine_tuned_avg=round(overall_ft, 4),
                overall_delta=round(overall_delta, 4),
                categories_regressed=cats_regressed,
                categories_improved=cats_improved
            )
        )
        
        # Operational Metrics
        op_cats = {}
        for cat in cfg.categories:
            l_in_cat = [u for u in structured_latency_units if u.category == cat]
            if not l_in_cat: continue
            b_ttft = sum(u.base.ttft_ms for u in l_in_cat)/len(l_in_cat)
            f_ttft = sum(u.fine_tuned.ttft_ms for u in l_in_cat)/len(l_in_cat)
            b_tps = sum(u.base.tokens_per_second for u in l_in_cat)/len(l_in_cat)
            f_tps = sum(u.fine_tuned.tokens_per_second for u in l_in_cat)/len(l_in_cat)
            ratio = sum(u.generation_time_ratio for u in l_in_cat)/len(l_in_cat)
            
            op_cats[cat] = OperationalCategoryMetrics(
                prompts=l_in_cat,
                base_avg_ttft_ms=round(b_ttft, 4),
                fine_tuned_avg_ttft_ms=round(f_ttft, 4),
                base_avg_tps=round(b_tps, 4),
                fine_tuned_avg_tps=round(f_tps, 4),
                avg_generation_ratio=round(ratio, 4),
                latency_regression_flag=(ratio > 2.0)
            )
            
        g_b_ttft = sum(c.base_avg_ttft_ms for c in op_cats.values())/len(op_cats) if op_cats else 0
        g_f_ttft = sum(c.fine_tuned_avg_ttft_ms for c in op_cats.values())/len(op_cats) if op_cats else 0
        g_ratio = sum(c.avg_generation_ratio for c in op_cats.values())/len(op_cats) if op_cats else 0
        
        worst_latency_cat = "none"
        if op_cats:
            worst_latency_cat = max(op_cats.items(), key=lambda x: x[1].avg_generation_ratio)[0]
            
        op_matrix = OperationalMetrics(
            per_category=op_cats,
            global_summary=OperationalGlobalSummary(
                base_avg_ttft_ms=round(g_b_ttft, 4),
                fine_tuned_avg_ttft_ms=round(g_f_ttft, 4),
                global_generation_ratio=round(g_ratio, 4),
                worst_latency_category=worst_latency_cat
            )
        )
        
        # STAGE 4: Remediation
        update_session_status(session_id, status="running", stage="remediation")
        remediation_block = None
        if cfg.include_remediation:
            triggers = []
            
            if cats_regressed:
                # Use genuinely regressed categories
                for c in cats_regressed:
                    cat_info = categories_dict[c]
                    drop_pct = abs(cat_info.category_delta / cat_info.base_avg_score) if cat_info.base_avg_score > 0 else 0
                    triggers.append(RemediationTrigger(
                        category=c,
                        base_avg_score=cat_info.base_avg_score,
                        fine_tuned_avg_score=cat_info.fine_tuned_avg_score,
                        drop_percentage=round(drop_pct, 4),
                        root_cause_label="Capability Regression",
                        root_cause_detail=f"Score dropped from {cat_info.base_avg_score} to {cat_info.fine_tuned_avg_score}"
                    ))
            else:
                # No regression detected — pick the weakest category (lowest FT score) so we always have a patch
                weakest_cat = min(categories_dict.values(), key=lambda c: c.fine_tuned_avg_score)
                delta_pct = abs(weakest_cat.category_delta / weakest_cat.base_avg_score) if weakest_cat.base_avg_score > 0 else 0
                triggers.append(RemediationTrigger(
                    category=weakest_cat.category,
                    base_avg_score=weakest_cat.base_avg_score,
                    fine_tuned_avg_score=weakest_cat.fine_tuned_avg_score,
                    drop_percentage=round(delta_pct, 4),
                    root_cause_label="Weakest Category",
                    root_cause_detail=f"Lowest fine-tuned score: {weakest_cat.fine_tuned_avg_score} (base: {weakest_cat.base_avg_score})"
                ))
            
            remediation_block = await generate_remediation(base_model, triggers, session_id)
        else:
            from engines.remediation_engine import RemediationBlock
            remediation_block = RemediationBlock(triggered=False, trigger_count=0, triggers=[], patch_datasets=[])

        # STAGE 5: Done, Report Assembly
        report = FullReport(
            session_id=session_id,
            generated_at=datetime.datetime.utcnow().isoformat(),
            status="complete",
            models={
                "base": {"alias": base_model.alias, "endpoint": base_model.endpoint},
                "fine_tuned": {"alias": ft_model.alias, "endpoint": ft_model.endpoint}
            },
            capability_matrix=cap_matrix,
            operational_metrics=op_matrix,
            semantic_drift=SemanticDrift(points=points, cluster_analysis=cluster_analysis),
            remediation=remediation_block
        )
        
        store_report(session_id, report.model_dump())
        update_session_status(session_id, status="complete", stage="done")
        
    except Exception as e:
        print(f"Error in background task for session {session_id}: {e}")
        update_session_status(session_id, status="error", error={"code": "INTERNAL_ERROR", "message": str(e)})


@evaluate_bp.route("/api/evaluate", methods=["POST"])
def evaluate():
    try:
        data = request.get_json()
        
        # Inject standard session ID inside validation structure logic
        req_obj = EvaluationRequest(**data)
        
        # Add to session tracking
        create_session() # But wait, create_session returns completely random ID. We need req_obj.session_id instead.
        
    except Exception as e:
        return jsonify({"error": str(e)}), 400
        
    # We will override the arbitrary string generation of our create_session if necessary,
    # Actually wait, CONTRACT 0 specifies the user PROVIDES the session_id?
    # No, usually POST creates. Let's see contract 0: "session_id": "string (UUIDv4)".
    # Ok, user provides it in the body.
    
    session_id = req_obj.session_id
    config = req_obj
    from data.session_store import _sessions
    _sessions[session_id] = {
        "status": "pending",
        "progress": {"total_prompts": 0, "completed_prompts": 0, "current_stage": "capability_matrix"},
        "error": None
    }
    
    # Launch BG task
    thread = threading.Thread(target=run_evaluation, args=(session_id, config))
    thread.daemon = True
    thread.start()
    
    return jsonify({"session_id": session_id, "status": "pending"}), 202
