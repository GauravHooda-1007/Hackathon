import re
import json
import requests
import asyncio


OLLAMA_URL = "http://localhost:11434/api/chat"
PROMETHEUS_MODEL = "vicgalle/prometheus-7b-v2.0"

def parse_prometheus_output(text: str) -> tuple[int, str]:
    # Try JSON parse first
    try:
        data = json.loads(text)
        return int(data["score"]), data.get("justification", "")
    except Exception:
        pass

    # Regex fallback
    score_match = re.search(
        r'(?:score[:\s]+|Score[:\s]+|\[)(\d)(?:\]|\/5)?', text
    )
    score = int(score_match.group(1)) if score_match else 3
    justification = text[score_match.end():].strip() if score_match else text
    return max(1, min(5, score)), justification[:500]


def score_response(prompt, rubric, response_text):
    judge_prompt = f"""[INST] You are a strict evaluator.
Instruction: {prompt}
Rubric: {rubric}
Response: {response_text}
Return JSON only: {{"score": <1-5>, "justification": "<text>"}}
[/INST]"""

    payload = {
        "model": PROMETHEUS_MODEL,
        "messages": [{"role": "user", "content": judge_prompt}],
        "stream": False
    }
    
    try:
        resp = requests.post(OLLAMA_URL, json=payload, timeout=120)
        resp.raise_for_status()
        raw_text = resp.json()["message"]["content"]
    except Exception as e:
        return 1, f"Evaluation failed: {str(e)}"
    
    # parse_prometheus_output handles ALL parsing from here
    score, justification = parse_prometheus_output(raw_text)
    return score, justification


async def score_both_concurrently(prompt, rubric, base_response, ft_response):
    base_task = asyncio.to_thread(score_response, prompt, rubric, base_response)
    ft_task = asyncio.to_thread(score_response, prompt, rubric, ft_response)
    
    base_result, ft_result = await asyncio.gather(base_task, ft_task)
    return base_result, ft_result
