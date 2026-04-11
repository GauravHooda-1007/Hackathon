import { renderHeatmap, renderMetrics, renderDrift, destroyCharts } from './charts.js';
import { populateRevivePanel } from './revive.js';

export function showLoading() {
    // Hide form inputs
    const inputsConfigBlock = document.getElementById('actionFormArea');
    const loadingBlock = document.getElementById('inlineLoadingArea');
    
    inputsConfigBlock.classList.add('hidden');
    inputsConfigBlock.classList.remove('flex');

    loadingBlock.classList.remove('hidden');
    loadingBlock.classList.add('flex');
    
    // Update progress bar length to 0 initially
    document.getElementById('loadingProgressFill').style.width = '0%';
}

export function updateProgress(stage, current, total) {
    document.getElementById('loadingStage').innerText = stage;
    document.getElementById('loadingRatio').innerText = `Step ${current} of ${total}`;
    
    const ratio = Math.min((current / total) * 100, 100);
    document.getElementById('loadingProgressFill').style.width = `${ratio}%`;
}

export function showResults(data) {
    // Hide Config entirely, show Reports
    document.getElementById('configPanel').classList.add('hidden');
    document.getElementById('reportContainer').classList.remove('hidden');
    
    // Header controls
    document.getElementById('exportContainer').classList.remove('hidden');
    document.getElementById('exportContainer').classList.add('flex');
    document.getElementById('rerunBtn').classList.remove('hidden');

    // New Arrival Button
    document.getElementById('newArrivalBanner').classList.remove('hidden');
    document.getElementById('newArrivalBanner').classList.add('flex');

    // Rendering visuals
    renderHeatmap(data.capability_matrix);
    renderMetrics(data.operational_metrics);
    renderDrift(data.semantic_drift);
    
    // Hydrate the Click-to-Revive panel
    populateRevivePanel(data.capability_matrix.categories);
}

export function resetDashboard() {
    // Reveal Config, hide Reports
    document.getElementById('reportContainer').classList.add('hidden');
    document.getElementById('configPanel').classList.remove('hidden');
    
    // Reset Loader to Inputs
    document.getElementById('inlineLoadingArea').classList.add('hidden');
    document.getElementById('inlineLoadingArea').classList.remove('flex');
    document.getElementById('actionFormArea').classList.remove('hidden');
    document.getElementById('actionFormArea').classList.add('flex');
    
    // Hide Header Buttons
    document.getElementById('exportContainer').classList.add('hidden');
    document.getElementById('exportContainer').classList.remove('flex');
    document.getElementById('rerunBtn').classList.add('hidden');
    document.getElementById('newArrivalBanner').classList.add('hidden');
    document.getElementById('newArrivalBanner').classList.remove('flex');
    
    // Clean memory
    destroyCharts();
    populateRevivePanel({}); // clears panel
}

export function showError(msg) {
    document.getElementById('errorMessage').innerText = msg;
    document.getElementById('errorBanner').classList.remove('hidden');
}

export function dismissError() {
    document.getElementById('errorBanner').classList.add('hidden');
}
