const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");
const { Blob } = require("node:buffer");
const { execFile } = require("node:child_process");
const crypto = require("node:crypto");

const rootDir = __dirname;
const outputDir = path.join(rootDir, "outputs");
const assetLibraryDir = path.join(rootDir, "asset-library");
const projectDataDir = path.join(rootDir, "project-data");
const projectHistoryDir = path.join(projectDataDir, "history");
const projectBackupDir = path.join(projectDataDir, "backups");
const currentProjectPath = path.join(projectDataDir, "current.json");
const PROJECT_BODY_LIMIT = 55 * 1024 * 1024;
loadDotEnv(path.join(rootDir, ".env"));

const PORT = Number(process.env.PORT || 5178);
const BASE_URL = trimTrailingSlash(process.env.LCONAI_BASE_URL || "https://s.lconai.com/v1");
const API_KEY = process.env.LCONAI_API_KEY || "";
const IMAGE_MODEL = process.env.IMAGE_MODEL || "gpt-image-2";
const RESPONSES_MODEL = process.env.RESPONSES_MODEL || IMAGE_MODEL;
const TEXT_MODEL = process.env.TEXT_MODEL || "gpt-5.5";
const VIDEO_PROVIDER = String(process.env.VIDEO_PROVIDER || "dreamina").trim().toLowerCase();
const DREAMINA_CLI = process.env.DREAMINA_CLI_PATH || "dreamina";
const DREAMINA_VIDEO_POLL_SECONDS = Number(process.env.DREAMINA_VIDEO_POLL_SECONDS || 20);
const KLING_BASE_URL = trimTrailingSlash(process.env.KLING_BASE_URL || "https://api-singapore.klingai.com/v1");
const KLING_ACCESS_KEY = process.env.KLING_ACCESS_KEY || "";
const KLING_SECRET_KEY = process.env.KLING_SECRET_KEY || "";
const HOST = process.env.HOST || (process.env.RENDER || process.env.RAILWAY_ENVIRONMENT ? "0.0.0.0" : "127.0.0.1");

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
    if (url.pathname === "/api/generate-copy") {
      await handleGenerateCopy(req, res);
      return;
    }
    if (url.pathname === "/api/generated-image") {
      await handleGeneratedImageLookup(req, res, url);
      return;
    }
    if (url.pathname === "/api/generated-images") {
      await handleGeneratedImagesList(req, res, url);
      return;
    }
    if (url.pathname === "/api/projects/current") {
      await handleCurrentProject(req, res);
      return;
    }
    if (url.pathname === "/api/projects") {
      await handleProjectList(req, res);
      return;
    }
    if (url.pathname === "/api/projects/archive") {
      await handleProjectArchive(req, res);
      return;
    }
    if (url.pathname === "/api/projects/browser-backup") {
      await handleBrowserPersistenceBackup(req, res);
      return;
    }
    if (url.pathname.startsWith("/api/projects/")) {
      await handleProjectById(req, res, url);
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

server.listen(PORT, HOST, () => {
  const visibleHost = HOST === "0.0.0.0" ? "127.0.0.1" : HOST;
  console.log(`服装生图 Demo 已启动: http://${visibleHost}:${PORT}/index.html`);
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
  const aspectRatio = String(task.aspectRatio || body.aspectRatio || "1:1");
  const result = await generateImage(prompt, referenceImages, aspectRatio);
  const saved = await persistGeneratedImage(result.url, {
    projectId: body.projectId || task.projectId || "",
    task,
    sku,
    source: result.source,
    model: result.model,
    endpoint: result.endpoint,
    requestedAspectRatio: aspectRatio,
    requestedSize: result.requestedSize || aspectRatioToSize(aspectRatio),
  });
  sendJson(res, 200, {
    url: saved.url,
    currentUrl: saved.currentUrl,
    originalUrl: result.url.startsWith("data:") ? "" : result.url,
    filePath: saved.relativePath,
    currentFilePath: saved.currentRelativePath,
    width: saved.width,
    height: saved.height,
    requestedAspectRatio: aspectRatio,
    requestedSize: result.requestedSize || aspectRatioToSize(aspectRatio),
    source: result.source,
    model: result.model,
    rawEndpoint: result.endpoint,
  });
}

async function handleGenerateCopy(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "只支持 POST" });
    return;
  }
  if (!API_KEY) {
    sendJson(res, 500, { error: "缺少 LCONAI_API_KEY。请在本地 .env 或环境变量中配置新 key。" });
    return;
  }

  const body = await readJson(req);
  const mode = body.mode === "return_risk" ? "return_risk" : "copy";
  const sku = body.sku && typeof body.sku === "object" ? body.sku : {};
  const workflow = body.workflow && typeof body.workflow === "object" ? body.workflow : {};
  const { system, user } = buildCopyMessages(mode, sku, workflow);
  const imageParts = await buildWorkflowImageContentParts(workflow);
  const userContentVariants = imageParts.length
    ? [[{ type: "text", text: user }, ...imageParts], user]
    : [user];

  let data = null;
  let lastContent = "";
  for (let variantIndex = 0; variantIndex < userContentVariants.length && !data; variantIndex += 1) {
    const userContent = userContentVariants[variantIndex];
    for (let attempt = 0; attempt < 3 && !data; attempt += 1) {
      let payload = null;
      try {
        payload = await postJson(`${BASE_URL}/chat/completions`, {
          model: TEXT_MODEL,
          messages: [
            { role: "system", content: system },
            { role: "user", content: userContent },
          ],
          temperature: mode === "return_risk" ? 0.4 : 0.8,
          response_format: { type: "json_object" },
        });
      } catch (error) {
        if (Array.isArray(userContent) && variantIndex === 0) {
          lastContent = error.message;
          break;
        }
        throw error;
      }
      lastContent = extractChatText(payload);
      data = parseModelJson(lastContent);
    }
  }

  if (!data) {
    sendJson(res, 200, { mode, model: TEXT_MODEL, degraded: true, data: buildCopyFallback(mode, sku) });
    return;
  }
  sendJson(res, 200, { mode, model: TEXT_MODEL, imageInputs: imageParts.length / 2, data });
}

function buildCopyFallback(mode, sku) {
  const platform = sku.platform || "电商平台";
  const category = sku.category || "服装单品";
  const style = sku.style || "通用";
  const selling = String(sku.sellingPoints || "显瘦、垂感").split(/[、,，]/).map((s) => s.trim()).filter(Boolean);
  if (mode === "return_risk") {
    return {
      level: "中",
      summary: `${category}的退货主要集中在尺码、色差和上身预期差异。`,
      risks: [
        { point: "尺码偏差", reason: "买家按平时尺码下单，实际版型偏紧或偏长", action: "详情页加真人尺码对照表，标注模特身高体重和上身尺码" },
        { point: "色差", reason: "屏幕显示与实物存在差异", action: "商品图统一光线，备注「实物以自然光为准」" },
        { point: "版型预期不符", reason: `${style}风格买家对廓形和${selling[0] || "显瘦"}效果预期高`, action: "模特图增加侧面、背面，真实展示垂感与版型" },
      ],
      note: "本次模型返回不稳定，已用通用退货风险框架兜底，可点重新分析。",
    };
  }
  return {
    titles: [
      `${style}${category} ${selling[0] || "显瘦"}显气质`,
      `${selling[0] || "通勤"}必备 ${category} 上身高级`,
      `${platform}爆款 ${category} ${selling[1] || "垂感"}不挑人`,
    ],
    detail: selling.map((s) => `主打${s}，上身效果自然不挑身材`).concat([`适合${style}场景，日常通勤都能穿`]),
    seeding: `这件${category}真的好穿，${selling.join("、") || "显瘦垂感"}全都占了，上身效果比想象中还好，属于会反复穿的实用款。`,
  };
}

function mediaMimeType(filePath) {
  const ext = path.extname(String(filePath || "")).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/png";
}

async function localImageDataUrl(value) {
  const filePath = resolveLocalMediaPath(value);
  if (!filePath || !fs.existsSync(filePath)) return "";
  const data = await fs.promises.readFile(filePath);
  return `data:${mediaMimeType(filePath)};base64,${data.toString("base64")}`;
}

async function buildWorkflowImageContentParts(workflow = {}) {
  const generatedTasks = Array.isArray(workflow.generatedTasks) ? workflow.generatedTasks : [];
  const imageTasks = generatedTasks
    .filter((task) => task?.imagePath || task?.imageUrl)
    .slice(0, 4);
  const parts = [];
  for (const task of imageTasks) {
    const imageUrl = await localImageDataUrl(task.imagePath).catch(() => "")
      || await localImageDataUrl(task.imageUrl).catch(() => "");
    if (!imageUrl) continue;
    parts.push({
      type: "text",
      text: `上游生成图：${task.label || "图片任务"}，比例 ${task.aspectRatio || "未标注"}，用途：${task.purpose || "未标注"}`,
    });
    parts.push({
      type: "image_url",
      image_url: { url: imageUrl, detail: "low" },
    });
  }
  return parts;
}

function summarizeWorkflowForPrompt(workflow = {}) {
  const tasks = Array.isArray(workflow.tasks) ? workflow.tasks : [];
  const compactTasks = tasks.slice(0, 12).map((task) => ({
    label: task.label || "",
    type: task.type || "",
    aspectRatio: task.aspectRatio || "",
    deliveryPurposeLabel: task.deliveryPurposeLabel || "",
    status: task.status || "",
    hasImage: Boolean(task.hasImage),
    imagePath: task.imagePath || "",
    imageUrl: task.imageUrl || "",
    purpose: task.purpose || "",
    promptExcerpt: String(task.promptExcerpt || "").slice(0, 220),
    quality: task.quality || {},
  }));
  const missingTasks = Array.isArray(workflow.missingTasks) ? workflow.missingTasks : [];
  return JSON.stringify({
    deliveryPurposes: workflow.deliveryPurposes || [],
    deliverySummary: workflow.deliverySummary || "",
    referenceStatus: workflow.referenceStatus || [],
    taskSummary: workflow.taskSummary || {},
    tasks: compactTasks,
    missingTasks: missingTasks.map((task) => ({
      label: task.label || "",
      aspectRatio: task.aspectRatio || "",
      purpose: task.purpose || "",
    })),
  }, null, 2);
}

function buildCopyMessages(mode, sku, workflow = {}) {
  {
    const platform = sku.platform || "电商平台";
    const category = sku.category || "服装单品";
    const style = sku.style || "通用";
    const sellingPoints = sku.sellingPoints || "显瘦、垂感";
    const workflowSummary = summarizeWorkflowForPrompt(workflow);
    if (mode === "return_risk") {
      return {
        system: "你是资深服装电商运营和视觉质检负责人。你会根据SKU策略、图片包任务状态、已生成图片用途和缺失素材，判断可能导致退货的运营风险。只输出合法JSON，不要输出解释文字。",
        user: `请基于下面这款服装SKU和图片包状态，输出退货风险分析。重点不是泛泛而谈，而是指出当前图片包是否缺少会影响购买预期的信息，并给出能直接落到图片任务、详情页文案或后续生图提示词里的动作。

SKU:
- 平台：${platform}
- 品类：${category}
- 风格：${style}
- 卖点：${sellingPoints}

工作流上下文:
${workflowSummary}

严格输出这个JSON结构:
{
  "level": "高/中/低",
  "summary": "一句话说明当前退货风险",
  "risks": [
    { "point": "风险点", "reason": "为什么会导致退货", "action": "运营应该怎么补图/补文案/改提示词", "relatedTask": "关联的图片任务名称" }
  ],
  "missingVisuals": ["建议补充的图片或模块"],
  "promptGuards": ["后续生图时应加入的提示词约束"],
  "note": "给运营的一句话提醒"
}
risks给3-5条，missingVisuals和promptGuards各给2-4条。`
      };
    }
    return {
      system: "你是资深服装电商内容运营。你会基于SKU策略和已生成图片包，输出可直接用于上架的标题、详情页卖点、小红书/抖音种草文案、封面钩子和图片说明。只输出合法JSON，不要输出解释文字。",
      user: `请基于下面这款服装SKU和图片包状态，生成平台上架文案。文案要和已生成图片任务对应，不要写不存在的细节；如果图片包里还有缺失任务，要在运营提示里说明。

SKU:
- 平台：${platform}
- 品类：${category}
- 风格：${style}
- 卖点：${sellingPoints}

工作流上下文:
${workflowSummary}

严格输出这个JSON结构:
{
  "titles": ["3条商品标题，每条不超过30字"],
  "detail": ["3-5条详情页卖点文案，每条聚焦一个购买理由"],
  "seeding": "80-140字种草短文，适合当前平台语气",
  "coverHooks": ["2-4条封面或短视频开头钩子"],
  "imageCaptions": [
    { "task": "图片任务名称", "caption": "这张图对应的说明文案" }
  ],
  "opsNotes": ["给运营的补充建议"]
}`
    };
  }
  const platform = sku.platform || "电商平台";
  const category = sku.category || "服装单品";
  const style = sku.style || "通用";
  const sellingPoints = sku.sellingPoints || "显瘦、垂感";

  if (mode === "return_risk") {
    const system = "你是资深服装电商运营，擅长从款式特征预判退货风险并给出可落地的降退货建议。只输出 JSON，不要多余文字。";
    const user = `针对一款【${category}】，平台是${platform}，风格${style}，主打卖点：${sellingPoints}。
请预判这款最可能导致退货的风险点，并给出降低退货的具体动作。
严格按以下 JSON 结构输出：
{
  "level": "高/中/低",
  "summary": "一句话总结这款的退货风险概况",
  "risks": [
    { "point": "风险点（如尺码偏差/色差/版型预期不符）", "reason": "为什么会退", "action": "详情页/尺码表/商品图上的具体应对动作" }
  ],
  "note": "给运营的一句提醒"
}
risks 给 3 条左右，action 要具体到能直接执行。`;
    return { system, user };
  }

  const system = "你是资深服装电商文案，擅长写有钩子、有购买理由、符合平台调性的标题与种草文案。只输出 JSON，不要多余文字。";
  const user = `为一款【${category}】撰写${platform}的上架文案，风格${style}，主打卖点：${sellingPoints}。
严格按以下 JSON 结构输出：
{
  "titles": ["3 条不同角度的商品标题，带平台关键词，每条不超过 30 字"],
  "detail": ["3-5 条详情页卖点文案，每条一句话，突出一个卖点和购买理由"],
  "seeding": "一段 80-120 字的小红书/抖音种草短文，有真实穿搭分享的口吻，有情绪、有钩子"
}`;
  return { system, user };
}

function extractChatText(payload) {
  const choice = Array.isArray(payload?.choices) ? payload.choices[0] : null;
  const message = choice?.message;
  if (typeof message?.content === "string" && message.content.trim()) return message.content;
  if (Array.isArray(message?.content)) {
    const joined = message.content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("");
    if (joined.trim()) return joined;
  }
  if (typeof message?.reasoning_content === "string" && message.reasoning_content.trim()) {
    return message.reasoning_content;
  }
  if (typeof payload?.output_text === "string") return payload.output_text;
  return "";
}

function parseModelJson(text) {
  if (!text || typeof text !== "string") return null;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function handleGeneratedImageLookup(req, res, url) {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "只支持 GET" });
    return;
  }
  const taskUid = safeSegment(url.searchParams.get("taskUid") || "");
  const platform = safeSegment(url.searchParams.get("platformKey") || url.searchParams.get("platform") || "platform");
  const category = safeSegment(url.searchParams.get("categoryKey") || url.searchParams.get("category") || "category");
  if (!taskUid) {
    sendJson(res, 400, { error: "缺少 taskUid" });
    return;
  }
  const currentDir = path.join(outputDir, "current", `${platform}_${category}`, taskUid);
  const metadataPath = path.join(currentDir, "current.json");
  if (!isPathInside(outputDir, metadataPath) || !fs.existsSync(metadataPath)) {
    sendJson(res, 404, { error: "没有找到当前任务的本地生成结果" });
    return;
  }
  const metadata = JSON.parse(await fs.promises.readFile(metadataPath, "utf8"));
  const currentFile = String(metadata.currentFile || "").replaceAll("\\", "/");
  const historyFile = String(metadata.historyFile || "").replaceAll("\\", "/");
  if (!currentFile && !historyFile) {
    sendJson(res, 404, { error: "当前任务结果文件缺失" });
    return;
  }
  sendJson(res, 200, {
    url: historyFile ? `/${historyFile}` : `/${currentFile}`,
    currentUrl: currentFile ? `/${currentFile}` : "",
    filePath: historyFile,
    currentFilePath: currentFile,
    source: "recovered",
    model: metadata.model || "",
    rawEndpoint: metadata.endpoint || "",
    width: metadata.width || null,
    height: metadata.height || null,
    requestedAspectRatio: metadata.requestedAspectRatio || metadata.task?.aspectRatio || "",
    requestedSize: metadata.requestedSize || "",
    task: metadata.task || {},
    sku: metadata.sku || {},
    savedAt: metadata.savedAt || "",
  });
}

async function handleGeneratedImagesList(req, res, url) {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Only GET is supported" });
    return;
  }

  const currentRoot = path.join(outputDir, "current");
  if (!fs.existsSync(currentRoot)) {
    sendJson(res, 200, { items: [] });
    return;
  }

  const latestOnly = url.searchParams.get("latestOnly") === "1";
  const limit = Math.max(1, Math.min(Number(url.searchParams.get("limit") || 80), 300));
  const entries = [];
  await collectCurrentImageEntries(currentRoot, entries);

  entries.sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
  const latestDate = entries[0]?.savedAt ? entries[0].savedAt.slice(0, 10) : "";
  const filtered = latestOnly && latestDate
    ? entries.filter((entry) => String(entry.savedAt || "").startsWith(latestDate))
    : entries;

  sendJson(res, 200, {
    latestDate,
    count: filtered.length,
    items: filtered.slice(0, limit),
  });
}

async function handleCurrentProject(req, res) {
  if (req.method === "GET") {
    const project = await readJsonFileSafe(currentProjectPath);
    if (!project) {
      sendJson(res, 200, { exists: false, project: null });
      return;
    }
    sendJson(res, 200, { exists: true, project });
    return;
  }

  if (req.method === "PUT") {
    try {
      const body = await readJson(req, PROJECT_BODY_LIMIT);
      const project = normalizeProjectPayload(body);
      await ensureProjectDataDirs();
      await writeJsonAtomic(currentProjectPath, project);
      sendJson(res, 200, {
        ok: true,
        savedAt: new Date().toISOString(),
        projectId: project.projectId || "",
      });
    } catch (error) {
      sendJson(res, 500, { error: `当前项目保存失败：${error.message || "无法写入项目文件"}` });
    }
    return;
  }

  sendJson(res, 405, { error: "只支持 GET 或 PUT" });
}

async function handleProjectList(req, res) {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "只支持 GET" });
    return;
  }
  try {
    await ensureProjectDataDirs();
    const records = await readProjectHistoryRecords();
    sendJson(res, 200, { projects: records });
  } catch (error) {
    sendJson(res, 500, { error: `读取历史项目失败：${error.message || "无法读取项目目录"}` });
  }
}

async function handleProjectArchive(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "只支持 POST" });
    return;
  }
  try {
    const body = await readJson(req, PROJECT_BODY_LIMIT);
    const record = normalizeProjectRecordPayload(body);
    await ensureProjectDataDirs();
    await writeJsonAtomic(projectHistoryPath(record.id), record);
    if (body?.makeCurrent !== false) {
      await writeJsonAtomic(currentProjectPath, record.project);
    }
    sendJson(res, 200, { ok: true, project: summarizeProjectRecord(record) });
  } catch (error) {
    sendJson(res, 500, { error: `归档项目失败：${error.message || "无法写入历史项目"}` });
  }
}

async function handleBrowserPersistenceBackup(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "只支持 POST" });
    return;
  }
  try {
    const body = await readJson(req, PROJECT_BODY_LIMIT);
    await ensureProjectDataDirs();
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "").replace("T", "-");
    const backupPath = path.join(projectBackupDir, `persistence-backup-${stamp}.json`);
    await writeJsonAtomic(backupPath, stripSensitiveProjectFields({
      backedUpAt: new Date().toISOString(),
      origin: body?.origin || "",
      localStorage: body?.localStorage || {},
      indexedDB: body?.indexedDB || {},
    }));
    sendJson(res, 200, { ok: true, file: toRelativePath(backupPath).replaceAll("\\", "/") });
  } catch (error) {
    sendJson(res, 500, { error: `浏览器存储备份失败：${error.message || "无法写入备份文件"}` });
  }
}

async function handleProjectById(req, res, url) {
  const encodedId = url.pathname.slice("/api/projects/".length);
  let projectId = "";
  try {
    projectId = decodeURIComponent(encodedId);
  } catch {
    sendJson(res, 400, { error: "项目 ID 无效" });
    return;
  }
  if (!isSafeProjectId(projectId)) {
    sendJson(res, 400, { error: "项目 ID 无效" });
    return;
  }
  const filePath = projectHistoryPath(projectId);

  if (req.method === "GET") {
    const record = await readJsonFileSafe(filePath);
    if (!record) {
      sendJson(res, 404, { error: "没有找到该历史项目" });
      return;
    }
    sendJson(res, 200, { project: record });
    return;
  }

  if (req.method === "DELETE") {
    try {
      if (fs.existsSync(filePath)) await fs.promises.unlink(filePath);
      sendJson(res, 200, { ok: true });
    } catch (error) {
      sendJson(res, 500, { error: `删除历史项目失败：${error.message || "无法删除项目文件"}` });
    }
    return;
  }

  sendJson(res, 405, { error: "只支持 GET 或 DELETE" });
}

function normalizeProjectPayload(body) {
  const project = body?.project && typeof body.project === "object" ? body.project : body;
  if (!project || typeof project !== "object" || Array.isArray(project)) {
    throw new Error("项目 JSON 格式不正确");
  }
  return stripSensitiveProjectFields(project);
}

function normalizeProjectRecordPayload(body) {
  const project = normalizeProjectPayload(body?.project || body);
  const id = safeSegment(body?.id || project.projectId || crypto.randomUUID());
  if (!isSafeProjectId(id)) throw new Error("项目 ID 无效");
  const now = new Date().toISOString();
  return stripSensitiveProjectFields({
    id,
    name: String(body?.name || project.canvasTitle || "未命名项目").slice(0, 160),
    createdAt: body?.createdAt || project.projectCreatedAt || now,
    updatedAt: body?.updatedAt || now,
    platform: String(body?.platform || ""),
    category: String(body?.category || ""),
    style: String(body?.style || ""),
    taskCount: Number(body?.taskCount) || (Array.isArray(project.items) ? project.items.length : 0),
    generatedCount: Number(body?.generatedCount) || 0,
    approvedCount: Number(body?.approvedCount) || 0,
    previewUrl: String(body?.previewUrl || ""),
    project,
  });
}

function stripSensitiveProjectFields(value) {
  if (Array.isArray(value)) return value.map(stripSensitiveProjectFields);
  if (!value || typeof value !== "object") return value;
  const output = {};
  const secretPattern = /(api[_-]?key|secret[_-]?key|access[_-]?key|token|authorization|password|LCONAI|KLING|DREAMINA)/i;
  for (const [key, entry] of Object.entries(value)) {
    if (secretPattern.test(key)) continue;
    output[key] = stripSensitiveProjectFields(entry);
  }
  return output;
}

async function ensureProjectDataDirs() {
  await fs.promises.mkdir(projectHistoryDir, { recursive: true });
  await fs.promises.mkdir(projectBackupDir, { recursive: true });
}

async function readProjectHistoryRecords() {
  const entries = await fs.promises.readdir(projectHistoryDir, { withFileTypes: true }).catch(() => []);
  const records = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    const filePath = path.join(projectHistoryDir, entry.name);
    if (!isPathInside(projectHistoryDir, filePath)) continue;
    const record = await readJsonFileSafe(filePath);
    if (!record || typeof record !== "object") continue;
    records.push(summarizeProjectRecord(record));
  }
  return records.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
}

function summarizeProjectRecord(record) {
  return {
    id: record.id,
    name: record.name || record.project?.canvasTitle || "未命名项目",
    createdAt: record.createdAt || record.project?.projectCreatedAt || "",
    updatedAt: record.updatedAt || "",
    platform: record.platform || "",
    category: record.category || "",
    style: record.style || "",
    taskCount: Number(record.taskCount) || 0,
    generatedCount: Number(record.generatedCount) || 0,
    approvedCount: Number(record.approvedCount) || 0,
    previewUrl: record.previewUrl || "",
  };
}

async function readJsonFileSafe(filePath) {
  if (!isPathInside(projectDataDir, filePath) || !fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(await fs.promises.readFile(filePath, "utf8"));
  } catch {
    return null;
  }
}

async function writeJsonAtomic(filePath, payload) {
  if (!isPathInside(projectDataDir, filePath)) {
    throw new Error("项目文件路径不安全");
  }
  await ensureProjectDataDirs();
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const json = `${JSON.stringify(payload, null, 2)}\n`;
  await fs.promises.writeFile(tempPath, json, "utf8");
  await fs.promises.rename(tempPath, filePath);
}

function projectHistoryPath(projectId) {
  return path.join(projectHistoryDir, `${safeSegment(projectId)}.json`);
}

function isSafeProjectId(projectId) {
  return typeof projectId === "string" && /^[a-z0-9\u4e00-\u9fa5_.-]{1,120}$/i.test(projectId);
}

async function collectCurrentImageEntries(dir, entries) {
  const children = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const child of children) {
    const childPath = path.join(dir, child.name);
    if (!isPathInside(outputDir, childPath)) continue;
    if (child.isDirectory()) {
      await collectCurrentImageEntries(childPath, entries);
      continue;
    }
    if (!child.isFile()) continue;
    if (!/^current\.(png|jpg|jpeg|webp)$/i.test(child.name)) continue;

    const stat = await fs.promises.stat(childPath).catch(() => null);
    if (!stat) continue;
    const taskDir = path.dirname(childPath);
    const taskUid = path.basename(taskDir);
    const platformCategory = path.basename(path.dirname(taskDir));
    const metadata = await readOutputMetadata(path.join(taskDir, "current.json"));
    const imageRel = toRelativePath(childPath).replaceAll("\\", "/");
    const currentFile = String(metadata?.currentFile || imageRel).replaceAll("\\", "/");
    const historyFile = String(metadata?.historyFile || "").replaceAll("\\", "/");
    const inferred = inferGeneratedTask(taskUid, platformCategory, metadata);

    entries.push({
      url: historyFile ? `/${historyFile}` : `/${imageRel}`,
      currentUrl: `/${currentFile || imageRel}`,
      filePath: historyFile,
      currentFilePath: currentFile || imageRel,
      source: metadata ? "recovered" : "recovered-fallback",
      model: metadata?.model || "",
      rawEndpoint: metadata?.endpoint || "",
      width: metadata?.width || null,
      height: metadata?.height || null,
      requestedAspectRatio: metadata?.requestedAspectRatio || metadata?.task?.aspectRatio || inferred.aspectRatio,
      requestedSize: metadata?.requestedSize || "",
      task: {
        ...inferred.task,
        ...(metadata?.task && typeof metadata.task === "object" ? metadata.task : {}),
        uid: metadata?.task?.uid || taskUid,
      },
      sku: {
        ...inferred.sku,
        ...(metadata?.sku && typeof metadata.sku === "object" ? metadata.sku : {}),
      },
      savedAt: metadata?.savedAt || stat.mtime.toISOString(),
    });
  }
}

async function readOutputMetadata(metadataPath) {
  if (!isPathInside(outputDir, metadataPath) || !fs.existsSync(metadataPath)) return null;
  try {
    return JSON.parse(await fs.promises.readFile(metadataPath, "utf8"));
  } catch {
    return null;
  }
}

function inferGeneratedTask(taskUid, platformCategory, metadata) {
  const [platformKey = "platform", categoryKey = "category"] = String(platformCategory || "").split("_");
  const aspectMatch = String(taskUid || "").match(/_(\d+)_(\d+)(?:_|$)/);
  const aspectRatio = aspectMatch ? `${aspectMatch[1]}:${aspectMatch[2]}` : metadata?.requestedAspectRatio || "1:1";
  const taskId = inferTaskIdFromUid(taskUid);
  return {
    sku: {
      platformKey,
      categoryKey,
    },
    task: {
      uid: taskUid,
      label: inferTaskLabel(taskUid, taskId),
      taskId,
      baseTaskId: taskId,
      type: taskId === "supplement" ? "supplemental_image" : `${taskId}_image`,
      aspectRatio,
      version: 1,
      role: String(taskUid || "").includes("_supplement_") ? "supplemental" : "",
    },
    aspectRatio,
  };
}

function inferTaskIdFromUid(taskUid) {
  const uid = String(taskUid || "");
  const known = [
    "detail_long",
    "xhs_note",
    "supplement_size_fit",
    "supplement_fabric_detail",
    "supplement_side_back_fit",
    "main",
    "cover",
    "clean",
    "model",
    "scene",
    "detail",
    "module",
  ];
  return known.find((id) => uid.includes(`_${id}_`) || uid.endsWith(`_${id}`)) || (uid.includes("_supplement_") ? "supplement" : "main");
}

function inferTaskLabel(taskUid, taskId) {
  const labels = {
    main: "主图",
    cover: "封面图",
    clean: "干净商品图",
    model: "模特图",
    scene: "场景图",
    xhs_note: "种草图",
    detail: "细节图",
    module: "卖点模块",
    detail_long: "详情模块",
    supplement_size_fit: "尺码/上身补图",
    supplement_fabric_detail: "面料/细节补图",
    supplement_side_back_fit: "侧背面/版型补图",
    supplement: "补充图",
  };
  return labels[taskId] || String(taskUid || "恢复图片");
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
  const provider = normalizeVideoProvider(body.provider, body.modelVersion);
  if (provider === "kling") {
    await handleGenerateKlingVideo(body, res, { prompt, imageUrl, imagePath, context, jobDir, mode });
    return;
  }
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
  const provider = normalizeVideoProvider(body.provider, body.modelVersion);
  if (provider === "kling" || String(submitId).startsWith("kling")) {
    const query = await queryKlingVideoResult(submitId, outputDir);
    sendJson(res, 200, buildKlingVideoResponse({
      submitId,
      submitPayload: null,
      queryPayload: query.payload,
      videoFile: query.videoFile,
      outputDir: toRelativePath(outputDir).replaceAll("\\", "/"),
      mode: normalizeVideoMode(body.mode),
      modelVersion: normalizeKlingModel(body.modelVersion),
      duration: normalizeKlingDuration(body.duration),
      resolution: normalizeKlingResolution(body.resolution, body.mode),
    }));
    return;
  }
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

function normalizeVideoProvider(value, modelVersion = "") {
  const provider = String(value || VIDEO_PROVIDER || "dreamina").trim().toLowerCase();
  if (provider === "kling" || String(modelVersion || "").startsWith("kling-")) return "kling";
  return "dreamina";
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

function normalizeKlingModel(value) {
  const allowed = new Set(["kling-v1-6", "kling-v2-1", "kling-v2-5-turbo", "kling-v2-6"]);
  const model = String(value || "kling-v1-6").trim();
  return allowed.has(model) ? model : "kling-v1-6";
}

function normalizeKlingDuration(value) {
  const duration = Number.parseInt(String(value || "5").replace(/[^\d]/g, ""), 10);
  return duration >= 10 ? 10 : 5;
}

function normalizeKlingResolution(value, mode = "multimodal") {
  const requested = String(value || "720p").trim().toLowerCase();
  if (mode === "frames") return requested === "1080p" ? "1080p" : "720p";
  return requested === "1080p" ? "1080p" : "720p";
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

async function handleGenerateKlingVideo(body, res, { prompt, imageUrl, imagePath, context, jobDir, mode }) {
  if (!KLING_ACCESS_KEY || !KLING_SECRET_KEY) {
    sendJson(res, 500, { error: "缺少 KLING_ACCESS_KEY 或 KLING_SECRET_KEY。请在本地 .env 中配置可灵 API 密钥。" });
    return;
  }
  const ratio = normalizeVideoRatio(body.ratio);
  const modelVersion = normalizeKlingModel(body.modelVersion);
  const duration = normalizeKlingDuration(body.duration);
  const resolution = normalizeKlingResolution(body.resolution, mode);
  const inputImage = await prepareDreaminaInputImage({ imageUrl, imagePath }, jobDir);
  const requestBody = {
    model_name: modelVersion,
    image: await imageFileToBase64(inputImage.path),
    prompt: withVideoRatioHint(prompt, ratio),
    duration: String(duration),
    aspect_ratio: ratio,
    mode: resolution === "1080p" ? "pro" : "std",
  };
  let endImage = null;
  const endImageUrl = String(body.endImageUrl || "").trim();
  const endImagePath = String(body.endImagePath || "").trim();
  if (mode === "frames") {
    if (!endImageUrl && !endImagePath) {
      sendJson(res, 400, { error: "首尾帧模式需要上传尾帧图片" });
      return;
    }
    endImage = await prepareDreaminaInputImage({ imageUrl: endImageUrl, imagePath: endImagePath }, jobDir, "last_frame");
    requestBody.image_tail = await imageFileToBase64(endImage.path);
  }

  const submitPayload = await postKlingJson(`${KLING_BASE_URL}/videos/image2video`, requestBody);
  const submitId = String(
    firstDeepValue(submitPayload, ["task_id", "taskId", "id"]) || "",
  );
  if (!submitId) {
    throw new Error(readApiError(submitPayload) || "可灵 API 未返回 task_id");
  }
  const query = await queryKlingVideoResult(submitId, jobDir).catch((error) => ({
    payload: null,
    videoFile: null,
    error: error.message,
  }));
  sendJson(res, 200, buildKlingVideoResponse({
    submitId,
    submitPayload,
    queryPayload: query.payload,
    videoFile: query.videoFile,
    queryError: query.error,
    command: `kling-api ${modelVersion} image2video`,
    inputFile: inputImage.relativePath,
    endInputFile: endImage?.relativePath || "",
    outputDir: toRelativePath(jobDir).replaceAll("\\", "/"),
    mode,
    modelVersion,
    duration,
    resolution,
    context,
  }));
}

async function imageFileToBase64(filePath) {
  const data = await fs.promises.readFile(filePath);
  return data.toString("base64");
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

async function queryKlingVideoResult(submitId, downloadDir) {
  await fs.promises.mkdir(downloadDir, { recursive: true });
  const payload = await getKlingJson(`${KLING_BASE_URL}/videos/image2video/${encodeURIComponent(submitId)}`);
  const remoteVideoUrl = extractKlingVideoUrl(payload);
  let videoFile = null;
  if (remoteVideoUrl) {
    videoFile = await downloadRemoteVideo(remoteVideoUrl, downloadDir, submitId);
  }
  return { payload, videoFile };
}

function extractKlingVideoUrl(payload) {
  const videos = firstDeepValue(payload, ["videos"]);
  if (Array.isArray(videos)) {
    const video = videos.find((item) => item?.url || item?.video_url || item?.videoUrl) || videos[0];
    return video?.url || video?.video_url || video?.videoUrl || "";
  }
  return firstDeepValue(payload, ["url", "video_url", "videoUrl"]) || "";
}

async function downloadRemoteVideo(videoUrl, downloadDir, submitId) {
  const response = await fetch(videoUrl);
  if (!response.ok) throw new Error(`视频下载失败：HTTP ${response.status}`);
  const contentType = response.headers.get("content-type") || "video/mp4";
  const extension = contentType.includes("webm") ? "webm" : contentType.includes("quicktime") || contentType.includes("mov") ? "mov" : "mp4";
  const data = Buffer.from(await response.arrayBuffer());
  const filePath = path.join(downloadDir, `${safeSegment(submitId)}.${extension}`);
  await fs.promises.writeFile(filePath, data);
  return filePath;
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

function buildKlingVideoResponse({ submitId, submitPayload, queryPayload, videoFile, queryError, command, inputFile, endInputFile, outputDir, mode, modelVersion, duration, resolution }) {
  const taskStatus = String(firstDeepValue(queryPayload, ["task_status", "taskStatus", "status"]) || firstDeepValue(submitPayload, ["task_status", "taskStatus", "status"]) || "querying");
  const failReason = firstDeepValue(queryPayload, ["task_status_msg", "taskStatusMsg", "fail_reason", "message", "error"]) || queryError || "";
  const normalizedStatus = /succeed|success|completed|done/i.test(taskStatus)
    ? "success"
    : /fail|error/i.test(taskStatus)
      ? "failed"
      : "querying";
  return {
    submitId,
    genStatus: normalizedStatus,
    failReason: normalizedStatus === "failed" ? failReason : "",
    videoUrl: videoFile ? `/${toRelativePath(videoFile).replaceAll("\\", "/")}` : "",
    videoFilePath: videoFile ? toRelativePath(videoFile).replaceAll("\\", "/") : "",
    outputDir,
    inputFile,
    endInputFile,
    mode,
    modelVersion,
    duration,
    resolution,
    provider: "kling",
    command,
    raw: {
      submit: submitPayload || undefined,
      query: queryPayload || undefined,
    },
  };
}

async function postKlingJson(url, body) {
  return requestKlingJson(url, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

async function getKlingJson(url) {
  return requestKlingJson(url, { method: "GET" });
}

async function requestKlingJson(url, init) {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Authorization": `Bearer ${createKlingJwt()}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await response.text();
  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { raw: text };
  }
  if (!response.ok || payload.code && payload.code !== 0) {
    throw new Error(readApiError(payload) || `可灵 API HTTP ${response.status}`);
  }
  return payload;
}

function createKlingJwt() {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64Url(JSON.stringify({
    iss: KLING_ACCESS_KEY,
    exp: now + 1800,
    nbf: now - 5,
  }));
  const data = `${header}.${payload}`;
  const signature = crypto
    .createHmac("sha256", KLING_SECRET_KEY)
    .update(data)
    .digest("base64url");
  return `${data}.${signature}`;
}

function base64Url(value) {
  return Buffer.from(value).toString("base64url");
}

function shellPreviewArg(value) {
  const text = String(value);
  if (/^[a-zA-Z0-9_./:=\\-]+$/.test(text)) return text;
  return `"${text.replaceAll('"', '\\"')}"`;
}

function aspectRatioToSize(aspectRatio) {
  const sizes = {
    "1:1": "1024x1024",
    "3:4": "1152x1536",
    "4:5": "1024x1280",
    "9:16": "864x1536",
    "16:9": "1536x864",
  };
  return sizes[aspectRatio] || "1024x1024";
}

function aspectRatioValue(aspectRatio) {
  const match = String(aspectRatio || "1:1").match(/^(\d+)\s*:\s*(\d+)$/);
  if (!match) return 1;
  const width = Number(match[1]);
  const height = Number(match[2]);
  return width > 0 && height > 0 ? width / height : 1;
}

function isExpectedImageAspect(dimensions, aspectRatio) {
  if (!dimensions?.width || !dimensions?.height) return true;
  const target = aspectRatioValue(aspectRatio);
  const actual = dimensions.width / dimensions.height;
  const tolerance = Math.max(0.045, target * 0.055);
  return Math.abs(actual - target) <= tolerance;
}

function describeDimensions(dimensions) {
  return dimensions?.width && dimensions?.height ? `${dimensions.width}x${dimensions.height}` : "未知尺寸";
}

async function generateImage(prompt, referenceImages = [], aspectRatio = "1:1") {
  const references = Array.isArray(referenceImages) ? referenceImages.filter((item) => item?.image) : [];
  const effectivePrompt = references.length ? withReferenceGuardrails(prompt, references) : prompt;
  const size = aspectRatioToSize(aspectRatio);
  const attempts = [];
  if (references.length) {
    const garmentOnly = references.find((item) => item.id === "garment") || references[0];
    if (aspectRatio !== "1:1") {
      attempts.push(() => callResponsesImageTool(effectivePrompt, references, size));
      if (references.length > 1 && garmentOnly?.image) {
        attempts.push(() => callResponsesImageTool(effectivePrompt, [garmentOnly], size));
      }
    }
    attempts.push(
      () => callImageEdits(effectivePrompt, references, true, "image", size),
      () => callImageEdits(effectivePrompt, references, false, "image", size),
      () => callImageEdits(effectivePrompt, references, true, "image[]", size),
      () => callImageEdits(effectivePrompt, references, false, "image[]", size),
    );
    if (aspectRatio === "1:1") {
      attempts.push(() => callResponsesImageTool(effectivePrompt, references, size));
    }
    if (references.length > 1 && garmentOnly?.image) {
      attempts.push(
        () => callImageEdits(effectivePrompt, [garmentOnly], true, "image", size),
        () => callImageEdits(effectivePrompt, [garmentOnly], false, "image", size),
      );
      if (aspectRatio === "1:1") {
        attempts.push(() => callResponsesImageTool(effectivePrompt, [garmentOnly], size));
      }
    }
  } else {
    attempts.push(
      () => callImageGenerations(effectivePrompt, true, size),
      () => callImageGenerations(effectivePrompt, false, size),
      () => callResponsesImageTool(effectivePrompt, [], size),
    );
  }
  const errors = [];
  for (const attempt of attempts) {
    try {
      const result = await attempt();
      if (result?.url) {
        const generated = await imageUrlToBuffer(result.url);
        if (!isExpectedImageAspect(generated, aspectRatio)) {
          errors.push(`${result.endpoint || "接口"} 返回 ${describeDimensions(generated)}，不符合目标比例 ${aspectRatio}`);
          continue;
        }
        return {
          ...result,
          requestedSize: size,
          width: generated.width,
          height: generated.height,
        };
      }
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

async function callImageEdits(prompt, referenceImages, includeResponseFormat, imageFieldName = "image", size = "1024x1024") {
  const form = new FormData();
  form.append("model", IMAGE_MODEL);
  form.append("prompt", prompt);
  form.append("n", "1");
  form.append("size", size);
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

async function callImageGenerations(prompt, includeResponseFormat, size = "1024x1024") {
  const body = {
    model: IMAGE_MODEL,
    prompt,
    n: 1,
    size,
  };
  if (includeResponseFormat) body.response_format = "b64_json";
  const payload = await postJson(`${BASE_URL}/images/generations`, body);
  const url = extractImageUrl(payload);
  return { url, source: "api", model: IMAGE_MODEL, endpoint: "/images/generations" };
}

async function callResponsesImageTool(prompt, referenceImages = [], size = "1024x1024") {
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
    tools: [{ type: "image_generation", size }],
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
    source: context.source || "",
    model: context.model || "",
    endpoint: context.endpoint || "",
    requestedAspectRatio: context.requestedAspectRatio || task.aspectRatio || "",
    requestedSize: context.requestedSize || "",
    width: image.width || null,
    height: image.height || null,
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
    width: image.width || null,
    height: image.height || null,
  };
}

async function imageUrlToBuffer(imageUrl) {
  if (imageUrl.startsWith("data:")) {
    const data = dataUrlToBlob(imageUrl);
    const buffer = Buffer.from(await data.blob.arrayBuffer());
    const dimensions = readImageDimensions(buffer, data.extension);
    return {
      buffer,
      extension: data.extension,
      ...dimensions,
    };
  }
  const response = await fetch(imageUrl);
  if (!response.ok) throw new Error(`保存生成图片失败：HTTP ${response.status}`);
  const mimeType = response.headers.get("content-type") || "image/png";
  const buffer = Buffer.from(await response.arrayBuffer());
  const extension = extensionFromMime(mimeType);
  const dimensions = readImageDimensions(buffer, extension, mimeType);
  return {
    buffer,
    extension,
    ...dimensions,
  };
}

function readImageDimensions(buffer, extension = "", mimeType = "") {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return {};
  const ext = String(extension || "").toLowerCase();
  const mime = String(mimeType || "").toLowerCase();
  const pngSignature = buffer.length >= 24
    && buffer[0] === 0x89
    && buffer.toString("ascii", 1, 4) === "PNG";
  if (pngSignature) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (ext === "jpg" || ext === "jpeg" || mime.includes("jpeg") || (buffer[0] === 0xff && buffer[1] === 0xd8)) {
    const dimensions = readJpegDimensions(buffer);
    if (dimensions.width && dimensions.height) return dimensions;
  }
  if (ext === "webp" || mime.includes("webp") || (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP")) {
    const dimensions = readWebpDimensions(buffer);
    if (dimensions.width && dimensions.height) return dimensions;
  }
  return {};
}

function readJpegDimensions(buffer) {
  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    let marker = buffer[offset + 1];
    offset += 2;
    while (marker === 0xff && offset < buffer.length) {
      marker = buffer[offset];
      offset += 1;
    }
    if (marker === 0xd9 || marker === 0xda) break;
    if (offset + 2 > buffer.length) break;
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) break;
    if (
      (marker >= 0xc0 && marker <= 0xc3)
      || (marker >= 0xc5 && marker <= 0xc7)
      || (marker >= 0xc9 && marker <= 0xcb)
      || (marker >= 0xcd && marker <= 0xcf)
    ) {
      return {
        height: buffer.readUInt16BE(offset + 3),
        width: buffer.readUInt16BE(offset + 5),
      };
    }
    offset += length;
  }
  return {};
}

function readWebpDimensions(buffer) {
  if (buffer.length < 30 || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WEBP") {
    return {};
  }
  const chunk = buffer.toString("ascii", 12, 16);
  if (chunk === "VP8X" && buffer.length >= 30) {
    return {
      width: 1 + buffer.readUIntLE(24, 3),
      height: 1 + buffer.readUIntLE(27, 3),
    };
  }
  if (chunk === "VP8L" && buffer.length >= 25) {
    const b0 = buffer[21];
    const b1 = buffer[22];
    const b2 = buffer[23];
    const b3 = buffer[24];
    return {
      width: 1 + (((b1 & 0x3f) << 8) | b0),
      height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
    };
  }
  if (chunk === "VP8 " && buffer.length >= 30) {
    const start = 20;
    if (buffer[start + 3] === 0x9d && buffer[start + 4] === 0x01 && buffer[start + 5] === 0x2a) {
      return {
        width: buffer.readUInt16LE(start + 6) & 0x3fff,
        height: buffer.readUInt16LE(start + 8) & 0x3fff,
      };
    }
  }
  return {};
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

function isPathInside(parentDir, targetPath) {
  const parent = path.resolve(parentDir);
  const target = path.resolve(targetPath);
  return target === parent || target.startsWith(`${parent}${path.sep}`);
}

function serveStatic(pathname, res) {
  const normalized = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(rootDir, decodeURIComponent(normalized)));
  if (!isPathInside(rootDir, filePath)) {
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

function readJson(req, limit = 15_000_000) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > limit) {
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
