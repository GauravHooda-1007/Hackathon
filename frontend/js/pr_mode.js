/**
 * pr_mode.js — Auto-detects ?pr_id= in the URL and switches to read-only PR mode.
 * Polls for completion, then renders pre-computed results using existing main.js functions.
 * Runs immediately on page load. Does NOT modify api.js or main.js.
 */

(function () {
    const params = new URLSearchParams(window.location.search);
    const prId = params.get('pr_id');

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

            const reportContainer = document.getElementById('reportContainer');
            if (reportContainer) {
                reportContainer.classList.remove('hidden');
            }

            const configPanel = document.getElementById('configPanel');
            if (configPanel) {
                configPanel.style.display = 'none';
            }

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
