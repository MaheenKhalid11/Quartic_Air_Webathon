import axios from 'axios';
import FormData from 'form-data';
import { env, useRemoteAi } from '../config/env.js';
import { analyzeLocal } from './inference.js';
import { Scan } from '../models/index.js';
import { triage } from '../config/triage.js';
import { generateReport } from './report.js';
import { uploadBuffer } from './cloudinary.js';

const QUALITY_HELP = 'Upload a clear, frontal chest X-ray: the whole chest visible, photographed flat with no glare.';

async function callAi(buffer, filename, mimetype) {
  const attempt = async () => {
    const form = new FormData();
    form.append('file', buffer, { filename: filename || 'xray.png', contentType: mimetype || 'image/png' });
    const res = await axios.post(`${env.AI_SERVICE_URL.replace(/\/$/, '')}/analyze`, form, {
      headers: { ...form.getHeaders(), 'X-Service-Key': env.AI_SERVICE_KEY },
      timeout: 60_000,
      maxBodyLength: Infinity,
    });
    return res.data;
  };
  try {
    return await attempt();
  } catch (err) {
    if (err.response && err.response.status < 500) throw err;
    return attempt();
  }
}

const set = (id, update) => Scan.updateOne({ _id: id }, { $set: update });

export async function runAnalysis(scanId, file) {
  let stage = 'quality';
  try {
    const t0 = Date.now();
    await set(scanId, { status: 'quality' });
    const uploaded = await uploadBuffer(file.buffer, 'seenascan/xrays');
    await set(scanId, {
      image: { url: uploaded.secure_url, publicId: uploaded.public_id, width: uploaded.width, height: uploaded.height },
      'stageTimings.upload': Date.now() - t0,
    });

    const ai = useRemoteAi ? await callAi(file.buffer, file.originalname, file.mimetype) : await analyzeLocal(file.buffer);
    const timings = ai.timings_ms || {};
    if (!ai.quality?.ok) {
      await set(scanId, {
        status: 'failed',
        quality: ai.quality,
        'stageTimings.quality': timings.quality,
        error: { stage: 'quality', message: `${(ai.quality?.reasons || []).join(' ')} ${QUALITY_HELP}`.trim() },
      });
      return;
    }
    await set(scanId, { status: 'findings', quality: ai.quality, 'stageTimings.quality': timings.quality });
    stage = 'findings';
    await set(scanId, { status: 'tb', findings: ai.findings, 'stageTimings.findings': timings.findings });
    stage = 'tb';
    await set(scanId, { status: 'heatmap', tb: ai.tb, 'stageTimings.tb': timings.tb });
    stage = 'heatmap';
    const hm = await uploadBuffer(Buffer.from(ai.heatmap_png_base64, 'base64'), 'seenascan/heatmaps', { format: 'png' });
    await set(scanId, {
      status: 'report',
      heatmap: { url: hm.secure_url, publicId: hm.public_id },
      'stageTimings.heatmap': timings.heatmap,
    });

    stage = 'report';
    const tr0 = Date.now();
    const scan = await Scan.findById(scanId).lean();
    const t = triage({ tbScore: ai.tb.score, findings: ai.findings, symptoms: scan.symptoms, riskFactors: scan.riskFactors });
    const report = await generateReport({
      level: t.level,
      tbScore: ai.tb.score,
      findings: ai.findings,
      symptoms: scan.symptoms,
      symptomScore: t.symptomScore,
      nextSteps: t.nextSteps,
    });
    await set(scanId, {
      status: 'done',
      symptomScore: t.symptomScore,
      combinedScore: t.combinedScore,
      level: t.level,
      report,
      'stageTimings.report': Date.now() - tr0,
      modelInfo: {
        findingsModel: ai.model_info?.findings_model,
        tbHead: ai.model_info?.tb_head || null,
        inferenceMs: (timings.findings || 0) + (timings.tb || 0) + (timings.heatmap || 0),
      },
    });
  } catch (err) {
    console.error(`Analysis failed at ${stage}:`, err.message);
    let message = 'Something went wrong while analysing the image. Please try again.';
    if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') message = 'The analysis service is not reachable right now. Please try again in a minute.';
    else if (err.code === 'ECONNABORTED') message = 'The analysis took too long. The service may be waking up; please try again.';
    else if (err.response?.status === 401) message = 'The analysis service rejected the request (configuration problem).';
    await set(scanId, { status: 'failed', error: { stage, message } }).catch(() => null);
  }
}
