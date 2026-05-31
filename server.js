const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");
const { Blob } = require("node:buffer");
const { execFile } = require("node:child_process");

const rootDir = __dirname;
const outputDir = path.join(rootDir, "outputs");
const assetLibraryDir = path.join(rootDir, "asset-library");
loadDotEnv(path.join(rootDir, ".env"));

const PORT = Number(process.env.PORT || 5178);
const BASE_URL = trimTrailingSlash(process.env.LCONAI_BASE_URL || "https://s.lconai.com/v1");
const API_KEY = process.env.LCONAI_API_KEY || "";
const IMAGE_MODEL = process.env.IMAGE_MODEL || "gpt-image-2";
const RESPONSES_MODEL = process.env.RESPONSES_MODEL || IMAGE_MODEL;
const DREAMINA_CLI = process.env.DREAMINA_CLI_PATH || "dreamina";
const DREAMINA_VIDEO_POLL_SECONDS = Number(process.env.DREAMINA_VIDEO_POLL_SECONDS || 20);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml; charset=utf-8",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/api/generate-image") {
      await handleGenerateImage(req, res);
      return;
    }
    if (url.pathname === "/api/generate-video") {
      await handleGenerateVideo(req, res);
      return;
    }
    if (url.pathname === "/api/query-video") {
      await handleQueryVideo(req, res);
      return;
    }
    if (url.pathname === "/api/assets/list") {
      await handleListAssets(req, res, url);
      return;
    }
    if (url.pathname === "/api/assets/upload") {
      await handleUploadAsset(req, res);
      return;
    }
    if (url.pathname === "/api/assets/delete") {
      await handleDeleteAsset(req, res);
      return;
    }
    serveStatic(url.pathname, res);
  } catch (error) {
    sendJson(res, 500, { error: error.message || "服务器错误" });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`服装生图 Demo 已启动: http://127.0.0.1:${PORT}/index.html`);
});

async function handleGenerateImage(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "只支持 POST" });
    return;
  }
  if (!API_KEY) {
    sendJson(res, 500, { error: "缺少 LCONAI_API_KEY。请在本地 .env 或环境变量中配置新 key。" });
    return;
  }

  const body = await readJson(req);
  const prompt = String(body.prompt || "").trim();
  if (!prompt) {
    sendJson(res, 400, { error: "缺少 prompt" });
    return;
  }

  const referenceImages = normalizeReferenceImages(body.referenceImages, body.referenceImage);
  const task = body.task && typeof body.task === "object" ? body.task : {};
  const sku = body.sku && typeof body.sku === "object" ? body.sku : {};
  const result = await generateImage(prompt, referenceImages);
  const saved = await persistGeneratedImage(result.url, { task, sku });
  sendJson(res, 200, {
    url: saved.url,
    currentUrl: saved.currentUrl,
    originalUrl: result.url.startsWith("data:") ? "" : result.url,
    filePath: saved.relativePath,
    currentFilePath: saved.currentRelativePath,
    source: result.source,
    model: result.model,
    rawEndpoint: result.endpoint,
  });
}

async function handleGenerateVideo(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "只支持 POST" });
    return;
  }
  const body = await readJson(req);
  const prompt = String(body.prompt || "").trim();
  if (!prompt) {
    sendJson(res, 400, { error: "缺少视频提示词" });
    return;
  }
  const imageUrl = String(body.imageUrl || "").trim();
  const imagePath = String(body.imagePath || "").trim();
  if (!imageUrl && !imagePath) {
    sendJson(res, 400, { error: "缺少图片素材" });
    return;
  }

  const context = body.context && typeof body.context === "object" ? body.context : {};
  const jobDir = await createVideoJobDir(context);
  const mode = normalizeVideoMode(body.mode);
  const inputImage = await prepareDreaminaInputImage({ imageUrl, imagePath }, jobDir);
  const endImageUrl = String(body.endImageUrl || "").trim();
  const endImagePath = String(body.endImagePath || "").trim();
  const modelVersion = normalizeDreaminaModel(body.modelVersion, mode);
  const duration = normalizeDuration(body.duration);
  const ratio = normalizeVideoRatio(body.ratio);
  const resolution = normalizeVideoResolution(body.resolution, mode, modelVersion);
  let endImage = null;
  let args = [];
  if (mode === "frames") {
    if (!endImageUrl && !endImagePath) {
      sendJson(res, 400, { error: "首尾帧模式需要上传尾帧图片" });
      return;
    }
    endImage = await prepareDreaminaInputImage({ imageUrl: endImageUrl, imagePath: endImagePath }, jobDir, "last_frame");
    args = [
      "frames2video",
      "--first", inputImage.path,
      "--last", endImage.path,
      "--prompt", withVideoRatioHint(prompt, ratio),
      "--duration", String(duration),
      "--model_version", modelVersion,
      "--video_resolution", resolution,
      "--poll", String(DREAMINA_VIDEO_POLL_SECONDS),
    ];
  } else {
    args = [
      "multimodal2video",
      "--image", inputImage.path,
      "--prompt", prompt,
      "--duration", String(duration),
      "--ratio", ratio,
      "--model_version", modelVersion,
      "--video_resolution", resolution,
      "--poll", String(DREAMINA_VIDEO_POLL_SECONDS),
    ];
  }
  const submit = await runDreamina(args, 240_000);
  const submitPayload = parseCliJson(submit.stdout);
  const submitId = firstDeepValue(submitPayload, ["submit_id", "submitId"]);
  const submitStatus = String(firstDeepValue(submitPayload, ["gen_status", "status"]) || "querying");
  const failReason = firstDeepValue(submitPayload, ["fail_reason", "failReason", "message", "error"]);
  if (!submitId) {
    throw new Error(failReason || "即梦 CLI 未返回 submit_id");
  }
  if (submitStatus === "fail" || submitStatus === "failed") {
    throw new Error(failReason || "即梦视频任务提交失败");
  }

  const query = await queryDreaminaVideoResult(submitId, jobDir).catch((error) => ({
    payload: null,
    videoFile: null,
    error: error.message,
  }));
  sendJson(res, 200, buildVideoResponse({
    submitId,
    submitStatus,
    submitPayload,
    queryPayload: query.payload,
    videoFile: query.videoFile,
    queryError: query.error,
    command: `dreamina ${args.map(shellPreviewArg).join(" ")}`,
    inputFile: inputImage.relativePath,
    endInputFile: endImage?.relativePath || "",
    outputDir: toRelativePath(jobDir).replaceAll("\\", "/"),
    mode,
    modelVersion,
    duration,
    resolution,
  }));
}

async function handleQueryVideo(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "只支持 POST" });
    return;
  }
  const body = await readJson(req);
  const submitId = String(body.submitId || "").trim();
  if (!submitId) {
    sendJson(res, 400, { error: "缺少 submit_id" });
    return;
  }
  const context = body.context && typeof body.context === "object" ? body.context : {};
  const outputDir = await createVideoJobDir({ ...context, submitId }, false);
  const query = await queryDreaminaVideoResult(submitId, outputDir);
  sendJson(res, 200, buildVideoResponse({
    submitId,
    submitStatus: "",
    submitPayload: null,
    queryPayload: query.payload,
    videoFile: query.videoFile,
    outputDir: toRelativePath(outputDir).replaceAll("\\", "/"),
  }));
}

async function handleListAssets(req, res, url) {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "只支持 GET" });
    return;
  }
  const assetId = normalizeAssetLibraryId(url.searchParams.get("assetId"));
  const dir = path.join(assetLibraryDir, assetId);
  await fs.promises.mkdir(dir, { recursive: true });
  const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const extension = path.extname(entry.name).toLowerCase();
    if (![".png", ".jpg", ".jpeg", ".webp", ".svg"].includes(extension)) continue;
    const filePath = path.join(dir, entry.name);
    const stat = await fs.promises.stat(filePath);
    const relativePath = toRelativePath(filePath).replaceAll("\\", "/");
    files.push({
      id: relativePath,
      label: path.basename(entry.name, extension),
      note: "本地素材库",
      image: `/${relativePath}`,
      fileName: entry.name,
      addedAt: stat.mtime.toISOString(),
      source: "folder",
      filePath: relativePath,
    });
  }
  files.sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));
  sendJson(res, 200, { assetId, entries: files });
}

async function handleUploadAsset(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "只支持 POST" });
    return;
  }
  const body = await readJson(req);
  const assetId = normalizeAssetLibraryId(body.assetId);
  const imageUrl = String(body.image || "");
  const originalName = String(body.fileName || `${assetId}-asset`);
  if (!imageUrl) {
    sendJson(res, 400, { error: "缺少素材图片" });
    return;
  }
  const image = await imageUrlToBuffer(imageUrl);
  const dir = path.join(assetLibraryDir, assetId);
  await fs.promises.mkdir(dir, { recursive: true });
  const now = new Date();
  const baseName = safeSegment(path.basename(originalName, path.extname(originalName)) || `${assetId}-asset`);
  const fileName = `${formatDatePart(now)}_${formatTimePart(now)}_${baseName}.${image.extension}`;
  const filePath = path.join(dir, fileName);
  await fs.promises.writeFile(filePath, image.buffer);
  const relativePath = toRelativePath(filePath).replaceAll("\\", "/");
  const entry = {
    id: relativePath,
    label: path.basename(originalName, path.extname(originalName)) || fileName,
    note: "本地素材库",
    image: `/${relativePath}`,
    fileName,
    addedAt: now.toISOString(),
    source: "folder",
    filePath: relativePath,
  };
  sendJson(res, 200, { assetId, entry });
}

async function handleDeleteAsset(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "只支持 POST" });
    return;
  }
  const body = await readJson(req);
  normalizeAssetLibraryId(body.assetId);
  const filePath = resolveAssetLibraryPath(body.id || body.filePath || body.image);
  if (!filePath) {
    sendJson(res, 400, { error: "素材路径无效" });
    return;
  }
  await fs.promises.rm(filePath, { force: true });
  sendJson(res, 200, { ok: true });
}

function normalizeAssetLibraryId(value) {
  const assetId = String(value || "").trim();
  if (assetId === "garment" || assetId === "model") return assetId;
  throw new Error("素材库类型无效");
}

function resolveAssetLibraryPath(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let pathname = raw;
  try {
    const parsed = new URL(raw);
    if (!["127.0.0.1", "localhost"].includes(parsed.hostname)) return "";
    pathname = parsed.pathname;
  } catch {
    pathname = raw;
  }
  const clean = pathname.replace(/^\/+/, "");
  if (!clean.startsWith("asset-library/")) return "";
  const filePath = path.normalize(path.join(rootDir, decodeURIComponent(clean)));
  return filePath.startsWith(assetLibraryDir) ? filePath : "";
}

function normalizeVideoMode(value) {
  return String(value || "multimodal").trim() === "frames" ? "frames" : "multimodal";
}

function normalizeDreaminaModel(value, mode = "multimodal") {
  const allowed = mode === "frames"
    ? new Set(["3.0", "3.5pro", "seedance2.0", "seedance2.0fast", "seedance2.0_vip", "seedance2.0fast_vip"])
    : new Set(["seedance2.0", "seedance2.0fast", "seedance2.0_vip", "seedance2.0fast_vip"]);
  const model = String(value || "seedance2.0fast").trim();
  return allowed.has(model) ? model : "seedance2.0fast";
}

function normalizeDuration(value) {
  const duration = Number.parseInt(value, 10);
  if (!Number.isFinite(duration)) return 5;
  return Math.min(15, Math.max(4, duration));
}

function withVideoRatioHint(prompt, ratio) {
  const normalizedRatio = String(ratio || "").trim();
  if (!normalizedRatio) return prompt;
  return `画面比例参考：${normalizedRatio}。\n${prompt}`;
}

function normalizeVideoRatio(value) {
  const ratio = String(value || "9:16").trim();
  return new Set(["1:1", "3:4", "16:9", "4:3", "9:16", "21:9"]).has(ratio) ? ratio : "9:16";
}

function normalizeVideoResolution(value, mode, modelVersion) {
  const requested = String(value || "720p").trim().toLowerCase();
  if (mode === "multimodal") return "720p";
  if (["3.0", "3.5pro"].includes(modelVersion)) {
    return requested === "1080p" ? "1080p" : "720p";
  }
  return "720p";
}

async function createVideoJobDir(context = {}, includeTime = true) {
  const now = new Date();
  const datePart = formatDatePart(now);
  const timePart = includeTime ? formatTimePart(now) : "";
  const source = safeSegment(context.nodeId || context.sourceItemUid || context.submitId || "video");
  const dirName = [timePart, source].filter(Boolean).join("_");
  const dir = path.join(outputDir, "videos", datePart, dirName);
  await fs.promises.mkdir(dir, { recursive: true });
  return dir;
}

async function prepareDreaminaInputImage(input, jobDir, fileStem = "input") {
  const localPath = resolveLocalMediaPath(input.imagePath || input.imageUrl);
  if (localPath && fs.existsSync(localPath)) {
    return {
      path: localPath,
      relativePath: toRelativePath(localPath).replaceAll("\\", "/"),
    };
  }
  const image = await imageUrlToBuffer(input.imageUrl);
  const filePath = path.join(jobDir, `${fileStem}.${image.extension}`);
  await fs.promises.writeFile(filePath, image.buffer);
  return {
    path: filePath,
    relativePath: toRelativePath(filePath).replaceAll("\\", "/"),
  };
}

function resolveLocalMediaPath(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let pathname = raw;
  try {
    const parsed = new URL(raw);
    if (!["127.0.0.1", "localhost"].includes(parsed.hostname)) return "";
    pathname = parsed.pathname;
  } catch {
    pathname = raw;
  }
  const clean = pathname.replace(/^\/+/, "");
  if (!clean.startsWith("outputs/")) return "";
  const filePath = path.normalize(path.join(rootDir, decodeURIComponent(clean)));
  return filePath.startsWith(outputDir) ? filePath : "";
}

function runDreamina(args, timeout) {
  return new Promise((resolve, reject) => {
    execFile(DREAMINA_CLI, args, {
      cwd: rootDir,
      timeout,
      windowsHide: true,
      maxBuffer: 20 * 1024 * 1024,
    }, (error, stdout, stderr) => {
      const result = {
        stdout: String(stdout || ""),
        stderr: String(stderr || ""),
      };
      if (error) {
        reject(new Error(result.stderr || result.stdout || error.message || "即梦 CLI 执行失败"));
        return;
      }
      resolve(result);
    });
  });
}

async function queryDreaminaVideoResult(submitId, downloadDir) {
  await fs.promises.mkdir(downloadDir, { recursive: true });
  const query = await runDreamina([
    "query_result",
    "--submit_id", submitId,
    "--download_dir", downloadDir,
  ], 180_000);
  const payload = parseCliJson(query.stdout);
  return {
    payload,
    videoFile: await latestMediaFile(downloadDir),
  };
}

function parseCliJson(output) {
  const text = String(output || "").trim();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        return { raw: text };
      }
    }
    return { raw: text };
  }
}

function firstDeepValue(value, keys) {
  if (!value || typeof value !== "object") return "";
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(value, key) && value[key] !== undefined && value[key] !== null) {
      return value[key];
    }
  }
  for (const child of Object.values(value)) {
    if (child && typeof child === "object") {
      const result = firstDeepValue(child, keys);
      if (result !== "") return result;
    }
  }
  return "";
}

async function latestMediaFile(dir) {
  const files = await listFilesRecursive(dir);
  const mediaFiles = files.filter((file) => [".mp4", ".mov", ".webm"].includes(path.extname(file).toLowerCase()));
  if (!mediaFiles.length) return null;
  const stats = await Promise.all(mediaFiles.map(async (file) => ({
    file,
    mtime: (await fs.promises.stat(file)).mtimeMs,
  })));
  return stats.sort((a, b) => b.mtime - a.mtime)[0].file;
}

async function listFilesRecursive(dir) {
  const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFilesRecursive(entryPath));
    } else {
      files.push(entryPath);
    }
  }
  return files;
}

function buildVideoResponse({ submitId, submitStatus, submitPayload, queryPayload, videoFile, queryError, command, inputFile, endInputFile, outputDir, mode, modelVersion, duration, resolution }) {
  const queryStatus = String(firstDeepValue(queryPayload, ["gen_status", "status"]) || "");
  const failReason = firstDeepValue(queryPayload, ["fail_reason", "failReason", "message", "error"]) || queryError || "";
  const genStatus = queryStatus || submitStatus || "querying";
  return {
    submitId,
    genStatus,
    failReason,
    videoUrl: videoFile ? `/${toRelativePath(videoFile).replaceAll("\\", "/")}` : "",
    videoFilePath: videoFile ? toRelativePath(videoFile).replaceAll("\\", "/") : "",
    outputDir,
    inputFile,
    endInputFile,
    mode,
    modelVersion,
    duration,
    resolution,
    command,
    raw: {
      submit: submitPayload || undefined,
      query: queryPayload || undefined,
    },
  };
}

function shellPreviewArg(value) {
  const text = String(value);
  if (/^[a-zA-Z0-9_./:=\\-]+$/.test(text)) return text;
  return `"${text.replaceAll('"', '\\"')}"`;
}

async function generateImage(prompt, referenceImages = []) {
  const references = Array.isArray(referenceImages) ? referenceImages.filter((item) => item?.image) : [];
  const effectivePrompt = references.length ? withReferenceGuardrails(prompt, references) : prompt;
  const attempts = [];
  if (references.length) {
    const garmentOnly = references.find((item) => item.id === "garment") || references[0];
    attempts.push(
      () => callImageEdits(effectivePrompt, references, true, "image"),
      () => callImageEdits(effectivePrompt, references, false, "image"),
      () => callImageEdits(effectivePrompt, references, true, "image[]"),
      () => callImageEdits(effectivePrompt, references, false, "image[]"),
      () => callResponsesImageTool(effectivePrompt, references),
    );
    if (references.length > 1 && garmentOnly?.image) {
      attempts.push(
        () => callImageEdits(effectivePrompt, [garmentOnly], true, "image"),
        () => callImageEdits(effectivePrompt, [garmentOnly], false, "image"),
        () => callResponsesImageTool(effectivePrompt, [garmentOnly]),
      );
    }
  } else {
    attempts.push(
      () => callImageGenerations(effectivePrompt, true),
      () => callImageGenerations(effectivePrompt, false),
      () => callResponsesImageTool(effectivePrompt),
    );
  }
  const errors = [];
  for (const attempt of attempts) {
    try {
      const result = await attempt();
      if (result?.url) return result;
      errors.push("接口没有返回图片");
    } catch (error) {
      errors.push(error.message);
    }
  }
  throw new Error(`图片生成未跑通：${errors.join("；")}`);
}

function normalizeReferenceImages(referenceImages, legacyReferenceImage = "") {
  const normalized = [];
  if (Array.isArray(referenceImages)) {
    for (const item of referenceImages) {
      const image = typeof item?.image === "string" ? item.image : "";
      if (!image) continue;
      normalized.push({
        id: typeof item.id === "string" ? item.id : `reference_${normalized.length + 1}`,
        label: typeof item.label === "string" ? item.label : `参考图 ${normalized.length + 1}`,
        purpose: typeof item.purpose === "string" ? item.purpose : "",
        image,
      });
    }
  }
  if (!normalized.length && typeof legacyReferenceImage === "string" && legacyReferenceImage) {
    normalized.push({
      id: "garment",
      label: "服装图",
      purpose: "约束服装颜色、版型和结构细节。",
      image: legacyReferenceImage,
    });
  }
  return normalized.slice(0, 4);
}

function withReferenceGuardrails(prompt, references = []) {
  const hasModel = references.some((item) => item.id === "model");
  return [
    "用户可能上传了多张参考图，请按参考图角色分别使用，不要把服装图和模特图混为一张图。",
    "服装图是唯一服装依据，不要重新设计服装。需要保留颜色、花纹、廓形、领口、袖型、腰线、裙长、下摆和可见细节。",
    hasModel
      ? "模特图是人物参考，请尽量保留模特的脸型、发型、身材比例、气质和出镜感觉，但服装必须来自服装图。"
      : "没有模特图时，可以生成默认电商模特，但服装必须明显来自服装图。",
    prompt,
  ].join("\n");
}

async function callImageEdits(prompt, referenceImages, includeResponseFormat, imageFieldName = "image") {
  const form = new FormData();
  form.append("model", IMAGE_MODEL);
  form.append("prompt", prompt);
  form.append("n", "1");
  form.append("size", "1024x1024");
  if (includeResponseFormat) form.append("response_format", "b64_json");
  referenceImages.forEach((reference, index) => {
    const image = dataUrlToBlob(reference.image);
    const safeId = String(reference.id || `reference_${index + 1}`).replace(/[^a-z0-9_-]+/gi, "_").toLowerCase();
    form.append(imageFieldName, image.blob, `${safeId}.${image.extension}`);
  });
  const payload = await postFormData(`${BASE_URL}/images/edits`, form);
  const url = extractImageUrl(payload);
  return { url, source: "api", model: IMAGE_MODEL, endpoint: `/images/edits:${imageFieldName}` };
}

async function callImageGenerations(prompt, includeResponseFormat) {
  const body = {
    model: IMAGE_MODEL,
    prompt,
    n: 1,
    size: "1024x1024",
  };
  if (includeResponseFormat) body.response_format = "b64_json";
  const payload = await postJson(`${BASE_URL}/images/generations`, body);
  const url = extractImageUrl(payload);
  return { url, source: "api", model: IMAGE_MODEL, endpoint: "/images/generations" };
}

async function callResponsesImageTool(prompt, referenceImages = []) {
  const references = Array.isArray(referenceImages) ? referenceImages.filter((item) => item?.image) : [];
  const input = references.length
    ? [{
        role: "user",
        content: [
          { type: "input_text", text: prompt },
          ...references.flatMap((reference) => [
            { type: "input_text", text: `参考图角色：${reference.label || reference.id}` },
            { type: "input_image", image_url: reference.image },
          ]),
        ],
      }]
    : prompt;
  const payload = await postJson(`${BASE_URL}/responses`, {
    model: RESPONSES_MODEL,
    input,
    tools: [{ type: "image_generation" }],
  });
  const url = extractImageUrl(payload);
  return { url, source: "api", model: RESPONSES_MODEL, endpoint: "/responses" };
}

async function postFormData(url, form) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${API_KEY}`,
    },
    body: form,
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }
  if (!response.ok) {
    throw new Error(readApiError(payload) || `${url} HTTP ${response.status}`);
  }
  return payload;
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }
  if (!response.ok) {
    throw new Error(readApiError(payload) || `${url} HTTP ${response.status}`);
  }
  return payload;
}

function extractImageUrl(payload) {
  const image = payload?.data?.[0];
  if (image?.b64_json) return `data:image/png;base64,${image.b64_json}`;
  if (image?.url) return image.url;

  const output = Array.isArray(payload?.output) ? payload.output : [];
  for (const item of output) {
    if (item?.type === "image_generation_call" && item.result) {
      return `data:image/png;base64,${item.result}`;
    }
    const content = Array.isArray(item?.content) ? item.content : [];
    for (const part of content) {
      if (part?.b64_json) return `data:image/png;base64,${part.b64_json}`;
      if (part?.image_url?.url) return part.image_url.url;
      if (part?.type === "output_image" && part.image_url) return part.image_url;
    }
  }
  return "";
}

function readApiError(payload) {
  return payload?.error?.message || payload?.error || payload?.message || payload?.raw || "";
}

function dataUrlToBlob(dataUrl) {
  const match = dataUrl.match(/^data:([^;,]+)?(;base64)?,(.*)$/);
  if (!match) throw new Error("参考图格式不是 data URL");
  const mimeType = match[1] || "image/png";
  const isBase64 = Boolean(match[2]);
  const raw = isBase64 ? Buffer.from(match[3], "base64") : Buffer.from(decodeURIComponent(match[3]));
  const extension = mimeType.includes("jpeg") || mimeType.includes("jpg") ? "jpg" : mimeType.includes("webp") ? "webp" : "png";
  return {
    blob: new Blob([raw], { type: mimeType }),
    extension,
  };
}

async function persistGeneratedImage(imageUrl, context = {}) {
  const image = await imageUrlToBuffer(imageUrl);
  const now = new Date();
  const datePart = formatDatePart(now);
  const timePart = formatTimePart(now);
  const task = context.task || {};
  const sku = context.sku || {};
  const platform = safeSegment(sku.platformKey || sku.platform || "platform");
  const category = safeSegment(sku.categoryKey || sku.category || "category");
  const taskUid = safeSegment(task.uid || "task");
  const version = safeSegment(`v${task.version || 1}`);
  const baseName = `${timePart}_${taskUid}_${version}.${image.extension}`;
  const historyDir = path.join(outputDir, "history", datePart, taskUid, version);
  const currentDir = path.join(outputDir, "current", `${platform}_${category}`, taskUid);
  await fs.promises.mkdir(historyDir, { recursive: true });
  await fs.promises.rm(currentDir, { recursive: true, force: true });
  await fs.promises.mkdir(currentDir, { recursive: true });
  const historyPath = path.join(historyDir, baseName);
  const currentPath = path.join(currentDir, `current.${image.extension}`);
  await fs.promises.writeFile(historyPath, image.buffer);
  await fs.promises.writeFile(currentPath, image.buffer);
  const metadata = {
    savedAt: now.toISOString(),
    sourceUrl: imageUrl.startsWith("data:") ? "data-url" : imageUrl,
    task,
    sku,
    historyFile: toRelativePath(historyPath),
    currentFile: toRelativePath(currentPath),
  };
  await fs.promises.writeFile(path.join(historyDir, `${baseName}.json`), JSON.stringify(metadata, null, 2), "utf8");
  await fs.promises.writeFile(path.join(currentDir, "current.json"), JSON.stringify(metadata, null, 2), "utf8");
  return {
    url: `/${toRelativePath(historyPath).replaceAll("\\", "/")}`,
    currentUrl: `/${toRelativePath(currentPath).replaceAll("\\", "/")}`,
    relativePath: toRelativePath(historyPath).replaceAll("\\", "/"),
    currentRelativePath: toRelativePath(currentPath).replaceAll("\\", "/"),
  };
}

async function imageUrlToBuffer(imageUrl) {
  if (imageUrl.startsWith("data:")) {
    const data = dataUrlToBlob(imageUrl);
    return {
      buffer: Buffer.from(await data.blob.arrayBuffer()),
      extension: data.extension,
    };
  }
  const response = await fetch(imageUrl);
  if (!response.ok) throw new Error(`保存生成图片失败：HTTP ${response.status}`);
  const mimeType = response.headers.get("content-type") || "image/png";
  return {
    buffer: Buffer.from(await response.arrayBuffer()),
    extension: extensionFromMime(mimeType),
  };
}

function extensionFromMime(mimeType) {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
  if (mimeType.includes("webp")) return "webp";
  if (mimeType.includes("svg")) return "svg";
  return "png";
}

function formatDatePart(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");
}

function formatTimePart(date) {
  return [
    String(date.getHours()).padStart(2, "0"),
    String(date.getMinutes()).padStart(2, "0"),
    String(date.getSeconds()).padStart(2, "0"),
    String(date.getMilliseconds()).padStart(3, "0"),
  ].join("");
}

function safeSegment(value) {
  return String(value || "")
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80) || "item";
}

function toRelativePath(filePath) {
  return path.relative(rootDir, filePath);
}

function serveStatic(pathname, res) {
  const normalized = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(rootDir, decodeURIComponent(normalized)));
  if (!filePath.startsWith(rootDir)) {
    sendText(res, 403, "Forbidden");
    return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      sendText(res, 404, "Not found");
      return;
    }
    const contentType = mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store, max-age=0",
    });
    res.end(data);
  });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 15_000_000) {
        req.destroy();
        reject(new Error("请求体太大"));
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("JSON 格式错误"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function sendText(res, statusCode, text) {
  res.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(text);
}

function trimTrailingSlash(value) {
  return value.replace(/\/+$/, "");
}

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim().replace(/^["']|["']$/g, "");
    if (key && !process.env[key]) process.env[key] = value;
  }
}
