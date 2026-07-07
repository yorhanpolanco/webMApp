const ConversionService = require('./ConversionService');
const crypto = require('crypto');

class JobQueue {
  constructor(onJobUpdate) {
    this.jobs = new Map(); // id -> job state
    this.waitingQueue = []; // array of ids
    this.activeJobs = new Set(); // set of ids
    this.maxConcurrent = 3;
    this.onJobUpdate = onJobUpdate; // callback to notify UI
  }

  addJob(fileDetails) {
    const id = crypto.randomUUID();
    const job = {
      id,
      name: fileDetails.name,
      path: fileDetails.path,
      size: fileDetails.size,
      status: 'Waiting', // Waiting, Converting, Completed, Cancelled, Error
      progress: 0,
      outputPath: null,
      error: null,
      duration: null,
      _cancelFn: null
    };
    
    this.jobs.set(id, job);
    this.waitingQueue.push(id);
    
    // Sort waiting queue by size (Shortest Job First)
    this.waitingQueue.sort((a, b) => this.jobs.get(a).size - this.jobs.get(b).size);
    
    this.notify(id);
    this.processQueue();
    
    return id;
  }

  cancelJob(id) {
    const job = this.jobs.get(id);
    if (!job) return;

    if (job.status === 'Waiting') {
      this.waitingQueue = this.waitingQueue.filter(jId => jId !== id);
      job.status = 'Cancelled';
      this.notify(id);
    } else if (job.status === 'Converting') {
      if (job._cancelFn) {
        job._cancelFn(); // Kill FFmpeg
      }
      job.status = 'Cancelled';
      this.activeJobs.delete(id);
      this.notify(id);
      this.processQueue(); // Start next job
    }
  }

  processQueue() {
    while (this.activeJobs.size < this.maxConcurrent && this.waitingQueue.length > 0) {
      const id = this.waitingQueue.shift();
      this.startJob(id);
    }
  }

  startJob(id) {
    const job = this.jobs.get(id);
    if (!job) return;

    job.status = 'Converting';
    this.activeJobs.add(id);
    this.notify(id);

    const conversion = ConversionService.start(job.path, {
      onProgress: (percent, timemark) => {
        job.progress = percent;
        if (timemark) job.timemark = timemark;
        this.notify(id);
      },
      onEnd: (outputPath, duration) => {
        job.status = 'Completed';
        job.progress = 100;
        job.outputPath = outputPath;
        job.duration = duration;
        this.activeJobs.delete(id);
        this.notify(id);
        this.processQueue();
      },
      onError: (err, stderr) => {
        job.status = 'Error';
        job.error = err.message || err;
        this.activeJobs.delete(id);
        this.notify(id);
        this.processQueue();
      }
    });

    job._cancelFn = conversion.cancel;
  }

  notify(id) {
    const job = this.jobs.get(id);
    if (!job) return;
    
    // We don't send the internal _cancelFn over IPC
    const { _cancelFn, ...safeJob } = job;
    this.onJobUpdate(safeJob);
  }
}

module.exports = JobQueue;
