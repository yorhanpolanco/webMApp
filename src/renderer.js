const btnBrowse = document.getElementById('btnBrowse');
const jobsContainer = document.getElementById('jobsContainer');
const jobTemplate = document.getElementById('jobTemplate');

// Mantener referencias a los elementos DOM de cada job para actualizarlos rápido sin re-renderizar todo
const jobElements = new Map();

function formatBytes(bytes, decimals = 2) {
    if (!+bytes) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

btnBrowse.addEventListener('click', async () => {
    btnBrowse.disabled = true;
    const filesDetails = await window.electronAPI.openFiles();
    btnBrowse.disabled = false;
    
    if (filesDetails && filesDetails.length > 0) {
        window.electronAPI.addJobs(filesDetails);
    }
});

function createJobCard(job) {
    const clone = jobTemplate.content.cloneNode(true);
    const card = clone.querySelector('.job-card');
    
    const elements = {
        card: card,
        name: clone.querySelector('.job-name'),
        meta: clone.querySelector('.job-meta'),
        btnCancel: clone.querySelector('.btn-cancel'),
        btnFolder: clone.querySelector('.btn-folder'),
        status: clone.querySelector('.progress-status'),
        percent: clone.querySelector('.progress-percent'),
        barFill: clone.querySelector('.progress-bar-fill'),
        error: clone.querySelector('.job-error'),
        jobData: job
    };
    
    elements.name.textContent = job.name;
    elements.meta.textContent = `${formatBytes(job.size)} • ${job.path}`;
    elements.name.title = job.name;
    
    elements.btnCancel.addEventListener('click', () => {
        window.electronAPI.cancelJob(elements.jobData.id);
    });
    
    elements.btnFolder.addEventListener('click', () => {
        if (elements.jobData.outputPath) {
            window.electronAPI.openFolder(elements.jobData.outputPath);
        }
    });

    jobElements.set(job.id, elements);
    // Prepend so newest jobs appear at the top
    jobsContainer.prepend(card);
    
    updateJobCard(job);
}

function updateJobCard(job) {
    const el = jobElements.get(job.id);
    if (!el) return;

    el.jobData = job; // Important: update the reference for the click handlers

    el.card.className = `job-card status-${job.status.toLowerCase()}`;
    
    // Status text mapping
    const statusText = {
        'Waiting': 'En cola de espera...',
        'Converting': 'Convirtiendo...',
        'Completed': '¡Completado!',
        'Cancelled': 'Cancelado',
        'Error': 'Error'
    };

    el.status.textContent = statusText[job.status] || job.status;
    
    if (job.status === 'Completed' && job.duration) {
        el.status.textContent = `¡Completado en ${job.duration}s!`;
    }

    // Progress bar
    if (job.progress === -1) {
        el.barFill.style.width = '100%';
        el.barFill.style.opacity = '0.5';
        el.percent.textContent = job.timemark ? `Tiempo: ${job.timemark.substring(0, 8)}` : 'Procesando...';
    } else {
        el.barFill.style.opacity = '1';
        const p = Math.max(0, Math.min(100, job.progress));
        el.barFill.style.width = `${p}%`;
        el.percent.textContent = `${p.toFixed(1)}%`;
    }

    // Buttons visibility
    if (job.status === 'Waiting' || job.status === 'Converting') {
        el.btnCancel.style.display = 'inline-block';
        el.btnFolder.style.display = 'none';
    } else {
        el.btnCancel.style.display = 'none';
        if (job.status === 'Completed') {
            el.btnFolder.style.display = 'inline-block';
        }
    }

    // Error handling
    if (job.status === 'Error' && job.error) {
        el.error.textContent = job.error;
        el.error.style.display = 'block';
    } else {
        el.error.style.display = 'none';
    }
}

// Receive updates from Backend JobQueue
window.electronAPI.onJobUpdate((job) => {
    if (!jobElements.has(job.id)) {
        createJobCard(job);
    } else {
        updateJobCard(job);
    }
});
