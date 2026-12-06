// In-process inference: the same model and outputs as ai-service, run with ONNX (wasm) + sharp.
// Used when AI_SERVICE_URL is empty, so the API can run on its own (e.g. on Vercel).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as ort from 'onnxruntime-web';

const here = path.dirname(fileURLToPath(import.meta.url));
const MODEL_DIR = path.resolve(here, '../../model');

ort.env.wasm.numThreads = 1;

const SIZE = 224;
const FINDINGS_MODEL = 'densenet121-res224-all';

let loading = null;
function load() {
  if (!loading) {
    loading = (async () => {
      const [bytes, head, names, norm5] = await Promise.all([
        readFile(path.join(MODEL_DIR, 'seenascan.onnx')),
        readFile(path.join(MODEL_DIR, 'tb_head.json'), 'utf8').then(JSON.parse),
        readFile(path.join(MODEL_DIR, 'pathologies.json'), 'utf8').then(JSON.parse),
        readFile(path.join(MODEL_DIR, 'norm5.json'), 'utf8').then(JSON.parse),
      ]);
      const session = await ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: ['wasm'] });
      return { session, head, names, norm5 };
    })().catch((err) => {
      loading = null;
      throw err;
    });
  }
  return loading;
}

export async function modelMetrics() {
  try {
    return JSON.parse(await readFile(path.join(MODEL_DIR, 'metrics.json'), 'utf8'));
  } catch {
    return null;
  }
}

async function decode(buffer) {
  try {
    const img = sharp(buffer, { failOn: 'none' }).rotate(); // apply EXIF orientation
    const { data, info } = await img.clone().removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height, channels: info.channels };
  } catch {
    return null;
  }
}

function quality({ data, width, height, channels }) {
  const reasons = [];
  const warnings = [];
  if (Math.min(width, height) < 224) {
    reasons.push(`The image is too small (${width}x${height} px). The shortest side must be at least 224 px.`);
  }
  const n = width * height;
  let sum = 0;
  let sumSq = 0;
  let sat = 0;
  for (let i = 0; i < n; i++) {
    const o = i * channels;
    const r = data[o];
    const g = channels >= 3 ? data[o + 1] : r;
    const b = channels >= 3 ? data[o + 2] : r;
    const y = 0.299 * r + 0.587 * g + 0.114 * b; // same as PIL "L"
    sum += y;
    sumSq += y * y;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    sat += max === 0 ? 0 : (max - min) / max;
  }
  const mean = sum / n;
  const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  const saturation = sat / n;
  if (std < 8) reasons.push('The image is almost a single flat colour, so there is nothing to read.');
  if (mean < 20) reasons.push('The image is far too dark. Retake it in better light.');
  else if (mean > 235) reasons.push('The image is far too bright or washed out. Avoid glare and retake it.');
  else if (std < 25) warnings.push('The image has low contrast, which can reduce accuracy.');
  if (saturation > 0.25) warnings.push('This looks like a colour photo. Photograph the film flat, in good light, filling the frame.');
  if (saturation > 0.45) reasons.push('This does not look like a chest X-ray. It has strong colours, while X-rays are greyscale.');
  return {
    ok: reasons.length === 0,
    warnings,
    reasons,
    stats: { mean: Math.round(mean * 10) / 10, std: Math.round(std * 10) / 10, saturation: Math.round(saturation * 1000) / 1000 },
  };
}

// Centre square crop -> 224x224 greyscale -> torchxrayvision range [-1024, 1024].
function preprocess({ data, width, height, channels }) {
  const side = Math.min(width, height);
  // Matches xrv.normalize + XRayCenterCrop + XRayResizer (skimage resize: Gaussian anti-alias, then bilinear).
  const left = Math.floor((width - side) / 2);
  const top = Math.floor((height - side) / 2);
  let img = new Float32Array(side * side);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const o = ((y + top) * width + (x + left)) * channels;
      const l = channels >= 3 ? 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2] : data[o];
      img[y * side + x] = (Math.round(l) / 255) * 2048 - 1024;
    }
  }
  const scale = side / SIZE;
  const sigma = Math.max(0, (scale - 1) / 2);
  if (sigma > 0) img = gaussianBlur(img, side, sigma);

  const out = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    const sy = Math.min(Math.max((y + 0.5) * scale - 0.5, 0), side - 1);
    const y0 = Math.floor(sy);
    const y1 = Math.min(y0 + 1, side - 1);
    const fy = sy - y0;
    for (let x = 0; x < SIZE; x++) {
      const sx = Math.min(Math.max((x + 0.5) * scale - 0.5, 0), side - 1);
      const x0 = Math.floor(sx);
      const x1 = Math.min(x0 + 1, side - 1);
      const fx = sx - x0;
      out[y * SIZE + x] =
        img[y0 * side + x0] * (1 - fx) * (1 - fy) +
        img[y0 * side + x1] * fx * (1 - fy) +
        img[y1 * side + x0] * (1 - fx) * fy +
        img[y1 * side + x1] * fx * fy;
    }
  }
  return out;
}

// Separable Gaussian, zero padding outside the image (scipy.ndimage mode="constant", truncate=4).
function gaussianBlur(src, n, sigma) {
  const r = Math.max(1, Math.round(4 * sigma));
  const k = new Float32Array(2 * r + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) s += k[i + r] = Math.exp((-i * i) / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i] /= s;
  const tmp = new Float32Array(n * n);
  const dst = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const row = y * n;
    for (let x = 0; x < n; x++) {
      let acc = 0;
      const a = Math.max(-r, -x);
      const b = Math.min(r, n - 1 - x);
      for (let i = a; i <= b; i++) acc += k[i + r] * src[row + x + i];
      tmp[row + x] = acc;
    }
  }
  for (let y = 0; y < n; y++) {
    const a = Math.max(-r, -y);
    const b = Math.min(r, n - 1 - y);
    for (let x = 0; x < n; x++) {
      let acc = 0;
      for (let i = a; i <= b; i++) acc += k[i + r] * tmp[(y + i) * n + x];
      dst[y * n + x] = acc;
    }
  }
  return dst;
}

// Grad-CAM for the TB logit at denseblock4, computed in closed form (same as ai-service):
// logit = sum_k w_k * mean_p relu(s_k * A_k(p) + c_k)  =>  dlogit/dA_k(p) = w_k * s_k / HW * [features_k(p) > 0]
// alpha_k = mean_p of that gradient; cam = relu(sum_k alpha_k * A_k), min-max scaled.
function gradCam(block4, features, dims, w, s) {
  const [, C, H, W] = dims;
  const hw = H * W;
  const out = new Float32Array(hw);
  for (let k = 0; k < C; k++) {
    const base = k * hw;
    let active = 0;
    for (let p = 0; p < hw; p++) if (features[base + p] > 0) active++;
    if (!active) continue;
    const alpha = (w[k] * s[k] * active) / (hw * hw);
    for (let p = 0; p < hw; p++) out[p] += alpha * block4[base + p];
  }
  let min = Infinity;
  let max = -Infinity;
  for (let p = 0; p < hw; p++) {
    out[p] = Math.max(0, out[p]);
    if (out[p] < min) min = out[p];
    if (out[p] > max) max = out[p];
  }
  const range = max - min;
  for (let p = 0; p < hw; p++) out[p] = range > 1e-7 ? (out[p] - min) / range : 0;
  return { map: out, H, W };
}

async function heatmapPng({ map, H, W }, width, height) {
  const scale = Math.min(1, 768 / Math.max(width, height));
  const ow = Math.max(1, Math.round(width * scale));
  const oh = Math.max(1, Math.round(height * scale));
  const side = Math.min(width, height) * scale;
  const left = (ow - side) / 2;
  const top = (oh - side) / 2;
  const rgba = Buffer.alloc(ow * oh * 4);
  for (let y = 0; y < oh; y++) {
    const v0 = ((y + 0.5 - top) / side) * H - 0.5;
    if (v0 < -0.5 || v0 > H - 0.5) continue;
    const gy = Math.min(Math.max(v0, 0), H - 1);
    const y0 = Math.floor(gy);
    const y1 = Math.min(y0 + 1, H - 1);
    const fy = gy - y0;
    for (let x = 0; x < ow; x++) {
      const u0 = ((x + 0.5 - left) / side) * W - 0.5;
      if (u0 < -0.5 || u0 > W - 0.5) continue;
      const gx = Math.min(Math.max(u0, 0), W - 1);
      const x0 = Math.floor(gx);
      const x1 = Math.min(x0 + 1, W - 1);
      const fx = gx - x0;
      const v =
        map[y0 * W + x0] * (1 - fx) * (1 - fy) +
        map[y0 * W + x1] * fx * (1 - fy) +
        map[y1 * W + x0] * (1 - fx) * fy +
        map[y1 * W + x1] * fx * fy;
      // Clinical heat ramp: amber -> orange -> red, alpha follows intensity.
      const o = (y * ow + x) * 4;
      rgba[o] = Math.min(255, 200 + 55 * v);
      rgba[o + 1] = Math.min(255, 190 * (1 - v) + 30);
      rgba[o + 2] = Math.max(0, 40 * (1 - v));
      rgba[o + 3] = Math.round(Math.pow(Math.min(1, Math.max(0, (v - 0.25) / 0.75)), 0.9) * 230);
    }
  }
  return sharp(rgba, { raw: { width: ow, height: oh, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
}

const round4 = (v) => Math.round(v * 10000) / 10000;

// Returns the same shape as ai-service POST /analyze.
export async function analyzeLocal(buffer) {
  const timings = {};
  let t = Date.now();
  const img = await decode(buffer);
  if (!img) {
    return {
      quality: { ok: false, warnings: [], reasons: ['The file could not be read as an image. Upload a JPG, PNG or WEBP file.'], stats: {} },
      timings_ms: { quality: Date.now() - t },
    };
  }
  const q = quality(img);
  timings.quality = Date.now() - t;
  if (!q.ok) return { quality: q, timings_ms: timings };

  const { session, head, names, norm5 } = await load();
  t = Date.now();
  const x = preprocess(img);
  const out = await session.run({ x: new ort.Tensor('float32', x, [1, 1, SIZE, SIZE]) });
  const scores = out.findings.data;
  const findings = names.map((name, i) => ({ name, score: round4(scores[i]) })).sort((a, b) => b.score - a.score);
  timings.findings = Date.now() - t;

  t = Date.now();
  const feats = out.features.data;
  const [, C, H, W] = out.features.dims;
  const hw = H * W;
  let logit = head.b;
  for (let k = 0; k < C; k++) {
    let s = 0;
    for (let p = 0; p < hw; p++) s += feats[k * hw + p];
    logit += head.w[k] * (s / hw);
  }
  const tb = { score: round4(1 / (1 + Math.exp(-logit))), method: 'trained_head' };
  timings.tb = Date.now() - t;

  t = Date.now();
  const png = await heatmapPng(gradCam(out.block4.data, feats, out.features.dims, head.w, norm5.scale), img.width, img.height);
  timings.heatmap = Date.now() - t;

  return {
    quality: q,
    findings,
    tb,
    heatmap_png_base64: png.toString('base64'),
    timings_ms: timings,
    model_info: { findings_model: FINDINGS_MODEL, tb_head: head.version, runtime: 'onnx' },
  };
}

export async function localHealth() {
  const { names, head } = await load();
  return { ok: true, runtime: 'onnx', models: { findings: FINDINGS_MODEL, tbHead: head.version }, findings: names.length };
}
