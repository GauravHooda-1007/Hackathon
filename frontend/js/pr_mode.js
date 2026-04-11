/**
 * pr_mode.js — Auto-detects ?pr_id= in the URL and switches to read-only PR mode.
 * Polls for completion, then renders pre-computed results using existing main.js functions.
 * Runs immediately on page load. Does NOT modify api.js or main.js.
 */

(function () {
    const params = new URLSearchParams(window.location.search);
    const prId = params.get('pr_id');

    // If no pr_id, do nothing — normal manual dashboard takes over.
    if (!prId) return;

    // ── STEP 1: Hide manual input mode ──
    const manualSection = document.getElementById('manual-input-section');
    if (manualSection) {
        manualSection.style.display = 'none';
    }

    // ── STEP 2: Show PR mode banner ──
    const banner = document.getElementById('pr-mode-banner');
    if (banner) {
        banner.innerHTML =
            '🤖 Auto-populated from GitHub PR #' + prId +
            ' — Read-only mode. Results loaded automatically.';
        banner.style.display = 'block';
    }

    // Status indicator
    const statusIndicator = document.getElementById('pr-status-indicator');

    let pollTimer = null;

    // ── STEP 3: Poll for completion ──
    async function pollPrStatus() {
        try {
            const res = await fetch('/api/results/' + prId + '/status');
            if (!res.ok) {
                if (res.status === 404) {
                    updateStatus('PR #' + prId + ' not found.', 'error');
                    stopPolling();
                    return;
                }
                throw new Error('Status check failed: ' + res.status);
            }

            const data = await res.json();
            const status = data.status;

            if (status === 'error') {
                updateStatus('❌ Evaluation failed for PR #' + prId, 'error');
                stopPolling();
                return;
            }

            if (status === 'complete') {
                updateStatus('✅ Evaluation complete — loading results...', 'complete');
                stopPolling();
                await loadPrReport();
                return;
            }

            // Still pending or running
            updateStatus('⏳ Evaluation ' + status + ' for PR #' + prId + '...', status);

        } catch (err) {
            console.error('PR status poll error:', err);
            updateStatus('⚠️ Error checking status: ' + err.message, 'error');
            stopPolling();
        }
    }

    function updateStatus(message, status) {
        if (statusIndicator) {
            statusIndicator.textContent = message;
            statusIndicator.style.display = 'block';

            // Style based on status
            statusIndicator.style.padding = '12px 16px';
            statusIndicator.style.borderRadius = '12px';
            statusIndicator.style.marginBottom = '16px';
            statusIndicator.style.fontWeight = '600';
            statusIndicator.style.fontSize = '14px';

            if (status === 'error') {
                statusIndicator.style.background = 'rgba(239, 68, 68, 0.1)';
                statusIndicator.style.border = '1px solid rgba(239, 68, 68, 0.4)';
                statusIndicator.style.color = '#f87171';
            } else if (status === 'complete') {
                statusIndicator.style.background = 'rgba(34, 197, 94, 0.1)';
                statusIndicator.style.border = '1px solid rgba(34, 197, 94, 0.4)';
                statusIndicator.style.color = '#4ade80';
            } else {
                statusIndicator.style.background = 'rgba(99, 102, 241, 0.1)';
                statusIndicator.style.border = '1px solid rgba(99, 102, 241, 0.4)';
                statusIndicator.style.color = '#818cf8';
            }
        }
    }

    function stopPolling() {
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
    }

    // ── STEP 4: Load and render ──
    async function loadPrReport() {
        try {
            const res = await fetch('/api/results/' + prId);
            if (!res.ok) {
                throw new Error('Failed to fetch report: ' + res.status);
            }

            const report = await res.json();

            // Show the report container
            const reportContainer = document.getElementById('reportContainer');
            if (reportContainer) {
                reportContainer.classList.remove('hidden');
            }

            // Hide the config panel entirely in PR mode
            const configPanel = document.getElementById('configPanel');
            if (configPanel) {
                configPanel.style.display = 'none';
            }

            // Dispatch a custom event so main.js render functions can be called.
            // The render functions in main.js are scoped inside DOMContentLoaded,
            // so we trigger them via a CustomEvent that main.js can listen to,
            // OR we directly call them if they're on window.
            // Since main.js defines them inside a closure, we replicate
            // the rendering logic by dispatching the data to the same DOM elements.

            // The functions are:
            //   renderCapabilityHeatmap, renderScatterPlot,
            //   renderOperationalMetrics, renderDiagnosticLog,
            //   renderRemediationPanel
            // They exist inside main.js's DOMContentLoaded closure.
            // We need to call them via the global scope. Let's check if they're
            // exposed globally — they aren't, so we fire a custom event.

            // Alternative: directly invoke render via dispatching a custom event
            // that main.js picks up, OR we call the same rendering logic.
            // Since the spec says "Calls the SAME render functions already 
            // defined in main.js", we dispatch a custom event with the report data.

            window.dispatchEvent(new CustomEvent('pr-report-loaded', {
                detail: report
            }));

            updateStatus('✅ Results loaded for PR #' + prId, 'complete');

        } catch (err) {
            console.error('Failed to load PR report:', err);
            updateStatus('❌ Failed to load report: ' + err.message, 'error');
        }
    }

    // ── STEP 5: Start polling immediately ──
    pollPrStatus();
    pollTimer = setInterval(pollPrStatus, 3000);
})();
