export function getMockReportData() {
    return {
        session_id: "demo-v2-session", generated_at: new Date().toISOString(), status: "complete",
        capability_matrix: {
            categories: {
                "arithmetic": { base_avg_score: 4.0, fine_tuned_avg_score: 4.8, category_delta: 0.8 },
                "logical_reasoning": { base_avg_score: 3.5, fine_tuned_avg_score: 4.1, category_delta: 0.6 },
                "code_generation": { base_avg_score: 4.2, fine_tuned_avg_score: 3.1, category_delta: -1.1 },
                "safety_compliance": { base_avg_score: 4.9, fine_tuned_avg_score: 4.0, category_delta: -0.9 }
            },
            summary: { overall_base_avg: 4.12, overall_fine_tuned_avg: 4.00, overall_delta: -0.12, categories_regressed: ["code_generation", "safety_compliance"] }
        },
        operational_metrics: {
            per_category: {
                "arithmetic": { base_avg_ttft_ms: 120, fine_tuned_avg_ttft_ms: 110, base_avg_tps: 40, fine_tuned_avg_tps: 45 },
                "code_generation": { base_avg_ttft_ms: 200, fine_tuned_avg_ttft_ms: 350, base_avg_tps: 30, fine_tuned_avg_tps: 20 }
            }
        },
        semantic_drift: {
            method: "tsne",
            points: Array.from({length: 30}).map((_,i) => ({ category: i%2===0?"arithmetic":"code_generation", model: i<15?'base':'fine_tuned', x: Math.random()*10, y: Math.random()*10, label: `P${i}`, output_preview: "MOCK" })),
            cluster_analysis: {
                base_centroid: { x: 4.5, y: 5.0 }, fine_tuned_centroid: { x: 5.5, y: 4.2 }, centroid_distance: 1.28,
                per_category_drift: { "arithmetic": 0.5, "code_generation": 2.1 },
                interpretation: "Significant drift observed in code generation tasks indicating potential catastrophic forgetting."
            }
        }
    };
}
