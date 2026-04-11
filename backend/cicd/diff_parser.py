"""
diff_parser.py — Extracts model IDs from GitHub PR unified diffs.
Only scans added lines ('+' prefix, excluding '+++' headers).
"""

import re

MODEL_ID_PATTERNS = [
    # OpenAI fine-tuned: ft:gpt-4o-mini:org:name:id
    re.compile(r'ft:[a-zA-Z0-9._-]+(?::[a-zA-Z0-9._-]*){1,3}'),

    # Ollama: ollama/modelname or ollama/model:tag
    re.compile(r'ollama/[a-zA-Z0-9._-]+(?::[a-zA-Z0-9._-]+)?'),

    # HuggingFace: org/model-name
    re.compile(r'[a-zA-Z0-9_-]+/[a-zA-Z0-9._-]+'),
]



def extract_model_ids_from_diff(diff_text: str) -> list:
    found = set()
    for line in diff_text.splitlines():
        # Skip diff headers and removed lines
        if line.startswith('---') or line.startswith('+++'):
            continue
        if line.startswith('-'):
            continue
        # Scan added lines AND unchanged context lines
        # Strip the leading + or space before scanning
        content = line[1:] if line.startswith('+') else line
        
        for pattern in MODEL_ID_PATTERNS:
            for match in pattern.findall(content):
                found.add(match.strip())
    return list(found)



def identify_ft_model(diff_text: str, base_model: str) -> str | None:
    candidates = extract_model_ids_from_diff(diff_text)
    
    # Debug — log everything found
    import logging
    logger = logging.getLogger(__name__)
    logger.warning(f"DIFF PARSER — Raw candidates found: {candidates}")
    logger.warning(f"DIFF PARSER — Base model to exclude: {base_model}")
    
    # Filter out the base model
    filtered = [c for c in candidates if c != base_model]
    logger.warning(f"DIFF PARSER — After filtering base: {filtered}")
    
    if not filtered:
        return None
    return filtered[0]
