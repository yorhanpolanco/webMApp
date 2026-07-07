const fs = require('fs');
const path = require('path');
const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg');
const ffmpeg = require('fluent-ffmpeg');

let ffmpegPath = ffmpegInstaller.path.replace('app.asar', 'app.asar.unpacked');
ffmpeg.setFfmpegPath(ffmpegPath);

class ConversionService {
  /**
   * Starts a video conversion.
   * @param {string} inputPath 
   * @param {Object} callbacks { onProgress, onEnd, onError }
   * @returns {Object} { cancel: Function }
   */
  static start(inputPath, { onProgress, onEnd, onError }) {
    if (!fs.existsSync(inputPath)) {
      onError(new Error(`El archivo no existe: ${inputPath}`));
      return { cancel: () => {} };
    }

    const outputFileName = path.basename(inputPath).replace(/\.[^/.]+$/, '.webm');
    const outputPath = path.join(path.dirname(inputPath), outputFileName);
    const startTime = Date.now();

    const command = ffmpeg(inputPath)
      .inputOptions([
        '-fflags +genpts+discardcorrupt',
        '-avoid_negative_ts make_zero',
        '-err_detect ignore_err'
      ])
      .output(outputPath)
      .videoCodec('libvpx-vp9')
      .audioCodec('libopus')
      .outputOptions([
        '-r 30',
        '-vsync 1',
        '-crf 32',
        '-b:v 0',
        '-deadline realtime',
        '-max_muxing_queue_size 4096'
      ])
      .on('progress', progress => {
        if (onProgress) {
          if (progress.percent !== undefined) {
            onProgress(progress.percent);
          } else if (progress.timemark) {
            // Emite un -1 para que la UI sepa que está avanzando aunque no tenga porcentaje
            onProgress(-1, progress.timemark);
          }
        }
      })
      .on('end', () => {
        const durationSeconds = ((Date.now() - startTime) / 1000).toFixed(2);
        if (onEnd) onEnd(outputPath, durationSeconds);
      })
      .on('error', (err, stdout, stderr) => {
        // If the process was killed intentionally via cancel(), ignore the error.
        if (err.message.includes('SIGKILL') || err.message.includes('ffmpeg was killed')) {
          return;
        }
        if (onError) onError(err, stderr);
      });

    command.run();

    return {
      cancel: () => {
        command.kill('SIGKILL');
        try {
          // Attempt to remove the incomplete file
          setTimeout(() => {
            if (fs.existsSync(outputPath)) {
              fs.unlinkSync(outputPath);
            }
          }, 500); // slight delay to ensure file handle is released
        } catch (e) {
          console.error('Error deleting partial file:', e);
        }
      }
    };
  }
}

module.exports = ConversionService;
