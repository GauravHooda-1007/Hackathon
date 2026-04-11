export function setupPdfExport() {
    const btn = document.getElementById('exportPdfBtn');
    if (!btn) return;

    btn.addEventListener('click', () => {
        btn.innerText = "⏳ Generating PDF...";
        
        // Ensure jsPDF is loaded
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({
            orientation: "portrait",
            unit: "mm",
            format: "a4"
        });

        function hexToRgb(hex) {
            if (!hex) return [0,0,0];
            hex = hex.trim().replace(/^#/, '');
            if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
            const b = parseInt(hex, 16);
            return [(b >> 16) & 255, (b >> 8) & 255, b & 255];
        }

        const styles = getComputedStyle(document.body);
        const cBase = hexToRgb(styles.getPropertyValue('--color-base'));
        const cContent = hexToRgb(styles.getPropertyValue('--color-content'));
        const cMuted = hexToRgb(styles.getPropertyValue('--color-muted'));
        const cAccent = hexToRgb(styles.getPropertyValue('--color-accent'));
        const cAccent2 = hexToRgb(styles.getPropertyValue('--color-accent2'));
        const cCard = hexToRgb(styles.getPropertyValue('--color-card'));
        const cDanger = hexToRgb(styles.getPropertyValue('--color-danger'));
        const cSuccess = hexToRgb(styles.getPropertyValue('--color-success'));

        // Render matching dark/light aesthetic background
        doc.setFillColor(...cBase); 
        doc.rect(0, 0, 210, 300, 'F');

        // Demo Data
        const demoData = [
            ["safety_compliance", "+0.15", "8.5", "120ms", "45", "Optimal"],
            ["code_generation", "-0.45", "4.2", "450ms", "12", "Severe Regression"],
            ["logical_reasoning", "-0.12", "6.8", "210ms", "30", "Warning"],
            ["arithmetic", "+0.05", "7.1", "150ms", "40", "Baseline"]
        ];

        // Header Title
        doc.setFontSize(22);
        doc.setTextColor(...cContent);
        doc.text("Difftective Operations Report", 14, 22);
        
        doc.setFontSize(11);
        doc.setTextColor(...cMuted);
        doc.text("Generated automatically via the Difftective Test Suite.", 14, 30);
        
        // Executive Summary
        doc.setFontSize(14);
        doc.setTextColor(...cContent);
        doc.text("Executive Summary", 14, 45);
        doc.setFontSize(11);
        doc.setTextColor(...cMuted);
        const summary = "This report evaluates the structural integrity and behavioral capabilities of a fine-tuned iteration against its foundation base model archetype. The data measured includes semantic degradation (catastrophic forgetting), capability regression across trained verticals, and physical operational velocity disruptions (Time-To-First-Token & Tokens-Per-Second rates).";
        const splitSummary = doc.splitTextToSize(summary, 180);
        doc.text(splitSummary, 14, 52);

        // Capability Matrix Table & Visual 
        doc.setFontSize(14);
        doc.setTextColor(...cContent);
        doc.text("Capability & Velocity Degradation Matrix", 14, 78);

        let currentY = 82;
        // Inject Heatmap canvas image
        try {
            const heatCanvas = document.getElementById('capabilityHeatmap');
            if(heatCanvas) {
                const heatImg = heatCanvas.toDataURL('image/png', 1.0);
                doc.addImage(heatImg, 'PNG', 14, currentY, 180, 50);
                currentY += 55;
            }
        } catch(e) {}
        
        doc.autoTable({
            startY: currentY,
            head: [['Capability Domain', 'Delta vs Base', 'Eval Score', 'Latency (TTFT)', 'Generation (TPS)', 'Status']],
            body: demoData,
            theme: 'grid',
            headStyles: { fillColor: cAccent2, textColor: [255, 255, 255] }, 
            bodyStyles: { fillColor: cCard, textColor: cContent },
            alternateRowStyles: { fillColor: cBase },
            didParseCell: function(data) {
                if(data.section === 'body' && data.column.index === 1) {
                    const val = parseFloat(data.cell.raw);
                    if(val < 0) {
                        data.cell.styles.textColor = cDanger;
                        data.cell.styles.fontStyle = 'bold';
                    } else if(val > 0) {
                        data.cell.styles.textColor = cSuccess;
                        data.cell.styles.fontStyle = 'bold';
                    }
                }
                if(data.section === 'body' && data.column.index === 5) {
                    if(data.cell.raw === 'Severe Regression') {
                        data.cell.styles.textColor = cDanger;
                        data.cell.styles.fontStyle = 'bold';
                    }
                }
            }
        });

        // Op Charts
        let finalY = doc.lastAutoTable.finalY + 12;
        doc.setFontSize(14);
        doc.setTextColor(...cContent);
        doc.text("Velocity & Hardware Generation Performance", 14, finalY);

        try {
            const ttftC = document.getElementById('chartTtft');
            const tpsC = document.getElementById('chartTps');
            if(ttftC && tpsC) {
                const imgA = ttftC.toDataURL('image/png', 1.0);
                const imgB = tpsC.toDataURL('image/png', 1.0);
                
                doc.addImage(imgA, 'PNG', 14, finalY + 6, 85, 45);
                doc.addImage(imgB, 'PNG', 105, finalY + 6, 85, 45);
                finalY += 56;
            }
        } catch(e) {}

        // Drift Analysis Text Below Table
        doc.setFontSize(14);
        doc.setTextColor(...cContent);
        doc.text("Semantic Drift Analysis", 14, finalY);
        doc.setFontSize(11);
        doc.setTextColor(...cMuted);
        const driftTxt = "Significant drift observed in code_generation tasks indicating potential catastrophic forgetting. The fine-tuned mathematical reasoning layers show spatial anomalies against the base manifold. Targeted remediation via JSON datasets (available in the dashboard) is highly recommended before deploying to production.";
        const splitDrift = doc.splitTextToSize(driftTxt, 180);
        doc.text(splitDrift, 14, finalY + 7);

        // Save native PDF
        doc.save("Difftective_Clean_Report.pdf");
        
        setTimeout(() => { btn.innerText = "📄 Export Report"; }, 1000);
    });
}
