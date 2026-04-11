import { runEvaluation } from './api.js';
import { setupPdfExport } from './pdf.js';
import { setupReviveEngine } from './revive.js';
import { dismissError, resetDashboard } from './ui.js';

document.addEventListener('DOMContentLoaded', () => {
    // Theme Toggle
    const themeBtn = document.getElementById('themeToggleBtn');
    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            const isNeon = document.documentElement.getAttribute('data-theme') === 'neon';
            document.documentElement.setAttribute('data-theme', isNeon ? '' : 'neon');
        });
    }

    // Top-level action bindings
    const runBtn = document.getElementById('runBtn');
    if (runBtn) {
        runBtn.addEventListener('click', runEvaluation);
    }
    
    // Rerun Button
    const rerunBtn = document.getElementById('rerunBtn');
    if (rerunBtn) {
        rerunBtn.addEventListener('click', resetDashboard);
    }
    
    const dismissErrBtn = document.getElementById('dismissErrBtn');
    if(dismissErrBtn) {
        dismissErrBtn.addEventListener('click', dismissError);
    }

    // Input handlers
    const promptCount = document.getElementById('promptCount');
    const promptCountVal = document.getElementById('promptCountVal');
    if (promptCount && promptCountVal) {
        promptCount.addEventListener('input', (e) => {
            promptCountVal.innerText = e.target.value;
        });
    }

    // Setup integrations
    setupPdfExport();
    setupReviveEngine();
});
