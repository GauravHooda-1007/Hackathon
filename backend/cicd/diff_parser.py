"""
diff_parser.py — Extracts model IDs from GitHub PR unified diffs.
Only scans added lines ('+' prefix, excluding '+++' headers).
"""

import re

MODEL_ID_PATTERNS = [
    # 1. OpenAI fine-tuned: ft:gpt-4o-mini:org:name:id
    re.compile(r'ft:[a-zA-Z0-9._-]+:[a-zA-Z0-9._-]*:[a-zA-Z0-9._-]*:[a-zA-Z0-9]+'),

    # 2. Ollama local: ollama/modelname or ollama/model:tag  (checked BEFORE generic)
    re.compile(r'ollama/[a-zA-Z0-9._-]+(:[a-zA-Z0-9._-]+)?'),

    # 3. Generic versioned: provider/model-name-v1.0
    re.compile(r'[a-zA-Z0-9_-]+/[a-zA-Z0-9._-]+-v[0-9]+\.[0-9]+'),

    # 4. HuggingFace / generic: org/model-name
    re.compile(r'[a-zA-Z0-9_-]+/[a-zA-Z0-9._-]+'),
]


def extract_model_ids_from_diff(diff_text: str) -> list[str]:
    """
    Scan only added lines ('+' prefix, not '+++') in the unified diff.
    Apply all MODEL_ID_PATTERNS and return a deduplicated list of matches.
    """
    found = []
    seen = set()

    for line in diff_text.splitlines():
        # Only process added lines, skip diff headers ('+++')
        if not line.startswith('+'):
            continue
        if line.startswith('+++'):
            continue

        for pattern in MODEL_ID_PATTERNS:
            for match in pattern.finditer(line):
                model_id = match.group(0)
                if model_id not in seen:
                    seen.add(model_id)
                    found.append(model_id)

    return found


def identify_ft_model(diff_text: str, base_model: str) -> str | None:
    """
    Extract model IDs from the diff, filter out the known base_model,
    and return the first remaining candidate as the fine-tuned model ID.
    Returns None if no candidate found after filtering.
    """
    candidates = extract_model_ids_from_diff(diff_text)
    # Filter out anything that matches the base model exactly
    filtered = [c for c in candidates if c != base_model]
    return filtered[0] if filtered else None
