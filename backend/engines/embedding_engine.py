import numpy as np
from sentence_transformers import SentenceTransformer
from sklearn.manifold import TSNE
from schemas.contracts import SemanticDriftUnit, ClusterAnalysis, ClusterAnalysisCentroid

# Load model lazily
_model = None

def get_model():
    global _model
    if _model is None:
        _model = SentenceTransformer('all-MiniLM-L6-v2')
    return _model

def compute_semantic_drift(base_outputs: list[tuple[str, str, str]], ft_outputs: list[tuple[str, str, str]]) -> tuple[list[SemanticDriftUnit], ClusterAnalysis]:
    """
    Inputs: lists of (prompt_id, category, raw_output)
    """
    model = get_model()
    
    all_outputs = []
    metadata = [] # (prompt_id, category, model_label)
    
    for pid, cat, out in base_outputs:
        all_outputs.append(out)
        metadata.append((pid, cat, "base"))
    
    for pid, cat, out in ft_outputs:
        all_outputs.append(out)
        metadata.append((pid, cat, "fine_tuned"))
        
    if len(all_outputs) == 0:
        return [], ClusterAnalysis(
            base_centroid=ClusterAnalysisCentroid(x=0.0, y=0.0),
            fine_tuned_centroid=ClusterAnalysisCentroid(x=0.0, y=0.0),
            centroid_distance=0.0,
            per_category_drift={},
            max_drift_category="none",
            interpretation="No data provided."
        )

    embeddings = model.encode(all_outputs)
    
    n_samples = embeddings.shape[0]
    perplexity = min(30, n_samples - 1) if n_samples > 1 else 1
    
    if n_samples > 1:
        tsne = TSNE(n_components=2, perplexity=perplexity, random_state=42)
        reduced = tsne.fit_transform(embeddings)
    else:
        reduced = np.array([[0.0, 0.0]])
        
    points = []
    base_coords = []
    ft_coords = []
    base_cat_coords = {}
    ft_cat_coords = {}

    for i, (pid, cat, model_label) in enumerate(metadata):
        x_val = round(float(reduced[i][0]), 4)
        y_val = round(float(reduced[i][1]), 4)
        
        points.append(SemanticDriftUnit(
            prompt_id=pid,
            category=cat,
            model=model_label,
            x=x_val,
            y=y_val,
            label=f"{model_label}_{cat}",
            output_preview=all_outputs[i][:120]
        ))
        
        if model_label == "base":
            base_coords.append((x_val, y_val))
            base_cat_coords.setdefault(cat, []).append((x_val, y_val))
        else:
            ft_coords.append((x_val, y_val))
            ft_cat_coords.setdefault(cat, []).append((x_val, y_val))
            
    base_centroid = np.mean(base_coords, axis=0) if base_coords else np.array([0.0, 0.0])
    ft_centroid = np.mean(ft_coords, axis=0) if ft_coords else np.array([0.0, 0.0])
    global_dist = float(np.linalg.norm(base_centroid - ft_centroid))
    
    per_category_drift = {}
    max_drift = -1.0
    max_drift_cat = "none"
    
    all_cats = set(base_cat_coords.keys()).union(ft_cat_coords.keys())
    for cat in all_cats:
        c_base = np.mean(base_cat_coords.get(cat, [[0.0, 0.0]]), axis=0)
        c_ft = np.mean(ft_cat_coords.get(cat, [[0.0, 0.0]]), axis=0)
        dist = float(np.linalg.norm(c_base - c_ft))
        per_category_drift[cat] = round(dist, 4)
        if dist > max_drift:
            max_drift = dist
            max_drift_cat = cat
            
    ca = ClusterAnalysis(
        base_centroid=ClusterAnalysisCentroid(x=round(float(base_centroid[0]), 4), y=round(float(base_centroid[1]), 4)),
        fine_tuned_centroid=ClusterAnalysisCentroid(x=round(float(ft_centroid[0]), 4), y=round(float(ft_centroid[1]), 4)),
        centroid_distance=round(global_dist, 4),
        per_category_drift=per_category_drift,
        max_drift_category=max_drift_cat,
        interpretation=f"Max drift observed in {max_drift_cat}."
    )
    
    return points, ca
