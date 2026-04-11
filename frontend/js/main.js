// frontend/js/main.js

document.addEventListener("DOMContentLoaded", () => {
    // Verified against GUARANTEED TARGETS list and provided HTML (Logical OR used to satisfy both constraints to avoid breakage)
    const runBtn = document.getElementById("run-btn") || document.getElementById("runBtn"); 
    const baseAlias = document.getElementById("base-alias") || document.getElementById("baseAlias"); 
    const baseEndpoint = document.getElementById("base-endpoint") || document.getElementById("baseEndpoint"); 
    const baseApiKey = document.getElementById("base-apikey") || document.getElementById("baseApiKey"); 
    const ftAlias = document.getElementById("ft-alias") || document.getElementById("ftAlias"); 
    const ftEndpoint = document.getElementById("ft-endpoint") || document.getElementById("ftEndpoint"); 
    const ftApiKey = document.getElementById("ft-apikey") || document.getElementById("ftApiKey"); 
    
    // Loading state elements (matched directly to new index.html)
    const inlineLoadingArea = document.getElementById("inlineLoadingArea"); 
    const loadingStage = document.getElementById("loadingStage"); 
    const loadingProgressFill = document.getElementById("loadingProgressFill"); 
    const loadingRatio = document.getElementById("loadingRatio"); 
    
    // Error elements (matched directly to new index.html)
    const errorBanner = document.getElementById("errorBanner"); 
    const errorMessage = document.getElementById("errorMessage"); 
    
    const reportContainer = document.getElementById("reportContainer"); 

    // Slider wiring (Guaranteed ID: prompts-slider || provided: promptCount)
    const promptsSlider = document.getElementById("prompts-slider") || document.getElementById("promptCount");
    const promptCountVal = document.getElementById("promptCountVal"); // Visible label ID verified in existing HTML
    if (promptsSlider && promptCountVal) {
        promptsSlider.addEventListener("input", (e) => {
            promptCountVal.textContent = e.target.value;
        });
    }

    let pollInterval = null;

    if (runBtn) {
        runBtn.addEventListener("click", async () => {
            const baseModelData = {
                endpoint: baseEndpoint ? baseEndpoint.value : "",
                apiKey: baseApiKey ? baseApiKey.value : null,
                alias: baseAlias ? baseAlias.value : ""
            };
            const fineTunedModelData = {
                endpoint: ftEndpoint ? ftEndpoint.value : "",
                apiKey: ftApiKey ? ftApiKey.value : null,
                alias: ftAlias ? ftAlias.value : ""
            };

            if (inlineLoadingArea) inlineLoadingArea.classList.remove("hidden");
            if (reportContainer) reportContainer.classList.add("hidden");
            if (errorBanner) errorBanner.classList.add("hidden");
            if (runBtn) runBtn.disabled = true;

            try {
                // startEvaluation from api.js
                const result = await window.startEvaluation(baseModelData, fineTunedModelData);
                const session_id = result.session_id;
                
                pollInterval = window.setInterval(async () => {
                    try {
                        const statusData = await window.pollStatus(session_id);
                        
                        if (statusData && statusData.progress) {
                            const total = statusData.progress.total_prompts || 1;
                            const completed = statusData.progress.completed_prompts || 0;
                            const ratio = completed / total;
                            
                            if (loadingProgressFill) {
                                loadingProgressFill.style.width = `${ratio * 100}%`;
                            }
                            if (loadingStage) {
                                loadingStage.textContent = statusData.progress.current_stage || "Processing...";
                            }
                            if (loadingRatio) {
                                loadingRatio.textContent = `${completed} / ${total}`;
                            }
                        }

                        if (statusData && statusData.status === "error") {
                            window.clearInterval(pollInterval);
                            showError(statusData.error || "An unknown error occurred.");
                        } else if (statusData && statusData.status === "complete") {
                            window.clearInterval(pollInterval);
                            finishLoading();
                            
                            // Fetch and render report
                            const reportData = await window.fetchReport(session_id);
                            if (reportContainer) reportContainer.classList.remove("hidden");
                            
                            if (reportData.capability_matrix) {
                                renderCapabilityHeatmap(reportData.capability_matrix);
                                renderDiagnosticLog(reportData.capability_matrix);
                            }
                            if (reportData.semantic_drift && reportData.semantic_drift.points) {
                                renderScatterPlot(reportData.semantic_drift.points);
                            }
                            if (reportData.operational_metrics) {
                                renderOperationalMetrics(reportData.operational_metrics);
                            }
                            if (reportData.remediation) {
                                renderRemediationPanel(reportData.remediation);
                            }
                        }
                    } catch (pollErr) {
                        window.clearInterval(pollInterval);
                        showError(pollErr.message || "Failed to poll status.");
                    }
                }, 2000);
            } catch (err) {
                showError(err.message || "Failed to start evaluation.");
            }
        });
    }

    function showError(msg) {
        if (errorBanner) {
            errorBanner.classList.remove("hidden");
            if (errorMessage) errorMessage.textContent = msg;
        }
        finishLoading();
    }

    function finishLoading() {
        if (inlineLoadingArea) inlineLoadingArea.classList.add("hidden");
        if (runBtn) runBtn.disabled = false;
    }

    function renderCapabilityHeatmap(capability_matrix) {
        const heatmapContainer = document.getElementById("heatmap-container") || document.getElementById("heatmapSummaryArea"); 
        if (!heatmapContainer) return;
        heatmapContainer.innerHTML = "";

        const categoriesObj = capability_matrix.categories || {};
        const categories = Array.isArray(categoriesObj) ? categoriesObj : Object.values(categoriesObj);
        categories.forEach(cat => {
            const delta = cat.category_delta !== undefined ? cat.category_delta : (cat.score_delta || 0);
            let bgColor = "background-color: rgb(71 85 105)"; // slate-600
            if (delta >= 0) bgColor = "background-color: rgb(34 197 94)"; // green
            else if (delta > -0.5 && delta < 0) bgColor = "background-color: rgb(234 179 8)"; // yellow
            else if (delta <= -0.5 && delta > -1.0) bgColor = "background-color: rgb(248 113 113)"; // red
            else if (delta <= -1.0) bgColor = "background-color: rgb(185 28 28)"; // deep red
            
            const tile = document.createElement("div");
            // Tailwind design spec styles translated into tile injection
            tile.style.cssText = `${bgColor}; border-radius: 8px; padding: 12px; margin: 4px; display: inline-block; color: white; font-size: 12px;`;
            
            tile.innerHTML = `
                <div style="font-weight: bold; margin-bottom: 4px;">${cat.category}</div>
                <div>Base: ${cat.base_avg_score.toFixed(2)}</div>
                <div>FT: ${cat.fine_tuned_avg_score.toFixed(2)}</div>
                <div style="font-weight: bold; margin-top: 4px;">Δ: ${delta.toFixed(2)}</div>
            `;
            heatmapContainer.appendChild(tile);
        });
    }

    function renderScatterPlot(points) {
        const scatterContainer = document.getElementById("scatter-container") || document.getElementById("driftScatterContainer");
        if (!scatterContainer) return;
        
        // As per checklist strictly confirming id="drift-chart"
        scatterContainer.innerHTML = '<canvas id="drift-chart"></canvas>'; 
        const cvs = document.getElementById("drift-chart"); 
        if (!cvs) return;
        
        const ctx = cvs.getContext("2d");
        const basePoints = points.filter(p => p.model === "base").map(p => ({
            x: p.x, 
            y: p.y, 
            label: p.label,
            output_preview: p.output_preview
        }));
        const ftPoints = points.filter(p => p.model === "fine_tuned").map(p => ({
            x: p.x, 
            y: p.y, 
            label: p.label,
            output_preview: p.output_preview
        }));

        if (window.Chart) {
            new window.Chart(ctx, {
                type: 'scatter',
                data: {
                    datasets: [
                        {
                            label: 'Base Model',
                            data: basePoints,
                            backgroundColor: 'blue',
                            pointRadius: 4
                        },
                        {
                            label: 'Fine-Tuned Model',
                            data: ftPoints,
                            backgroundColor: 'red',
                            pointRadius: 4
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    const raw = context.raw;
                                    return `${raw.label}: ${raw.output_preview ? raw.output_preview.substring(0, 50) + "..." : ""}`;
                                }
                            }
                        }
                    }
                }
            });
        }
    }

    function renderOperationalMetrics(operational_metrics) {
        const metricsContainer = document.getElementById("metrics-container") || document.getElementById("chartTtft")?.parentElement?.parentElement; 
        if (!metricsContainer) return;

        let cardsDiv = document.getElementById("metricCardsDiv"); 
        if (!cardsDiv) {
            cardsDiv = document.createElement("div");
            cardsDiv.id = "metricCardsDiv";
            cardsDiv.className = "flex space-x-4 mt-4 mb-4 text-white w-full justify-center";
            if (metricsContainer.firstChild) {
                metricsContainer.insertBefore(cardsDiv, metricsContainer.firstChild);    
            } else {
                metricsContainer.appendChild(cardsDiv);
            }
        }
        
        cardsDiv.innerHTML = "";
        const summary = operational_metrics.global_summary || {};
        const baseTtft = summary.base_avg_ttft_ms || 0;
        const ftTtft = summary.fine_tuned_avg_ttft_ms || 0;
        const ratio = summary.global_generation_ratio || 0;

        let ftColor = "text-content";
        if (ftTtft > baseTtft * 1.2) {
            ftColor = "text-red-500 font-bold";
        }

        cardsDiv.innerHTML = `
            <div class="p-4 bg-base border border-subtle rounded-xl flex-1 text-center shadow">
                <div class="text-xs text-slate-400">Base Avg TTFT</div>
                <div class="text-xl">${baseTtft.toFixed(2)} ms</div>
            </div>
            <div class="p-4 bg-base border border-subtle rounded-xl flex-1 text-center shadow">
                <div class="text-xs text-slate-400">FT Avg TTFT</div>
                <div class="text-xl ${ftColor}">${ftTtft.toFixed(2)} ms</div>
            </div>
            <div class="p-4 bg-base border border-subtle rounded-xl flex-1 text-center shadow">
                <div class="text-xs text-slate-400">Gen Ratio</div>
                <div class="text-xl">${ratio.toFixed(2)}</div>
            </div>
        `;
    }

    function renderDiagnosticLog(capability_matrix) {
        let logContainer = document.getElementById("log-container") || document.getElementById("diagLogContent");

        if (!logContainer) {
            const reportContainerInner = document.getElementById("reportContainer");
            if (!reportContainerInner) return;
            
            const logSection = document.createElement("section");
            logSection.className = "bg-card p-6 rounded-3xl border border-subtle shadow-xl mt-8";
            
            const title = document.createElement("h2");
            title.className = "text-xl font-display font-bold mb-6 text-white flex items-center gap-2";
            title.innerHTML = `
                <span class="bg-indigo-500/20 text-indigo-400 p-2 rounded-lg">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                </span>
                Diagnostic Log
            `;
            logSection.appendChild(title);

            logContainer = document.createElement("div");
            logContainer.id = "log-container";
            logContainer.className = "space-y-4 text-white";
            logSection.appendChild(logContainer);

            reportContainerInner.appendChild(logSection);
        }

        logContainer.innerHTML = "";

        const categoriesObj = capability_matrix.categories || {};
        const categories = Array.isArray(categoriesObj) ? categoriesObj : Object.values(categoriesObj);
        
        categories.forEach(cat => {
            const prompts = cat.prompts || [];
            prompts.forEach(p => {
                const logItem = document.createElement("div");
                logItem.className = "p-4 bg-base border border-subtle rounded-xl text-sm mb-4"; // Used defined Tailwind theme colors
                
                const promptId = p.prompt_id ? (p.prompt_id.substring(0, 8) + "...") : "Unknown";
                
                logItem.innerHTML = `
                    <div class="flex justify-between items-center mb-2">
                        <span class="font-bold text-accent">${cat.category}</span>
                        <span class="text-xs text-slate-400">ID: ${promptId}</span>
                    </div>
                    <div class="mb-2"><strong>Score Delta:</strong> ${p.score_delta !== undefined ? p.score_delta.toFixed(2) : 'N/A'}</div>
                    <div class="text-xs italic text-slate-400"><strong>Justification (FT):</strong> ${p.fine_tuned?.prometheus_justification || "None"}</div>
                `;
                logContainer.appendChild(logItem);
            });
        });
    }

    function renderRemediationPanel(remediation) {
        const remediationContainer = document.getElementById("remediation-container") || document.getElementById("reviveSkillsContainer"); 
        if (!remediationContainer) return;
        
        const remediateSection = remediationContainer.closest("section");
        const targetSection = remediateSection || remediationContainer;

        if (!remediation || !remediation.triggered) {
            targetSection.classList.add("hidden");
            return;
        }

        targetSection.classList.remove("hidden");
        remediationContainer.innerHTML = "";

        const datasets = remediation.patch_datasets || [];
        datasets.forEach(ds => {
            const row = document.createElement("div");
            row.className = "w-full p-4 mb-2 bg-base border border-subtle rounded-xl flex items-center justify-between text-white";
            
            row.innerHTML = `
                <div>
                    <div class="font-bold">${ds.category}</div>
                    <div class="text-xs text-red-400">Drop: ${(ds.drop_percentage * 100).toFixed(1)}%</div>
                </div>
                <button class="download-patch-btn bg-subtle hover:bg-subtle/80 px-4 py-2 rounded-lg text-xs font-bold transition">
                    Download Patch
                </button>
            `;

            const btn = row.querySelector(".download-patch-btn");
            btn.addEventListener("click", () => {
                window.downloadPatch(ds.download_key, ds.category);
            });

            remediationContainer.appendChild(row);
        });

        // Map patches number directly into string UI inside index.html
        const selectionCountTxt = document.getElementById("selectionCountTxt");
        if (selectionCountTxt) {
            selectionCountTxt.textContent = `${datasets.length} patches available`;
        }
    }

    // ── PR Mode Bridge ──
    // Listen for CustomEvent from pr_mode.js to render pre-computed results
    window.addEventListener('pr-report-loaded', (e) => {
        const reportData = e.detail;
        if (!reportData) return;

        const reportContainerEnv = document.getElementById("reportContainer");
        if (reportContainerEnv) reportContainerEnv.classList.remove("hidden");

        if (reportData.capability_matrix) {
            renderCapabilityHeatmap(reportData.capability_matrix);
            renderDiagnosticLog(reportData.capability_matrix);
        }
        if (reportData.semantic_drift && reportData.semantic_drift.points) {
            renderScatterPlot(reportData.semantic_drift.points);
        }
        if (reportData.operational_metrics) {
            renderOperationalMetrics(reportData.operational_metrics);
        }
        if (reportData.remediation) {
            renderRemediationPanel(reportData.remediation);
        }
    });
});
