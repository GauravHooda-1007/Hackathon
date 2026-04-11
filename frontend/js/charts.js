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

export function renderDrift(data) {
    document.getElementById('driftInsightText').innerText = data.cluster_analysis.interpretation;
    
    const container = document.getElementById('driftScatterContainer');
    container.innerHTML = '';
    const w = container.clientWidth || 300, h = container.clientHeight || 220;
    const svg = d3.select(container).append('svg').attr('width', '100%').attr('height', '100%').attr('viewBox', [0, 0, w, h]);
    
    // Add grid lines for D3 purely manually for aesthetic matching "lines in graph ... slightly visible"
    svg.append('g')
       .selectAll('line.grid-v')
       .data([w*0.2, w*0.4, w*0.6, w*0.8])
       .join('line').attr('class', 'grid-v')
       .attr('x1', d=>d).attr('x2', d=>d).attr('y1', 0).attr('y2', h)
       .attr('stroke', 'rgba(148,163,184,0.05)').attr('stroke-width', 1);

    svg.append('g')
       .selectAll('line.grid-h')
       .data([h*0.2, h*0.4, h*0.6, h*0.8])
       .join('line').attr('class', 'grid-h')
       .attr('x1', 0).attr('x2', w).attr('y1', d=>d).attr('y2', d=>d)
       .attr('stroke', 'rgba(148,163,184,0.05)').attr('stroke-width', 1);

    const styles = getComputedStyle(document.body);
    const cAccent = styles.getPropertyValue('--color-accent').trim() || '#d946ef';
    const cSubtle = styles.getPropertyValue('--color-subtle').trim() || '#0ea5e9';

    svg.selectAll("circle.pt").data(data.points).join("circle").attr("class", "pt")
        .attr("cx", d => d.x * (w/10) + 10).attr("cy", d => d.y * (h/10) + 10).attr("r", 5)
        .attr("fill", d => d.model === 'base' ? cSubtle : cAccent)
        .attr("opacity", 0.8);
}
