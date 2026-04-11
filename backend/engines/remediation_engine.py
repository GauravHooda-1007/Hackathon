import json
import uuid
import litellm
from schemas.contracts import RemediationBlock, RemediationTrigger, PatchDataset, PreviewExample, ModelConfig
from data.session_store import create_download

async def generate_remediation(
    base_model: ModelConfig, 
    regression_triggers: list[RemediationTrigger],
    session_id: str
) -> RemediationBlock:
    
    if not regression_triggers:
        return RemediationBlock(
            triggered=False,
            trigger_count=0,
            triggers=[],
            patch_datasets=[]
        )
        
    patch_datasets = []
    
    for trigger in regression_triggers:
        prompt = f"""You are a dataset generation expert. Generate 75 instruction-following examples (prompt + ideal completion pairs) that would train a model to recover strong performance in {trigger.category}. 
The model failed specifically at: {trigger.root_cause_label} (Score dropped by {trigger.drop_percentage * 100}%). 
Output ONLY a JSON array of objects with keys 'prompt' and 'completion'. No commentary."""

        api_key = base_model.api_key if base_model.api_key else "dummy-key"
        try:
            response = await litellm.acompletion(
                model=base_model.endpoint,
                messages=[{"role": "user", "content": prompt}],
                api_key=api_key
            )
            raw_text = response.choices[0].message.content
            # Strip markdown blocks if any
            if "```json" in raw_text:
                raw_text = raw_text.split("```json")[1].split("```")[0]
            elif "```" in raw_text:
                raw_text = raw_text.split("```")[1].split("```")[0]
                
            items = json.loads(raw_text.strip())
        except Exception as e:
            # Fallback on failure
            items = []
            
        jsonl_lines = []
        preview = []
        for i, item in enumerate(items):
            p = item.get("prompt", "")
            c = item.get("completion", "")
            if i < 3:
                preview.append(PreviewExample(prompt=p, completion=c))
            jsonl_lines.append(json.dumps({
                "prompt": p, 
                "completion": c, 
                "category": trigger.category,
                "source": "synthetic_remediation",
                "session_id": session_id
            }))
            
        jsonl_content = "\n".join(jsonl_lines)
        download_key = create_download(jsonl_content)
        
        patch_datasets.append(PatchDataset(
            category=trigger.category,
            trigger=trigger,
            example_count=len(items),
            download_key=download_key,
            preview_examples=preview
        ))
        
    return RemediationBlock(
        triggered=True,
        trigger_count=len(regression_triggers),
        triggers=regression_triggers,
        patch_datasets=patch_datasets
    )
