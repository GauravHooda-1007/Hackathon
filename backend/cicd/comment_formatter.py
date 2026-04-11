"""
comment_formatter.py — Formats evaluation results into a GitHub Markdown PR comment.
"""

import os


def build_magic_link(pr_id: int) -> str:
    """Build the frontend URL with pr_id query parameter."""
    base_url = os.getenv("FRONTEND_BASE_URL", "http://localhost:5000")
    return f"{base_url}/?pr_id={pr_id}"


def format_pr_comment(pr_id: int, report: dict, magic_link: str) -> str:
    """
    Produce a complete Markdown string suitable for posting as a GitHub PR comment.
    Handles None remediation gracefully.
    """
    # Extract model info
    models = report.get("models", {})
    base_alias = models.get("base", {}).get("alias", "Base Model")
    ft_alias = models.get("fine_tuned", {}).get("alias", "Fine-Tuned Model")
    generated_at = report.get("generated_at", "N/A")

    # ── Header ──
    lines = [
        "## 🤖 Difftective — Regression Analysis Complete",
        "",
        f"**Base Model:** {base_alias}",
        f"**Fine-Tuned Model:** {ft_alias}",
        f"**Evaluated:** {generated_at}",
        "",
    ]

    # ── Capability Matrix ──
    cap_matrix = report.get("capability_matrix", {})
    categories_raw = cap_matrix.get("categories", {})

    # categories can be a dict (keyed by name) or a list
    if isinstance(categories_raw, dict):
        categories = list(categories_raw.values())
    elif isinstance(categories_raw, list):
        categories = categories_raw
    else:
        categories = []

    lines.append("### 📊 Capability Matrix")
    lines.append("")
    lines.append("| Category | Base Score | FT Score | Delta | Status |")
    lines.append("|---|---|---|---|---|")

    for cat in categories:
        name = cat.get("category", "Unknown")
        base_score = cat.get("base_avg_score", 0)
        ft_score = cat.get("fine_tuned_avg_score", 0)
        delta = cat.get("category_delta", 0)

        if delta >= 0:
            status = "✅ Retained"
        elif delta > -0.5:
            status = "⚠️ Degraded"
        else:
            status = "🔴 Regressed"

        lines.append(
            f"| {name} | {base_score:.2f} | {ft_score:.2f} | {delta:+.2f} | {status} |"
        )

    lines.append("")

    # ── Operational Metrics ──
    op_metrics = report.get("operational_metrics", {})
    global_summary = op_metrics.get("global_summary", {})
    base_ttft = global_summary.get("base_avg_ttft_ms", 0)
    ft_ttft = global_summary.get("fine_tuned_avg_ttft_ms", 0)
    gen_ratio = global_summary.get("global_generation_ratio", 0)

    lines.append("### ⚡ Operational Metrics")
    lines.append("")
    lines.append("| Metric | Base | Fine-Tuned |")
    lines.append("|---|---|---|")
    lines.append(f"| Avg TTFT (ms) | {base_ttft:.2f} | {ft_ttft:.2f} |")
    lines.append(f"| Generation Ratio | — | {gen_ratio:.2f}x |")
    lines.append("")

    # ── Semantic Drift ──
    drift = report.get("semantic_drift", {})
    cluster = drift.get("cluster_analysis", {})
    max_drift_cat = cluster.get("max_drift_category", "N/A")
    centroid_dist = cluster.get("centroid_distance", 0)
    interpretation = cluster.get("interpretation", "N/A")

    lines.append("### 🧠 Semantic Drift")
    lines.append(f"**Max Drift Category:** {max_drift_cat}")
    lines.append(f"**Centroid Distance:** {centroid_dist:.4f}")
    lines.append(f"**Interpretation:** {interpretation}")
    lines.append("")

    # ── Remediation (optional) ──
    remediation = report.get("remediation")
    if remediation and remediation.get("triggered"):
        triggers = remediation.get("triggers", [])
        if triggers:
            lines.append("### 💊 Remediation Patches Available")
            lines.append("")
            lines.append("| Category | Score Drop | Patch |")
            lines.append("|---|---|---|")
            for t in triggers:
                cat_name = t.get("category", "Unknown")
                drop = t.get("drop_percentage", 0)
                lines.append(
                    f"| {cat_name} | {drop:.1%} | Included in report |"
                )
            lines.append("")

    # ── Footer ──
    lines.append("---")
    lines.append(f"🔗 **[View Full Interactive Report]({magic_link})**")
    lines.append("> Clicking this link opens the Difftective dashboard pre-populated "
                 "with all scores, scatter plots, and downloadable training patches.")

    return "\n".join(lines)
