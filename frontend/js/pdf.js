export function setupPdfExport() {
    const btn = document.getElementById('exportPdfBtn');
    if (!btn) return;

    btn.addEventListener('click', () => {
        btn.innerText = "⏳ Generating PDF...";
        btn.disabled = true;
        
        try {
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
            const cAccent2 = hexToRgb(styles.getPropertyValue('--color-accent2'));
            const cCard = hexToRgb(styles.getPropertyValue('--color-card'));
            const cDanger = hexToRgb(styles.getPropertyValue('--color-danger'));
            const cSuccess = hexToRgb(styles.getPropertyValue('--color-success'));

            // Background
            doc.setFillColor(...cBase); 
            doc.rect(0, 0, 210, 297, 'F');

            // Header
            doc.setFontSize(22);
            doc.setTextColor(...cContent);
            doc.text("Diff-tective Regression Report", 14, 22);
            
            doc.setFontSize(10);
            doc.setTextColor(...cMuted);
            doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 29);

            // Executive Summary
            doc.setFontSize(14);
            doc.setTextColor(...cContent);
            doc.text("Executive Summary", 14, 42);
            doc.setFontSize(10);
            doc.setTextColor(...cMuted);
            const summary = "This report evaluates the structural integrity and behavioral capabilities of a fine-tuned model against its foundation base. Metrics include capability regression across evaluation categories, semantic drift analysis, and operational velocity (TTFT & TPS).";
            const splitSummary = doc.splitTextToSize(summary, 180);
            doc.text(splitSummary, 14, 49);

            // ─── Score Cards Table (from live DOM) ───
            let currentY = 68;
            doc.setFontSize(14);
            doc.setTextColor(...cContent);
            doc.text("Capability Scoring Matrix", 14, currentY);
            currentY += 5;

            const scoreTiles = document.querySelectorAll('.score-tile');
            const tableBody = [];
            scoreTiles.forEach(tile => {
                const lines = tile.innerText.split('\n').map(l => l.trim()).filter(Boolean);
                if (lines.length >= 4) {
                    const category = lines[0];
                    const base = lines[1].replace('Base: ', '');
                    const ft = lines[2].replace('FT: ', '');
                    const delta = lines[3].replace('Δ ', '').replace('↑ ', '+').replace('↓ ', '-');
                    tableBody.push([category, base, ft, delta]);
                }
            });

            if (tableBody.length > 0) {
                doc.autoTable({
                    startY: currentY,
                    head: [['Category', 'Base Score', 'Fine-Tuned Score', 'Delta']],
                    body: tableBody,
                    theme: 'grid',
                    headStyles: { fillColor: cAccent2, textColor: [255, 255, 255], fontSize: 9 },
                    bodyStyles: { fillColor: cCard, textColor: cContent, fontSize: 9 },
                    alternateRowStyles: { fillColor: cBase },
                    didParseCell: function(data) {
                        if (data.section === 'body' && data.column.index === 3) {
                            const val = parseFloat(data.cell.raw);
                            if (val < 0) {
                                data.cell.styles.textColor = cDanger;
                                data.cell.styles.fontStyle = 'bold';
                            } else if (val > 0) {
                                data.cell.styles.textColor = cSuccess;
                                data.cell.styles.fontStyle = 'bold';
                            }
                        }
                    }
                });
                currentY = doc.lastAutoTable.finalY + 10;
            }

            // ─── Semantic Drift Spider Chart ───
            try {
                const driftCanvas = document.getElementById('drift-chart');
                if (driftCanvas) {
                    doc.setFontSize(14);
                    doc.setTextColor(...cContent);
                    doc.text("Semantic Drift Analysis", 14, currentY);
                    currentY += 5;
                    const driftImg = driftCanvas.toDataURL('image/png', 1.0);
                    doc.addImage(driftImg, 'PNG', 30, currentY, 150, 75);
                    currentY += 80;
                }
            } catch(e) { /* canvas cross-origin or not rendered */ }

            // Drift insight text
            const driftText = document.getElementById('driftInsightText');
            if (driftText && driftText.textContent.trim()) {
                doc.setFontSize(9);
                doc.setTextColor(...cMuted);
                const splitDrift = doc.splitTextToSize(driftText.textContent.trim(), 180);
                doc.text(splitDrift, 14, currentY);
                currentY += splitDrift.length * 5 + 8;
            }

            // ─── Velocity Charts (TTFT + TPS) ───
            // Check if we need a new page
            if (currentY > 200) {
                doc.addPage();
                doc.setFillColor(...cBase);
                doc.rect(0, 0, 210, 297, 'F');
                currentY = 20;
            }

            doc.setFontSize(14);
            doc.setTextColor(...cContent);
            doc.text("Velocity & Generation Performance", 14, currentY);
            currentY += 6;

            try {
                const ttftC = document.getElementById('chartTtft');
                const tpsC = document.getElementById('chartTps');
                if (ttftC && tpsC) {
                    const imgA = ttftC.toDataURL('image/png', 1.0);
                    const imgB = tpsC.toDataURL('image/png', 1.0);
                    doc.addImage(imgA, 'PNG', 14, currentY, 85, 50);
                    doc.addImage(imgB, 'PNG', 105, currentY, 85, 50);
                    currentY += 56;
                }
            } catch(e) {}

            // ─── Patch Info ───
            const worstLabel = document.getElementById('worstDomainLabel');
            if (worstLabel && worstLabel.textContent !== '—') {
                if (currentY > 250) {
                    doc.addPage();
                    doc.setFillColor(...cBase);
                    doc.rect(0, 0, 210, 297, 'F');
                    currentY = 20;
                }
                doc.setFontSize(12);
                doc.setTextColor(...cContent);
                doc.text("Remediation Target", 14, currentY);
                doc.setFontSize(10);
                doc.setTextColor(...cDanger);
                doc.text(`Highest Impact: ${worstLabel.textContent}`, 14, currentY + 7);
            }

            // Save
            doc.save("Difftective_Report.pdf");
        } catch(e) {
            console.error("PDF export failed:", e);
        }
        
        setTimeout(() => { 
            btn.innerText = "📄 Export Report"; 
            btn.disabled = false;
        }, 1000);
    });
}
