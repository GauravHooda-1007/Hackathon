let chartInstances = {};

export function destroyCharts() {
    Object.values(chartInstances).forEach(c => {
        if(c && typeof c.destroy === 'function') c.destroy();
    });
    chartInstances = {};
}

export function renderHeatmap(data) {
    const cats = Object.keys(data.categories);
    const ctx = document.getElementById('capabilityHeatmap');
    
    document.getElementById('heatmapSummaryArea').innerHTML = `
        <div class="bg-card border border-subtle p-3 rounded-lg text-center shadow">
            <div class="text-xs text-slate-400 font-bold uppercase tracking-widest mb-1">Global Delta</div>
            <div class="text-3xl font-bold ${data.summary.overall_delta >= 0 ? 'text-emerald-400' : 'text-red-400'}">${data.summary.overall_delta.toFixed(2)}</div>
        </div>
    `;

    const styles = getComputedStyle(document.body);
    const cSuccess = styles.getPropertyValue('--color-success').trim() || '#10b981';
    const cDanger = styles.getPropertyValue('--color-danger').trim() || '#f87171';
    const cSubtle = styles.getPropertyValue('--color-subtle').trim() || '#475569';

    chartInstances['heatmap'] = new Chart(ctx, {
        type: 'matrix',
        data: {
            datasets: [{
                label: 'Heatmap',
                data: Object.keys(data.categories).map((c, i) => ({ x: 0, y: i, v: data.categories[c].category_delta }))
                          .concat(Object.keys(data.categories).map((c, i) => ({ x: 1, y: i, v: data.categories[c].base_avg_score }))),
                backgroundColor(context) {
                    const value = context.raw?.v;
                    if(context.raw?.x === 1) return cSubtle;
                    return value >= 0 ? cSuccess : cDanger;
                },
                width: 110,
                height: 32,
                borderWidth: 2, borderColor: 'var(--color-card)', borderRadius: 4
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { 
                legend: { display: false } 
            },
            scales: { 
                x: { 
                    type: 'category', 
                    offset: true,  // Fixes the overlay of blocks over text boundaries
                    labels: ['Capability Delta', 'Base Score'], 
                    grid: { display:false },
                    ticks: { padding: 10, font: {weight:'bold'} }
                }, 
                y: { 
                    type: 'category', 
                    offset: true, 
                    labels: cats, 
                    grid: { color: 'rgba(148,163,184,0.1)', display: true }, // Subtly visible lines
                    ticks: { padding: 15, font:{weight:'bold'} } 
                } 
            }
        }
    });
}

export function renderMetrics(data) {
    const cats = Object.keys(data.per_category);
    const base = cats.map(c => data.per_category[c].base_avg_ttft_ms);
    const ft = cats.map(c => data.per_category[c].fine_tuned_avg_ttft_ms);
    
    // Grid lines slightly visible across the board
    const commonOpts = { 
        responsive: true, maintainAspectRatio: false, 
        plugins: { legend: { labels: { color: 'var(--color-content)' } } }, 
        scales: { 
            x: { 
                ticks:{color:'#94a3b8'}, 
                grid: { color: 'rgba(148,163,184,0.15)', display: true } 
            }, 
            y: { 
                ticks:{color:'#94a3b8'}, 
                grid: { color: 'rgba(148,163,184,0.15)', display: true } 
            } 
        } 
    };

    const styles = getComputedStyle(document.body);
    const cAccent = styles.getPropertyValue('--color-accent').trim() || '#d946ef';
    const cSubtle = styles.getPropertyValue('--color-subtle').trim() || '#0ea5e9';

    chartInstances['ttft'] = new Chart(document.getElementById('chartTtft'), {
        type: 'bar',
        data: { labels: cats, datasets: [{label: 'Base TTFT', data: base, backgroundColor: cSubtle}, {label:'FT TTFT', data: ft, backgroundColor: cAccent}] },
        options: commonOpts
    });

    const bTps = cats.map(c => data.per_category[c].base_avg_tps);
    const fTps = cats.map(c => data.per_category[c].fine_tuned_avg_tps);
    
    chartInstances['tps'] = new Chart(document.getElementById('chartTps'), {
        type: 'bar',
        data: { labels: cats, datasets: [{label: 'Base TPS', data: bTps, backgroundColor: cSubtle}, {label:'FT TPS', data: fTps, backgroundColor: cAccent}] },
        options: commonOpts
    });
}

export function renderDrift(data, capabilityMatrix) {
    const driftInsight = document.getElementById('driftInsightText');
    if (driftInsight && data && data.cluster_analysis) {
        driftInsight.innerText = data.cluster_analysis.interpretation;
    }
    
    const container = document.getElementById('driftScatterContainer');
    if (!container) return;
    container.innerHTML = '<canvas id="drift-chart" style="max-height:320px;"></canvas>';
    const cvs = document.getElementById('drift-chart');
    if (!cvs || !capabilityMatrix) return;

    const ctx = cvs.getContext('2d');
    const categoriesObj = capabilityMatrix.categories || {};
    const categories = Array.isArray(categoriesObj) ? categoriesObj : Object.values(categoriesObj);
    const labels = categories.map(c => c.category);
    const baseScores = categories.map(c => c.base_avg_score);
    const ftScores = categories.map(c => c.fine_tuned_avg_score);

    chartInstances['drift'] = new Chart(ctx, {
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
                    ticks: { stepSize: 1, color: '#94a3b8', backdropColor: 'transparent', font: { size: 10 } },
                    grid: { color: 'rgba(148, 163, 184, 0.15)', circular: true },
                    angleLines: { color: 'rgba(148, 163, 184, 0.15)' },
                    pointLabels: {
                        color: '#c4b5fd',
                        font: { family: "'JetBrains Mono', monospace", size: 11, weight: '600' },
                        padding: 12
                    }
                }
            },
            plugins: {
                legend: {
                    labels: { color: '#c4b5fd', font: { family: "'DM Sans', sans-serif", size: 12 }, usePointStyle: true, pointStyle: 'circle', padding: 16 }
                },
                tooltip: {
                    backgroundColor: 'rgba(13, 21, 72, 0.95)',
                    borderColor: 'rgba(167, 139, 250, 0.3)',
                    borderWidth: 1,
                    titleColor: '#c4b5fd',
                    bodyColor: '#94a3b8',
                    padding: 12,
                    cornerRadius: 8,
                    callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.raw.toFixed(2)}` }
                }
            },
            elements: { line: { tension: 0.15 } }
        }
    });
}
