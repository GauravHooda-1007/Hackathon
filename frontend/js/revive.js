let selectedSkills = new Set();

export function setupReviveEngine() {
    const btn = document.getElementById('submitReviveBtn');
    if (btn) {
        btn.addEventListener('click', generateJsonPayload);
    }
}

export function populateRevivePanel(capabilities) {
    const container = document.getElementById('reviveSkillsContainer');
    if(!container) return;
    
    container.innerHTML = '';
    selectedSkills.clear();
    updateSubmitButton();

    const keys = Object.keys(capabilities);
    if(keys.length === 0) return;
    
    // Sort so regressed components appear first
    keys.sort((a,b) => capabilities[a].category_delta - capabilities[b].category_delta);

    keys.forEach(cat => {
        const d = capabilities[cat].category_delta;
        const isBad = d < 0;
        
        const pill = document.createElement('div');
        pill.className = `skill-pill border px-4 py-2 rounded-full text-sm font-semibold flex items-center ${isBad ? 'border-red-500/50 text-red-400 bg-red-500/10' : 'border-subtle text-slate-400 bg-slate-900/50'}`;
        pill.dataset.category = cat;
        
        pill.innerHTML = `
            ${isBad ? '<span class="mr-2 text-xs">⚠️</span>' : ''}
            ${cat.replace(/_/g, ' ').toUpperCase()}
        `;
        
        pill.addEventListener('click', () => toggleSkill(pill, cat));
        container.appendChild(pill);
    });
}

function toggleSkill(pill, category) {
    if (selectedSkills.has(category)) {
        selectedSkills.delete(category);
        pill.classList.remove('active');
        // fallback to original color state
        const isBad = pill.innerHTML.includes('⚠️');
        if(isBad) pill.classList.add('text-red-400');
    } else {
        selectedSkills.add(category);
        pill.classList.add('active');
        // clear red text so white shows properly
        pill.classList.remove('text-red-400');
    }
    updateSubmitButton();
}

function updateSubmitButton() {
    const btn = document.getElementById('submitReviveBtn');
    const txt = document.getElementById('selectionCountTxt');
    
    const count = selectedSkills.size;
    txt.innerText = `${count} capability groups selected`;
    btn.disabled = count === 0;
}

function generateJsonPayload() {
    const btn = document.getElementById('submitReviveBtn');
    const originalText = btn.innerHTML;
    btn.innerHTML = "⏳ Synthesizing...";
    
    const array = Array.from(selectedSkills);
    const mockDataset = [];
    
    array.forEach(skill => {
        // Generate Mock fine-tuning pairs for the requested capability
        for(let i=0; i<3; i++) {
            mockDataset.push({
                "prompt": `Generate an expert response for a task in the domain of ${skill.replace(/_/g, ' ')}. Test ID: ${Math.random().toString(36).substring(7)}`,
                "completion": `I understand. This requires executing best-practices for ${skill}. Here is the verified step-by-step resolution...`
            });
        }
    });

    const jsonString = JSON.stringify(mockDataset, null, 2);
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `EVAL_TRON_remediation_dataset.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    setTimeout(() => { btn.innerHTML = originalText; }, 1000);
}
