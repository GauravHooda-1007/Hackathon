import asyncio
import time
from litellm import acompletion
from schemas.contracts import ModelConfig, LatencyMetrics, LatencyUnit

async def call_model_with_metrics(model_config: ModelConfig, prompt: str) -> tuple[str, LatencyMetrics]:
    start_time = time.time()
    ttft = None
    full_response = ""
    token_count = 0
    
    # User requested streaming=True for these model calls to capture TTFT
    api_key = model_config.api_key if model_config.api_key else "dummy-key"
    try:
        response = await acompletion(
            model=model_config.endpoint,
            messages=[{"role": "user", "content": prompt}],
            api_key=api_key,
            stream=True
        )
        
        async for chunk in response:
            if chunk.choices and len(chunk.choices) > 0:
                delta = chunk.choices[0].delta.content
                if delta:
                    if ttft is None:
                        ttft = time.time() - start_time
                    full_response += delta
                    token_count += 1
                    
        end_time = time.time()
        
        # Fallback if no tokens or error
        if ttft is None:
            ttft = end_time - start_time

        total_time_ms = (end_time - start_time) * 1000.0
        ttft_ms = ttft * 1000.0
        tps = token_count / (total_time_ms / 1000.0) if total_time_ms > 0 else 0

        return full_response, LatencyMetrics(
            ttft_ms=round(ttft_ms, 4),
            total_generation_ms=round(total_time_ms, 4),
            token_count=token_count,
            tokens_per_second=round(tps, 4)
        )
    except Exception as e:
        end_time = time.time()
        total_time_ms = (end_time - start_time) * 1000.0
        return f"Error: {str(e)}", LatencyMetrics(
            ttft_ms= round(total_time_ms, 4),
            total_generation_ms= round(total_time_ms, 4),
            token_count=0,
            tokens_per_second=0.0
        )

async def evaluate_prompt_concurrently(
    prompt_id: str, 
    category: str, 
    prompt_text: str, 
    base_model: ModelConfig, 
    ft_model: ModelConfig
) -> tuple[str, str, LatencyUnit]:
    
    base_task = call_model_with_metrics(base_model, prompt_text)
    ft_task = call_model_with_metrics(ft_model, prompt_text)
    
    (base_output, base_metrics), (ft_output, ft_metrics) = await asyncio.gather(base_task, ft_task)
    
    ttft_delta_ms = round(ft_metrics.ttft_ms - base_metrics.ttft_ms, 4)
    if base_metrics.total_generation_ms > 0:
        ratio = ft_metrics.total_generation_ms / base_metrics.total_generation_ms
    else:
        ratio = 0.0
    ratio = round(ratio, 4)
    
    latency_unit = LatencyUnit(
        prompt_id=prompt_id,
        category=category,
        base=base_metrics,
        fine_tuned=ft_metrics,
        ttft_delta_ms=ttft_delta_ms,
        generation_time_ratio=ratio,
        latency_regression_flag=(ratio > 2.0)
    )
    
    return base_output, ft_output, latency_unit
