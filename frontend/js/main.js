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

    // Ctrl+Enter keyboard shortcut
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            if (runBtn && !runBtn.disabled) runBtn.click();
        }
    });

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
                                const stageName = statusData.progress.current_stage || "Processing...";
                                loadingStage.textContent = stageName.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) + '...';
                            }
                            if (loadingRatio) {
                                loadingRatio.textContent = `${completed} / ${total} prompts evaluated`;
                            }
                            
                            // Update pipeline timeline
                            updatePipelineTimeline(statusData.progress.current_stage);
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
                            
                            // Show export button
                            const exportContainer = document.getElementById('exportContainer');
                            if (exportContainer) exportContainer.classList.remove('hidden');
                            
                            if (reportData.capability_matrix) {
                                renderCapabilityHeatmap(reportData.capability_matrix);
                                renderDiagnosticLog(reportData.capability_matrix);
                                renderSpiderChart(reportData.capability_matrix, reportData.semantic_drift);
                            }
                            if (reportData.operational_metrics) {
                                renderOperationalMetrics(reportData.operational_metrics);
                            }
                            if (reportData.remediation) {
                                renderRemediationPanel(reportData.remediation);
                            }
                            
                            // Smooth scroll to results
                            setTimeout(() => {
                                reportContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }, 200);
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
        // Mark all pipeline stages as done
        const stages = document.querySelectorAll('.pipeline-stage');
        stages.forEach(s => {
            s.classList.remove('active');
            s.classList.add('done');
            s.querySelector('.stage-icon').textContent = '✅';
        });
    }

    const PIPELINE_ORDER = ['capability_matrix', 'embedding_extraction', 'dimensionality_reduction', 'remediation', 'done'];
    function updatePipelineTimeline(currentStage) {
        const stages = document.querySelectorAll('.pipeline-stage');
        const currentIdx = PIPELINE_ORDER.indexOf(currentStage);
        stages.forEach(s => {
            const stageKey = s.dataset.stage;
            const stageIdx = PIPELINE_ORDER.indexOf(stageKey);
            const icon = s.querySelector('.stage-icon');
            if (stageIdx < currentIdx) {
                s.classList.remove('active');
                s.classList.add('done');
                icon.textContent = '✅';
            } else if (stageIdx === currentIdx) {
                s.classList.remove('done');
                s.classList.add('active');
                icon.textContent = '⦿';
            } else {
                s.classList.remove('active', 'done');
                icon.textContent = '⬜';
            }
        });
    }

    function renderCapabilityHeatmap(capability_matrix) {
        const heatmapContainer = document.getElementById("heatmap-container") || document.getElementById("heatmapSummaryArea"); 
        if (!heatmapContainer) return;
        heatmapContainer.innerHTML = "";

        const categoriesObj = capability_matrix.categories || {};
        const categories = Array.isArray(categoriesObj) ? categoriesObj : Object.values(categoriesObj);
        categories.forEach(cat => {
            const delta = cat.category_delta !== undefined ? cat.category_delta : (cat.score_delta || 0);
            
            // Dynamic colors based on delta
            let bg, border, glow;
            if (delta >= 0) {
                bg = 'rgba(34, 197, 94, 0.15)';
                border = 'rgba(34, 197, 94, 0.5)';
                glow = 'rgba(34, 197, 94, 0.2)';
            } else if (delta > -0.5) {
                bg = 'rgba(234, 179, 8, 0.15)';
                border = 'rgba(234, 179, 8, 0.5)';
                glow = 'rgba(234, 179, 8, 0.2)';
            } else if (delta > -1.0) {
                bg = 'rgba(248, 113, 113, 0.15)';
                border = 'rgba(248, 113, 113, 0.5)';
                glow = 'rgba(248, 113, 113, 0.2)';
            } else {
                bg = 'rgba(185, 28, 28, 0.2)';
                border = 'rgba(185, 28, 28, 0.6)';
                glow = 'rgba(185, 28, 28, 0.25)';
            }
            
            const arrow = delta >= 0 ? '↑' : '↓';
            const arrowColor = delta >= 0 ? '#4ade80' : '#f87171';
            
            const tile = document.createElement("div");
            tile.className = 'score-tile';
            tile.style.cssText = `background: ${bg}; border: 1.5px solid ${border}; box-shadow: 0 0 20px ${glow};`;
            
            tile.innerHTML = `
                <div style="font-weight:700; margin-bottom:6px; font-size:0.85rem; text-transform:uppercase; letter-spacing:0.08em; opacity:0.9;">
                    ${cat.category.replace(/_/g, ' ')}
                </div>
                <div style="font-size:0.82rem; opacity:0.7;">Base: ${cat.base_avg_score.toFixed(2)}</div>
                <div style="font-size:0.82rem; opacity:0.7;">FT: ${cat.fine_tuned_avg_score.toFixed(2)}</div>
                <div style="font-weight:700; margin-top:8px; font-size:1.1rem; display:flex; align-items:center; justify-content:center; gap:4px;">
                    <span style="color:${arrowColor}; font-size:1.2rem;">${arrow}</span>
                    Δ ${delta.toFixed(2)}
                </div>
            `;
            heatmapContainer.appendChild(tile);
        });
    }

    function renderSpiderChart(capability_matrix, semantic_drift) {
        const scatterContainer = document.getElementById("scatter-container") || document.getElementById("driftScatterContainer");
        if (!scatterContainer) return;
        
        scatterContainer.innerHTML = '<canvas id="drift-chart" style="max-height:320px;"></canvas>';
        const cvs = document.getElementById("drift-chart");
        if (!cvs || !window.Chart) return;
        
        const ctx = cvs.getContext("2d");
        const categoriesObj = capability_matrix.categories || {};
        const categories = Array.isArray(categoriesObj) ? categoriesObj : Object.values(categoriesObj);
        
        const labels = categories.map(c => c.category);
        const baseScores = categories.map(c => c.base_avg_score);
        const ftScores = categories.map(c => c.fine_tuned_avg_score);
        
        // Update the drift insight text with per-category drift info if available
        const driftInsightEl = document.getElementById('driftInsightText');
        if (driftInsightEl && semantic_drift && semantic_drift.cluster_analysis) {
            driftInsightEl.innerText = semantic_drift.cluster_analysis.interpretation;
        }
        
        new window.Chart(ctx, {
            type: 'radar',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Base Model',
                        data: baseScores,
                        borderColor: '#3b82f6',
                        backgroundColor: 'rgba(59, 130, 246, 0.15)',
                        borderWidth: 2.5,
                        pointBackgroundColor: '#3b82f6',
                        pointBorderColor: '#fff',
                        pointBorderWidth: 1,
                        pointRadius: 5,
                        pointHoverRadius: 7,
                        fill: true
                    },
                    {
                        label: 'Fine-Tuned',
                        data: ftScores,
                        borderColor: '#ef4444',
                        backgroundColor: 'rgba(239, 68, 68, 0.15)',
                        borderWidth: 2.5,
                        pointBackgroundColor: '#ef4444',
                        pointBorderColor: '#fff',
                        pointBorderWidth: 1,
                        pointRadius: 5,
                        pointHoverRadius: 7,
                        fill: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    r: {
                        beginAtZero: true,
                        max: 5,
                        ticks: {
                            stepSize: 1,
                            color: '#94a3b8',
                            backdropColor: 'transparent',
                            font: { size: 10 }
                        },
                        grid: {
                            color: 'rgba(148, 163, 184, 0.15)',
                            circular: true
                        },
                        angleLines: {
                            color: 'rgba(148, 163, 184, 0.15)'
                        },
                        pointLabels: {
                            color: '#c4b5fd',
                            font: {
                                family: "'JetBrains Mono', monospace",
                                size: 11,
                                weight: '600'
                            },
                            padding: 12
                        }
                    }
                },
                plugins: {
                    legend: {
                        labels: {
                            color: '#c4b5fd',
                            font: { family: "'DM Sans', sans-serif", size: 12 },
                            usePointStyle: true,
                            pointStyle: 'circle',
                            padding: 16
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(13, 21, 72, 0.95)',
                        borderColor: 'rgba(167, 139, 250, 0.3)',
                        borderWidth: 1,
                        titleFont: { family: "'JetBrains Mono', monospace", size: 12 },
                        bodyFont: { family: "'DM Sans', sans-serif", size: 12 },
                        titleColor: '#c4b5fd',
                        bodyColor: '#94a3b8',
                        padding: 12,
                        cornerRadius: 8,
                        callbacks: {
                            label: function(context) {
                                return `${context.dataset.label}: ${context.raw.toFixed(2)}`;
                            }
                        }
                    }
                },
                elements: {
                    line: {
                        tension: 0.15
                    }
                }
            }
        });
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

        // ── Render TTFT and TPS bar charts on the canvas elements ──
        const perCategory = operational_metrics.per_category || {};
        const cats = Object.keys(perCategory);
        if (cats.length === 0 || !window.Chart) return;

        const baseTtftArr = cats.map(c => perCategory[c].base_avg_ttft_ms);
        const ftTtftArr = cats.map(c => perCategory[c].fine_tuned_avg_ttft_ms);
        const baseTpsArr = cats.map(c => perCategory[c].base_avg_tps);
        const ftTpsArr = cats.map(c => perCategory[c].fine_tuned_avg_tps);

        const chartColors = {
            base: '#3b82f6',
            baseBg: 'rgba(59, 130, 246, 0.7)',
            ft: '#ef4444',
            ftBg: 'rgba(239, 68, 68, 0.7)',
            grid: 'rgba(148, 163, 184, 0.12)',
            tick: '#94a3b8',
            label: '#c4b5fd'
        };

        const commonBarOpts = {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: {
                        color: chartColors.label,
                        font: { family: "'DM Sans', sans-serif", size: 11 },
                        usePointStyle: true,
                        pointStyle: 'rectRounded',
                        padding: 12
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(13, 21, 72, 0.95)',
                    borderColor: 'rgba(167, 139, 250, 0.3)',
                    borderWidth: 1,
                    titleFont: { family: "'JetBrains Mono', monospace", size: 11 },
                    bodyFont: { family: "'DM Sans', sans-serif", size: 12 },
                    titleColor: '#c4b5fd',
                    bodyColor: '#94a3b8',
                    padding: 10,
                    cornerRadius: 8
                }
            },
            scales: {
                x: {
                    ticks: { color: chartColors.tick, font: { size: 10, family: "'JetBrains Mono', monospace" } },
                    grid: { color: chartColors.grid }
                },
                y: {
                    ticks: { color: chartColors.tick, font: { size: 10 } },
                    grid: { color: chartColors.grid }
                }
            }
        };

        // TTFT Bar Chart
        const ttftCanvas = document.getElementById('chartTtft');
        if (ttftCanvas) {
            const ttftCtx = ttftCanvas.getContext('2d');
            new window.Chart(ttftCtx, {
                type: 'bar',
                data: {
                    labels: cats,
                    datasets: [
                        {
                            label: 'Base TTFT (ms)',
                            data: baseTtftArr,
                            backgroundColor: chartColors.baseBg,
                            borderColor: chartColors.base,
                            borderWidth: 1,
                            borderRadius: 6,
                            borderSkipped: false
                        },
                        {
                            label: 'FT TTFT (ms)',
                            data: ftTtftArr,
                            backgroundColor: chartColors.ftBg,
                            borderColor: chartColors.ft,
                            borderWidth: 1,
                            borderRadius: 6,
                            borderSkipped: false
                        }
                    ]
                },
                options: {
                    ...commonBarOpts,
                    plugins: {
                        ...commonBarOpts.plugins,
                        title: {
                            display: true,
                            text: 'Time To First Token (ms)',
                            color: chartColors.label,
                            font: { family: "'Syne', sans-serif", size: 13, weight: '700' },
                            padding: { bottom: 12 }
                        }
                    }
                }
            });
        }

        // TPS Bar Chart
        const tpsCanvas = document.getElementById('chartTps');
        if (tpsCanvas) {
            const tpsCtx = tpsCanvas.getContext('2d');
            new window.Chart(tpsCtx, {
                type: 'bar',
                data: {
                    labels: cats,
                    datasets: [
                        {
                            label: 'Base TPS',
                            data: baseTpsArr,
                            backgroundColor: chartColors.baseBg,
                            borderColor: chartColors.base,
                            borderWidth: 1,
                            borderRadius: 6,
                            borderSkipped: false
                        },
                        {
                            label: 'FT TPS',
                            data: ftTpsArr,
                            backgroundColor: chartColors.ftBg,
                            borderColor: chartColors.ft,
                            borderWidth: 1,
                            borderRadius: 6,
                            borderSkipped: false
                        }
                    ]
                },
                options: {
                    ...commonBarOpts,
                    plugins: {
                        ...commonBarOpts.plugins,
                        title: {
                            display: true,
                            text: 'Tokens Per Second',
                            color: chartColors.label,
                            font: { family: "'Syne', sans-serif", size: 13, weight: '700' },
                            padding: { bottom: 12 }
                        }
                    }
                }
            });
        }
    }

    function renderDiagnosticLog(capability_matrix) {
        let logSection = document.getElementById("log-section-wrapper");

        if (!logSection) {
            const reportContainerInner = document.getElementById("reportContainer");
            if (!reportContainerInner) return;
            
            logSection = document.createElement("section");
            logSection.id = "log-section-wrapper";
            logSection.className = "report-card p-6 shadow-xl mt-8 stagger-section";
            
            const title = document.createElement("h2");
            title.className = "text-xl font-display font-bold mb-4 text-white flex items-center gap-2";
            title.innerHTML = `
                <span class="bg-indigo-500/20 text-indigo-400 p-2 rounded-lg">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                </span>
                Diagnostic Log
            `;
            logSection.appendChild(title);

            const toggleBtn = document.createElement("button");
            toggleBtn.className = "diag-toggle-btn mb-4";
            toggleBtn.id = "diagToggleBtn";
            toggleBtn.innerHTML = '▶ Show Entries';
            logSection.appendChild(toggleBtn);

            const entriesDiv = document.createElement("div");
            entriesDiv.id = "diag-entries";
            entriesDiv.className = "diag-entries space-y-3 text-white";
            logSection.appendChild(entriesDiv);

            toggleBtn.addEventListener('click', () => {
                const isExpanded = entriesDiv.classList.toggle('expanded');
                toggleBtn.innerHTML = isExpanded ? '▼ Hide Entries' : '▶ Show Entries';
            });

            reportContainerInner.appendChild(logSection);
        }

        const entriesDiv = document.getElementById("diag-entries");
        if (!entriesDiv) return;
        entriesDiv.innerHTML = "";

        const categoriesObj = capability_matrix.categories || {};
        const categories = Array.isArray(categoriesObj) ? categoriesObj : Object.values(categoriesObj);
        
        let entryCount = 0;
        categories.forEach(cat => {
            const prompts = cat.prompts || [];
            prompts.forEach(p => {
                entryCount++;
                const logItem = document.createElement("div");
                logItem.className = "p-4 bg-base border border-subtle rounded-xl text-sm";
                
                const promptId = p.prompt_id ? (p.prompt_id.substring(0, 8) + "...") : "Unknown";
                
                logItem.innerHTML = `
                    <div class="flex justify-between items-center mb-2">
                        <span class="font-bold text-accent">${cat.category}</span>
                        <span class="text-xs text-slate-400">ID: ${promptId}</span>
                    </div>
                    <div class="mb-2"><strong>Score Delta:</strong> ${p.score_delta !== undefined ? p.score_delta.toFixed(2) : 'N/A'}</div>
                    <div class="text-xs italic text-slate-400"><strong>Justification (FT):</strong> ${p.fine_tuned?.prometheus_justification || "None"}</div>
                `;
                entriesDiv.appendChild(logItem);
            });
        });

        // Update toggle button text with count
        const toggleBtn = document.getElementById("diagToggleBtn");
        if (toggleBtn) {
            const isExpanded = entriesDiv.classList.contains('expanded');
            toggleBtn.innerHTML = isExpanded ? `▼ Hide ${entryCount} Entries` : `▶ Show ${entryCount} Entries`;
        }
    }

    // Store the worst patch info for the quickPatchBtn
    let _worstPatch = null;

    function renderRemediationPanel(remediation) {
        const worstLabel = document.getElementById("worstDomainLabel");
        const quickBtn = document.getElementById("quickPatchBtn");
        
        if (!remediation || !remediation.triggered) {
            if (worstLabel) worstLabel.textContent = '—';
            _worstPatch = null;
            return;
        }

        const datasets = remediation.patch_datasets || [];
        if (datasets.length === 0) {
            if (worstLabel) worstLabel.textContent = '—';
            _worstPatch = null;
            return;
        }

        // Find the patch with the highest drop percentage
        let worst = datasets[0];
        for (const ds of datasets) {
            const dropPct = ds.trigger ? ds.trigger.drop_percentage : (ds.drop_percentage || 0);
            const worstDrop = worst.trigger ? worst.trigger.drop_percentage : (worst.drop_percentage || 0);
            if (dropPct > worstDrop) worst = ds;
        }

        _worstPatch = { download_key: worst.download_key, category: worst.category };

        if (worstLabel) {
            worstLabel.textContent = worst.category.replace(/_/g, ' ').toUpperCase();
        }

        // Wire the quick patch button
        if (quickBtn) {
            // Remove old listeners by cloning
            const newBtn = quickBtn.cloneNode(true);
            quickBtn.parentNode.replaceChild(newBtn, quickBtn);
            newBtn.addEventListener('click', () => {
                if (_worstPatch) {
                    window.downloadPatch(_worstPatch.download_key, _worstPatch.category);
                }
            });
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
            renderSpiderChart(reportData.capability_matrix, reportData.semantic_drift);
        }
        if (reportData.operational_metrics) {
            renderOperationalMetrics(reportData.operational_metrics);
        }
        if (reportData.remediation) {
            renderRemediationPanel(reportData.remediation);
        }
    });
});
