const taskDefinitions = [
  { id: "main", label: "主图", type: "main_image", purpose: "商品卡/列表第一视觉，快速看清商品和版型。" },
  { id: "cover", label: "封面图", type: "cover_image", purpose: "适合抖音/小红书封面，移动端缩略图里主体清楚。" },
  { id: "clean", label: "干净商品图", type: "clean_product_image", purpose: "白底或极简背景，展示服装轮廓和基础细节。" },
  { id: "model", label: "模特图", type: "model_image", purpose: "展示上身效果、腰线、裙长和穿着比例。" },
  { id: "scene", label: "场景图", type: "scene_image", purpose: "展示通勤、生活方式或平台种草场景。" },
  { id: "xhs_note", label: "种草图", type: "seeding_image", purpose: "面向小红书种草内容，强调氛围、穿搭和卖点。" },
  { id: "detail", label: "细节图", type: "detail_image", purpose: "展示腰线、裙摆、面料、拉链、纽扣等局部证据。" },
  { id: "module", label: "卖点模块", type: "selling_module", purpose: "把显瘦、垂感、通勤等卖点整理成详情页素材。" },
  { id: "detail_long", label: "详情模块", type: "detail_page_module", purpose: "详情页竖版模块，用于说明版型、卖点和尺码提示。" },
];

const deliveryPurposeDefinitions = [
  {
    id: "douyin_listing",
    label: "抖音上架",
    summary: "主图、封面和模特展示",
    platformKey: "douyin",
    tasks: [
      ["main", "1:1"],
      ["cover", "3:4"],
      ["model", "3:4"],
    ],
  },
  {
    id: "taobao_listing",
    label: "淘宝上架",
    summary: "主图、白底图、模特图和细节",
    platformKey: "taobao",
    tasks: [
      ["main", "1:1"],
      ["clean", "1:1"],
      ["model", "3:4"],
      ["detail", "1:1"],
    ],
  },
  {
    id: "xiaohongshu_seed",
    label: "小红书种草",
    summary: "封面、场景和种草图",
    platformKey: "xiaohongshu",
    tasks: [
      ["cover", "3:4"],
      ["scene", "3:4"],
      ["xhs_note", "3:4"],
    ],
  },
  {
    id: "detail_page",
    label: "详情页补充",
    summary: "详情模块、细节图和卖点模块",
    tasks: [
      ["detail_long", "3:4"],
      ["detail", "1:1"],
      ["module", "3:4"],
    ],
  },
  {
    id: "full_package",
    label: "全套素材",
    summary: "上架常用图片一次配齐",
    tasks: [
      ["main", "1:1"],
      ["cover", "3:4"],
      ["model", "3:4"],
      ["scene", "3:4"],
      ["detail", "1:1"],
      ["module", "3:4"],
    ],
  },
];

const defaultDeliveryPurposes = ["douyin_listing"];

function makeSampleLibraryImage(kind, title, bgColor, accentColor) {
  const isModel = kind === "model";
  const figure = isModel
    ? `<circle cx="160" cy="110" r="36" fill="${accentColor}" opacity="0.82"/><path d="M104 286 C110 194 124 150 160 150 C196 150 210 194 216 286 Z" fill="${accentColor}" opacity="0.7"/><path d="M110 205 C134 225 186 225 210 205" fill="none" stroke="#f3f5f7" stroke-width="7" stroke-linecap="round" opacity="0.72"/>`
    : `<path d="M99 103 C126 72 194 72 221 103 L245 285 C221 306 190 318 160 318 C130 318 99 306 75 285 Z" fill="${accentColor}" opacity="0.74"/><path d="M99 103 C120 126 200 126 221 103" fill="none" stroke="#f3f5f7" stroke-width="8" stroke-linecap="round" opacity="0.72"/><path d="M108 167 L212 167" stroke="#f3f5f7" stroke-width="4" opacity="0.26"/>`;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="320" height="400" viewBox="0 0 320 400">
      <rect width="320" height="400" rx="24" fill="${bgColor}"/>
      <rect x="28" y="28" width="264" height="344" rx="18" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.16)"/>
      ${figure}
      <text x="34" y="352" fill="#f3f5f7" font-size="22" font-family="Microsoft YaHei, Segoe UI, sans-serif" font-weight="700">${escapeHtml(title)}</text>
      <text x="34" y="378" fill="#a2a9b2" font-size="13" font-family="Microsoft YaHei, Segoe UI, sans-serif">素材库示例</text>
    </svg>
  `;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const STORAGE_KEY = "clothing-visual-canvas-state-v1";
const PROJECT_SCHEMA_VERSION = 5;
const PROJECT_DB_NAME = "clothing-visual-workbench";
const PROJECT_DB_VERSION = 1;
const PROJECT_STORE_NAME = "projects";
const NEW_PROJECT_SESSION_KEY = "clothing-visual-new-project";
const SAVE_DEBOUNCE_MS = 800;
const BROWSER_BACKUP_SESSION_KEY = "clothing-visual-browser-backup-session-v1";
const MAX_REFERENCE_IMAGE_SIDE = 1440;
const MAX_REFERENCE_DATA_URL_LENGTH = 1_500_000;
const REFERENCE_IMAGE_QUALITY = 0.86;
const computedQualityCheckIds = new Set(["has_candidate", "selected_final"]);
const TASK_IMAGE_DRAG_TYPE = "application/x-clothing-task-image";
const videoPollTimers = new Map();
const VIDEO_POLL_INTERVAL_MS = 15000;
const VIDEO_POLL_MAX_ATTEMPTS = 40;
const DEFAULT_CANVAS_ZOOM = 0.66;
const FIT_CANVAS_MAX_ZOOM = 0.72;
const CURRENT_LAYOUT_VERSION = 4;
const DEFAULT_SKU_ID = "sku_default";

function createProjectId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `project_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const referenceAssetDefinitions = [
  {
    id: "garment",
    label: "服装图",
    required: true,
    purpose: "约束颜色、版型、领口、袖型、腰线、长度、图案和材质细节。",
  },
  {
    id: "model",
    label: "模特图",
    required: false,
    purpose: "约束模特的脸型、发型、身材比例、气质和出镜感觉。",
  },
];

const defaultAssetLibrary = {
  garment: [
    {
      id: "sample_black_dress",
      label: "黑色通勤连衣裙",
      note: "内置示例 · 适合主图/模特图测试",
      image: makeSampleLibraryImage("garment", "黑色通勤连衣裙", "#15171a", "#12b3a8"),
    },
    {
      id: "sample_knit_cardigan",
      label: "针织开衫",
      note: "内置示例 · 自定义品类测试",
      image: makeSampleLibraryImage("garment", "针织开衫", "#34373b", "#d6a85a"),
    },
  ],
  model: [
    {
      id: "sample_commute_model",
      label: "通勤女模特",
      note: "内置示例 · 自然站姿",
      image: makeSampleLibraryImage("model", "通勤女模特", "#1d2327", "#59d4ca"),
    },
    {
      id: "sample_clean_model",
      label: "极简棚拍模特",
      note: "内置示例 · 干净背景",
      image: makeSampleLibraryImage("model", "极简棚拍模特", "#202225", "#7f8cff"),
    },
  ],
};

const qualityCheckGroups = [
  {
    id: "garment",
    title: "服装还原",
    checks: [
      ["color", "颜色/花纹与服装图一致"],
      ["shape", "版型、长度、领口、袖型没有变形"],
      ["details", "没有新增不存在的 Logo、纽扣、拉链或装饰"],
    ],
  },
  {
    id: "model_scene",
    title: "人物与场景",
    checks: [
      ["pose", "模特姿态自然，商品展示清楚"],
      ["model_reference", "如有模特图，人物气质和比例接近参考"],
      ["background", "背景不抢商品主体"],
    ],
  },
  {
    id: "platform",
    title: "平台适配",
    checks: [
      ["thumbnail", "移动端缩略图可读"],
      ["composition", "主体占比清楚，适合当前平台"],
      ["no_artifacts", "没有水印、乱码、错误文字"],
    ],
  },
  {
    id: "export",
    title: "导出准备",
    checks: [
      ["has_candidate", "已有候选图"],
      ["selected_final", "已选中最终图"],
      ["records_complete", "提示词和反馈记录完整"],
    ],
  },
];

const platformNames = {
  douyin: "抖音",
  taobao: "淘宝",
  xiaohongshu: "小红书",
  independent: "独立站",
};

const categoryNames = {
  dress: "连衣裙",
  top: "上衣",
  pants: "裤装",
  skirt: "裙装",
  outerwear: "外套",
  set: "套装",
  accessory: "配饰",
  custom: "自定义品类",
};

const styleNames = {
  commute: "通勤",
  daily: "日常",
  sweet: "甜美",
  sport: "运动",
  premium: "高级感",
  street: "街头",
  custom: "自定义风格",
};

const supplementalTaskBlueprints = [
  {
    kind: "size_fit",
    id: "supplement_size_fit",
    label: "尺码/上身说明图",
    aspectRatio: "3:4",
    purpose: "补充身高体重、上身尺码、裙长/腰线/袖长等购买预期，降低尺码和上身效果误解。",
    keywords: ["尺码", "身高", "体重", "上身", "版型", "长度", "裙长", "腰线", "比例", "偏大", "偏小"],
  },
  {
    kind: "fabric_detail",
    id: "supplement_fabric_detail",
    label: "面料/细节说明图",
    aspectRatio: "1:1",
    purpose: "补充面料纹理、厚薄、垂感、领口/袖口/下摆等细节证据，降低材质和细节落差。",
    keywords: ["面料", "材质", "纹理", "厚薄", "垂感", "细节", "领口", "袖口", "下摆", "拉链", "纽扣", "色差"],
  },
  {
    kind: "side_back_fit",
    id: "supplement_side_back_fit",
    label: "侧背面/版型补充图",
    aspectRatio: "3:4",
    purpose: "补充侧面、背面、裙摆/下摆和整体轮廓，避免只看正面导致版型预期偏差。",
    keywords: ["侧面", "背面", "版型", "轮廓", "腰线", "裙摆", "下摆", "显瘦", "垂感", "姿态"],
  },
];

const flowConnections = [
  ["garment_library", "sku_strategy"],
  ["model_library", "sku_strategy", "secondary"],
  ["sku_strategy", "tasks"],
  ["tasks", "copywriting"],
  ["copywriting", "return_risk"],
  ["return_risk", "supplemental_tasks"],
];

const nodeTemplates = [
  { role: "garment_library", title: "服装库", type: "素材", width: 430, assetId: "garment" },
  { role: "model_library", title: "模特库", type: "素材", width: 430, assetId: "model" },
  { role: "sku_strategy", title: "SKU 视觉策略", type: "策略", width: 640, height: 560 },
  { role: "copywriting", title: "文案生成", type: "文案", width: 520, height: 460 },
  { role: "return_risk", title: "退货风险提示", type: "风控", width: 460, height: 420 },
  { role: "supplemental_tasks", title: "补图任务", type: "补图", width: 680, height: 420 },
  { role: "tasks", title: "生图任务", type: "任务", width: 860, height: 500 },
  { role: "image_asset", title: "视频节点", type: "视频准备", width: 560 },
  { role: "video_result", title: "视频结果", type: "输出", width: 560 },
  { role: "custom", title: "自定义节点", type: "补充", width: 260 },
];

const roleIcons = {
  garment_library: "▥",
  model_library: "◉",
  sku_strategy: "▦",
  copywriting: "✎",
  return_risk: "⚠",
  supplemental_tasks: "⊕",
  platform: "◫",
  category: "▦",
  style: "✦",
  selling: "☰",
  reference: "▧",
  package: "◈",
  tasks: "▤",
  image_asset: "▶",
  video_result: "▶",
  review: "◉",
  export: "⇥",
  custom: "＋",
};

const taskIcons = {
  main: "▣",
  clean: "▢",
  model: "◉",
  scene: "✦",
  detail: "⌕",
  module: "▤",
};

function buttonWithIcon(icon, label) {
  return `<span class="button-icon">${icon}</span><span>${label}</span>`;
}

function selectedDeliveryPurposes() {
  state.deliveryPurposes = normalizeDeliveryPurposes(state.deliveryPurposes);
  return state.deliveryPurposes;
}

function normalizeDeliveryPurposes(value) {
  const allowed = new Set(deliveryPurposeDefinitions.map((item) => item.id));
  const list = Array.isArray(value) ? value.filter((id) => allowed.has(id)) : [];
  return list.length ? [list[0]] : [...defaultDeliveryPurposes];
}

function activeDeliveryPurposeDefinitions() {
  return activeDeliveryPurposeDefinitionsForSku(DEFAULT_SKU_ID);
}

function selectedDeliveryPurposesForSku(skuId) {
  if (!skuId || skuId === DEFAULT_SKU_ID) return selectedDeliveryPurposes();
  const sku = getSku(skuId);
  sku.deliveryPurposes = normalizeDeliveryPurposes(sku.deliveryPurposes);
  return sku.deliveryPurposes;
}

function activeDeliveryPurposeDefinitionsForSku(skuId) {
  const selected = new Set(selectedDeliveryPurposesForSku(skuId));
  return deliveryPurposeDefinitions.filter((item) => selected.has(item.id));
}

function taskDefinitionById(taskId) {
  return taskDefinitions.find((task) => task.id === taskId) || null;
}

function baseTaskIdForTask(itemOrTask) {
  const explicit = itemOrTask?.baseTaskId;
  if (explicit && taskDefinitionById(explicit)) return explicit;
  const rawId = itemOrTask?.taskId || itemOrTask?.id || "";
  if (taskDefinitionById(rawId)) return rawId;
  return taskDefinitions.find((task) => String(rawId).startsWith(`${task.id}_`))?.id || rawId;
}

function aspectKey(value) {
  return String(value || "1:1").replace(/[^0-9]+/g, "_").replace(/^_+|_+$/g, "") || "1_1";
}

function supportedImageAspectRatios() {
  return ["1:1", "3:4", "4:5", "9:16", "16:9"];
}

function deliveryTaskKey(task) {
  return `${task.baseTaskId || task.id}_${aspectKey(task.aspectRatio)}`;
}

function deliveryTaskKeyFromItem(item) {
  return `${baseTaskIdForTask(item)}_${aspectKey(item.aspectRatio)}`;
}

function getPlannedTaskDefinitions() {
  return getPlannedTaskDefinitionsForSku(DEFAULT_SKU_ID);
}

function getPlannedTaskDefinitionsForSku(skuId) {
  const seen = new Set();
  const tasks = [];
  activeDeliveryPurposeDefinitionsForSku(skuId).forEach((purpose) => {
    purpose.tasks.forEach(([taskId, aspectRatio]) => {
      const base = taskDefinitionById(taskId);
      if (!base) return;
      const key = `${taskId}_${aspectKey(aspectRatio)}`;
      if (seen.has(key)) return;
      seen.add(key);
      tasks.push({
        ...base,
        id: key,
        baseTaskId: base.id,
        aspectRatio,
        deliveryPurposeId: purpose.id,
        deliveryPurposeLabel: purpose.label,
      });
    });
  });
  return tasks.length ? tasks : taskDefinitions.slice(0, 3);
}

function getTaskDefinitionForItem(item) {
  const base = taskDefinitionById(baseTaskIdForTask(item));
  if (!base) {
    return item ? {
      id: item.taskId,
      baseTaskId: item.baseTaskId || item.taskId,
      label: item.label,
      type: item.type,
      purpose: item.purpose,
      aspectRatio: item.aspectRatio || "1:1",
      deliveryPurposeId: item.deliveryPurposeId || "",
      deliveryPurposeLabel: item.deliveryPurposeLabel || "",
      prompt: item.prompt || "",
      role: item.role || "",
      sourceRiskNodeId: item.sourceRiskNodeId || "",
      supplementKind: item.supplementKind || "",
    } : null;
  }
  return {
    ...base,
    id: item.taskId,
    baseTaskId: item.baseTaskId || base.id,
    aspectRatio: item.aspectRatio || "1:1",
    deliveryPurposeId: item.deliveryPurposeId || "",
    deliveryPurposeLabel: item.deliveryPurposeLabel || "",
  };
}

function isSupplementalItem(item) {
  return item?.role === "supplemental" || item?.type === "supplemental_image" || Boolean(item?.sourceRiskNodeId);
}

function selectedDeliverySummary() {
  return selectedDeliverySummaryForSku(DEFAULT_SKU_ID);
}

function selectedDeliverySummaryForSku(skuId) {
  const tasks = getPlannedTaskDefinitionsForSku(skuId);
  return tasks.map((task) => `${task.label} ${task.aspectRatio}`).join("、");
}

const defaultNodes = {
  garment_library: { role: "garment_library", assetId: "garment", title: "服装库", type: "素材", x: 120, y: 230, width: 430, scale: 100, notes: "管理当前 SKU 的服装参考图，优先保证颜色、版型和结构还原。" },
  model_library: { role: "model_library", assetId: "model", title: "模特库", type: "素材", x: 120, y: 560, width: 430, scale: 100, notes: "管理当前 SKU 的模特参考图，用于约束人物气质、比例和出镜感觉。" },
  sku_strategy: { role: "sku_strategy", title: "SKU 视觉策略", type: "策略", x: 700, y: 320, width: 640, height: 560, scale: 100, notes: "集中配置平台、品类、风格和卖点，作为后续图片与视频任务的业务输入。" },
  tasks: { role: "tasks", title: "生图任务", type: "任务", x: 1480, y: 300, width: 860, height: 500, scale: 100, notes: "每张图片都是一个可审片、可改提示词、可迭代的任务。" },
  copywriting: { role: "copywriting", title: "文案生成", type: "文案", skuId: DEFAULT_SKU_ID, x: 2500, y: 300, width: 520, height: 460, scale: 100, notes: "读取当前平台任务列的图片、提示词和卖点，生成标题、卖点文案和种草短文。" },
  return_risk: { role: "return_risk", title: "退货风险提示", type: "风控", skuId: DEFAULT_SKU_ID, x: 3140, y: 300, width: 460, height: 420, scale: 100, notes: "读取当前平台任务列的图片、提示词和质检状态，提示退货风险和需要补齐的素材。" },
  supplemental_tasks: { role: "supplemental_tasks", title: "补图任务", type: "补图", skuId: DEFAULT_SKU_ID, sourceRiskNodeId: "return_risk", x: 3720, y: 300, width: 680, height: 420, scale: 100, notes: "根据退货风险建议自动生成的补充图片任务，可单张生成或本列生成。" },
};

function createEmptyReferenceAssets() {
  return Object.fromEntries(referenceAssetDefinitions.map((asset) => [asset.id, {
    id: asset.id,
    image: "",
    fileName: "",
    updatedAt: "",
  }]));
}

// 平台任务支持：底层继续复用 skuId，实际含义是同一 SKU 的不同平台/渠道任务列。
// skus[0]（DEFAULT_SKU_ID）镜像旧版单 SKU 的 DOM input，保证向后兼容。
function createSkuRecord(id, overrides = {}) {
  return {
    id,
    label: overrides.label || "SKU",
    platform: overrides.platform || "douyin",
    category: overrides.category || "dress",
    customCategory: overrides.customCategory || "",
    style: overrides.style || "commute",
    customStyle: overrides.customStyle || "",
    sellingPoints: overrides.sellingPoints || "显瘦、垂感",
    deliveryPurposes: Array.isArray(overrides.deliveryPurposes) ? overrides.deliveryPurposes : [...defaultDeliveryPurposes],
    garment: overrides.garment || "",
    garmentFileName: overrides.garmentFileName || "",
    model: overrides.model || "",
    modelFileName: overrides.modelFileName || "",
  };
}

// 把旧版 DOM input 的单 SKU 同步进 skus[0]（默认 SKU 的真值仍以 DOM input 为准）。
function syncDefaultSkuFromDom() {
  const sku = state.skus.find((entry) => entry.id === DEFAULT_SKU_ID);
  if (!sku) return;
  sku.platform = els.platform.value;
  sku.category = els.category.value;
  sku.customCategory = els.customCategory.value;
  sku.style = els.style.value;
  sku.customStyle = els.customStyle.value;
  sku.sellingPoints = els.sellingPoints.value;
  sku.deliveryPurposes = [...(state.deliveryPurposes || defaultDeliveryPurposes)];
  sku.garment = getReferenceImage("garment");
  sku.model = getReferenceImage("model");
}

function ensureSkus() {
  if (!Array.isArray(state.skus) || !state.skus.length) {
    state.skus = [createSkuRecord(DEFAULT_SKU_ID, { label: "SKU 1" })];
  }
  if (!state.activeSkuId || !state.skus.some((sku) => sku.id === state.activeSkuId)) {
    state.activeSkuId = state.skus[0].id;
  }
  return state.skus;
}

function getSku(skuId) {
  ensureSkus();
  return state.skus.find((sku) => sku.id === skuId) || state.skus[0];
}

function activeSku() {
  return getSku(state.activeSkuId);
}

function nextSkuCounterFromSkus(skus = state.skus) {
  const maxId = (Array.isArray(skus) ? skus : [])
    .map((sku) => String(sku?.id || "").match(/^sku_(\d+)$/)?.[1])
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value))
    .reduce((max, value) => Math.max(max, value), 1);
  return Math.max(2, maxId + 1);
}

async function setSkuReferenceAssetFromFile(skuId, assetId, file) {
  if (!file) return;
  if (!skuId || skuId === DEFAULT_SKU_ID) {
    await setReferenceAssetFromFile(assetId, file);
    return;
  }
  const sku = getSku(skuId);
  const image = await resizeImageFileToDataUrl(file);
  sku[assetId] = image;
  sku[`${assetId}FileName`] = file.name || `${assetId}-reference`;
  const libraryAsset = {
    id: assetId,
    image,
    fileName: sku[`${assetId}FileName`],
    updatedAt: new Date().toISOString(),
  };
  const saved = await persistAssetToFolder(assetId, libraryAsset);
  addAssetToLibrary(assetId, saved || libraryAsset);
  state.activeSkuId = skuId;
  refreshPrompts(false);
  render();
}

function clearSkuReferenceAsset(skuId, assetId) {
  if (!skuId || skuId === DEFAULT_SKU_ID) {
    clearReferenceAsset(assetId);
    return;
  }
  const sku = getSku(skuId);
  sku[assetId] = "";
  sku[`${assetId}FileName`] = "";
  state.activeSkuId = skuId;
  refreshPrompts(false);
  render();
}

function addNewPlatformTask() {
  ensureSkus();
  syncDefaultSkuFromDom();
  const n = state.skuCounter || nextSkuCounterFromSkus();
  state.skuCounter = n + 1;
  const id = `sku_${n}`;
  const selectedPurposeId = selectedDeliveryPurposes()[0] || defaultDeliveryPurposes[0];
  const purpose = deliveryPurposeDefinitions.find((item) => item.id === selectedPurposeId) || deliveryPurposeDefinitions[0];
  const platformKey = purpose.platformKey || els.platform.value;
  const platformLabel = platformNames[platformKey] || platformNames[els.platform.value] || "平台";
  const taskLabel = purpose.label || `${platformLabel}任务`;
  state.skus.push(createSkuRecord(id, {
    label: taskLabel,
    platform: platformKey,
    category: els.category.value,
    customCategory: els.customCategory.value,
    style: els.style.value,
    customStyle: els.customStyle.value,
    sellingPoints: els.sellingPoints.value,
    deliveryPurposes: [selectedPurposeId],
  }));
  const taskNodes = Object.entries(state.nodes || {})
    .filter(([, current]) => current?.role === "tasks")
    .map(([nodeId, current]) => ({ nodeId, node: current }));
  const anchor = state.nodes.tasks || taskNodes[0]?.node || defaultNodes.tasks;
  const bottommost = taskNodes
    .sort((a, b) => ((b.node.y || 0) + (b.node.height || 0)) - ((a.node.y || 0) + (a.node.height || 0)))[0]?.node;
  const newNodeId = `tasks_${state.nodeCounter++}`;
  state.nodes[newNodeId] = {
    role: "tasks",
    skuId: id,
    title: `生图任务 · ${taskLabel}`,
    type: "任务",
    x: bottommost?.x || anchor.x || defaultNodes.tasks.x,
    y: (bottommost?.y || anchor.y || defaultNodes.tasks.y) + (bottommost?.height || anchor.height || defaultNodes.tasks.height) + 90,
    width: bottommost?.width || anchor.width || defaultNodes.tasks.width,
    height: bottommost?.height || anchor.height || defaultNodes.tasks.height,
    scale: 100,
    notes: `${taskLabel}的平台生图任务，共用前面的服装库和模特库。`,
  };
  if (!activeConnections().some(([from, to]) => from === "sku_strategy" && to === newNodeId)) {
    state.extraConnections.push(["sku_strategy", newNodeId, "secondary"]);
  }
  getPlannedTaskDefinitionsForSku(id).forEach((task, index) => {
    state.items.push(createItem(task, index, id));
  });
  ensureWorkflowReviewChain(id);
  state.activeSkuId = id;
  state.selectedNodeId = newNodeId;
  state.selectedNodeIds = [newNodeId];
  state.selectedId = state.items.find((item) => item.skuId === id)?.uid || null;
  render();
}

function createEmptyAssetLibrary() {
  return Object.fromEntries(referenceAssetDefinitions.map((asset) => [asset.id, []]));
}

function createEmptyQualityChecks() {
  return Object.fromEntries(
    qualityCheckGroups.flatMap((group) => group.checks.map(([id]) => [id, false])),
  );
}

function normalizeQualityChecks(checks) {
  return {
    ...createEmptyQualityChecks(),
    ...(checks && typeof checks === "object" ? checks : {}),
  };
}

function normalizeImageAssetNode(node) {
  if (!node || node.role !== "image_asset") return node;
  node.title ||= "视频节点";
  node.type ||= "视频准备";
  node.width = Math.max(520, Number(node.width) || 560);
  node.scale ||= 100;
  node.notes ||= "从生图任务拖出的图片素材，可继续规划图生视频提示词。";
  node.imageUrl ||= "";
  node.sourceItemUid ||= "";
  node.sourceTaskId ||= "";
  node.sourceLabel ||= "生成图";
  node.sourceVersion ||= "";
  node.sourceFilePath ||= "";
  node.videoPrompt ||= suggestedVideoPromptForAsset(node);
  node.videoMode ||= "multimodal";
  node.videoRatio ||= "9:16";
  node.videoDuration ||= "5s";
  node.videoProvider ||= "kling";
  node.videoModel ||= "kling-v1-6";
  node.videoResolution ||= "720p";
  node.videoEndFrame ||= "";
  node.videoEndFrameFileName ||= "";
  node.videoStatus ||= "idle";
  node.videoSubmitId ||= "";
  node.videoUrl ||= "";
  node.videoFilePath ||= "";
  node.videoError ||= "";
  node.videoOutputDir ||= "";
  node.linkedVideoNodeId ||= "";
  return node;
}

function normalizeVideoResultNode(node) {
  if (!node || node.role !== "video_result") return node;
  node.title ||= "视频结果";
  node.type ||= "输出";
  node.videoRatio ||= "9:16";
  node.width = videoResultWidthForRatio(node.videoRatio);
  node.scale ||= 100;
  node.notes ||= "视频生成后的结果节点。";
  node.sourceImageNodeId ||= "";
  node.videoStatus ||= "idle";
  node.videoSubmitId ||= "";
  node.videoUrl ||= "";
  node.videoFilePath ||= "";
  node.videoError ||= "";
  node.videoOutputDir ||= "";
  node.videoPrompt ||= "";
  node.videoMode ||= "multimodal";
  node.videoProvider ||= "kling";
  node.videoModel ||= "kling-v1-6";
  node.videoResolution ||= "720p";
  node.videoDuration ||= "5s";
  return node;
}

function refreshComputedQualityChecks(item) {
  if (!item) return;
  item.qualityChecks = normalizeQualityChecks(item.qualityChecks);
  const latest = latestCandidate(item);
  item.qualityChecks.has_candidate = Boolean(latest?.url);
  item.qualityChecks.selected_final = Boolean(item.selectedImage && latest?.url && item.selectedImage === latest.url);
}

const state = {
  projectId: createProjectId(),
  projectCreatedAt: new Date().toISOString(),
  zoom: DEFAULT_CANVAS_ZOOM,
  panX: 24,
  panY: 24,
  selectedNodeId: "sku_strategy",
  selectedNodeIds: ["sku_strategy"],
  selectedId: null,
  deliveryPurposes: [...defaultDeliveryPurposes],
  uploadedImage: "",
  skus: [createSkuRecord(DEFAULT_SKU_ID, { label: "SKU 1" })],
  activeSkuId: DEFAULT_SKU_ID,
  skuCounter: 2,
  referenceAssets: createEmptyReferenceAssets(),
  assetLibrary: createEmptyAssetLibrary(),
  items: [],
  nodes: structuredClone(defaultNodes),
  extraConnections: [],
  nodeCounter: 1,
  pendingAddPosition: null,
  pendingAddSource: null,
  tempConnection: null,
  lightbox: {
    images: [],
    index: 0,
    itemUid: null,
  },
  suppressNextViewportClick: false,
  batch: {
    running: false,
    current: 0,
    total: 0,
    success: 0,
    failed: 0,
    message: "",
    exporting: false,
  },
  queuePanelOpen: false,
  railTool: null,
  batchReview: {
    open: false,
    selectedUids: [],
  },
  compare: {
    itemUid: null,
    leftIndex: 0,
    rightIndex: 1,
  },
  assetPicker: {
    open: false,
    assetId: null,
  },
  rightPanelCollapsed: false,
};

const IMAGE_REQUEST_TIMEOUT_MS = 240_000;

const els = {
  appShell: document.querySelector(".app-shell"),
  platform: document.querySelector("#platform"),
  category: document.querySelector("#category"),
  customCategory: document.querySelector("#customCategory"),
  style: document.querySelector("#style"),
  customStyle: document.querySelector("#customStyle"),
  sellingPoints: document.querySelector("#sellingPoints"),
  imageUpload: document.querySelector("#imageUpload"),
  modelImageUpload: document.querySelector("#modelImageUpload"),
  taskButtons: document.querySelector("#taskButtons"),
  nodeButtons: document.querySelector("#nodeButtons"),
  canvasNodeButtons: document.querySelector("#canvasNodeButtons"),
  canvasTitle: document.querySelector("#canvasTitle"),
  planButton: document.querySelector("#planButton"),
  canvasTaskButtons: document.querySelector("#canvasTaskButtons"),
  viewport: document.querySelector("#viewport"),
  stage: document.querySelector("#stage"),
  artboard: document.querySelector("#artboard"),
  workflowCanvas: document.querySelector("#workflowCanvas"),
  connectionLayer: document.querySelector("#connectionLayer"),
  nodeLayer: document.querySelector("#nodeLayer"),
  selectionMarquee: document.querySelector("#selectionMarquee"),
  canvasAddPopover: document.querySelector("#canvasAddPopover"),
  closeCanvasPopover: document.querySelector("#closeCanvasPopover"),
  zoomValue: document.querySelector("#zoomValue"),
  selectionValue: document.querySelector("#selectionValue"),
  zoomOut: document.querySelector("#zoomOut"),
  zoomReset: document.querySelector("#zoomReset"),
  zoomIn: document.querySelector("#zoomIn"),
  fitBoard: document.querySelector("#fitBoard"),
  emptyInspector: document.querySelector("#emptyInspector"),
  inspector: document.querySelector("#inspector"),
  batchRunStatus: document.querySelector("#batchRunStatus"),
  batchProgress: document.querySelector("#batchProgress"),
  queueToggleButton: document.querySelector("#queueToggleButton"),
  panelToggleButton: document.querySelector("#panelToggleButton"),
  retryFailedButton: document.querySelector("#retryFailedButton"),
  projectSaveStatus: document.querySelector("#projectSaveStatus"),
  batchReviewButton: document.querySelector("#batchReviewButton"),
  batchGenerateButton: document.querySelector("#batchGenerateButton"),
  exportZipButton: document.querySelector("#exportZipButton"),
  saveProjectButton: document.querySelector("#saveProjectButton"),
  loadProjectButton: document.querySelector("#loadProjectButton"),
  projectFileInput: document.querySelector("#projectFileInput"),
  overviewTitle: document.querySelector("#overviewTitle"),
  overviewSubtitle: document.querySelector("#overviewSubtitle"),
  overviewSkuMeta: document.querySelector("#overviewSkuMeta"),
  overviewAssetStatus: document.querySelector("#overviewAssetStatus"),
  overviewTaskProgress: document.querySelector("#overviewTaskProgress"),
  overviewNextAction: document.querySelector("#overviewNextAction"),
  itemScale: document.querySelector("#itemScale"),
  statusControl: document.querySelector("#statusControl"),
  itemStatus: document.querySelector("#itemStatus"),
  aspectControl: document.querySelector("#aspectControl"),
  itemAspectRatio: document.querySelector("#itemAspectRatio"),
  promptTitle: document.querySelector("#promptTitle"),
  promptText: document.querySelector("#promptText"),
  copyPrompt: document.querySelector("#copyPrompt"),
  deleteSelected: document.querySelector("#deleteSelected"),
  generateButton: document.querySelector("#generateButton"),
  resultPreview: document.querySelector("#resultPreview"),
  railAddButton: document.querySelector("#railAddButton"),
  railAddZone: document.querySelector(".rail-add-zone"),
  railProjectsButton: document.querySelector("#railProjectsButton"),
  railAssetsButton: document.querySelector("#railAssetsButton"),
  railHistoryButton: document.querySelector("#railHistoryButton"),
  railToolPanel: document.querySelector("#railToolPanel"),
  railToolEyebrow: document.querySelector("#railToolEyebrow"),
  railToolTitle: document.querySelector("#railToolTitle"),
  railToolBody: document.querySelector("#railToolBody"),
  closeRailToolPanel: document.querySelector("#closeRailToolPanel"),
  feedbackText: document.querySelector("#feedbackText"),
  approveButton: document.querySelector("#approveButton"),
  reviseButton: document.querySelector("#reviseButton"),
  versionLog: document.querySelector("#versionLog"),
  qualityPanel: document.querySelector("#qualityPanel"),
  exportTree: document.querySelector("#exportTree"),
  runToast: document.querySelector("#runToast"),
  imageLightbox: document.querySelector("#imageLightbox"),
  lightboxImage: document.querySelector("#lightboxImage"),
  lightboxCaption: document.querySelector("#lightboxCaption"),
  lightboxPrev: document.querySelector("#lightboxPrev"),
  lightboxNext: document.querySelector("#lightboxNext"),
  lightboxApprove: document.querySelector("#lightboxApprove"),
  closeLightbox: document.querySelector("#closeLightbox"),
  versionCompareModal: document.querySelector("#versionCompareModal"),
  closeCompare: document.querySelector("#closeCompare"),
  compareTitle: document.querySelector("#compareTitle"),
  compareLeftSelect: document.querySelector("#compareLeftSelect"),
  compareRightSelect: document.querySelector("#compareRightSelect"),
  compareLeftImage: document.querySelector("#compareLeftImage"),
  compareRightImage: document.querySelector("#compareRightImage"),
  compareLeftCaption: document.querySelector("#compareLeftCaption"),
  compareRightCaption: document.querySelector("#compareRightCaption"),
  approveCompareLeft: document.querySelector("#approveCompareLeft"),
  approveCompareRight: document.querySelector("#approveCompareRight"),
  assetPickerModal: document.querySelector("#assetPickerModal"),
  assetPickerSubtitle: document.querySelector("#assetPickerSubtitle"),
  assetPickerTitle: document.querySelector("#assetPickerTitle"),
  assetPickerBody: document.querySelector("#assetPickerBody"),
  closeAssetPicker: document.querySelector("#closeAssetPicker"),
  batchReviewModal: document.querySelector("#batchReviewModal"),
  closeBatchReview: document.querySelector("#closeBatchReview"),
  batchReviewSummary: document.querySelector("#batchReviewSummary"),
  batchReviewGrid: document.querySelector("#batchReviewGrid"),
  batchReviewSelection: document.querySelector("#batchReviewSelection"),
  selectPendingReview: document.querySelector("#selectPendingReview"),
  selectAllReview: document.querySelector("#selectAllReview"),
  clearBatchReview: document.querySelector("#clearBatchReview"),
  batchApproveButton: document.querySelector("#batchApproveButton"),
};

function setSelectedNode(nodeId, append = false) {
  if (!nodeId || !state.nodes[nodeId]) {
    state.selectedNodeId = null;
    state.selectedNodeIds = [];
    state.selectedId = null;
    return;
  }
  state.selectedId = null;
  if (append) {
    const exists = state.selectedNodeIds.includes(nodeId);
    state.selectedNodeIds = exists
      ? state.selectedNodeIds.filter((id) => id !== nodeId)
      : [...state.selectedNodeIds, nodeId];
    state.selectedNodeId = state.selectedNodeIds.at(-1) || null;
    return;
  }
  state.selectedNodeId = nodeId;
  state.selectedNodeIds = [nodeId];
}

function clearSelection() {
  state.selectedNodeId = null;
  state.selectedNodeIds = [];
  state.selectedId = null;
}

function closeCanvasPopover() {
  state.pendingAddPosition = null;
  state.pendingAddSource = null;
  els.canvasAddPopover.classList.add("hidden");
}

function viewportPointToCanvas(clientX, clientY) {
  const rect = els.viewport.getBoundingClientRect();
  return {
    x: (clientX - rect.left - state.panX) / state.zoom,
    y: (clientY - rect.top - state.panY) / state.zoom,
  };
}

function getSelectedCategoryLabel() {
  if (els.category.value === "custom") return els.customCategory?.value.trim() || "自定义品类";
  return categoryNames[els.category.value] || els.category.value;
}

function getSelectedStyleLabel() {
  if (els.style.value === "custom") return els.customStyle?.value.trim() || "自定义风格";
  return styleNames[els.style.value] || els.style.value;
}

function getCategoryKey() {
  if (els.category.value !== "custom") return els.category.value;
  return `custom-${safeFileName(els.customCategory?.value || "category").toLowerCase()}`;
}

function getStyleKey() {
  if (els.style.value !== "custom") return els.style.value;
  return `custom-${safeFileName(els.customStyle?.value || "style").toLowerCase()}`;
}

function getSkuContext(skuId) {
  // 不传 skuId、或传默认 SKU 时，沿用旧逻辑读 DOM input（向后兼容）。
  if (skuId && skuId !== DEFAULT_SKU_ID) {
    const sku = getSku(skuId);
    if (sku && sku.id !== DEFAULT_SKU_ID) {
      return skuContextFromRecord(sku);
    }
  }
  return {
    platform: platformNames[els.platform.value],
    platformKey: els.platform.value,
    category: getSelectedCategoryLabel(),
    categoryKey: getCategoryKey(),
    categoryMode: els.category.value === "custom" ? "custom" : "preset",
    style: getSelectedStyleLabel(),
    styleKey: getStyleKey(),
    styleMode: els.style.value === "custom" ? "custom" : "preset",
    sellingPoints: els.sellingPoints.value.trim() || "显瘦、垂感",
  };
}

function skuContextFromRecord(sku) {
  const categoryCustom = sku.category === "custom";
  const styleCustom = sku.style === "custom";
  const categoryLabel = categoryCustom ? (sku.customCategory?.trim() || "自定义品类") : (categoryNames[sku.category] || sku.category);
  const styleLabel = styleCustom ? (sku.customStyle?.trim() || "自定义风格") : (styleNames[sku.style] || sku.style);
  return {
    platform: platformNames[sku.platform] || sku.platform,
    platformKey: sku.platform,
    category: categoryLabel,
    categoryKey: categoryCustom ? `custom-${safeFileName(sku.customCategory || "category").toLowerCase()}` : sku.category,
    categoryMode: categoryCustom ? "custom" : "preset",
    style: styleLabel,
    styleKey: styleCustom ? `custom-${safeFileName(sku.customStyle || "style").toLowerCase()}` : sku.style,
    styleMode: styleCustom ? "custom" : "preset",
    sellingPoints: (sku.sellingPoints || "").trim() || "显瘦、垂感",
  };
}

// 参考素材是整条工作流共享的；不同平台任务只改变平台、规格和提示词。
function getReferenceImageForSku(skuId, assetId) {
  return getReferenceImage(assetId);
}

function referenceAssetPayloadForSku(skuId) {
  return referenceAssetPayload();
}

function getReferenceAsset(assetId) {
  state.referenceAssets ||= createEmptyReferenceAssets();
  if (!state.referenceAssets[assetId]) {
    state.referenceAssets[assetId] = { id: assetId, image: "", fileName: "", updatedAt: "" };
  }
  return state.referenceAssets[assetId];
}

function getReferenceImage(assetId) {
  return getReferenceAsset(assetId).image || "";
}

function hasGarmentReference() {
  return Boolean(getReferenceImage("garment"));
}

function activeReferenceAssets() {
  return referenceAssetDefinitions
    .map((definition) => ({ ...definition, ...getReferenceAsset(definition.id) }))
    .filter((asset) => Boolean(asset.image));
}

function normalizeAssetLibrary(savedLibrary) {
  const library = createEmptyAssetLibrary();
  if (savedLibrary && typeof savedLibrary === "object") {
    referenceAssetDefinitions.forEach((definition) => {
      const entries = Array.isArray(savedLibrary[definition.id]) ? savedLibrary[definition.id] : [];
      library[definition.id] = entries
        .filter((entry) => typeof entry?.image === "string" && entry.image)
        .map((entry, index) => ({
          id: typeof entry.id === "string" ? entry.id : `${definition.id}_${index + 1}`,
          label: typeof entry.label === "string" ? entry.label : `${definition.label} ${index + 1}`,
          note: typeof entry.note === "string" ? entry.note : "项目素材",
          image: entry.image,
          fileName: typeof entry.fileName === "string" ? entry.fileName : "",
          addedAt: typeof entry.addedAt === "string" ? entry.addedAt : "",
          source: typeof entry.source === "string" ? entry.source : "project",
        }));
    });
  }
  return library;
}

function addAssetToLibrary(assetId, asset) {
  if (!asset?.image) return;
  state.assetLibrary = normalizeAssetLibrary(state.assetLibrary);
  const entries = state.assetLibrary[assetId] || [];
  const exists = entries.some((entry) => entry.image === asset.image);
  if (!exists) {
    entries.unshift({
      id: `${assetId}_${Date.now()}`,
      label: asset.fileName || `${referenceAssetDefinitions.find((definition) => definition.id === assetId)?.label || "素材"} ${entries.length + 1}`,
      note: "当前项目上传",
      image: asset.image,
      fileName: asset.fileName || "",
      addedAt: new Date().toISOString(),
      source: "project",
    });
  }
  state.assetLibrary[assetId] = entries.slice(0, 24);
}

async function apiJson(endpoint, options = {}) {
  const response = await fetch(endpoint, options);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `请求失败：HTTP ${response.status}`);
  }
  return payload;
}

async function refreshAssetLibraryFromFolder(assetId) {
  if (!assetId) return [];
  try {
    const payload = await apiJson(`/api/assets/list?assetId=${encodeURIComponent(assetId)}`);
    const folderEntries = normalizeAssetLibrary({ [assetId]: payload.entries || [] })[assetId] || [];
    state.assetLibrary = normalizeAssetLibrary(state.assetLibrary);
    const projectEntries = (state.assetLibrary[assetId] || []).filter((entry) => entry.source !== "folder");
    state.assetLibrary[assetId] = [...folderEntries, ...projectEntries].slice(0, 80);
    saveState();
    return folderEntries;
  } catch (error) {
    console.warn("读取本地素材库失败", error);
    return [];
  }
}

async function persistAssetToFolder(assetId, asset) {
  if (!asset?.image) return null;
  try {
    const payload = await apiJson("/api/assets/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assetId,
        image: asset.image,
        fileName: asset.fileName || asset.label || `${assetId}-asset`,
      }),
    });
    return payload.entry || null;
  } catch (error) {
    console.warn("保存本地素材库失败", error);
    return null;
  }
}

async function addFilesToAssetLibrary(assetId, files) {
  const imageFiles = Array.from(files || []).filter((file) => file?.type?.startsWith("image/"));
  if (!assetId || imageFiles.length === 0) return 0;
  for (const file of imageFiles) {
    const image = await resizeImageFileToDataUrl(file);
    const asset = {
      image,
      fileName: file.name || `${assetId}-asset`,
      note: "素材库上传",
    };
    const saved = await persistAssetToFolder(assetId, asset);
    addAssetToLibrary(assetId, saved || asset);
  }
  await refreshAssetLibraryFromFolder(assetId);
  saveState();
  renderAssetPicker();
  renderRailToolPanel();
  return imageFiles.length;
}

function assetLibraryEntries(assetId) {
  state.assetLibrary = normalizeAssetLibrary(state.assetLibrary);
  const active = getReferenceAsset(assetId);
  const activeEntry = active.image
    ? [{
        id: `${assetId}_current`,
        label: `当前${referenceAssetDefinitions.find((definition) => definition.id === assetId)?.label || "素材"}`,
        note: active.fileName || "当前参考素材",
        image: active.image,
        fileName: active.fileName,
        source: "current",
      }]
    : [];
  const seen = new Set();
  return [...activeEntry, ...(state.assetLibrary[assetId] || []), ...(defaultAssetLibrary[assetId] || [])]
    .filter((entry) => {
      if (!entry.image || seen.has(entry.image)) return false;
      seen.add(entry.image);
      return true;
    });
}

async function deleteAssetFromLibrary(assetId, entryId) {
  state.assetLibrary = normalizeAssetLibrary(state.assetLibrary);
  const entries = state.assetLibrary[assetId] || [];
  const entry = entries.find((asset) => asset.id === entryId);
  if (!entry) return;
  if (entry.source === "folder") {
    try {
      await apiJson("/api/assets/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId, id: entry.id }),
      });
    } catch (error) {
      console.warn("删除本地素材失败", error);
    }
  }
  state.assetLibrary[assetId] = entries.filter((asset) => asset.id !== entryId);
  const active = getReferenceAsset(assetId);
  if (active.image && active.image === entry.image) {
    clearReferenceAsset(assetId);
  } else {
    saveState();
    renderAssetPicker();
    renderRailToolPanel();
  }
}

function generatedHistoryEntries() {
  return state.items.flatMap((item) => (item.candidates || [])
    .filter((candidate) => candidate.url)
    .map((candidate, index) => ({
      item,
      candidate,
      index,
      url: candidate.url,
      caption: `${item.label} · v${candidate.version || item.version} · 候选 ${index + 1}`,
    })))
    .sort((a, b) => String(b.candidate.createdAt || "").localeCompare(String(a.candidate.createdAt || "")));
}

function canvasNodeIdForItem(item) {
  if (!item) return "tasks";
  if (isSupplementalItem(item)) {
    const supplementalNodeEntry = supplementalNodeEntryForRiskNode(item.sourceRiskNodeId);
    if (supplementalNodeEntry?.[0]) return supplementalNodeEntry[0];
  }
  if (item.sourceTaskNodeId && state.nodes[item.sourceTaskNodeId]) return item.sourceTaskNodeId;
  const taskNodeEntry = taskNodeEntryForSku(item.skuId || DEFAULT_SKU_ID);
  return taskNodeEntry?.[0] || "tasks";
}

function itemsForSku(skuId = DEFAULT_SKU_ID) {
  const normalizedSkuId = skuId || DEFAULT_SKU_ID;
  return state.items.filter((item) => (item.skuId || DEFAULT_SKU_ID) === normalizedSkuId);
}

function taskNodeEntryForSku(skuId = DEFAULT_SKU_ID) {
  const normalizedSkuId = skuId || DEFAULT_SKU_ID;
  return Object.entries(state.nodes || {})
    .find(([, node]) => node?.role === "tasks" && (node.skuId || DEFAULT_SKU_ID) === normalizedSkuId)
    || ["tasks", state.nodes.tasks];
}

function downstreamNodeEntryForSku(skuId, role) {
  const normalizedSkuId = skuId || DEFAULT_SKU_ID;
  const entries = Object.entries(state.nodes || {}).filter(([, node]) => node?.role === role);
  return entries
    .find(([nodeId]) => resolveWorkflowSourceForNode(nodeId).skuId === normalizedSkuId)
    || entries.find(([, node]) => (node.skuId || DEFAULT_SKU_ID) === normalizedSkuId)
    || null;
}

function fallbackWorkflowSourceForNode(node) {
  return {
    skuId: node?.skuId || state.activeSkuId || DEFAULT_SKU_ID,
    sourceNodeId: "",
    sourceNodeTitle: "",
  };
}

function resolveWorkflowSourceForNode(nodeId, visited = new Set()) {
  const node = state.nodes?.[nodeId];
  if (!node) return fallbackWorkflowSourceForNode(node);
  if (visited.has(nodeId)) return fallbackWorkflowSourceForNode(node);
  visited.add(nodeId);

  const incoming = activeConnections()
    .filter(([, to]) => to === nodeId)
    .map(([from]) => [from, state.nodes[from]])
    .filter(([, sourceNode]) => sourceNode);
  const taskSource = incoming.find(([, sourceNode]) => sourceNode.role === "tasks");
  if (taskSource) {
    const [sourceNodeId, sourceNode] = taskSource;
    const sourceSkuId = sourceNode.skuId || DEFAULT_SKU_ID;
    const sourceCtx = getSkuContext(sourceSkuId);
    return {
      skuId: sourceSkuId,
      sourceNodeId,
      sourceNodeTitle: `${sourceNode.title || "生图任务"} · ${sourceCtx.platform || sourceSkuId}`,
    };
  }

  const chainedSource = incoming.find(([, sourceNode]) => ["copywriting", "return_risk"].includes(sourceNode.role));
  if (chainedSource) {
    const resolved = resolveWorkflowSourceForNode(chainedSource[0], visited);
    if (resolved?.skuId) return resolved;
  }

  return fallbackWorkflowSourceForNode(node);
}

function buildTextGenerationContextForNode(nodeId) {
  const node = state.nodes?.[nodeId];
  const source = resolveWorkflowSourceForNode(nodeId);
  const workflow = buildTextGenerationContext(source.skuId);
  workflow.sourceNodeId = source.sourceNodeId;
  workflow.sourceNodeTitle = source.sourceNodeTitle;
  if (node && workflow.skuId) node.skuId = workflow.skuId;
  return workflow;
}

function normalizeSupplementalTasksNode(node) {
  if (!node || node.role !== "supplemental_tasks") return node;
  node.title ||= "补图任务";
  node.type ||= "补图";
  node.width = Math.max(560, Number(node.width) || 680);
  node.height = Math.max(360, Number(node.height) || 420);
  node.scale ||= 100;
  node.notes ||= "根据退货风险建议自动生成的补充图片任务，可单张生成或本列生成。";
  node.sourceRiskNodeId ||= "";
  node.skuId ||= state.activeSkuId || DEFAULT_SKU_ID;
  return node;
}

function supplementalNodeEntryForRiskNode(riskNodeId) {
  return Object.entries(state.nodes || {})
    .find(([, node]) => node?.role === "supplemental_tasks" && node.sourceRiskNodeId === riskNodeId)
    || null;
}

function resolveSupplementalRiskSourceForNode(nodeId) {
  const node = state.nodes?.[nodeId];
  if (!node) return null;
  if (node.sourceRiskNodeId && state.nodes[node.sourceRiskNodeId]?.role === "return_risk") {
    return node.sourceRiskNodeId;
  }
  const incomingRisk = activeConnections()
    .find(([from, to]) => to === nodeId && state.nodes[from]?.role === "return_risk");
  return incomingRisk?.[0] || null;
}

function riskSuggestionTexts(data = {}) {
  const risks = Array.isArray(data.risks) ? data.risks : [];
  return [
    ...(Array.isArray(data.missingVisuals) ? data.missingVisuals : []),
    ...risks.flatMap((risk) => [risk.point, risk.reason, risk.action, risk.relatedTask]),
    ...(Array.isArray(data.promptGuards) ? data.promptGuards : []),
    data.summary,
    data.note,
  ]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
}

function evidenceForSupplementBlueprint(blueprint, data = {}) {
  const texts = riskSuggestionTexts(data);
  const matched = texts.filter((text) => blueprint.keywords.some((keyword) => text.includes(keyword)));
  return (matched.length ? matched : texts).slice(0, 3);
}

function buildSupplementalPrompt(blueprint, { riskNodeId, skuId, evidence }) {
  const ctx = getSkuContext(skuId);
  const references = describeReferenceInputs(skuId);
  const evidenceText = evidence.length ? evidence.join("；") : "当前图片包仍有购买预期说明不足的风险。";
  const specificDirections = {
    size_fit: [
      "画面重点展示真实上身比例、腰线、长度、袖长、裙摆/下摆位置和模特身高尺码参考。",
      "可以做成真人上身说明图或详情页模块图，但不要生成乱码文字；如需要文字区域，保留干净留白或使用短标签式排版。",
    ],
    fabric_detail: [
      "画面重点展示面料纹理、厚薄、垂感、领口、袖口、下摆、拉链、纽扣等能降低材质落差的细节。",
      "优先使用近景或局部放大构图，细节必须来自参考服装，不要编造不存在的结构、Logo 或装饰。",
    ],
    side_back_fit: [
      "画面重点补充侧面、背面、裙摆/下摆、腰线和整体轮廓，让用户理解正面图看不到的版型。",
      "模特姿态自然克制，可以轻微转身或侧身站立，商品始终清楚完整，不要裁掉关键部位。",
    ],
  }[blueprint.kind] || [];
  return [
    `为${ctx.platform}${ctx.category}生成一张${blueprint.label}。`,
    `目标画面比例为${blueprint.aspectRatio}，这是退货风险分析后的补充图片任务，不是重新设计主图。`,
    `风险依据：${evidenceText}`,
    `运营目的：${blueprint.purpose}`,
    ...specificDirections,
    `${references}必须保持服装参考图的原始颜色、廓形、长度、领口、袖型、腰线、下摆、图案和面料质感。`,
    `画面风格保持${ctx.style}，突出${ctx.sellingPoints}，背景和模特只服务于说明商品。`,
    "避免水印、乱码、错误 Logo、额外配饰、夸大营销字、肢体变形、服装细节变形和参考图中不存在的设计。",
  ].join("\n");
}

function supplementalTaskDefinitionsForRiskNode(riskNodeId) {
  const riskNode = state.nodes?.[riskNodeId];
  if (!riskNode || riskNode.role !== "return_risk") return [];
  const source = resolveWorkflowSourceForNode(riskNodeId);
  const skuId = source.skuId || riskNode.skuId || DEFAULT_SKU_ID;
  const nodeSegment = safeFileName(riskNodeId).toLowerCase();
  return supplementalTaskBlueprints.slice(0, 3).map((blueprint) => {
    const evidence = evidenceForSupplementBlueprint(blueprint, riskNode.riskData || {});
    return {
      id: `${blueprint.id}_${nodeSegment}`,
      baseTaskId: blueprint.id,
      label: blueprint.label,
      type: "supplemental_image",
      role: "supplemental",
      purpose: blueprint.purpose,
      aspectRatio: blueprint.aspectRatio,
      deliveryPurposeId: "risk_supplement",
      deliveryPurposeLabel: "风险补图",
      sourceRiskNodeId: riskNodeId,
      sourceTaskNodeId: source.sourceNodeId || "",
      supplementKind: blueprint.kind,
      riskPoint: evidence[0] || blueprint.label,
      riskAction: evidence.join("；"),
      prompt: buildSupplementalPrompt(blueprint, { riskNodeId, skuId, evidence }),
    };
  });
}

function upsertSupplementalItemsForRiskNode(riskNodeId) {
  const definitions = supplementalTaskDefinitionsForRiskNode(riskNodeId);
  const riskNode = state.nodes?.[riskNodeId];
  const source = resolveWorkflowSourceForNode(riskNodeId);
  const skuId = source.skuId || riskNode?.skuId || DEFAULT_SKU_ID;
  const existing = state.items.filter((item) => item.sourceRiskNodeId === riskNodeId);
  const existingByKind = new Map(existing.map((item) => [item.supplementKind || item.taskId, item]));
  const items = definitions.map((definition, index) => {
    const previous = existingByKind.get(definition.supplementKind);
    if (previous) {
      previous.skuId = skuId;
      previous.taskId = definition.id;
      previous.baseTaskId = definition.baseTaskId;
      previous.label = definition.label;
      previous.type = definition.type;
      previous.role = "supplemental";
      previous.purpose ||= definition.purpose;
      previous.aspectRatio ||= definition.aspectRatio;
      previous.deliveryPurposeId = definition.deliveryPurposeId;
      previous.deliveryPurposeLabel = definition.deliveryPurposeLabel;
      previous.sourceRiskNodeId = riskNodeId;
      previous.sourceTaskNodeId = definition.sourceTaskNodeId;
      previous.supplementKind = definition.supplementKind;
      previous.riskPoint = definition.riskPoint;
      previous.riskAction = definition.riskAction;
      if (!previous.promptEdited && !latestCandidate(previous)) {
        previous.prompt = definition.prompt;
      }
      previous.candidates ||= [];
      previous.log ||= [];
      previous.qualityChecks = normalizeQualityChecks(previous.qualityChecks);
      return previous;
    }
    const item = createItem(definition, state.items.length + index, skuId);
    item.prompt = definition.prompt;
    item.promptEdited = false;
    item.log.push({
      title: `${definition.label} 已由退货风险生成`,
      body: definition.riskAction || "用于补齐当前图片包的购买预期信息。",
    });
    return item;
  });
  const itemSet = new Set(items.map((item) => item.uid));
  state.items = [
    ...state.items.filter((item) => item.sourceRiskNodeId !== riskNodeId || itemSet.has(item.uid)),
    ...items.filter((item) => !state.items.includes(item)),
  ];
  return items;
}

function ensureSupplementalTasksNode(riskNodeId) {
  const riskNode = state.nodes?.[riskNodeId];
  if (!riskNode || riskNode.role !== "return_risk") return null;
  const existing = supplementalNodeEntryForRiskNode(riskNodeId);
  if (existing) {
    normalizeSupplementalTasksNode(existing[1]);
    alignSupplementalNodeWithRisk(existing[0], riskNodeId);
    ensureWorkflowConnection(riskNodeId, existing[0]);
    return existing[0];
  }
  const source = resolveWorkflowSourceForNode(riskNodeId);
  const nodeId = `supplemental_tasks_${state.nodeCounter++}`;
  state.nodes[nodeId] = normalizeSupplementalTasksNode({
    role: "supplemental_tasks",
    title: "补图任务",
    type: "补图",
    skuId: source.skuId || riskNode.skuId || DEFAULT_SKU_ID,
    sourceRiskNodeId: riskNodeId,
    x: riskNode.x + (riskNode.width || defaultNodes.return_risk.width) + 120,
    y: riskNode.y,
    width: 680,
    height: 420,
    scale: 100,
    notes: "根据退货风险建议自动生成的补充图片任务，可单张生成或本列生成。",
  });
  ensureWorkflowConnection(riskNodeId, nodeId);
  return nodeId;
}

function alignSupplementalNodeWithRisk(nodeId, riskNodeId) {
  const node = state.nodes?.[nodeId];
  const riskNode = state.nodes?.[riskNodeId];
  if (!node || node.role !== "supplemental_tasks" || !riskNode || riskNode.role !== "return_risk") return false;
  const nextX = (Number(riskNode.x) || 0) + (Number(riskNode.width) || defaultNodes.return_risk.width) + 120;
  const nextY = Number(riskNode.y) || defaultNodes.return_risk.y;
  const changed = node.x !== nextX || node.y !== nextY;
  node.x = nextX;
  node.y = nextY;
  return changed;
}

function alignSupplementalNodesWithRiskNodes() {
  let changed = false;
  Object.entries(state.nodes || {}).forEach(([nodeId, node]) => {
    if (node?.role !== "supplemental_tasks") return;
    const riskNodeId = resolveSupplementalRiskSourceForNode(nodeId);
    if (riskNodeId && alignSupplementalNodeWithRisk(nodeId, riskNodeId)) changed = true;
  });
  return changed;
}

function openSupplementalTasksFromRisk(riskNodeId) {
  const riskNode = state.nodes?.[riskNodeId];
  if (!riskNode || riskNode.role !== "return_risk") return;
  if (!riskNode.riskData) {
    showRunToast("请先完成风险分析", ["补图任务需要读取退货风险里的建议补图、风险动作和提示词约束。"]);
    return;
  }
  const items = upsertSupplementalItemsForRiskNode(riskNodeId);
  const nodeId = ensureSupplementalTasksNode(riskNodeId);
  state.activeSkuId = state.nodes[nodeId]?.skuId || state.activeSkuId || DEFAULT_SKU_ID;
  state.selectedNodeId = nodeId;
  state.selectedNodeIds = [nodeId];
  state.selectedId = items[0]?.uid || null;
  render();
}

function taskCandidateSummary(item) {
  const latest = latestCandidate(item);
  const stats = qualityCheckStats(item);
  return {
    uid: item.uid,
    label: item.label,
    type: item.type,
    taskId: item.taskId,
    baseTaskId: item.baseTaskId || item.taskId,
    purpose: item.purpose,
    aspectRatio: item.aspectRatio || "1:1",
    deliveryPurposeLabel: item.deliveryPurposeLabel || "",
    status: item.status,
    version: item.version,
    hasImage: Boolean(latest?.url),
    imageUrl: latest?.url || "",
    imagePath: latest ? candidateStorageLabel(latest) : "",
    prompt: item.prompt || "",
    promptExcerpt: String(item.prompt || "").slice(0, 260),
    quality: {
      passed: stats.passed,
      total: stats.total,
      complete: stats.complete,
    },
  };
}

function buildTextGenerationContext(skuId = DEFAULT_SKU_ID) {
  const normalizedSkuId = skuId || DEFAULT_SKU_ID;
  const ctx = getSkuContext(normalizedSkuId);
  const tasks = itemsForSku(normalizedSkuId).map(taskCandidateSummary);
  const generatedTasks = tasks.filter((task) => task.hasImage);
  const approvedTasks = tasks.filter((task) => task.status === "approved");
  const missingTasks = tasks.filter((task) => !task.hasImage);
  return {
    skuId: normalizedSkuId,
    sku: ctx,
    deliveryPurposes: activeDeliveryPurposeDefinitionsForSku(normalizedSkuId).map((purpose) => ({
      id: purpose.id,
      label: purpose.label,
      summary: purpose.summary,
    })),
    deliverySummary: selectedDeliverySummaryForSku(normalizedSkuId),
    referenceStatus: referenceAssetDefinitions.map((definition) => ({
      id: definition.id,
      label: definition.label,
      required: Boolean(definition.required),
      hasImage: Boolean(getReferenceImageForSku(normalizedSkuId, definition.id)),
      fileName: normalizedSkuId === DEFAULT_SKU_ID
        ? getReferenceAsset(definition.id).fileName
        : getSku(normalizedSkuId)[`${definition.id}FileName`] || "",
    })),
    taskSummary: {
      total: tasks.length,
      generated: generatedTasks.length,
      approved: approvedTasks.length,
      missing: missingTasks.length,
    },
    tasks,
    generatedTasks,
    approvedTasks,
    missingTasks,
  };
}

function createDownstreamWorkflowNode(skuId, role) {
  const template = nodeTemplates.find((node) => node.role === role);
  if (!template) return null;
  const [taskNodeId, taskNode] = taskNodeEntryForSku(skuId);
  const copyEntry = downstreamNodeEntryForSku(skuId, "copywriting");
  const anchorNode = role === "return_risk" && copyEntry ? copyEntry[1] : taskNode || defaultNodes.tasks;
  const nodeId = `${role}_${state.nodeCounter++}`;
  state.nodes[nodeId] = {
    role,
    title: template.title,
    type: template.type,
    skuId: skuId || DEFAULT_SKU_ID,
    x: (anchorNode?.x || 0) + (anchorNode?.width || template.width) + 120,
    y: anchorNode?.y || taskNode?.y || defaultNodes.tasks.y,
    width: template.width,
    height: template.height,
    scale: 100,
    notes: role === "copywriting"
      ? "读取当前平台任务列的图片、提示词和卖点，生成标题、卖点文案和种草短文。"
      : "读取当前平台任务列的图片、提示词和质检状态，提示退货风险和需要补齐的素材。",
  };

  if (role === "copywriting" && taskNodeId) {
    ensureWorkflowConnection(taskNodeId, nodeId);
  }
  if (role === "return_risk") {
    const fromNodeId = copyEntry?.[0] || taskNodeId;
    if (fromNodeId) ensureWorkflowConnection(fromNodeId, nodeId);
  }
  return nodeId;
}

function ensureDownstreamWorkflowNode(skuId, role) {
  const normalizedSkuId = skuId || DEFAULT_SKU_ID;
  const existing = downstreamNodeEntryForSku(normalizedSkuId, role);
  return existing?.[0] || createDownstreamWorkflowNode(normalizedSkuId, role);
}

function ensureWorkflowReviewChain(skuId = DEFAULT_SKU_ID) {
  const normalizedSkuId = skuId || DEFAULT_SKU_ID;
  const copyNodeId = ensureDownstreamWorkflowNode(normalizedSkuId, "copywriting");
  const riskNodeId = ensureDownstreamWorkflowNode(normalizedSkuId, "return_risk");
  let supplementNodeId = null;
  if (riskNodeId) {
    supplementNodeId = ensureSupplementalTasksNode(riskNodeId);
  }
  return { copyNodeId, riskNodeId, supplementNodeId };
}

function ensureWorkflowReviewChainsForTaskNodes() {
  Object.values(state.nodes || {})
    .filter((node) => node?.role === "tasks" && !node.recoveredOnly)
    .forEach((node) => ensureWorkflowReviewChain(node.skuId || DEFAULT_SKU_ID));
}

async function openAndGenerateDownstreamNode(skuId, role) {
  const nodeId = ensureDownstreamWorkflowNode(skuId, role);
  if (!nodeId) return;
  state.activeSkuId = skuId || DEFAULT_SKU_ID;
  setSelectedNode(nodeId);
  render();
  if (role === "copywriting") {
    await generateCopyForNode(nodeId);
  } else if (role === "return_risk") {
    await generateReturnRiskForNode(nodeId);
  }
}

function candidateImageGroup(item) {
  return allCandidateImages(item).map((image) => ({
    ...image,
    itemUid: item.uid,
  }));
}

function referenceAssetPayload() {
  return activeReferenceAssets().map((asset) => ({
    id: asset.id,
    label: asset.label,
    purpose: asset.purpose,
    image: asset.image,
  }));
}

function referenceAssetStatusText() {
  const activeCount = activeReferenceAssets().length;
  if (!hasGarmentReference()) return "缺服装图";
  return activeCount > 1 ? `参考素材 ${activeCount} 张` : "服装图已上传";
}

function describeReferenceInputs(skuId = DEFAULT_SKU_ID) {
  const garmentImage = getReferenceImageForSku(skuId, "garment");
  const modelImage = getReferenceImageForSku(skuId, "model");
  const garment = garmentImage
    ? "已提供服装参考图，必须以它约束服装颜色、版型、长度和结构细节。"
    : "缺少服装参考图，生成前需要补充。";
  const model = modelImage
    ? "已提供模特参考图，尽量保持模特脸型、发型、身材比例、气质和出镜感觉。"
    : "未提供模特参考图，可生成默认电商模特。";
  return `${garment}${model}`;
}

async function setReferenceAssetFromFile(assetId, file) {
  if (!file) return;
  const asset = getReferenceAsset(assetId);
  asset.image = await resizeImageFileToDataUrl(file);
  asset.fileName = file.name || `${assetId}-reference`;
  asset.updatedAt = new Date().toISOString();
  const saved = await persistAssetToFolder(assetId, asset);
  addAssetToLibrary(assetId, saved || asset);
  if (assetId === "garment") {
    state.uploadedImage = asset.image;
  }
  refreshPrompts(false);
  render();
}

function setReferenceAssetFromLibrary(assetId, libraryAsset) {
  if (!libraryAsset?.image) return;
  const asset = getReferenceAsset(assetId);
  asset.image = libraryAsset.image;
  asset.fileName = libraryAsset.fileName || libraryAsset.label || `${assetId}-library`;
  asset.updatedAt = new Date().toISOString();
  if (libraryAsset.source !== "folder") addAssetToLibrary(assetId, asset);
  if (assetId === "garment") {
    state.uploadedImage = asset.image;
  }
  refreshPrompts(false);
  closeAssetPicker();
  render();
}

function clearReferenceAsset(assetId) {
  const asset = getReferenceAsset(assetId);
  asset.image = "";
  asset.fileName = "";
  asset.updatedAt = "";
  if (assetId === "garment") {
    state.uploadedImage = "";
  }
  refreshPrompts(false);
  render();
}

function resizeImageFileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("参考图读取失败"));
    reader.onload = () => {
      const original = String(reader.result || "");
      if (!original || file.type.includes("svg")) {
        resolve(original);
        return;
      }
      const image = new Image();
      image.onerror = () => resolve(original);
      image.onload = () => {
        const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
        if (!longestSide) {
          resolve(original);
          return;
        }
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        let targetSide = Math.min(MAX_REFERENCE_IMAGE_SIDE, longestSide);
        let quality = REFERENCE_IMAGE_QUALITY;
        let result = original;
        for (let attempt = 0; attempt < 4; attempt += 1) {
          const scale = Math.min(1, targetSide / longestSide);
          const width = Math.max(1, Math.round(image.naturalWidth * scale));
          const height = Math.max(1, Math.round(image.naturalHeight * scale));
          canvas.width = width;
          canvas.height = height;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(image, 0, 0, width, height);
          result = canvas.toDataURL("image/jpeg", quality);
          if (result.length <= MAX_REFERENCE_DATA_URL_LENGTH) break;
          targetSide = Math.max(900, Math.round(targetSide * 0.78));
          quality = Math.max(0.72, quality - 0.06);
        }
        resolve(result.length < original.length || original.length > MAX_REFERENCE_DATA_URL_LENGTH ? result : original);
      };
      image.src = original;
    };
    reader.readAsDataURL(file);
  });
}

function makePrompt(task, skuId) {
  const effectiveSkuId = skuId ?? task?.skuId ?? DEFAULT_SKU_ID;
  const ctx = getSkuContext(effectiveSkuId);
  const references = describeReferenceInputs(effectiveSkuId);
  const stable = `${references}必须保持服装参考图的原始色系、廓形、长度、领口、腰线、袖型、下摆和可见结构细节。`;
  const baseId = task.baseTaskId || task.id;
  const aspectRatio = task.aspectRatio || "1:1";
  if (task?.type === "supplemental_image" || String(baseId || "").startsWith("supplement_")) {
    return task.prompt || [
      `为${ctx.platform}${ctx.category}生成一张${task.label || "补充说明图"}。`,
      `目标画面比例为${aspectRatio}，用途是：${task.purpose || "补充当前图片包没有说明清楚的信息"}`,
      `${stable}`,
      "画面必须服务于降低购买误解，主体商品清楚，避免水印、乱码、错误 Logo、夸大文字和参考服装中不存在的细节。",
    ].join("\n");
  }
  const deliveryHint = task.deliveryPurposeLabel ? `平台任务是${task.deliveryPurposeLabel}，` : "";
  const ratioHint = `${deliveryHint}目标画面比例为${aspectRatio}，请按这个版位重新构图，不要简单裁切。人物全身、裙摆、袖口、鞋子和商品关键细节不能被裁掉。`;
  const prompts = {
    main: `为${ctx.platform}生成一张电商主图，主体是服装参考图中的${ctx.category}。${ratioHint}视觉目标是快速展示${ctx.style}风格和${ctx.sellingPoints}卖点。${stable}画面需要商品突出、移动端易读，适合商品卡或列表第一视觉。避免杂乱背景、文字、水印、服装细节变形、夸张摆拍或过度写真感。`,
    cover: `为${ctx.platform}生成一张移动端封面图，主体是服装参考图中的${ctx.category}。${ratioHint}封面需要第一眼看清穿搭和商品轮廓，适合信息流缩略图。突出${ctx.style}风格和${ctx.sellingPoints}，避免过多文字、水印、错误 Logo 和服装细节变化。${stable}`,
    clean: `为服装参考图中的${ctx.category}生成一张干净商品展示图。${ratioHint}使用白色或极简背景，商品居中，轮廓清晰，方便用户检查版型和细节。${stable}不要添加模特身体、道具、文字、Logo、水印或参考图中不存在的设计细节。`,
    model: `生成一张真实可信的电商模特图，模特穿着服装参考图中的${ctx.category}。${ratioHint}目标风格是${ctx.style}，卖点是${ctx.sellingPoints}。使用自然全身站姿，清楚展示腰线、长度、正面廓形和穿着比例。${stable}如果提供了模特参考图，需要让模特身份和气质明显来自模特参考图；模特和姿势要服务于商品展示，不要抢走服装主体。`,
    scene: `为${ctx.platform}生成一张${ctx.category}场景图。${ratioHint}场景方向是干净可信的${ctx.style}生活场景。画面要支持${ctx.sellingPoints}卖点。${stable}使用干净构图和自然光线，避免背景过乱、额外文字和服装设计变化。`,
    xhs_note: `生成一张小红书风格种草图。${ratioHint}画面要像真实穿搭分享，主体穿着服装参考图中的${ctx.category}，突出${ctx.style}风格和${ctx.sellingPoints}。构图适合移动端浏览，保留商品完整比例，不要生成夸张营销字、错误品牌或虚假细节。${stable}`,
    detail: `生成一张电商细节图，重点展示服装参考图中${ctx.category}的腰线、下摆、面料或结构细节。${ratioHint}目标是表现${ctx.sellingPoints}。如果没有真实细节参考图，只做通用可信表达，不要编造精确结构、虚假标签、Logo 或参考服装中不存在的细节。`,
    module: `为${ctx.platform}生成一张商品详情卖点模块图，用来说明${ctx.sellingPoints}。${ratioHint}以服装参考图中的${ctx.category}作为视觉主体，结合简短辅助文案，整体设计干净。${stable}避免文字过密、夸大宣传和干扰服装展示的视觉元素。`,
    detail_long: `为${ctx.platform}生成一张详情页竖版模块图。${ratioHint}围绕服装参考图中的${ctx.category}展示版型、长度、面料质感和${ctx.sellingPoints}，画面适合详情页向下浏览。可以预留少量文案区域，但不要生成乱码、错误 Logo 或不存在的商品细节。${stable}`,
  };
  return prompts[baseId] || prompts.main;
}

function taskUidPrefixForSku(skuId = DEFAULT_SKU_ID) {
  return skuId && skuId !== DEFAULT_SKU_ID ? `${safeFileName(skuId).toLowerCase()}_` : "";
}

function taskUidOrdinal(item, fallbackIndex = 0) {
  const match = String(item?.uid || "").match(/_(\d{3})$/);
  return match?.[1] || String((Number(fallbackIndex) || 0) + 1).padStart(3, "0");
}

function buildTaskItemUid(taskId, skuId = DEFAULT_SKU_ID, ordinal = "001") {
  const ctx = getSkuContext(skuId);
  return `${taskUidPrefixForSku(skuId)}${ctx.platformKey}_${ctx.categoryKey}_${taskId}_${ordinal}`;
}

function createItem(task, index, skuId = DEFAULT_SKU_ID) {
  return {
    uid: buildTaskItemUid(task.id, skuId, String(index + 1).padStart(3, "0")),
    skuId,
    taskId: task.id,
    baseTaskId: task.baseTaskId || task.id,
    label: task.label,
    type: task.type,
    purpose: task.purpose,
    aspectRatio: task.aspectRatio || "1:1",
    deliveryPurposeId: task.deliveryPurposeId || "",
    deliveryPurposeLabel: task.deliveryPurposeLabel || "",
    scale: 100,
    version: 1,
    status: "planned",
    prompt: makePrompt(task, skuId),
    promptEdited: Boolean(task.promptEdited),
    candidates: [],
    selectedImage: "",
    qualityChecks: createEmptyQualityChecks(),
    error: "",
    log: [],
    role: task.role || "",
    sourceRiskNodeId: task.sourceRiskNodeId || "",
    sourceTaskNodeId: task.sourceTaskNodeId || "",
    supplementKind: task.supplementKind || "",
    riskPoint: task.riskPoint || "",
    riskAction: task.riskAction || "",
  };
}

function createDefaultPlan() {
  ensureDefaultWorkflowNodes();
  alignSupplementalNodesWithRiskNodes();
  state.items = getPlannedTaskDefinitions().map((task, index) => createItem(task, index, DEFAULT_SKU_ID));
  state.selectedNodeId = "tasks";
  state.selectedNodeIds = ["tasks"];
  state.selectedId = state.items[0]?.uid || null;
  state.tempConnection = null;
  closeCanvasPopover();
  render();
}

function syncTasksToDeliveryPlan(skuId = DEFAULT_SKU_ID) {
  const normalizedSkuId = skuId || DEFAULT_SKU_ID;
  const plannedTasks = getPlannedTaskDefinitionsForSku(normalizedSkuId);
  const otherItems = state.items.filter((item) => (item.skuId || DEFAULT_SKU_ID) !== normalizedSkuId);
  const skuItems = state.items.filter((item) => (item.skuId || DEFAULT_SKU_ID) === normalizedSkuId);
  const supplementalItems = skuItems.filter(isSupplementalItem);
  const regularSkuItems = skuItems.filter((item) => !isSupplementalItem(item));
  const existing = new Map(regularSkuItems.map((item) => [deliveryTaskKeyFromItem(item), item]));
  const nextSkuItems = plannedTasks.map((task, index) => {
    const previous = existing.get(deliveryTaskKey(task));
    if (!previous) return createItem(task, index, normalizedSkuId);
    previous.skuId = normalizedSkuId;
    previous.taskId = task.id;
    previous.baseTaskId = task.baseTaskId || task.id;
    previous.label = task.label;
    previous.type = task.type;
    previous.purpose = task.purpose;
    previous.aspectRatio = task.aspectRatio || previous.aspectRatio || "1:1";
    previous.deliveryPurposeId = task.deliveryPurposeId || "";
    previous.deliveryPurposeLabel = task.deliveryPurposeLabel || "";
    previous.prompt = makePrompt(task, normalizedSkuId);
    return previous;
  });
  state.items = [...otherItems, ...nextSkuItems, ...supplementalItems];
  state.selectedId = state.items.some((item) => item.uid === state.selectedId) ? state.selectedId : nextSkuItems[0]?.uid || null;
}

function selectDeliveryPurpose(purposeId) {
  const allowed = new Set(deliveryPurposeDefinitions.map((item) => item.id));
  if (!allowed.has(purposeId)) return;
  state.deliveryPurposes = [purposeId];
  const purpose = deliveryPurposeDefinitions.find((item) => item.id === purposeId);
  if (purpose?.platformKey && els.platform.value !== purpose.platformKey) {
    els.platform.value = purpose.platformKey;
  }
  syncTasksToDeliveryPlan();
  refreshPrompts(false);
  render();
}

function applyStrategyToTaskColumn(skuId = state.activeSkuId || DEFAULT_SKU_ID) {
  const targetSkuId = skuId || DEFAULT_SKU_ID;
  const selectedPurposeId = selectedDeliveryPurposes()[0] || defaultDeliveryPurposes[0];
  if (targetSkuId === DEFAULT_SKU_ID) {
    syncDefaultSkuFromDom();
  } else {
    const sku = getSku(targetSkuId);
    sku.platform = els.platform.value;
    sku.category = els.category.value;
    sku.customCategory = els.customCategory.value;
    sku.style = els.style.value;
    sku.customStyle = els.customStyle.value;
    sku.sellingPoints = els.sellingPoints.value;
    sku.deliveryPurposes = [selectedPurposeId];
    const purpose = deliveryPurposeDefinitions.find((item) => item.id === selectedPurposeId);
    sku.label = purpose?.label || sku.label || "平台任务";
    const nodeEntry = Object.entries(state.nodes || {}).find(([, node]) => node?.role === "tasks" && (node.skuId || DEFAULT_SKU_ID) === targetSkuId);
    if (nodeEntry) {
      nodeEntry[1].title = `生图任务 · ${sku.label}`;
      nodeEntry[1].notes = `${sku.label}的平台生图任务，共用前面的服装库和模特库。`;
    }
  }
  syncTasksToDeliveryPlan(targetSkuId);
  refreshPrompts(false);
  render();
}

function updateSelectedItemAspectRatio(aspectRatio) {
  const item = selectedItem();
  if (!item || !supportedImageAspectRatios().includes(aspectRatio)) return;
  const previousRatio = item.aspectRatio || "1:1";
  if (previousRatio === aspectRatio) return;
  const hadCandidates = (item.candidates || []).some((candidate) => candidate?.url);
  const skuId = item.skuId || DEFAULT_SKU_ID;
  item.baseTaskId = baseTaskIdForTask(item);
  item.aspectRatio = aspectRatio;
  item.taskId = `${item.baseTaskId}_${aspectKey(aspectRatio)}`;
  item.uid = buildTaskItemUid(item.taskId, skuId, taskUidOrdinal(item));
  if (hadCandidates) {
    item.version += 1;
    item.selectedImage = "";
    item.status = "needs_revision";
  } else if (item.status !== "generating") {
    item.status = "planned";
  }
  item.prompt = makePrompt(getTaskDefinitionForItem(item), item.skuId || DEFAULT_SKU_ID);
  item.qualityChecks = createEmptyQualityChecks();
  item.log ||= [];
  item.log.push({
    title: `${item.label} 比例已改为 ${aspectRatio}`,
    body: hadCandidates
      ? `原比例 ${previousRatio} 的候选图已保留在历史记录中，当前任务已进入待修改状态，可按新比例重新生成。`
      : `原比例 ${previousRatio} 已替换为 ${aspectRatio}，提示词已同步更新。`,
  });
  state.selectedId = item.uid;
  render();
}

function ensureDefaultWorkflowNodes() {
  pruneLegacyWorkflowNodes();
  Object.entries(defaultNodes).forEach(([nodeId, defaultNode]) => {
    const current = state.nodes[nodeId];
    state.nodes[nodeId] = current
      ? { ...structuredClone(defaultNode), ...current, width: current.width || defaultNode.width, height: current.height || defaultNode.height, scale: current.scale || defaultNode.scale }
      : structuredClone(defaultNode);
  });
}

function pruneLegacyWorkflowNodes() {
  ["platform", "category", "style", "selling", "reference", "package"].forEach((nodeId) => {
    if (state.nodes?.[nodeId]) delete state.nodes[nodeId];
  });
}

function addTask(taskId) {
  const task = taskDefinitions.find((item) => item.id === taskId);
  if (!task) return;
  const duplicateCount = state.items.filter((current) => current.taskId === task.id).length + 1;
  const item = createItem(task, state.items.length);
  item.uid = item.uid.replace(/_\d{3}$/, `_${String(duplicateCount).padStart(3, "0")}`);
  state.items.push(item);
  state.selectedId = item.uid;
  els.railAddZone.classList.remove("open");
  closeCanvasPopover();
  render();
}

function addWorkflowNode(role, position = null, sourceLink = null) {
  const template = nodeTemplates.find((node) => node.role === role) || nodeTemplates.at(-1);
  const addSource = sourceLink || state.pendingAddSource;
  const connectionSourceId = addSource?.nodeId || null;
  const placementSourceId = connectionSourceId || (state.selectedNodeId && state.nodes[state.selectedNodeId] ? state.selectedNodeId : null);
  const placementSource = placementSourceId ? state.nodes[placementSourceId] : { x: 120, y: 170, width: 220, scale: 100 };
  const sourceScale = (placementSource.scale || 100) / 100;
  const side = addSource?.side || "right";
  const nextX = position
    ? position.x
    : side === "left"
      ? placementSource.x - template.width - 120
      : placementSource.x + placementSource.width * sourceScale + 120;
  const nodeId = `${role}_${state.nodeCounter++}`;
  state.nodes[nodeId] = {
    role,
    title: template.title,
    type: template.type,
    assetId: template.assetId,
    skuId: ["tasks", "copywriting", "return_risk", "supplemental_tasks"].includes(role) ? (state.activeSkuId || DEFAULT_SKU_ID) : undefined,
    x: nextX,
    y: position ? position.y : placementSource.y + 40,
    width: template.width,
    height: template.height,
    scale: 100,
    notes: `${template.title}的补充节点，可拖动、缩放或删除。`,
  };
  if (role === "image_asset") {
    normalizeImageAssetNode(state.nodes[nodeId]);
  }
  if (role === "video_result") {
    normalizeVideoResultNode(state.nodes[nodeId]);
  }
  if (connectionSourceId) {
    if (side === "left") {
      addExtraConnection(nodeId, connectionSourceId);
    } else {
      addExtraConnection(connectionSourceId, nodeId);
    }
  }
  setSelectedNode(nodeId);
  els.railAddZone.classList.remove("open");
  closeCanvasPopover();
  try {
    render();
  } catch (error) {
    console.error("新增节点后渲染失败", error);
  }
}

function createImageAssetNodeFromTask(item, candidate, position) {
  if (!candidate?.url) return null;
  const nodeId = `image_asset_${state.nodeCounter++}`;
  const sourceLabel = item?.label || "生成图";
  state.nodes[nodeId] = normalizeImageAssetNode({
    role: "image_asset",
    title: "视频节点",
    type: "视频准备",
    x: position.x,
    y: position.y,
    width: 560,
    scale: 100,
    notes: "基于这张生成图继续规划图生视频，不会触发真实视频 API。",
    imageUrl: candidate.url,
    sourceItemUid: item?.uid || "",
    sourceTaskId: item?.taskId || "",
    sourceLabel,
    sourceVersion: candidate.version || item?.version || "",
    sourceCreatedAt: candidate.createdAt || "",
    sourceFilePath: candidateStorageLabel(candidate),
    videoPrompt: "",
    videoMode: "multimodal",
    videoRatio: "9:16",
    videoDuration: "5s",
    videoModel: "seedance2.0fast",
    videoResolution: "720p",
    videoEndFrame: "",
    videoEndFrameFileName: "",
    videoStatus: "idle",
    videoSubmitId: "",
    videoUrl: "",
    videoFilePath: "",
    videoError: "",
    videoOutputDir: "",
  });
  setSelectedNode(nodeId);
  closeCanvasPopover();
  render();
  showRunToast("已生成图片素材节点", [`来源：${sourceLabel} v${candidate.version || item?.version || 1}`]);
  return nodeId;
}

function deleteSelectedNode() {
  if (state.selectedId) {
    state.items = state.items.filter((item) => item.uid !== state.selectedId);
    state.selectedId = null;
    render();
    return;
  }
  const nodeIds = state.selectedNodeIds.filter((nodeId) => state.nodes[nodeId]);
  if (nodeIds.length === 0) return;
  nodeIds.forEach((nodeId) => delete state.nodes[nodeId]);
  nodeIds.forEach(clearVideoPolling);
  state.extraConnections = (Array.isArray(state.extraConnections) ? state.extraConnections : []).filter((connection) => {
    if (!Array.isArray(connection)) return false;
    const [from, to] = connection;
    return !nodeIds.includes(from) && !nodeIds.includes(to);
  });
  state.selectedNodeId = null;
  state.selectedNodeIds = [];
  render();
}

function statusLabel(status) {
  return {
    planned: "已规划",
    generating: "生成中",
    generated: "已生成",
    approved: "已通过",
    needs_revision: "待修改",
    failed: "失败",
  }[status];
}

function selectedItem() {
  return state.items.find((item) => item.uid === state.selectedId) || null;
}

function latestCandidate(item) {
  if (!item) return null;
  const candidates = (item.candidates || []).filter((candidate) => candidate?.url);
  const currentVersion = Number(item.version || 1);
  const current = candidates.filter((candidate) => Number(candidate.version) === currentVersion).at(-1);
  if (current) return current;

  const selected = item.selectedImage
    ? candidates.find((candidate) => candidate.url === item.selectedImage || candidate.currentUrl === item.selectedImage)
    : null;
  if (selected) return selected;

  if (item.selectedImage && ["generated", "approved"].includes(item.status)) {
    return {
      url: item.selectedImage,
      version: item.version,
      source: "selected",
    };
  }

  if (["generated", "approved"].includes(item.status)) {
    return candidates.at(-1) || null;
  }

  return null;
}

function recoverInterruptedGeneratingItems() {
  let recovered = 0;
  state.items.forEach((item) => {
    if (item.status !== "generating") return;
    item.candidates ||= [];
    item.log ||= [];
    const latest = latestCandidate(item);
    if (latest?.url) {
      item.status = "generated";
      return;
    }
    item.status = "failed";
    item.error = item.error || "上次生成被刷新或中断，没有返回候选图。可以直接重试。";
    const alreadyLogged = item.log.some((entry) => entry.title === `${item.label} v${item.version} 生成中断`);
    if (!alreadyLogged) {
      item.log.push({
        title: `${item.label} v${item.version} 生成中断`,
        body: "检测到任务停留在生成中但没有候选图，已恢复为可重试状态。",
      });
    }
    recovered += 1;
  });
  return recovered;
}

function allCandidateImages(item) {
  return (item?.candidates || [])
    .filter((candidate) => candidate.url)
    .map((candidate, index) => ({
      url: candidate.url,
      caption: `${item.label} · v${candidate.version || item.version} · ${candidate.createdAt || `候选 ${index + 1}`}`,
      itemUid: item.uid,
      candidate,
    }));
}

function imageAssetSourceItem(node) {
  return state.items.find((item) => item.uid === node?.sourceItemUid) || null;
}

function imageAssetUrl(node) {
  if (!node) return "";
  if (node.imageUrl) return node.imageUrl;
  const sourceItem = imageAssetSourceItem(node);
  if (!sourceItem) return "";
  return allCandidateImages(sourceItem)
    .find((image) => String(image.candidate?.version || "") === String(node.sourceVersion || ""))?.url || "";
}

function suggestedVideoPromptForAsset(node) {
  const sourceItem = imageAssetSourceItem(node);
  const ctx = getSkuContext(sourceItem?.skuId || node?.skuId || DEFAULT_SKU_ID);
  const taskId = node?.sourceTaskId || sourceItem?.taskId || "";
  const sourceLabel = node?.sourceLabel || sourceItem?.label || "商品图";
  const shared = [
    `基于这张${sourceLabel}生成一段${ctx.platform}${ctx.category}短视频。`,
    `必须保持服装的颜色、版型、领口、袖型、腰线、长度、下摆、图案和面料质感一致，不要重新设计服装。`,
    `画面风格保持${ctx.style}，突出${ctx.sellingPoints}，商品始终清晰可见。`,
    "镜头运动自然克制，避免夸张变形、文字水印、错误 Logo、额外配饰和背景抢主体。",
  ];
  const taskDirections = {
    main: "镜头从中景缓慢推进到全身或半身，模特做轻微转身和自然停顿，让用户一眼看清正面廓形和上身效果。",
    clean: "保持干净背景，服装轻微悬挂摆动或慢速转台展示，重点展示整体轮廓、长度和版型，不加入复杂场景。",
    model: "模特自然转身或向前走一步，动作幅度小，重点展示腰线、裙摆/下摆、侧面线条和穿着比例。",
    scene: "延续当前场景氛围，模特做自然生活化动作，镜头轻微横移或推进，背景服务于商品展示。",
    detail: "使用微距或近景镜头，缓慢扫过面料、腰线、下摆、拉链、纽扣或纹理细节，保持细节真实可信。",
    module: "把静态卖点模块转成轻微动态展示，先展示整体，再过渡到卖点细节，画面干净、移动端可读。",
  };
  return [...shared, taskDirections[taskId] || "让模特做自然小幅动作，镜头缓慢推进，形成适合电商详情页和短视频封面的动态素材。"].join("\n");
}

function generatedItems() {
  return state.items.filter((item) => latestCandidate(item)?.url);
}

function qualityCheckEntries() {
  return qualityCheckGroups.flatMap((group) => group.checks.map(([id, label]) => ({
    id,
    label,
    groupId: group.id,
    groupTitle: group.title,
  })));
}

function qualityCheckStats(item) {
  refreshComputedQualityChecks(item);
  const checks = normalizeQualityChecks(item?.qualityChecks);
  const entries = qualityCheckEntries();
  const passed = entries.filter((entry) => checks[entry.id]).length;
  return {
    passed,
    total: entries.length,
    missing: entries.length - passed,
    complete: entries.length > 0 && passed === entries.length,
  };
}

function approvedItems() {
  return state.items.filter((item) => item.status === "approved");
}

function failedItems() {
  return state.items.filter((item) => item.status === "failed");
}

function pendingItems() {
  return state.items.filter((item) => !["generated", "approved"].includes(item.status));
}

function skippedItems() {
  return state.items.filter((item) => latestCandidate(item)?.url && !["failed", "needs_revision"].includes(item.status));
}

function runnableItems() {
  return state.items.filter((item) => {
    if (item.status === "generating") return !state.batch.running && !latestCandidate(item)?.url;
    return !latestCandidate(item)?.url || item.status === "failed" || item.status === "needs_revision";
  });
}

function getQueueRows(queue = runnableItems()) {
  const queueUids = new Set(queue.map((item) => item.uid));
  return state.items.map((item) => {
    const latest = latestCandidate(item);
    let queueStatus = "待生成";
    if (item.status === "generating") queueStatus = latest?.url || state.batch.running ? "生成中" : "可恢复重试";
    else if (item.status === "failed") queueStatus = "失败";
    else if (item.status === "approved") queueStatus = "已通过";
    else if (latest?.url && !queueUids.has(item.uid)) queueStatus = "已跳过";
    else if (queueUids.has(item.uid)) queueStatus = "待运行";
    return {
      item,
      latest,
      queueStatus,
      inQueue: queueUids.has(item.uid),
    };
  });
}

function getProjectSlug() {
  const ctx = getSkuContext();
  return `sku-${ctx.platformKey}-${ctx.categoryKey}-001`;
}

function serializeState() {
  ensureSkus();
  syncDefaultSkuFromDom();
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    layoutVersion: CURRENT_LAYOUT_VERSION,
    projectId: state.projectId,
    projectCreatedAt: state.projectCreatedAt,
    zoom: state.zoom,
    panX: state.panX,
    panY: state.panY,
    rightPanelCollapsed: state.rightPanelCollapsed,
    selectedNodeId: state.selectedNodeId,
    selectedNodeIds: state.selectedNodeIds,
    selectedId: state.selectedId,
    deliveryPurposes: state.deliveryPurposes,
    uploadedImage: state.uploadedImage,
    skus: state.skus,
    activeSkuId: state.activeSkuId,
    skuCounter: state.skuCounter,
    referenceAssets: state.referenceAssets,
    assetLibrary: state.assetLibrary,
    items: state.items,
    nodes: state.nodes,
    extraConnections: state.extraConnections,
    nodeCounter: state.nodeCounter,
    canvasTitle: els.canvasTitle.value,
    sku: {
      platform: els.platform.value,
      category: els.category.value,
      customCategory: els.customCategory.value,
      style: els.style.value,
      customStyle: els.customStyle.value,
      sellingPoints: els.sellingPoints.value,
    },
  };
}

function serializeProjectFile() {
  return {
    exportedBy: "clothing-visual-canvas",
    exportedAt: new Date().toISOString(),
    project: serializeState(),
  };
}

let projectPersistenceReady = false;
let projectSaveTimer = null;
let projectSaveSequence = 0;
let projectSaveChain = Promise.resolve();
let pendingProjectSnapshot = null;
let lastCompletedProjectSave = 0;

function setProjectSaveStatus(status, message) {
  if (!els.projectSaveStatus) return;
  els.projectSaveStatus.classList.remove("saving", "saved", "failed");
  els.projectSaveStatus.classList.add(status);
  els.projectSaveStatus.textContent = message || (status === "saving" ? "保存中" : status === "failed" ? "保存失败" : "已保存");
}

function saveState(options = {}) {
  const snapshot = serializeState();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch (error) {
    console.warn("保存画布状态失败", error);
  }
  if (options.remote === false || !projectPersistenceReady) return Promise.resolve(false);
  return queueProjectSave(snapshot, { immediate: Boolean(options.immediate) });
}

function queueProjectSave(snapshot, { immediate = false } = {}) {
  pendingProjectSnapshot = snapshot;
  const revision = ++projectSaveSequence;
  setProjectSaveStatus("saving");
  if (projectSaveTimer) {
    clearTimeout(projectSaveTimer);
    projectSaveTimer = null;
  }
  if (immediate) return flushProjectSave();
  projectSaveTimer = window.setTimeout(() => {
    projectSaveTimer = null;
    void flushProjectSave();
  }, SAVE_DEBOUNCE_MS);
  return Promise.resolve(revision);
}

function flushProjectSave() {
  if (projectSaveTimer) {
    clearTimeout(projectSaveTimer);
    projectSaveTimer = null;
  }
  const snapshot = pendingProjectSnapshot || serializeState();
  pendingProjectSnapshot = null;
  const revision = projectSaveSequence || ++projectSaveSequence;
  projectSaveChain = projectSaveChain.catch(() => null).then(async () => {
    setProjectSaveStatus("saving");
    const response = await fetch("/api/projects/current", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project: snapshot }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    lastCompletedProjectSave = Math.max(lastCompletedProjectSave, revision);
    if (revision === projectSaveSequence && !pendingProjectSnapshot && !projectSaveTimer) {
      setProjectSaveStatus("saved");
    }
    return payload;
  }).catch((error) => {
    console.warn("保存当前项目到本地服务失败", error);
    if (revision >= projectSaveSequence) {
      setProjectSaveStatus("failed", "保存失败");
    }
    return null;
  });
  return projectSaveChain;
}

let projectDatabasePromise = null;

function openProjectDatabase() {
  if (!("indexedDB" in window)) {
    return Promise.reject(new Error("当前浏览器不支持项目历史存储。"));
  }
  if (projectDatabasePromise) return projectDatabasePromise;
  projectDatabasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(PROJECT_DB_NAME, PROJECT_DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(PROJECT_STORE_NAME)) {
        const store = database.createObjectStore(PROJECT_STORE_NAME, { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      projectDatabasePromise = null;
      reject(request.error || new Error("项目数据库打开失败。"));
    };
  });
  return projectDatabasePromise;
}

async function readLegacyProjectArchives() {
  const database = await openProjectDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(PROJECT_STORE_NAME, "readonly");
    const request = transaction.objectStore(PROJECT_STORE_NAME).getAll();
    request.onsuccess = () => {
      const records = Array.isArray(request.result) ? request.result : [];
      resolve(records.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))));
    };
    request.onerror = () => reject(request.error || new Error("读取历史项目失败。"));
  });
}

async function readLegacyProjectArchive(projectId) {
  const database = await openProjectDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(PROJECT_STORE_NAME, "readonly");
    const request = transaction.objectStore(PROJECT_STORE_NAME).get(projectId);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("读取项目失败。"));
  });
}

async function writeLegacyProjectArchive(record) {
  const database = await openProjectDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(PROJECT_STORE_NAME, "readwrite");
    transaction.objectStore(PROJECT_STORE_NAME).put(record);
    transaction.oncomplete = () => resolve(record);
    transaction.onerror = () => reject(transaction.error || new Error("保存历史项目失败。"));
  });
}

async function removeLegacyProjectArchive(projectId) {
  const database = await openProjectDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(PROJECT_STORE_NAME, "readwrite");
    transaction.objectStore(PROJECT_STORE_NAME).delete(projectId);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("删除历史项目失败。"));
  });
}

async function readCurrentProjectFromServer() {
  const payload = await apiJson("/api/projects/current");
  return payload?.exists && payload.project ? payload.project : null;
}

async function readProjectArchives() {
  const payload = await apiJson("/api/projects");
  return Array.isArray(payload?.projects) ? payload.projects : [];
}

async function readProjectArchive(projectId) {
  const payload = await apiJson(`/api/projects/${encodeURIComponent(projectId)}`);
  return payload?.project || null;
}

async function writeProjectArchive(record, { makeCurrent = true } = {}) {
  const payload = await apiJson("/api/projects/archive", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...record, makeCurrent }),
  });
  return payload?.project || record;
}

async function removeProjectArchive(projectId) {
  await apiJson(`/api/projects/${encodeURIComponent(projectId)}`, { method: "DELETE" });
}

async function backupBrowserPersistenceToServer() {
  if (sessionStorage.getItem(BROWSER_BACKUP_SESSION_KEY) === "1") return;
  const localSnapshot = {};
  try {
    localSnapshot[STORAGE_KEY] = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    localSnapshot.error = error?.message || String(error);
  }
  let legacyProjects = [];
  let indexedDbError = "";
  try {
    legacyProjects = await readLegacyProjectArchives();
  } catch (error) {
    indexedDbError = error?.message || String(error);
  }
  try {
    await apiJson("/api/projects/browser-backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        origin: window.location.origin,
        localStorage: localSnapshot,
        indexedDB: {
          dbName: PROJECT_DB_NAME,
          storeName: PROJECT_STORE_NAME,
          projects: legacyProjects,
          error: indexedDbError,
        },
      }),
    });
    sessionStorage.setItem(BROWSER_BACKUP_SESSION_KEY, "1");
  } catch (error) {
    console.warn("备份浏览器项目存储失败", error);
  }
}

async function migrateLegacyProjectArchivesToServer() {
  const serverRecords = await readProjectArchives().catch(() => []);
  if (serverRecords.length) return 0;
  const legacyRecords = await readLegacyProjectArchives().catch(() => []);
  if (!legacyRecords.length) return 0;
  let migrated = 0;
  for (const record of legacyRecords) {
    if (!record?.project) continue;
    await writeProjectArchive(record, { makeCurrent: false });
    migrated += 1;
  }
  return migrated;
}

function projectDisplayName() {
  const canvasName = els.canvasTitle.value.trim();
  if (canvasName && canvasName !== "无限节点画板") return canvasName;
  return els.overviewTitle?.textContent?.trim() || "未命名服装项目";
}

function projectArchiveRecord() {
  const snapshot = serializeState();
  const preview = generatedHistoryEntries()[0]?.url || "";
  const context = getSkuContext();
  return {
    id: state.projectId,
    name: projectDisplayName(),
    createdAt: state.projectCreatedAt,
    updatedAt: new Date().toISOString(),
    platform: context.platform,
    category: context.category,
    style: context.style,
    taskCount: state.items.length,
    generatedCount: generatedItems().length,
    approvedCount: approvedItems().length,
    previewUrl: preview,
    project: snapshot,
  };
}

async function archiveCurrentProject({ notify = true } = {}) {
  try {
    const record = await writeProjectArchive(projectArchiveRecord());
    if (notify) {
      showRunToast("当前项目已归档", [`${record.name} · ${record.generatedCount}/${record.taskCount} 已生成`]);
    }
    if (state.railTool === "projects") void refreshProjectRailPanel();
    return record;
  } catch (error) {
    showRunToast("项目归档失败", [error?.message || "本地项目文件不可用。"]);
    return null;
  }
}

async function openArchivedProject(projectId) {
  try {
    const target = await readProjectArchive(projectId);
    if (!target?.project) throw new Error("没有找到该历史项目。");
    await archiveCurrentProject({ notify: false });
    applySavedState(target.project);
    state.railTool = "projects";
    await saveState({ immediate: true });
    render();
    showRunToast("已切换项目", [target.name || "历史项目"]);
  } catch (error) {
    showRunToast("打开历史项目失败", [error?.message || "项目数据无法读取。"]);
  }
}

function resetProjectStateForNewProject() {
  state.projectId = createProjectId();
  state.projectCreatedAt = new Date().toISOString();
  state.zoom = DEFAULT_CANVAS_ZOOM;
  state.panX = 24;
  state.panY = 24;
  state.selectedNodeId = "sku_strategy";
  state.selectedNodeIds = ["sku_strategy"];
  state.selectedId = null;
  state.deliveryPurposes = [...defaultDeliveryPurposes];
  state.uploadedImage = "";
  state.skus = [createSkuRecord(DEFAULT_SKU_ID, { label: "SKU 1" })];
  state.activeSkuId = DEFAULT_SKU_ID;
  state.skuCounter = 2;
  state.referenceAssets = createEmptyReferenceAssets();
  state.assetLibrary = createEmptyAssetLibrary();
  state.items = [];
  state.nodes = structuredClone(defaultNodes);
  state.extraConnections = [];
  state.nodeCounter = 1;
  state.pendingAddPosition = null;
  state.pendingAddSource = null;
  state.tempConnection = null;
  state.lightbox = { images: [], index: 0, itemUid: null };
  state.batch = { running: false, current: 0, total: 0, success: 0, failed: 0, message: "", exporting: false };
  state.queuePanelOpen = false;
  state.batchReview = { open: false, selectedUids: [] };
  state.compare = { itemUid: null, leftIndex: 0, rightIndex: 1 };
  state.assetPicker = { open: false, assetId: null };
  state.rightPanelCollapsed = false;
  els.canvasTitle.value = "无限节点画板";
  document.title = "无限节点画板 - 服装电商视觉上架 Demo";
  createDefaultPlan();
}

async function createNewProject() {
  const confirmed = window.confirm("当前项目会先归档，然后创建一张新的画布。是否继续？");
  if (!confirmed) return;
  const archived = await archiveCurrentProject({ notify: false });
  if (!archived) return;
  resetProjectStateForNewProject();
  await saveState({ immediate: true });
  state.railTool = "projects";
  render();
  showRunToast("已创建新项目", ["旧项目已归档，新画布不会自动吸入 outputs 里的旧图片。"]);
}

async function deleteArchivedProject(projectId) {
  const target = await readProjectArchive(projectId).catch(() => null);
  const confirmed = window.confirm(`删除历史项目“${target?.name || "未命名项目"}”？此操作不会删除当前画布。`);
  if (!confirmed) return;
  try {
    await removeProjectArchive(projectId);
    await refreshProjectRailPanel();
    showRunToast("历史项目已删除");
  } catch (error) {
    showRunToast("删除历史项目失败", [error?.message || "请稍后重试。"]);
  }
}

function applySavedState(saved) {
  if (!saved || typeof saved !== "object") return false;
  state.projectId = typeof saved.projectId === "string" && saved.projectId
    ? saved.projectId
    : createProjectId();
  state.projectCreatedAt = typeof saved.projectCreatedAt === "string" && saved.projectCreatedAt
    ? saved.projectCreatedAt
    : new Date().toISOString();
  if (saved.sku) {
    els.platform.value = saved.sku.platform || els.platform.value;
    els.category.value = saved.sku.category || els.category.value;
    els.customCategory.value = saved.sku.customCategory || "";
    els.style.value = saved.sku.style || els.style.value;
    els.customStyle.value = saved.sku.customStyle || "";
    els.sellingPoints.value = saved.sku.sellingPoints || els.sellingPoints.value;
  }
  renderCustomSkuInputs();
  els.canvasTitle.value = saved.canvasTitle || els.canvasTitle.value;
  document.title = `${els.canvasTitle.value.trim() || "未命名画布"} - 服装电商视觉上架 Demo`;
  state.zoom = Number(saved.zoom) || state.zoom;
  if (saved.layoutVersion !== CURRENT_LAYOUT_VERSION && state.zoom > FIT_CANVAS_MAX_ZOOM) {
    state.zoom = DEFAULT_CANVAS_ZOOM;
  }
  state.panX = Number.isFinite(saved.panX) ? saved.panX : state.panX;
  state.panY = Number.isFinite(saved.panY) ? saved.panY : state.panY;
  state.rightPanelCollapsed = Boolean(saved.rightPanelCollapsed);
  state.selectedNodeId = saved.selectedNodeId || null;
  state.selectedNodeIds = Array.isArray(saved.selectedNodeIds) ? saved.selectedNodeIds : [];
  state.selectedId = saved.selectedId || null;
  state.deliveryPurposes = normalizeDeliveryPurposes(saved.deliveryPurposes);
  state.uploadedImage = saved.uploadedImage || "";
  state.referenceAssets = normalizeReferenceAssets(saved.referenceAssets, saved.uploadedImage);
  state.assetLibrary = normalizeAssetLibrary(saved.assetLibrary);
  if (Array.isArray(saved.skus) && saved.skus.length) {
    state.skus = saved.skus.map((sku) => createSkuRecord(sku.id || DEFAULT_SKU_ID, sku));
    state.activeSkuId = saved.activeSkuId || state.skus[0].id;
    state.skuCounter = Number(saved.skuCounter) || nextSkuCounterFromSkus(state.skus);
  } else {
    state.skus = [createSkuRecord(DEFAULT_SKU_ID, { label: "SKU 1" })];
    state.activeSkuId = DEFAULT_SKU_ID;
    state.skuCounter = 2;
  }
  ensureSkus();
  syncDefaultSkuFromDom();
  state.items = Array.isArray(saved.items) ? saved.items : [];
  const loadedItemsHadDeliveryPlan = state.items.some((item) => item.deliveryPurposeId || item.deliveryPurposeLabel);
  state.items.forEach((item) => {
    item.skuId ||= DEFAULT_SKU_ID;
    item.candidates ||= [];
    item.selectedImage ||= "";
    const task = getTaskDefinitionForItem(item) || taskDefinitionById(item.taskId);
    item.baseTaskId ||= task?.baseTaskId || task?.id || item.taskId;
    item.aspectRatio ||= task?.aspectRatio || "1:1";
    item.deliveryPurposeId ||= task?.deliveryPurposeId || "";
    item.deliveryPurposeLabel ||= task?.deliveryPurposeLabel || "";
    item.role ||= item.sourceRiskNodeId ? "supplemental" : "";
    item.sourceRiskNodeId ||= "";
    item.sourceTaskNodeId ||= "";
    item.supplementKind ||= "";
    item.riskPoint ||= "";
    item.riskAction ||= "";
    item.promptEdited = Boolean(item.promptEdited);
    item.qualityChecks = normalizeQualityChecks(item.qualityChecks);
    refreshComputedQualityChecks(item);
    item.error ||= "";
    item.log ||= [];
  });
  const loadedItemsHaveGeneratedImages = state.items.some((item) => (item.candidates || []).some((candidate) => candidate?.url));
  if (!loadedItemsHadDeliveryPlan && !loadedItemsHaveGeneratedImages) {
    syncTasksToDeliveryPlan();
  }
  state.nodes = saved.nodes && typeof saved.nodes === "object" ? saved.nodes : structuredClone(defaultNodes);
  state.extraConnections = Array.isArray(saved.extraConnections) ? saved.extraConnections : [];
  state.nodeCounter = Number(saved.nodeCounter) || 1;
  sanitizeLoadedState();
  return true;
}

function applyProjectFile(payload) {
  const project = payload?.project || payload;
  if (!project || typeof project !== "object") {
    throw new Error("项目文件格式不正确");
  }
  const applied = applySavedState(project);
  if (!applied) {
    throw new Error("项目文件无法读取");
  }
  render();
}

function normalizeReferenceAssets(savedAssets, legacyUploadedImage = "") {
  const assets = createEmptyReferenceAssets();
  if (savedAssets && typeof savedAssets === "object") {
    referenceAssetDefinitions.forEach((definition) => {
      const savedAsset = savedAssets[definition.id] || {};
      assets[definition.id] = {
        id: definition.id,
        image: typeof savedAsset.image === "string" ? savedAsset.image : "",
        fileName: typeof savedAsset.fileName === "string" ? savedAsset.fileName : "",
        updatedAt: typeof savedAsset.updatedAt === "string" ? savedAsset.updatedAt : "",
      };
    });
  }
  if (!assets.garment.image && legacyUploadedImage) {
    assets.garment.image = legacyUploadedImage;
    assets.garment.fileName = "legacy-reference";
  }
  state.uploadedImage = assets.garment.image || "";
  return assets;
}

function expandWorkflowNodesForCurrentLayout() {
  Object.values(state.nodes || {}).forEach((node) => {
    if (!node) return;
    if (node.role === "sku_strategy") {
      node.width = Math.max(Number(node.width) || 0, defaultNodes.sku_strategy.width);
      node.height = Math.max(Number(node.height) || 0, defaultNodes.sku_strategy.height);
    }
    if (node.role === "tasks") {
      node.width = Math.max(Number(node.width) || 0, defaultNodes.tasks.width);
      node.height = Math.max(Number(node.height) || 0, defaultNodes.tasks.height);
    }
  });
}

function sanitizeLoadedState() {
  state.referenceAssets = normalizeReferenceAssets(state.referenceAssets, state.uploadedImage);
  state.assetLibrary = normalizeAssetLibrary(state.assetLibrary);
  ["review", "export"].forEach((nodeId) => {
    if (state.nodes?.[nodeId]) delete state.nodes[nodeId];
  });
  pruneLegacyWorkflowNodes();
  ensureDefaultWorkflowNodes();
  ensureWorkflowReviewChainsForTaskNodes();
  alignSupplementalNodesWithRiskNodes();
  expandWorkflowNodesForCurrentLayout();
  Object.values(state.nodes || {}).forEach((node) => {
    if (node?.role === "image_asset") normalizeImageAssetNode(node);
    if (node?.role === "video_result") normalizeVideoResultNode(node);
    if (node?.role === "supplemental_tasks") normalizeSupplementalTasksNode(node);
  });
  recoverInterruptedGeneratingItems();
  if (state.items.length > 0) {
    ["tasks"].forEach((nodeId) => {
      if (!state.nodes[nodeId]) state.nodes[nodeId] = structuredClone(defaultNodes[nodeId]);
    });
  }
  state.extraConnections = (Array.isArray(state.extraConnections) ? state.extraConnections : []).filter((connection) => {
    if (!Array.isArray(connection)) return false;
    const [from, to] = connection;
    return typeof from === "string" && typeof to === "string" && state.nodes[from] && state.nodes[to];
  });
  state.selectedNodeIds = state.selectedNodeIds.filter((nodeId) => state.nodes[nodeId]);
  if (state.selectedNodeId && !state.nodes[state.selectedNodeId]) {
    state.selectedNodeId = state.selectedNodeIds.at(-1) || null;
  }
  if (state.selectedId && !state.items.some((item) => item.uid === state.selectedId)) {
    state.selectedId = state.items[0]?.uid || null;
  }
  state.tempConnection = null;
}

function loadSavedState() {
  const saved = readLocalStorageProject();
  return saved ? applySavedState(saved) : false;
}

function readLocalStorageProject() {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.has("reset")) {
      return null;
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn("读取画布状态失败", error);
    return null;
  }
}

function activeConnections() {
  const savedConnections = Array.isArray(state.extraConnections) ? state.extraConnections : [];
  return [...flowConnections, ...savedConnections]
    .map((connection) => {
      if (!Array.isArray(connection)) return null;
      const [from, to, type] = connection;
      if (typeof from !== "string" || typeof to !== "string") return null;
      if (!state.nodes[from] || !state.nodes[to]) return null;
      return [from, to, type];
    })
    .filter(Boolean);
}

function nodeHasIncoming(nodeId) {
  return activeConnections().some(([, to]) => to === nodeId);
}

function nodeHasOutgoing(nodeId) {
  return activeConnections().some(([from]) => from === nodeId);
}

function canUseNodeSide(nodeId, side) {
  const node = state.nodes[nodeId];
  if (!node) return false;
  const role = node.role || nodeId;
  if (side === "left") return !["garment_library", "model_library"].includes(role) && !nodeHasIncoming(nodeId);
  return role !== "export" && role !== "video_result" && !nodeHasOutgoing(nodeId);
}

function createSelect(value, options, onChange) {
  const select = document.createElement("select");
  Object.entries(options).forEach(([optionValue, label]) => {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = label;
    option.selected = optionValue === value;
    select.appendChild(option);
  });
  select.addEventListener("click", (event) => event.stopPropagation());
  select.addEventListener("pointerdown", (event) => event.stopPropagation());
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

function renderCustomSkuInputs() {
  if (els.customCategory) els.customCategory.classList.toggle("hidden", els.category.value !== "custom");
  if (els.customStyle) els.customStyle.classList.toggle("hidden", els.style.value !== "custom");
}

function createPresetCustomControl({ selectValue, options, customValue, customPlaceholder, onSelect, onCustomInput }) {
  const wrap = document.createElement("div");
  wrap.className = "preset-custom-control";
  const select = createSelect(selectValue, options, (value) => {
    onSelect(value);
    custom.classList.toggle("hidden", value !== "custom");
  });
  const custom = document.createElement("input");
  custom.className = `node-custom-input ${selectValue === "custom" ? "" : "hidden"}`;
  custom.value = customValue || "";
  custom.placeholder = customPlaceholder;
  stopNodeControlEvents(custom);
  custom.addEventListener("input", () => onCustomInput(custom.value));
  wrap.append(select, custom);
  return wrap;
}

function stopNodeControlEvents(element) {
  ["click", "pointerdown", "mousedown", "mouseup"].forEach((eventName) => {
    element.addEventListener(eventName, (event) => event.stopPropagation());
  });
}

function applyImageAspectToPreview(image) {
  const apply = () => {
    if (!image.naturalWidth || !image.naturalHeight) return;
    const preview = image.closest(".canvas-library-preview");
    if (!preview) return;
    preview.style.aspectRatio = `${image.naturalWidth} / ${image.naturalHeight}`;
    preview.classList.toggle("portrait", image.naturalHeight > image.naturalWidth);
  };
  if (image.complete) {
    apply();
  } else {
    image.addEventListener("load", apply, { once: true });
  }
}

function taskNodeGridMetrics(nodeId, node = state.nodes[nodeId]) {
  if (!node || (node.role || nodeId) !== "tasks") return null;
  const skuId = node.skuId || DEFAULT_SKU_ID;
  const taskCount = Math.max(1, state.items.filter((item) => (item.skuId || DEFAULT_SKU_ID) === skuId).length);
  const width = Number(node.width) || defaultNodes.tasks.width;
  const height = Number(node.height) || defaultNodes.tasks.height;
  const columns = Math.max(1, Math.floor(width / 220));
  const rows = Math.max(1, Math.ceil(taskCount / columns));
  const gap = Math.min(14, Math.max(8, width / 72));
  const reservedHeight = 106;
  const availableHeight = Math.max(148, height - reservedHeight - (rows - 1) * gap);
  return {
    rows,
    rowHeight: Math.max(148, Math.floor(availableHeight / rows)),
  };
}

function applyTaskNodeLayoutVars(element, nodeId, node = state.nodes[nodeId]) {
  const metrics = taskNodeGridMetrics(nodeId, node);
  if (!metrics) return;
  element.style.setProperty("--task-row-count", String(metrics.rows));
  element.style.setProperty("--task-row-height", `${metrics.rowHeight}px`);
}

function createNode(nodeId) {
  const node = state.nodes[nodeId];
  const role = node.role || nodeId;
  const wrapper = document.createElement("section");
  const isSelected = state.selectedNodeIds.includes(nodeId);
  const selectionClass = state.selectedNodeId === nodeId ? "selected" : isSelected ? "multi-selected" : "";
  wrapper.className = `workflow-node role-${role} ${node.width >= 300 ? "wide" : ""} ${["tasks", "review", "sku_strategy", "image_asset", "video_result", "copywriting", "return_risk", "supplemental_tasks"].includes(role) ? "tall" : ""} ${selectionClass}`;
  wrapper.dataset.nodeId = nodeId;
  wrapper.style.left = `${node.x}px`;
  wrapper.style.top = `${node.y}px`;
  wrapper.style.width = `${node.width}px`;
  if (node.height) {
    wrapper.style.height = `${node.height}px`;
    wrapper.style.setProperty("--node-height", `${node.height}px`);
  } else {
    wrapper.style.removeProperty("height");
    wrapper.style.removeProperty("--node-height");
  }
  wrapper.style.transform = `scale(${(node.scale || 100) / 100})`;
  wrapper.style.setProperty("--node-width", `${node.width}px`);
  applyTaskNodeLayoutVars(wrapper, nodeId, node);

  const label = document.createElement("div");
  label.className = "node-floating-title";
  label.innerHTML = `<span class="node-title-icon">${roleIcons[role] || roleIcons.custom}</span><span>${node.title}</span>`;
  wrapper.appendChild(label);

  const header = document.createElement("div");
  header.className = "node-header";
  header.innerHTML = `<span></span><span class="node-type">${node.type}</span>`;
  wrapper.appendChild(header);

  if (!["garment_library", "model_library"].includes(role)) {
    const portIn = document.createElement("span");
    portIn.className = "port in";
    wrapper.appendChild(portIn);
  }
  if (role !== "export" && role !== "video_result") {
    const portOut = document.createElement("span");
    portOut.className = "port out";
    wrapper.appendChild(portOut);
  }

  ["left", "right"].forEach((side) => {
    if (!canUseNodeSide(nodeId, side)) return;
    const plus = document.createElement("button");
    plus.className = `connector-plus ${side}`;
    plus.type = "button";
    plus.title = side === "left" ? "在左侧添加或连接节点" : "在右侧添加或连接节点";
    plus.textContent = "+";
    setupConnectorPlus(plus, nodeId, side);
    wrapper.appendChild(plus);
  });

  const body = document.createElement("div");
  body.className = "node-body";
  fillNodeBody(nodeId, body);
  wrapper.appendChild(body);

  if (canResizeNode(role)) {
    const resizeHandle = document.createElement("button");
    resizeHandle.className = "node-resize-handle";
    resizeHandle.type = "button";
    resizeHandle.title = "拖动调整节点大小";
    resizeHandle.setAttribute("aria-label", "拖动调整节点大小");
    setupNodeResize(resizeHandle, wrapper, nodeId);
    wrapper.appendChild(resizeHandle);
  }

  wrapper.addEventListener("click", (event) => {
    event.stopPropagation();
    if (wrapper.dataset.wasDragged === "true") {
      delete wrapper.dataset.wasDragged;
      return;
    }
    setSelectedNode(nodeId, event.shiftKey || event.metaKey || event.ctrlKey);
    render();
  });
  setupNodeDrag(wrapper);
  return wrapper;
}

function canResizeNode(role) {
  return ["tasks", "sku_strategy", "image_asset", "video_result", "custom", "copywriting", "return_risk", "supplemental_tasks"].includes(role);
}

function fillNodeBody(nodeId, body) {
  const ctx = getSkuContext();
  const node = state.nodes[nodeId];
  const role = node.role || nodeId;
  if (["garment_library", "model_library"].includes(role)) {
    const assetId = node.assetId || (role === "model_library" ? "model" : "garment");
    const definition = referenceAssetDefinitions.find((asset) => asset.id === assetId);
    const asset = getReferenceAsset(assetId);
    body.innerHTML = `
      <div class="canvas-library-node ${asset.image ? "filled" : "empty"}">
        <button type="button" class="canvas-library-preview" ${asset.image ? `data-preview-src="${asset.image}" data-preview-caption="${escapeHtml(definition?.label || node.title)}"` : ""}>
          ${asset.image
            ? `<img src="${asset.image}" alt="${escapeHtml(definition?.label || node.title)}" data-auto-aspect draggable="false" />`
            : `<span>${escapeHtml(assetId === "garment" ? "添加服装参考图" : "添加模特参考图")}</span>`}
        </button>
        <div class="canvas-library-actions">
          <button type="button" data-reference-library="${assetId}">${assetId === "garment" ? "服装库" : "模特库"}</button>
          <label>
            上传
            <input type="file" accept="image/*" data-reference-upload="${assetId}" />
          </label>
          ${asset.image ? `<button type="button" data-reference-clear="${assetId}">移除</button>` : ""}
        </div>
      </div>
    `;
    body.querySelectorAll("[data-reference-upload]").forEach((upload) => {
      stopNodeControlEvents(upload);
      upload.addEventListener("change", () => {
        setReferenceAssetFromFile(upload.dataset.referenceUpload, upload.files?.[0]);
      });
    });
    body.querySelectorAll("[data-reference-clear]").forEach((button) => {
      stopNodeControlEvents(button);
      button.addEventListener("click", () => {
        clearReferenceAsset(button.dataset.referenceClear);
      });
    });
    body.querySelectorAll("[data-reference-library]").forEach((button) => {
      stopNodeControlEvents(button);
      button.addEventListener("click", () => {
        openAssetPicker(button.dataset.referenceLibrary);
      });
    });
    body.querySelectorAll(".canvas-library-preview[data-preview-src]").forEach((preview) => {
      preview.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (preview.closest(".workflow-node")?.dataset.wasDragged === "true") return;
        openImageLightbox(preview.dataset.previewSrc, preview.dataset.previewCaption || "图片预览");
      });
    });
    body.querySelectorAll("[data-auto-aspect]").forEach(applyImageAspectToPreview);
  }
  if (role === "sku_strategy") {
    body.innerHTML = `
      <div class="sku-strategy-node">
        <label data-strategy-field="platform"><span>平台</span></label>
        <label data-strategy-field="category"><span>品类</span></label>
        <label data-strategy-field="style"><span>风格</span></label>
        <label data-strategy-field="selling" class="strategy-selling"><span>卖点</span></label>
        <section class="strategy-delivery">
          <div class="strategy-delivery-head">
            <span>平台任务</span>
            <small>单选一个渠道模板</small>
          </div>
          <div class="delivery-purpose-grid">
            ${deliveryPurposeDefinitions.map((purpose) => `
              <button type="button" class="${selectedDeliveryPurposes().includes(purpose.id) ? "active" : ""}" data-delivery-purpose="${purpose.id}">
                <strong>${escapeHtml(purpose.label)}</strong>
                <span>${escapeHtml(purpose.summary)}</span>
              </button>
            `).join("")}
          </div>
          <p class="delivery-summary">将生成：${escapeHtml(selectedDeliverySummary())}</p>
          <div class="strategy-actions">
            <button type="button" class="delivery-apply" data-delivery-apply>应用到当前任务</button>
            <button type="button" class="delivery-apply sku-add-action" data-add-sku>＋ 新增平台任务</button>
          </div>
        </section>
      </div>
    `;
    body.querySelector('[data-strategy-field="platform"]').appendChild(createSelect(els.platform.value, platformNames, (value) => {
      els.platform.value = value;
      refreshPrompts();
    }));
    body.querySelector('[data-strategy-field="category"]').appendChild(createPresetCustomControl({
      selectValue: els.category.value,
      options: categoryNames,
      customValue: els.customCategory.value,
      customPlaceholder: "例如：针织开衫、防晒衣、瑜伽裤",
      onSelect: (value) => {
        els.category.value = value;
        renderCustomSkuInputs();
        refreshPrompts();
      },
      onCustomInput: (value) => {
        els.customCategory.value = value;
        refreshPrompts(false);
        renderSkuOverview();
        renderExportTree();
        saveState();
      },
    }));
    body.querySelector('[data-strategy-field="style"]').appendChild(createPresetCustomControl({
      selectValue: els.style.value,
      options: styleNames,
      customValue: els.customStyle.value,
      customPlaceholder: "例如：法式复古、新中式、户外机能",
      onSelect: (value) => {
        els.style.value = value;
        renderCustomSkuInputs();
        refreshPrompts();
      },
      onCustomInput: (value) => {
        els.customStyle.value = value;
        refreshPrompts(false);
        renderSkuOverview();
        renderExportTree();
        saveState();
      },
    }));
    const sellingField = body.querySelector('[data-strategy-field="selling"]');
    const chipRow = document.createElement("div");
    chipRow.className = "quick-chip-row";
    ["显瘦、垂感", "遮肉、透气", "高腰、显腿长", "不易皱、通勤百搭"].forEach((text) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.dataset.sellingPreset = text;
      stopNodeControlEvents(button);
      button.addEventListener("click", () => {
        els.sellingPoints.value = text;
        input.value = text;
        refreshPrompts();
      });
      chipRow.appendChild(button);
    });
    const input = document.createElement("input");
    input.value = els.sellingPoints.value;
    input.placeholder = "例如：显瘦、垂感、通勤百搭";
    stopNodeControlEvents(input);
    input.addEventListener("input", () => {
      els.sellingPoints.value = input.value;
      refreshPrompts(false);
      renderSkuOverview();
      renderExportTree();
      saveState();
    });
    sellingField.append(chipRow, input);
    body.querySelectorAll("[data-delivery-purpose]").forEach((button) => {
      stopNodeControlEvents(button);
      button.addEventListener("click", () => {
        selectDeliveryPurpose(button.dataset.deliveryPurpose);
      });
    });
    const applyDelivery = body.querySelector("[data-delivery-apply]");
    if (applyDelivery) {
      stopNodeControlEvents(applyDelivery);
      applyDelivery.addEventListener("click", () => {
        applyStrategyToTaskColumn();
      });
    }
    const addSkuButton = body.querySelector("[data-add-sku]");
    if (addSkuButton) {
      stopNodeControlEvents(addSkuButton);
      addSkuButton.addEventListener("click", addNewPlatformTask);
    }
  }
  if (role === "platform") {
    body.innerHTML = `<p>选择目标平台，决定主图、场景图和详情模块的视觉侧重。</p><label>平台</label>`;
    body.querySelector("label").appendChild(createSelect(els.platform.value, platformNames, (value) => {
      els.platform.value = value;
      refreshPrompts();
    }));
  }
  if (role === "category") {
    body.innerHTML = `<p>选择服装大类，决定需要重点保护哪些结构和细节。</p><label>品类</label>`;
    body.querySelector("label").appendChild(createPresetCustomControl({
      selectValue: els.category.value,
      options: categoryNames,
      customValue: els.customCategory.value,
      customPlaceholder: "例如：针织开衫、防晒衣、瑜伽裤",
      onSelect: (value) => {
        els.category.value = value;
        renderCustomSkuInputs();
        refreshPrompts();
      },
      onCustomInput: (value) => {
        els.customCategory.value = value;
        refreshPrompts(false);
        renderSkuOverview();
        renderExportTree();
        saveState();
      },
    }));
  }
  if (role === "style") {
    body.innerHTML = `<p>选择视觉风格，影响模特姿势、背景和画面语气。</p><label>风格</label>`;
    body.querySelector("label").appendChild(createPresetCustomControl({
      selectValue: els.style.value,
      options: styleNames,
      customValue: els.customStyle.value,
      customPlaceholder: "例如：法式复古、新中式、户外机能",
      onSelect: (value) => {
        els.style.value = value;
        renderCustomSkuInputs();
        refreshPrompts();
      },
      onCustomInput: (value) => {
        els.customStyle.value = value;
        refreshPrompts(false);
        renderSkuOverview();
        renderExportTree();
        saveState();
      },
    }));
  }
  if (role === "selling") {
    body.innerHTML = `
      <p>把用户的自然语言卖点转成后续 prompt 的强化方向。</p>
      <div class="quick-chip-row">
        ${["显瘦、垂感", "遮肉、透气", "高腰、显腿长", "不易皱、通勤百搭"].map((text) => `<button type="button" data-selling-preset="${escapeHtml(text)}">${escapeHtml(text)}</button>`).join("")}
      </div>
      <label>卖点</label>
    `;
    const input = document.createElement("input");
    input.value = els.sellingPoints.value;
    stopNodeControlEvents(input);
    input.addEventListener("input", () => {
      els.sellingPoints.value = input.value;
      refreshPrompts(false);
      renderSkuOverview();
      renderExportTree();
      saveState();
    });
    body.querySelector("label").appendChild(input);
    body.querySelectorAll("[data-selling-preset]").forEach((button) => {
      stopNodeControlEvents(button);
      button.addEventListener("click", () => {
        els.sellingPoints.value = button.dataset.sellingPreset;
        input.value = els.sellingPoints.value;
        refreshPrompts();
      });
    });
  }
  if (role === "reference") {
    body.innerHTML = `
      <p>上传带角色的参考素材。服装图决定商品还原，模特图决定人物气质和出镜感觉。</p>
      <div class="reference-assets">
        ${referenceAssetDefinitions.map((assetDefinition) => {
          const asset = getReferenceAsset(assetDefinition.id);
          return `
            <section class="reference-slot ${asset.image ? "filled" : ""}">
              <div class="reference-slot-head">
                <strong>${escapeHtml(assetDefinition.label)}${assetDefinition.required ? " *" : ""}</strong>
                <span>
                  <button type="button" data-reference-library="${assetDefinition.id}">${assetDefinition.id === "garment" ? "服装库" : "模特库"}</button>
                  ${asset.image ? `<button type="button" data-reference-clear="${assetDefinition.id}">移除</button>` : ""}
                </span>
              </div>
              <label>
                ${escapeHtml(assetDefinition.required ? "上传必填素材" : "上传可选素材")}
                <input type="file" accept="image/*" data-reference-upload="${assetDefinition.id}" />
              </label>
              <div class="reference-preview" data-reference-preview="${assetDefinition.id}">
                ${asset.image
                  ? `<img src="${asset.image}" alt="${escapeHtml(assetDefinition.label)}预览" data-preview-src="${asset.image}" data-preview-caption="${escapeHtml(assetDefinition.label)}" />`
                  : `<span>${escapeHtml(assetDefinition.purpose)}</span>`}
              </div>
            </section>
          `;
        }).join("")}
      </div>
    `;
    body.querySelectorAll("[data-reference-upload]").forEach((upload) => {
      stopNodeControlEvents(upload);
      upload.addEventListener("change", () => {
        setReferenceAssetFromFile(upload.dataset.referenceUpload, upload.files?.[0]);
      });
    });
    body.querySelectorAll("[data-reference-clear]").forEach((button) => {
      stopNodeControlEvents(button);
      button.addEventListener("click", () => {
        clearReferenceAsset(button.dataset.referenceClear);
      });
    });
    body.querySelectorAll("[data-reference-library]").forEach((button) => {
      stopNodeControlEvents(button);
      button.addEventListener("click", () => {
        openAssetPicker(button.dataset.referenceLibrary);
      });
    });
  }
  if (role === "package") {
    body.innerHTML = `
      <p>根据 ${ctx.platform} + ${ctx.category} + ${ctx.style}，推荐基础图片包。</p>
      <div class="chip-list">
        ${taskDefinitions.map((task) => `<span class="node-chip">${task.label}</span>`).join("")}
      </div>
    `;
  }
  if (role === "tasks") {
    const nodeSkuId = node.skuId || DEFAULT_SKU_ID;
    const skuItems = state.items.filter((item) => (
      (item.skuId || DEFAULT_SKU_ID) === nodeSkuId
      && !isSupplementalItem(item)
    ));
    const list = document.createElement("div");
    list.className = "task-pack-grid";
    const estimatedColumns = Math.max(1, Math.floor((Number(node.width) || defaultNodes.tasks.width) / 220));
    const estimatedRows = Math.max(1, Math.ceil(Math.max(1, skuItems.length) / estimatedColumns));
    list.style.setProperty("--task-row-count", String(estimatedRows));
    skuItems.forEach((item) => {
      const task = document.createElement("button");
      task.type = "button";
      task.style.fontSize = `${Math.max(12, Math.round(13 * item.scale / 100))}px`;
      const latest = latestCandidate(item);
      task.className = `task-pack-card ${latest?.url ? "is-ready" : "is-empty"} ${state.selectedId === item.uid ? "selected" : ""}`;
      task.draggable = Boolean(latest?.url);
      task.dataset.taskUid = item.uid;
      task.innerHTML = `
        <div class="task-pack-thumb">
          ${latest?.url
            ? `<img src="${latest.url}" alt="${escapeHtml(item.label)}候选图" />`
            : `<span class="task-pack-placeholder">${escapeHtml(item.purpose || "等待生成候选图")}</span>`}
        </div>
        <div class="task-pack-meta">
          <strong class="task-pack-label">${escapeHtml(item.label)}</strong>
          <span class="task-pack-state">${escapeHtml(item.deliveryPurposeLabel || "交付任务")} · ${escapeHtml(item.aspectRatio || "1:1")} · ${escapeHtml(statusLabel(item.status) || item.status)} v${item.version}</span>
          <span class="task-pack-generate" role="button" tabindex="0" data-generate-uid="${item.uid}">${item.status === "generating" ? "生成中…" : latest?.url ? "重新生成" : "生成这张"}</span>
        </div>
      `;
      task.addEventListener("dragstart", (event) => {
        if (!latest?.url) {
          event.preventDefault();
          return;
        }
        event.stopPropagation();
        const payload = {
          type: "generated-image",
          itemUid: item.uid,
          imageUrl: latest.url,
          label: item.label,
          version: latest.version || item.version,
        };
        event.dataTransfer.effectAllowed = "copy";
        event.dataTransfer.setData(TASK_IMAGE_DRAG_TYPE, JSON.stringify(payload));
        event.dataTransfer.setData("text/plain", JSON.stringify(payload));
        task.classList.add("is-dragging");
      });
      task.addEventListener("dragend", () => {
        task.classList.remove("is-dragging");
      });
      const genChip = task.querySelector("[data-generate-uid]");
      if (genChip) {
        const triggerGen = (event) => {
          event.stopPropagation();
          event.preventDefault();
          state.activeSkuId = nodeSkuId;
          state.selectedId = item.uid;
          generateImageForItem(item, { renderBefore: true, renderAfter: true });
        };
        genChip.addEventListener("click", triggerGen);
        genChip.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") triggerGen(event);
        });
      }
      task.addEventListener("click", (event) => {
        event.stopPropagation();
        state.activeSkuId = nodeSkuId;
        state.selectedNodeId = nodeId;
        state.selectedNodeIds = [nodeId];
        state.selectedId = item.uid;
        render();
      });
      list.appendChild(task);
    });
    const ctx = getSkuContext(nodeSkuId);
    const generatedInCol = skuItems.filter((item) => latestCandidate(item)?.url).length;
    const purposeLabel = activeDeliveryPurposeDefinitionsForSku(nodeSkuId)[0]?.label || ctx.platform;
    body.innerHTML = `
      <div class="task-col-head">
        <span class="task-col-sku">${escapeHtml(purposeLabel)} · ${escapeHtml(ctx.category)}</span>
        <span class="task-col-progress">${generatedInCol}/${skuItems.length} 已生成</span>
        <button type="button" class="task-col-genall" data-generate-column="${nodeSkuId}" ${skuItems.length ? "" : "disabled"}>本列全生成</button>
      </div>
      <p class="task-col-hint">共用服装库和模特库，只按当前平台任务生成图片规格。</p>
    `;
    const textActionBar = document.createElement("div");
    textActionBar.className = "task-col-actions";
    textActionBar.innerHTML = `
      <button type="button" class="task-col-brief" data-open-copywriting="${nodeSkuId}" ${skuItems.length ? "" : "disabled"}>生成文案</button>
      <button type="button" class="task-col-brief" data-open-return-risk="${nodeSkuId}" ${skuItems.length ? "" : "disabled"}>风险分析</button>
    `;
    body.querySelector(".task-col-head")?.appendChild(textActionBar);
    body.appendChild(list);
    const colGenBtn = body.querySelector("[data-generate-column]");
    if (colGenBtn) {
      stopNodeControlEvents(colGenBtn);
      colGenBtn.addEventListener("click", () => {
        state.activeSkuId = nodeSkuId;
        generateColumnImages(nodeSkuId);
      });
    }
    const copyBtn = body.querySelector("[data-open-copywriting]");
    if (copyBtn) {
      stopNodeControlEvents(copyBtn);
      copyBtn.addEventListener("click", () => openAndGenerateDownstreamNode(nodeSkuId, "copywriting"));
    }
    const riskBtn = body.querySelector("[data-open-return-risk]");
    if (riskBtn) {
      stopNodeControlEvents(riskBtn);
      riskBtn.addEventListener("click", () => openAndGenerateDownstreamNode(nodeSkuId, "return_risk"));
    }
  }
  if (role === "image_asset") {
    normalizeImageAssetNode(node);
    const imageUrl = imageAssetUrl(node);
    const sourceLabel = node.sourceLabel || "生成图";
    const versionLabel = node.sourceVersion ? `v${node.sourceVersion}` : "未绑定版本";
    const isVideoBusy = ["submitting", "querying"].includes(node.videoStatus);
    const expanded = state.selectedNodeId === nodeId && !state.selectedId;
    const isFramesMode = node.videoMode === "frames";
    const modelOptions = [
      ["kling-v1-6", "可灵 1.6"],
      ["kling-v2-1", "可灵 2.1"],
      ["kling-v2-5-turbo", "可灵 2.5 Turbo"],
      ["kling-v2-6", "可灵 2.6"],
      ...(isFramesMode
        ? [
            ["seedance2.0fast", "Seedance 2.0 Fast · 720p"],
            ["seedance2.0", "Seedance 2.0 · 720p"],
            ["3.5pro", "3.5 Pro · 720/1080p"],
            ["3.0", "3.0 · 720/1080p"],
          ]
        : [
            ["seedance2.0fast", "Seedance 2.0 Fast"],
            ["seedance2.0", "Seedance 2.0"],
            ["seedance2.0fast_vip", "Seedance 2.0 Fast VIP"],
            ["seedance2.0_vip", "Seedance 2.0 VIP"],
          ]),
    ];
    if (!modelOptions.some(([value]) => value === node.videoModel)) {
      node.videoModel = "seedance2.0fast";
    }
    body.innerHTML = `
      <div class="image-asset-body">
        ${imageUrl
          ? `<div class="image-asset-preview" data-image-asset-preview role="button" tabindex="0" title="展开视频参数">
              <img src="${imageUrl}" alt="${escapeHtml(sourceLabel)}图片素材" draggable="false" />
            </div>`
          : `<div class="image-asset-preview empty">还没有绑定图片。可以从“生图任务”节点里的缩略图拖到画布生成素材节点。</div>`}
        ${expanded ? `
          <div class="video-compose-popover">
            <div class="video-compose-toolbar">
              <label class="video-mode-select">
                <span>生成模式</span>
                <select data-video-mode>
                  <option value="multimodal" ${node.videoMode === "multimodal" ? "selected" : ""}>全能参考</option>
                  <option value="frames" ${node.videoMode === "frames" ? "selected" : ""}>首尾帧</option>
                </select>
              </label>
              <label class="video-inline-field">模型<select data-video-model>${modelOptions.map(([value, label]) => `<option value="${value}" ${node.videoModel === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
              <label class="video-inline-field">比例<select data-video-ratio ${isFramesMode ? "disabled" : ""}>${["9:16", "1:1", "16:9"].map((ratio) => `<option value="${ratio}" ${node.videoRatio === ratio ? "selected" : ""}>${ratio}</option>`).join("")}</select></label>
              <label class="video-inline-field">清晰度<select data-video-resolution><option value="720p" ${node.videoResolution === "720p" ? "selected" : ""}>720p</option><option value="1080p" ${node.videoResolution === "1080p" ? "selected" : ""}>1080p</option></select></label>
              <label class="video-inline-field">时长<select data-video-duration>${["5s", "10s"].map((duration) => `<option value="${duration}" ${node.videoDuration === duration ? "selected" : ""}>${duration}</option>`).join("")}</select></label>
              <button type="button" data-video-generate ${isVideoBusy ? "disabled" : ""}>${isVideoBusy ? "处理中..." : "生成"}</button>
            </div>
            <textarea class="video-compose-prompt" data-video-prompt placeholder="描述你想生成的画面内容">${escapeHtml(node.videoPrompt)}</textarea>
            ${isFramesMode ? `
              <label class="video-end-frame compact">
                ${node.videoEndFrame
                  ? `<img src="${node.videoEndFrame}" alt="尾帧预览" data-preview-src="${node.videoEndFrame}" data-preview-caption="尾帧预览" />`
                  : "<span>上传尾帧</span>"}
                <input type="file" accept="image/*" data-video-end-frame />
              </label>
            ` : ""}
          </div>
        ` : ""}
      </div>
    `;
    body.querySelector("[data-image-asset-preview]")?.addEventListener("click", (event) => {
      event.stopPropagation();
      const wrapper = event.currentTarget.closest(".workflow-node");
      if (wrapper?.dataset.wasDragged === "true") {
        delete wrapper.dataset.wasDragged;
        return;
      }
      setSelectedNode(nodeId);
      render();
    });
    body.querySelector("[data-image-asset-preview]")?.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      setSelectedNode(nodeId);
      render();
    });
    body.querySelectorAll("[data-video-prompt], [data-video-mode], [data-video-ratio], [data-video-duration], [data-video-model], [data-video-resolution], [data-video-end-frame], [data-video-generate], .video-result-preview").forEach((control) => {
      stopNodeControlEvents(control);
    });
    body.querySelector("[data-video-prompt]")?.addEventListener("input", (event) => {
      node.videoPrompt = event.target.value;
      if (state.selectedNodeId === nodeId && !state.selectedId) {
        els.promptText.value = node.videoPrompt;
      }
      saveState();
    });
    body.querySelector("[data-video-ratio]")?.addEventListener("change", (event) => {
      node.videoRatio = event.target.value;
      syncVideoResultNode(nodeId);
      renderNodes();
      drawConnections();
      saveState();
    });
    body.querySelector("[data-video-mode]")?.addEventListener("change", (event) => {
      node.videoMode = event.target.value;
      if (node.videoMode === "multimodal") {
        if (!["seedance2.0fast", "seedance2.0", "seedance2.0fast_vip", "seedance2.0_vip", "kling-v1-6", "kling-v2-1", "kling-v2-5-turbo", "kling-v2-6"].includes(node.videoModel)) {
          node.videoModel = "seedance2.0fast";
        }
      }
      render();
    });
    body.querySelector("[data-video-duration]")?.addEventListener("change", (event) => {
      node.videoDuration = event.target.value;
      saveState();
    });
    body.querySelector("[data-video-model]")?.addEventListener("change", (event) => {
      node.videoModel = event.target.value;
      saveState();
    });
    body.querySelector("[data-video-resolution]")?.addEventListener("change", (event) => {
      node.videoResolution = event.target.value;
      saveState();
    });
    body.querySelector("[data-video-end-frame]")?.addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      node.videoEndFrame = await resizeImageFileToDataUrl(file);
      node.videoEndFrameFileName = file.name || "last-frame";
      render();
    });
    body.querySelector("[data-video-generate]")?.addEventListener("click", (event) => {
      event.stopPropagation();
      generateVideoForNode(nodeId);
    });
  }
  if (role === "video_result") {
    normalizeVideoResultNode(node);
    const source = state.nodes[node.sourceImageNodeId];
    const posterUrl = source?.role === "image_asset" ? imageAssetUrl(source) : "";
    const statusText = videoStatusLabel(node.videoStatus);
    const aspectValue = videoAspectCssValue(node.videoRatio);
    body.innerHTML = `
      <div class="video-result-node" style="--video-result-aspect: ${aspectValue};">
        <div class="video-result-screen ${node.videoUrl ? "ready" : ""}">
          ${node.videoUrl
            ? `<video src="${node.videoUrl}" controls poster="${posterUrl || ""}"></video>`
            : `<div class="video-result-placeholder">
                ${posterUrl ? `<img src="${posterUrl}" alt="视频来源图" />` : ""}
                <strong>${escapeHtml(statusText)}</strong>
                <small>${escapeHtml(node.videoSubmitId || "等待提交")}</small>
              </div>`}
        </div>
        <div class="video-result-meta">
          <strong>${escapeHtml(statusText)}</strong>
          <span>${escapeHtml(node.videoMode === "frames" ? "首尾帧" : "全能参考")} · ${escapeHtml(node.videoRatio || "9:16")} · ${escapeHtml(node.videoResolution || "720p")} · ${escapeHtml(node.videoDuration || "5s")}</span>
        </div>
        <div class="video-result-actions">
          ${node.videoSubmitId && !node.videoUrl ? `<button type="button" data-video-result-query>查询结果</button>` : ""}
          ${node.videoFilePath ? `<button type="button" data-copy-video-path>复制路径</button>` : ""}
        </div>
        ${node.videoError ? `<div class="video-api-hint failed">${escapeHtml(node.videoError)}</div>` : ""}
      </div>
    `;
    body.querySelectorAll("[data-video-result-query], [data-copy-video-path], .video-result-screen video").forEach((control) => {
      stopNodeControlEvents(control);
    });
    body.querySelector("[data-video-result-query]")?.addEventListener("click", (event) => {
      event.stopPropagation();
      if (node.sourceImageNodeId) queryVideoForNode(node.sourceImageNodeId);
    });
    body.querySelector("[data-copy-video-path]")?.addEventListener("click", async (event) => {
      event.stopPropagation();
      await navigator.clipboard?.writeText(node.videoFilePath || "");
      showRunToast("已复制视频路径", [node.videoFilePath || ""]);
    });
  }
  if (role === "review") {
    body.innerHTML = `
      <p>人工选择：通过、继续修改、重新生成、切换方向。单张图默认最多迭代 3 轮。</p>
      <div class="chip-list">
        <span class="node-chip">通过</span>
        <span class="node-chip">继续修改</span>
        <span class="node-chip">重新生成</span>
        <span class="node-chip">切换方向</span>
      </div>
    `;
  }
  if (role === "export") {
    const approved = state.items.filter((item) => item.status === "approved").length;
    body.innerHTML = `
      <div class="workflow-summary">输出 image-tasks.json、prompts、候选图、已选图、反馈日志。

已通过图片：${approved}
当前任务数：${state.items.length}</div>
    `;
  }
  if (role === "custom") {
    body.innerHTML = `
      <p>${node.notes || "用于补充临时说明、人工判断或面试展示里的扩展步骤。"}</p>
      <label>节点说明<textarea data-node-notes>${node.notes || ""}</textarea></label>
    `;
    const notesInput = body.querySelector("[data-node-notes]");
    stopNodeControlEvents(notesInput);
    notesInput.addEventListener("input", (event) => {
      node.notes = event.target.value;
      if (state.selectedNodeId === nodeId && !state.selectedId) {
        els.promptText.value = node.notes;
      }
      saveState();
    });
  }
  if (role === "copywriting") {
    renderCopywritingNode(nodeId, body);
  }
  if (role === "return_risk") {
    renderReturnRiskNode(nodeId, body);
  }
  if (role === "supplemental_tasks") {
    renderSupplementalTasksNode(nodeId, body);
  }
}

function textNodeList(items, emptyText = "暂无") {
  const list = Array.isArray(items) && items.length ? items : [emptyText];
  return list.map((item) => `<li>${escapeHtml(typeof item === "string" ? item : JSON.stringify(item))}</li>`).join("");
}

function linkedImageStrip(workflow) {
  const images = (workflow.generatedTasks || []).filter((task) => task.imageUrl).slice(0, 4);
  if (!images.length) {
    return `<div class="linked-image-empty">还没有生成图，节点会先按 SKU 策略和任务规划生成内容。</div>`;
  }
  return `
    <div class="linked-image-strip">
      ${images.map((task) => `
        <button type="button" data-preview-src="${escapeHtml(task.imageUrl)}" data-preview-caption="${escapeHtml(task.label)}">
          <img src="${task.imageUrl}" alt="${escapeHtml(task.label)}" />
          <span>${escapeHtml(task.label)}</span>
        </button>
      `).join("")}
    </div>
  `;
}

function textNodeSourcePanel(workflow) {
  const summary = workflow.taskSummary || {};
  const missing = (workflow.missingTasks || []).map((task) => `${task.label} ${task.aspectRatio}`).join("、") || "无";
  const sourceLabel = workflow.sourceNodeTitle || "生图任务列";
  return `
    <div class="text-node-source">
      <div class="text-node-source-head">
        <strong>读取${escapeHtml(sourceLabel)}</strong>
        <span>${summary.generated || 0}/${summary.total || 0} 已生成 · ${summary.approved || 0} 已通过</span>
      </div>
      ${linkedImageStrip(workflow)}
      <p>缺失：${escapeHtml(missing)}</p>
    </div>
  `;
}

function renderLinkedCopywritingNode(nodeId, body) {
  const node = state.nodes[nodeId];
  const workflow = buildTextGenerationContextForNode(nodeId);
  const ctx = workflow.sku;
  const data = node.copyData;
  const statusText = node.copyStatus === "loading"
    ? "正在读取上游图片任务并生成文案..."
    : node.copyError
      ? `生成失败：${escapeHtml(node.copyError)}`
      : data
        ? `已基于 ${workflow.taskSummary.generated}/${workflow.taskSummary.total} 张任务图生成`
        : "基于当前平台任务列生成标题、详情卖点、种草短文和图片说明。";
  const resultHtml = data
    ? `
      <div class="copy-result">
        <div class="copy-block">
          <h5>商品标题</h5>
          <ul>${textNodeList(data.titles)}</ul>
        </div>
        <div class="copy-block">
          <h5>详情页卖点</h5>
          <ul>${textNodeList(data.detail)}</ul>
        </div>
        ${(data.coverHooks || []).length ? `
          <div class="copy-block">
            <h5>封面/短视频钩子</h5>
            <ul>${textNodeList(data.coverHooks)}</ul>
          </div>` : ""}
        ${(data.imageCaptions || []).length ? `
          <div class="copy-block">
            <h5>图片说明</h5>
            <ul>${(data.imageCaptions || []).map((entry) => `<li><strong>${escapeHtml(entry.task || "图片")}</strong>：${escapeHtml(entry.caption || "")}</li>`).join("")}</ul>
          </div>` : ""}
        <div class="copy-block">
          <h5>种草短文</h5>
          <p>${escapeHtml(data.seeding || "暂无")}</p>
        </div>
        ${(data.opsNotes || []).length ? `
          <div class="copy-block">
            <h5>运营提示</h5>
            <ul>${textNodeList(data.opsNotes)}</ul>
          </div>` : ""}
      </div>`
    : "";
  body.innerHTML = `
    <div class="copywriting-node workflow-text-node">
      <div class="copy-context">
        <span>${escapeHtml(ctx.platform)}</span>
        <span>${escapeHtml(ctx.category)}</span>
        <span>${escapeHtml(ctx.style)}</span>
        <span class="copy-context-selling">${escapeHtml(ctx.sellingPoints)}</span>
      </div>
      ${textNodeSourcePanel(workflow)}
      <p class="copy-status ${node.copyError ? "error" : ""}">${statusText}</p>
      <button type="button" class="copy-generate" data-copy-generate ${node.copyStatus === "loading" ? "disabled" : ""}>
        ${node.copyStatus === "loading" ? "生成中..." : data ? "重新生成文案" : "生成文案"}
      </button>
      ${resultHtml}
    </div>
  `;
  const button = body.querySelector("[data-copy-generate]");
  if (button) {
    stopNodeControlEvents(button);
    button.addEventListener("click", () => generateCopyForNode(nodeId));
  }
}

function renderLinkedReturnRiskNode(nodeId, body) {
  const node = state.nodes[nodeId];
  const workflow = buildTextGenerationContextForNode(nodeId);
  const ctx = workflow.sku;
  const data = node.riskData;
  const normalizedLevel = String(data?.level || "中").includes("高") ? "high" : String(data?.level || "中").includes("低") ? "low" : "mid";
  const statusText = node.riskStatus === "loading"
    ? "正在结合任务图、比例和质检状态分析退货风险..."
    : node.riskError
      ? `分析失败：${escapeHtml(node.riskError)}`
      : data
        ? ""
        : "基于当前图片包判断退货风险，并给出补图、文案和后续提示词约束。";
  const resultHtml = data
    ? `
      <div class="risk-result">
        <div class="risk-head">
          <span class="risk-level ${normalizedLevel}">退货风险 · ${escapeHtml(data.level || "中")}</span>
          <p>${escapeHtml(data.summary || "")}</p>
        </div>
        <ul class="risk-list">
          ${(data.risks || []).map((risk) => `
            <li>
              <strong>${escapeHtml(risk.point || "")}</strong>
              <span class="risk-reason">${escapeHtml(risk.reason || "")}</span>
              <span class="risk-action">→ ${escapeHtml(risk.action || "")}</span>
              ${risk.relatedTask ? `<span class="risk-related">关联：${escapeHtml(risk.relatedTask)}</span>` : ""}
            </li>`).join("") || "<li>暂无风险项</li>"}
        </ul>
        ${(data.missingVisuals || []).length ? `
          <div class="copy-block">
            <h5>建议补图</h5>
            <ul>${textNodeList(data.missingVisuals)}</ul>
          </div>` : ""}
        ${(data.promptGuards || []).length ? `
          <div class="copy-block">
            <h5>后续提示词约束</h5>
            <ul>${textNodeList(data.promptGuards)}</ul>
          </div>` : ""}
        ${data.note ? `<p class="risk-note">${escapeHtml(data.note)}</p>` : ""}
      </div>`
    : "";
  body.innerHTML = `
    <div class="return-risk-node workflow-text-node">
      <div class="copy-context">
        <span>${escapeHtml(ctx.platform)}</span>
        <span>${escapeHtml(ctx.category)}</span>
        <span>${escapeHtml(ctx.style)}</span>
        <span class="copy-context-selling">${escapeHtml(ctx.sellingPoints)}</span>
      </div>
      ${textNodeSourcePanel(workflow)}
      ${statusText ? `<p class="copy-status ${node.riskError ? "error" : ""}">${statusText}</p>` : ""}
      <button type="button" class="copy-generate" data-risk-generate ${node.riskStatus === "loading" ? "disabled" : ""}>
        ${node.riskStatus === "loading" ? "分析中..." : data ? "重新分析风险" : "分析退货风险"}
      </button>
      <button type="button" class="copy-generate secondary" data-open-supplemental ${!data ? "disabled" : ""}>
        生成补图任务
      </button>
      ${resultHtml}
    </div>
  `;
  const button = body.querySelector("[data-risk-generate]");
  if (button) {
    stopNodeControlEvents(button);
    button.addEventListener("click", () => generateReturnRiskForNode(nodeId));
  }
  const supplementalButton = body.querySelector("[data-open-supplemental]");
  if (supplementalButton) {
    stopNodeControlEvents(supplementalButton);
    supplementalButton.addEventListener("click", () => openSupplementalTasksFromRisk(nodeId));
  }
}

function supplementalItemsForNode(nodeId) {
  const riskNodeId = resolveSupplementalRiskSourceForNode(nodeId);
  if (riskNodeId) {
    const exactItems = state.items.filter((item) => item.sourceRiskNodeId === riskNodeId);
    if (exactItems.length) return exactItems;
  }
  const node = state.nodes?.[nodeId];
  const skuId = node?.skuId || (riskNodeId ? resolveWorkflowSourceForNode(riskNodeId).skuId : DEFAULT_SKU_ID);
  const hasExactSibling = Object.entries(state.nodes || {}).some(([siblingId, sibling]) => {
    if (siblingId === nodeId || sibling?.role !== "supplemental_tasks") return false;
    if ((sibling.skuId || DEFAULT_SKU_ID) !== (skuId || DEFAULT_SKU_ID)) return false;
    const siblingRiskNodeId = resolveSupplementalRiskSourceForNode(siblingId);
    return Boolean(siblingRiskNodeId && state.items.some((item) => item.sourceRiskNodeId === siblingRiskNodeId));
  });
  if (hasExactSibling) return [];
  return state.items.filter((item) => (
    isSupplementalItem(item)
    && (item.skuId || DEFAULT_SKU_ID) === (skuId || DEFAULT_SKU_ID)
  ));
}

function renderSupplementalTasksNode(nodeId, body) {
  const node = normalizeSupplementalTasksNode(state.nodes[nodeId]);
  const riskNodeId = resolveSupplementalRiskSourceForNode(nodeId);
  if (riskNodeId) node.sourceRiskNodeId = riskNodeId;
  const riskNode = riskNodeId ? state.nodes[riskNodeId] : null;
  const source = riskNodeId ? resolveWorkflowSourceForNode(riskNodeId) : { skuId: node.skuId || DEFAULT_SKU_ID };
  const skuId = source.skuId || node.skuId || DEFAULT_SKU_ID;
  node.skuId = skuId;
  const ctx = getSkuContext(skuId);
  const items = supplementalItemsForNode(nodeId);
  const generatedCount = items.filter((item) => latestCandidate(item)?.url).length;
  const selected = items.find((item) => item.uid === state.selectedId) || items[0] || null;
  const riskReady = Boolean(riskNode?.riskData);
  const cards = items.length
    ? items.map((item) => {
      const latest = latestCandidate(item);
      return `
        <button type="button" class="task-pack-card supplemental-card ${latest?.url ? "is-ready" : "is-empty"} ${state.selectedId === item.uid ? "selected" : ""}" data-supplement-item="${escapeHtml(item.uid)}">
          <div class="task-pack-thumb">
            ${latest?.url
              ? `<img src="${latest.url}" alt="${escapeHtml(item.label)}候选图" />`
              : `<span class="task-pack-placeholder">${escapeHtml(item.riskPoint || item.purpose || "等待生成补图")}</span>`}
          </div>
          <div class="task-pack-meta">
            <strong class="task-pack-label">${escapeHtml(item.label)}</strong>
            <span class="task-pack-state">${escapeHtml(item.aspectRatio || "1:1")} · ${escapeHtml(statusLabel(item.status) || item.status)} v${item.version}</span>
            <span class="task-pack-generate" role="button" tabindex="0" data-generate-supplement="${escapeHtml(item.uid)}">${item.status === "generating" ? "生成中…" : latest?.url ? "重新生成" : "生成这张"}</span>
          </div>
        </button>
      `;
    }).join("")
    : `<div class="supplement-empty">${riskReady ? "点击“刷新建议”生成补图任务。" : "先在上游退货风险节点完成风险分析。"}</div>`;
  const editor = selected
    ? `
      <div class="supplement-editor">
        <label>
          <span>图片比例</span>
          <select data-supplement-aspect>
            ${supportedImageAspectRatios().map((ratio) => `<option value="${ratio}" ${selected.aspectRatio === ratio ? "selected" : ""}>${ratio}</option>`).join("")}
          </select>
        </label>
        <label>
          <span>用途说明</span>
          <textarea data-supplement-purpose>${escapeHtml(selected.purpose || "")}</textarea>
        </label>
        <label class="supplement-prompt-field">
          <span>提示词</span>
          <textarea data-supplement-prompt>${escapeHtml(selected.prompt || "")}</textarea>
        </label>
      </div>
    `
    : "";
  body.innerHTML = `
    <div class="supplement-node">
      <div class="task-col-head">
        <span class="task-col-sku">${escapeHtml(ctx.platform)} · ${escapeHtml(ctx.category)} · 风险补图</span>
        <span class="task-col-progress">${generatedCount}/${items.length || 0} 已生成</span>
        <button type="button" class="task-col-genall" data-generate-supplement-column ${items.length ? "" : "disabled"}>本列全生成</button>
      </div>
      <p class="task-col-hint">读取上游退货风险建议，补齐尺码、面料和侧背面等会影响购买预期的信息。</p>
      <div class="supplement-actions">
        <button type="button" class="task-col-brief" data-refresh-supplement ${riskReady ? "" : "disabled"}>刷新建议</button>
        <span>${riskNode?.riskData ? `风险等级：${escapeHtml(riskNode.riskData.level || "中")}` : "等待风险分析"}</span>
      </div>
      <div class="task-pack-grid supplemental-grid">${cards}</div>
      ${editor}
    </div>
  `;
  const refreshButton = body.querySelector("[data-refresh-supplement]");
  if (refreshButton) {
    stopNodeControlEvents(refreshButton);
    refreshButton.addEventListener("click", () => {
      if (riskNodeId) upsertSupplementalItemsForRiskNode(riskNodeId);
      render();
    });
  }
  const generateColumnButton = body.querySelector("[data-generate-supplement-column]");
  if (generateColumnButton) {
    stopNodeControlEvents(generateColumnButton);
    generateColumnButton.addEventListener("click", () => generateSupplementalImagesForNode(nodeId));
  }
  body.querySelectorAll("[data-supplement-item]").forEach((card) => {
    stopNodeControlEvents(card);
    card.addEventListener("click", (event) => {
      event.stopPropagation();
      state.selectedNodeId = nodeId;
      state.selectedNodeIds = [nodeId];
      state.selectedId = card.dataset.supplementItem;
      state.activeSkuId = skuId;
      render();
    });
  });
  body.querySelectorAll("[data-generate-supplement]").forEach((button) => {
    stopNodeControlEvents(button);
    const trigger = (event) => {
      event.stopPropagation();
      event.preventDefault();
      const item = state.items.find((candidate) => candidate.uid === button.dataset.generateSupplement);
      if (!item) return;
      state.selectedNodeId = nodeId;
      state.selectedNodeIds = [nodeId];
      state.selectedId = item.uid;
      state.activeSkuId = item.skuId || skuId;
      generateImageForItem(item, { renderBefore: true, renderAfter: true });
    };
    button.addEventListener("click", trigger);
    button.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") trigger(event);
    });
  });
  const aspect = body.querySelector("[data-supplement-aspect]");
  if (aspect && selected) {
    stopNodeControlEvents(aspect);
    aspect.addEventListener("change", () => {
      state.selectedId = selected.uid;
      updateSelectedItemAspectRatio(aspect.value);
    });
  }
  const purpose = body.querySelector("[data-supplement-purpose]");
  if (purpose && selected) {
    stopNodeControlEvents(purpose);
    purpose.addEventListener("input", () => {
      selected.purpose = purpose.value;
      saveState();
      renderInspector();
      renderExportTree();
    });
  }
  const prompt = body.querySelector("[data-supplement-prompt]");
  if (prompt && selected) {
    stopNodeControlEvents(prompt);
    prompt.addEventListener("input", () => {
      selected.prompt = prompt.value;
      selected.promptEdited = true;
      if (els.promptText && state.selectedId === selected.uid) els.promptText.value = selected.prompt;
      saveState();
    });
  }
}

function renderCopywritingNode(nodeId, body) {
  renderLinkedCopywritingNode(nodeId, body);
  return;
  const node = state.nodes[nodeId];
  const skuId = node.skuId || state.activeSkuId || DEFAULT_SKU_ID;
  const ctx = getSkuContext(skuId);
  const data = node.copyData;
  const statusText = node.copyStatus === "loading"
    ? "正在生成文案…"
    : node.copyError
      ? `生成失败：${escapeHtml(node.copyError)}`
      : data
        ? `已基于卖点「${escapeHtml(data.sellingPoints || ctx.sellingPoints)}」生成`
        : "点击下方按钮，基于当前 SKU 卖点生成标题、详情卖点和种草文。";
  const resultHtml = data
    ? `
      <div class="copy-result">
        <div class="copy-block">
          <h5>商品标题</h5>
          <ul>${(data.titles || []).map((t) => `<li>${escapeHtml(t)}</li>`).join("") || "<li>—</li>"}</ul>
        </div>
        <div class="copy-block">
          <h5>详情页卖点</h5>
          <ul>${(data.detail || []).map((t) => `<li>${escapeHtml(t)}</li>`).join("") || "<li>—</li>"}</ul>
        </div>
        <div class="copy-block">
          <h5>种草短文</h5>
          <p>${escapeHtml(data.seeding || "—")}</p>
        </div>
      </div>`
    : "";
  body.innerHTML = `
    <div class="copywriting-node">
      <div class="copy-context">
        <span>${escapeHtml(ctx.platform)}</span>
        <span>${escapeHtml(ctx.category)}</span>
        <span>${escapeHtml(ctx.style)}</span>
        <span class="copy-context-selling">${escapeHtml(ctx.sellingPoints)}</span>
      </div>
      <p class="copy-status ${node.copyError ? "error" : ""}">${statusText}</p>
      <button type="button" class="copy-generate" data-copy-generate ${node.copyStatus === "loading" ? "disabled" : ""}>
        ${node.copyStatus === "loading" ? "生成中…" : data ? "重新生成" : "生成文案"}
      </button>
      ${resultHtml}
    </div>
  `;
  const button = body.querySelector("[data-copy-generate]");
  if (button) {
    stopNodeControlEvents(button);
    button.addEventListener("click", () => generateCopyForNode(nodeId));
  }
}

function renderReturnRiskNode(nodeId, body) {
  renderLinkedReturnRiskNode(nodeId, body);
  return;
  const node = state.nodes[nodeId];
  const skuId = node.skuId || state.activeSkuId || DEFAULT_SKU_ID;
  const ctx = getSkuContext(skuId);
  const data = node.riskData;
  const statusText = node.riskStatus === "loading"
    ? "正在分析退货风险…"
    : node.riskError
      ? `分析失败：${escapeHtml(node.riskError)}`
      : data
        ? ""
        : "基于款式特征预判退货风险，并给出降退货的具体动作。";
  const levelClass = data?.level === "高" ? "high" : data?.level === "中" ? "mid" : "low";
  const resultHtml = data
    ? `
      <div class="risk-result">
        <div class="risk-head">
          <span class="risk-level ${levelClass}">退货风险 · ${escapeHtml(data.level || "中")}</span>
          <p>${escapeHtml(data.summary || "")}</p>
        </div>
        <ul class="risk-list">
          ${(data.risks || []).map((r) => `
            <li>
              <strong>${escapeHtml(r.point || "")}</strong>
              <span class="risk-reason">${escapeHtml(r.reason || "")}</span>
              <span class="risk-action">→ ${escapeHtml(r.action || "")}</span>
            </li>`).join("") || "<li>—</li>"}
        </ul>
        ${data.note ? `<p class="risk-note">${escapeHtml(data.note)}</p>` : ""}
      </div>`
    : "";
  body.innerHTML = `
    <div class="return-risk-node">
      <div class="copy-context">
        <span>${escapeHtml(ctx.category)}</span>
        <span>${escapeHtml(ctx.style)}</span>
        <span class="copy-context-selling">${escapeHtml(ctx.sellingPoints)}</span>
      </div>
      ${statusText ? `<p class="copy-status ${node.riskError ? "error" : ""}">${statusText}</p>` : ""}
      <button type="button" class="copy-generate" data-risk-generate ${node.riskStatus === "loading" ? "disabled" : ""}>
        ${node.riskStatus === "loading" ? "分析中…" : data ? "重新分析" : "分析退货风险"}
      </button>
      ${resultHtml}
    </div>
  `;
  const button = body.querySelector("[data-risk-generate]");
  if (button) {
    stopNodeControlEvents(button);
    button.addEventListener("click", () => generateReturnRiskForNode(nodeId));
  }
}

async function generateCopyForNode(nodeId) {
  const node = state.nodes[nodeId];
  if (!node || node.copyStatus === "loading") return;
  const workflow = buildTextGenerationContextForNode(nodeId);
  const skuId = workflow.skuId || DEFAULT_SKU_ID;
  node.skuId = skuId;
  node.copyStatus = "loading";
  node.copyError = "";
  render();
  try {
    const data = await requestTextGeneration("copy", workflow);
    node.copyData = {
      ...data,
      skuId,
      sellingPoints: workflow.sku.sellingPoints,
      taskSummary: workflow.taskSummary,
      generatedTasks: workflow.generatedTasks,
    };
    node.copyStatus = "done";
  } catch (error) {
    node.copyStatus = "error";
    node.copyError = error?.message || "生成失败";
  }
  saveState();
  render();
}

async function generateReturnRiskForNode(nodeId) {
  const node = state.nodes[nodeId];
  if (!node || node.riskStatus === "loading") return;
  const workflow = buildTextGenerationContextForNode(nodeId);
  const skuId = workflow.skuId || DEFAULT_SKU_ID;
  node.skuId = skuId;
  node.riskStatus = "loading";
  node.riskError = "";
  render();
  try {
    const data = await requestTextGeneration("return_risk", workflow);
    node.riskData = {
      ...data,
      skuId,
      taskSummary: workflow.taskSummary,
      generatedTasks: workflow.generatedTasks,
      missingTasks: workflow.missingTasks,
    };
    node.riskStatus = "done";
  } catch (error) {
    node.riskStatus = "error";
    node.riskError = error?.message || "分析失败";
  }
  saveState();
  render();
}

async function requestTextGeneration(mode, workflow) {
  const ctx = workflow?.sku || workflow || {};
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), IMAGE_REQUEST_TIMEOUT_MS);
  let response;
  try {
    response = await fetch("/api/generate-copy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, sku: ctx, workflow }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("文本接口超时，请检查中转站额度或接口状态后重试。");
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (response.status === 404 || response.status === 405 || response.status === 501) {
    return makeMockTextResult(mode, ctx);
  }
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return makeMockTextResult(mode, ctx);
  }
  const payload = await response.json();
  if (!response.ok || !payload.data) {
    throw new Error(payload.error || "接口未返回可用内容");
  }
  return payload.data;
}

function makeMockTextResult(mode, ctx) {
  const selling = (ctx.sellingPoints || "显瘦、垂感").split(/[、,，]/).filter(Boolean);
  if (mode === "return_risk") {
    return {
      level: "中",
      summary: `${ctx.category}的退货主要来自尺码和上身预期差异（示例数据，未连接本地 API 代理）。`,
      risks: [
        { point: "尺码偏差", reason: "买家按平时尺码下单，实际版型偏紧或偏长", action: "详情页加真人尺码对照表，标注模特身高体重" },
        { point: "色差", reason: "屏幕显示与实物有差", action: "商品图统一光线，备注「实物以自然光为准」" },
        { point: "版型预期不符", reason: `${ctx.style}风格买家对廓形预期高`, action: "模特图增加侧面/背面，展示真实垂感与版型" },
      ],
      note: "示例提示：连接本地 API 代理后由模型按真实款式生成。",
    };
  }
  return {
    titles: [
      `${ctx.style}${ctx.category} ${selling[0] || "显瘦"}显气质`,
      `${selling[0] || "通勤"}必备 ${ctx.category} 上身高级`,
      `${ctx.platform}爆款 ${ctx.category} ${selling[1] || "垂感"}不挑人`,
    ],
    detail: selling.map((s) => `主打${s}，上身效果自然不挑身材`).concat([`适合${ctx.style}场景，日常通勤都能穿`]),
    seeding: `最近入手的这件${ctx.category}真的绝，${selling.join("、") || "显瘦垂感"}全都占了，上身效果比想象中还好。（示例文案，连接本地 API 代理后由模型生成。）`,
  };
}

function renderNodes() {
  els.nodeLayer.innerHTML = "";
  Object.keys(state.nodes).forEach((nodeId) => {
    els.nodeLayer.appendChild(createNode(nodeId));
  });
  drawConnections();
  requestAnimationFrame(drawConnections);
}

function getNodeRenderedHeight(nodeId) {
  const element = els.nodeLayer.querySelector(`[data-node-id="${nodeId}"]`);
  const node = state.nodes[nodeId];
  const scale = (node?.scale || 100) / 100;
  return (element?.offsetHeight || 136) * scale;
}

function getNodeRenderedWidth(nodeId) {
  const element = els.nodeLayer.querySelector(`[data-node-id="${nodeId}"]`);
  const node = state.nodes[nodeId];
  const scale = (node?.scale || 100) / 100;
  return (element?.offsetWidth || Number(node?.width) || 220) * scale;
}

function getConnectionPoint(nodeId, side) {
  const node = state.nodes[nodeId];
  if (!node) return null;
  const scale = (node.scale || 100) / 100;
  return {
    x: side === "left" ? node.x : node.x + node.width * scale,
    y: node.y + getNodeRenderedHeight(nodeId) / 2,
  };
}

function makeConnectionPath(fromPoint, toPoint) {
  if (!fromPoint || !toPoint) return "";
  const isNearlyAligned = Math.abs(fromPoint.y - toPoint.y) <= 8;
  if (isNearlyAligned) return `M ${fromPoint.x} ${fromPoint.y} L ${toPoint.x} ${toPoint.y}`;
  const distance = Math.abs(toPoint.x - fromPoint.x);
  const curve = Math.min(220, Math.max(72, distance * 0.5));
  return `M ${fromPoint.x} ${fromPoint.y} C ${fromPoint.x + curve} ${fromPoint.y}, ${toPoint.x - curve} ${toPoint.y}, ${toPoint.x} ${toPoint.y}`;
}

function drawConnections() {
  try {
    els.connectionLayer.replaceChildren();
    const connections = activeConnections();
    els.connectionLayer.removeAttribute("data-error");
    connections.forEach(([from, to, type]) => {
      const d = makeConnectionPath(getConnectionPoint(from, "right"), getConnectionPoint(to, "left"));
      const backdrop = document.createElementNS("http://www.w3.org/2000/svg", "path");
      backdrop.setAttribute("class", `connector-backdrop ${type === "secondary" ? "secondary-backdrop" : ""}`);
      backdrop.setAttribute("d", d);
      els.connectionLayer.appendChild(backdrop);
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", `connector ${type || ""}`);
      path.setAttribute("d", d);
      els.connectionLayer.appendChild(path);
    });
    if (state.tempConnection) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", "connector temp");
      path.setAttribute("d", makeConnectionPath(state.tempConnection.from, state.tempConnection.to));
      els.connectionLayer.appendChild(path);
    }
  } catch (error) {
    els.connectionLayer.replaceChildren();
    els.connectionLayer.dataset.error = error?.message || "连接线绘制失败";
    console.error("连接线绘制失败", error);
  }
}

function clearTempConnection() {
  if (!state.tempConnection) return;
  state.tempConnection = null;
  els.viewport.classList.remove("connecting");
  drawConnections();
}

function addExtraConnection(from, to) {
  if (!from || !to || from === to || !state.nodes[from] || !state.nodes[to]) return false;
  if (!canUseNodeSide(from, "right") || !canUseNodeSide(to, "left")) return false;
  const exists = activeConnections().some(([currentFrom, currentTo]) => currentFrom === from && currentTo === to);
  if (exists) return false;
  state.extraConnections.push([from, to, "secondary"]);
  return true;
}

function ensureWorkflowConnection(from, to) {
  if (!from || !to || from === to || !state.nodes[from] || !state.nodes[to]) return false;
  const exists = activeConnections().some(([currentFrom, currentTo]) => currentFrom === from && currentTo === to);
  if (exists) return false;
  state.extraConnections.push([from, to, "secondary"]);
  return true;
}

function showNodeSidePopover(nodeId, side, clientX, clientY) {
  state.pendingAddSource = { nodeId, side };
  state.pendingAddPosition = null;
  showCanvasAddPopover(clientX, clientY);
  state.pendingAddSource = { nodeId, side };
}

function setupConnectorPlus(plus, nodeId, side) {
  let pressTimer = null;
  let connecting = false;
  let moved = false;
  let startPoint = null;

  function clearPressTimer() {
    if (!pressTimer) return;
    clearTimeout(pressTimer);
    pressTimer = null;
  }

  function beginConnection(event) {
    if (connecting) return;
    connecting = true;
    startPoint = getConnectionPoint(nodeId, side === "left" ? "left" : "right");
    state.tempConnection = {
      from: startPoint,
      to: viewportPointToCanvas(event.clientX, event.clientY),
    };
    els.viewport.classList.add("connecting");
    drawConnections();
  }

  plus.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    moved = false;
    connecting = false;
    startPoint = null;
    plus.setPointerCapture(event.pointerId);
    pressTimer = setTimeout(() => beginConnection(event), 180);
  });

  plus.addEventListener("pointermove", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!moved && Math.hypot(event.movementX || 0, event.movementY || 0) > 1) moved = true;
    if (!connecting && moved) {
      clearPressTimer();
      beginConnection(event);
    }
    if (!connecting) return;
    state.tempConnection = {
      from: startPoint,
      to: viewportPointToCanvas(event.clientX, event.clientY),
    };
    drawConnections();
  });

  plus.addEventListener("pointerup", (event) => {
    event.preventDefault();
    event.stopPropagation();
    clearPressTimer();
    els.viewport.classList.remove("connecting");
    const targetNode = document.elementFromPoint(event.clientX, event.clientY)?.closest(".workflow-node");
    const targetId = targetNode?.dataset.nodeId;
    if (connecting && targetId && targetId !== nodeId) {
      const connected = side === "left" ? addExtraConnection(targetId, nodeId) : addExtraConnection(nodeId, targetId);
      state.tempConnection = null;
      if (connected) setSelectedNode(targetId);
      render();
      return;
    }
    state.tempConnection = null;
    drawConnections();
    showNodeSidePopover(nodeId, side, event.clientX, event.clientY);
  });

  plus.addEventListener("pointercancel", clearTempConnection);
  plus.addEventListener("lostpointercapture", () => {
    if (connecting) clearTempConnection();
  });

  plus.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
}

function isNodeControlTarget(target) {
  if (target.closest(".canvas-library-preview")) return false;
  return Boolean(target.closest("button, input, select, textarea, label, .mini-task, .task-pack-card, .video-compose-popover, .connector-plus, .node-resize-handle"));
}

function nodeResizeBounds(role) {
  if (role === "tasks") return { minWidth: 420, maxWidth: 980, minHeight: 300, maxHeight: 860 };
  if (role === "sku_strategy") return { minWidth: 480, maxWidth: 860, minHeight: 360, maxHeight: 760 };
  if (role === "image_asset" || role === "video_result") return { minWidth: 420, maxWidth: 980, minHeight: 260, maxHeight: 820 };
  return { minWidth: 240, maxWidth: 760, minHeight: 140, maxHeight: 680 };
}

function setupNodeResize(handle, wrapper, nodeId) {
  let resizing = false;
  let startX = 0;
  let startY = 0;
  let startWidth = 0;
  let startHeight = 0;
  let activePointerId = null;

  const stopResize = () => {
    if (!resizing) return;
    resizing = false;
    activePointerId = null;
    wrapper.classList.remove("resizing");
    window.removeEventListener("pointermove", resizeMove);
    window.removeEventListener("pointerup", stopResize);
    window.removeEventListener("pointercancel", stopResize);
    saveState();
    drawConnections();
  };

  const resizeMove = (event) => {
    if (!resizing) return;
    if (activePointerId !== null && event.pointerId !== activePointerId) return;
    event.preventDefault();
    const node = state.nodes[nodeId];
    if (!node) return;
    const role = node.role || nodeId;
    const bounds = nodeResizeBounds(role);
    const scale = (node.scale || 100) / 100;
    const dx = (event.clientX - startX) / state.zoom / scale;
    const dy = (event.clientY - startY) / state.zoom / scale;
    const nextWidth = Math.min(bounds.maxWidth, Math.max(bounds.minWidth, startWidth + dx));
    const nextHeight = Math.min(bounds.maxHeight, Math.max(bounds.minHeight, startHeight + dy));
    node.width = Math.round(nextWidth);
    node.height = Math.round(nextHeight);
    wrapper.style.width = `${node.width}px`;
    wrapper.style.height = `${node.height}px`;
    wrapper.style.setProperty("--node-width", `${node.width}px`);
    wrapper.style.setProperty("--node-height", `${node.height}px`);
    applyTaskNodeLayoutVars(wrapper, nodeId, node);
    drawConnections();
  };

  handle.addEventListener("pointerdown", (event) => {
    const node = state.nodes[nodeId];
    if (!node || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    resizing = true;
    activePointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    startWidth = Number(node.width) || wrapper.offsetWidth;
    startHeight = Number(node.height) || wrapper.offsetHeight;
    wrapper.classList.add("resizing");
    setSelectedNode(nodeId);
    window.addEventListener("pointermove", resizeMove, { passive: false });
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);
  });

  handle.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
}

function setupNodeDrag(wrapper) {
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let originX = 0;
  let originY = 0;
  let groupOrigins = [];
  let hasMoved = false;
  let activePointerId = null;
  const nodeId = wrapper.dataset.nodeId;

  const stopDragging = () => {
    if (!dragging) return;
    const moved = hasMoved;
    dragging = false;
    activePointerId = null;
    window.removeEventListener("pointermove", moveDragging);
    window.removeEventListener("pointerup", stopDragging);
    window.removeEventListener("pointercancel", stopDragging);
    if (moved) {
      saveState();
      window.setTimeout(() => {
        delete wrapper.dataset.wasDragged;
      }, 0);
    }
  };

  const moveDragging = (event) => {
    if (!dragging) return;
    if (activePointerId !== null && event.pointerId !== activePointerId) return;
    event.preventDefault();
    let dx = (event.clientX - startX) / state.zoom;
    let dy = (event.clientY - startY) / state.zoom;
    if (!hasMoved && Math.hypot(event.clientX - startX, event.clientY - startY) > 3) {
      hasMoved = true;
      wrapper.dataset.wasDragged = "true";
    }
    const activeWidth = getNodeRenderedWidth(nodeId);
    const activeHeight = getNodeRenderedHeight(nodeId);
    const activeCenterX = originX + dx + activeWidth / 2;
    const activeCenterY = originY + dy + activeHeight / 2;
    const excludedIds = new Set(groupOrigins.map((origin) => origin.id));
    const snapXTarget = Object.keys(state.nodes)
      .filter((id) => !excludedIds.has(id))
      .map((id) => state.nodes[id].x + getNodeRenderedWidth(id) / 2)
      .find((centerX) => Math.abs(centerX - activeCenterX) <= 14);
    if (snapXTarget !== undefined) {
      dx += snapXTarget - activeCenterX;
    }
    const snapYTarget = Object.keys(state.nodes)
      .filter((id) => !excludedIds.has(id))
      .map((id) => state.nodes[id].y + getNodeRenderedHeight(id) / 2)
      .find((centerY) => Math.abs(centerY - activeCenterY) <= 14);
    if (snapYTarget !== undefined) {
      dy += snapYTarget - activeCenterY;
    }
    if (groupOrigins.length > 1) {
      groupOrigins.forEach(({ id, x, y }) => {
        state.nodes[id].x = x + dx;
        state.nodes[id].y = y + dy;
        const element = els.nodeLayer.querySelector(`[data-node-id="${id}"]`);
        if (element) {
          element.style.left = `${state.nodes[id].x}px`;
          element.style.top = `${state.nodes[id].y}px`;
        }
      });
    } else {
      state.nodes[nodeId].x = originX + dx;
      state.nodes[nodeId].y = originY + dy;
      wrapper.style.left = `${state.nodes[nodeId].x}px`;
      wrapper.style.top = `${state.nodes[nodeId].y}px`;
    }
    drawConnections();
  };

  wrapper.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || isNodeControlTarget(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!state.selectedNodeIds.includes(nodeId)) {
      setSelectedNode(nodeId);
      els.nodeLayer.querySelectorAll(".workflow-node").forEach((element) => element.classList.remove("selected", "multi-selected"));
      wrapper.classList.add("selected");
      renderInspector();
    }
    dragging = true;
    hasMoved = false;
    startX = event.clientX;
    startY = event.clientY;
    originX = state.nodes[nodeId].x;
    originY = state.nodes[nodeId].y;
    activePointerId = event.pointerId;
    groupOrigins = state.selectedNodeIds
      .filter((id) => state.nodes[id])
      .map((id) => ({ id, x: state.nodes[id].x, y: state.nodes[id].y }));
    window.addEventListener("pointermove", moveDragging, { passive: false });
    window.addEventListener("pointerup", stopDragging);
    window.addEventListener("pointercancel", stopDragging);
  });

  window.addEventListener("blur", stopDragging);
}

function renderTaskButtons() {
  if (!els.taskButtons && !els.canvasTaskButtons) return;
  if (!els.taskButtons || !els.canvasTaskButtons) {
    if (els.taskButtons) els.taskButtons.innerHTML = "";
    if (els.canvasTaskButtons) els.canvasTaskButtons.innerHTML = "";
    return;
  }
  els.taskButtons.innerHTML = "";
  els.canvasTaskButtons.innerHTML = "";
  taskDefinitions.forEach((task) => {
    const button = document.createElement("button");
    button.className = "task-button";
    button.type = "button";
    button.dataset.taskId = task.id;
    button.innerHTML = buttonWithIcon(taskIcons[task.id] || "▣", task.label);
    els.taskButtons.appendChild(button);

    const canvasButton = button.cloneNode(true);
    els.canvasTaskButtons.appendChild(canvasButton);
  });
}

function renderNodeButtons() {
  els.nodeButtons.innerHTML = "";
  els.canvasNodeButtons.innerHTML = "";
  nodeTemplates.forEach((node) => {
    const button = document.createElement("button");
    button.className = "task-button";
    button.type = "button";
    button.dataset.nodeRole = node.role;
    button.innerHTML = buttonWithIcon(roleIcons[node.role] || roleIcons.custom, node.title);
    els.nodeButtons.appendChild(button);

    const canvasButton = button.cloneNode(true);
    els.canvasNodeButtons.appendChild(canvasButton);
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function makeMockCandidateImage(item) {
  const ctx = getSkuContext(item?.skuId || DEFAULT_SKU_ID);
  const title = `${ctx.platform} / ${item.label}`;
  const subtitle = `${ctx.category} · ${ctx.style} · v${item.version}`;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="960" height="1200" viewBox="0 0 960 1200">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#111316"/>
          <stop offset="48%" stop-color="#20262a"/>
          <stop offset="100%" stop-color="#0f766e"/>
        </linearGradient>
      </defs>
      <rect width="960" height="1200" fill="url(#bg)"/>
      <rect x="86" y="88" width="788" height="1024" rx="46" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>
      <text x="116" y="164" fill="#f3f5f7" font-size="42" font-family="Microsoft YaHei, Segoe UI, sans-serif" font-weight="700">${escapeHtml(title)}</text>
      <text x="116" y="218" fill="#a2a9b2" font-size="26" font-family="Microsoft YaHei, Segoe UI, sans-serif">${escapeHtml(subtitle)}</text>
      <path d="M480 354 C392 354 326 430 326 548 C326 710 392 852 480 852 C568 852 634 710 634 548 C634 430 568 354 480 354 Z" fill="rgba(243,245,247,0.2)"/>
      <path d="M386 518 L574 518 L624 822 C579 862 524 884 480 884 C436 884 381 862 336 822 Z" fill="rgba(18,179,168,0.72)"/>
      <path d="M386 518 C418 474 542 474 574 518" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="10" stroke-linecap="round"/>
      <text x="116" y="1010" fill="#f3f5f7" font-size="30" font-family="Microsoft YaHei, Segoe UI, sans-serif">候选图占位预览</text>
      <text x="116" y="1056" fill="#a2a9b2" font-size="22" font-family="Microsoft YaHei, Segoe UI, sans-serif">接入真实 API 后替换这里的图片 URL</text>
    </svg>
  `;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function requestCandidateImage(item) {
  const skuId = item.skuId || DEFAULT_SKU_ID;
  const requestBody = {
    prompt: item.prompt,
    projectId: state.projectId,
    task: {
      uid: item.uid,
      projectId: state.projectId,
      label: item.label,
      type: item.type,
      aspectRatio: item.aspectRatio || "1:1",
      deliveryPurpose: item.deliveryPurposeLabel || "",
      version: item.version,
      role: item.role || "",
      sourceRiskNodeId: item.sourceRiskNodeId || "",
      sourceTaskNodeId: item.sourceTaskNodeId || "",
      supplementKind: item.supplementKind || "",
      riskPoint: item.riskPoint || "",
      riskAction: item.riskAction || "",
    },
    sku: getSkuContext(skuId),
    referenceImage: getReferenceImageForSku(skuId, "garment"),
    referenceImages: referenceAssetPayloadForSku(skuId),
  };

  try {
    return await postGenerateImageRequest(item, requestBody);
  } catch (error) {
    const recovered = await recoverGeneratedImageFromDisk(item).catch(() => null);
    if (recovered?.url) {
      return {
        ...recovered,
        source: recovered.source || "recovered",
        note: `接口返回等待异常，但已从本地输出目录恢复结果：${recovered.filePath || recovered.currentFilePath || "outputs/current"}`,
      };
    }
    throw error;
  }
}

async function postGenerateImageRequest(item, requestBody) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), IMAGE_REQUEST_TIMEOUT_MS);
  let response;
  try {
    response = await fetch("/api/generate-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("生图接口超过 4 分钟没有返回。已停止等待，可检查中转站额度/接口状态后重试。");
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (response.status === 404 || response.status === 405 || response.status === 501) {
    return {
      url: makeMockCandidateImage(item),
      source: "mock",
      note: "当前使用静态服务器，未检测到本地 API 代理。",
    };
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return {
      url: makeMockCandidateImage(item),
      source: "mock",
      note: "当前页面未运行本地 API 代理，已使用占位图。",
    };
  }

  const payload = await response.json();
  if (!response.ok || !payload.url) {
    throw new Error(payload.error || "API 未返回可用图片");
  }
  return payload;
}

async function recoverGeneratedImageFromDisk(item) {
  const ctx = getSkuContext(item?.skuId || DEFAULT_SKU_ID);
  const params = new URLSearchParams({
    taskUid: item.uid,
    platformKey: ctx.platformKey,
    categoryKey: ctx.categoryKey,
  });
  const response = await fetch(`/api/generated-image?${params.toString()}`);
  if (!response.ok) return null;
  const payload = await response.json();
  if (!payload?.url) return null;
  const recoveredTask = payload.task && typeof payload.task === "object" ? payload.task : {};
  if (recoveredTask.uid && recoveredTask.uid !== item.uid) return null;
  if (recoveredTask.version && Number(recoveredTask.version) !== Number(item.version)) return null;
  return payload;
}

function applyRecoveredImageToItem(item, payload) {
  if (!item || !payload?.url) return false;
  item.status = "generated";
  item.error = "";
  item.selectedImage = payload.url;
  item.candidates ||= [];
  const alreadyExists = item.candidates.some((candidate) => candidate.url === payload.url);
  if (!alreadyExists) {
    item.candidates.push({
      url: payload.url,
      filePath: payload.filePath || "",
      currentUrl: payload.currentUrl || "",
      currentFilePath: payload.currentFilePath || "",
      originalUrl: payload.originalUrl || "",
      width: payload.width || null,
      height: payload.height || null,
      requestedAspectRatio: payload.requestedAspectRatio || item.aspectRatio || "",
      requestedSize: payload.requestedSize || "",
      version: item.version,
      createdAt: payload.savedAt ? new Date(payload.savedAt).toLocaleString("zh-CN", { hour12: false }) : new Date().toLocaleString("zh-CN", { hour12: false }),
      source: payload.source || "recovered",
      model: payload.model || "",
      note: payload.note || (payload.filePath ? `已从本地输出恢复：${payload.filePath}` : "已从本地输出目录恢复。"),
    });
  }
  item.log ||= [];
  item.log.push({
    title: `${item.label} v${item.version} 已恢复本地结果`,
    body: payload.filePath ? `从 ${payload.filePath} 恢复到画布。` : "从 outputs/current 恢复到画布。",
  });
  return true;
}

async function recoverMissingLocalCandidateImages(options = {}) {
  const allowCreateMissingTasks = Boolean(options.allowCreateMissingTasks);
  const allowRegroup = Boolean(options.allowRegroup);
  const notify = Boolean(options.notify);
  const localIndex = await loadLocalGeneratedImageIndex();
  const byUid = new Map(localIndex.map((entry) => [entry?.task?.uid || entry?.taskUid || "", entry]).filter(([uid]) => uid));
  const regrouped = allowRegroup ? applyRecoveredTaskColumnGrouping(localIndex, { allowCreateMissingTasks }) : false;
  const queue = state.items.filter((item) => !latestCandidate(item)?.url);
  const shouldHydrateMissing = allowCreateMissingTasks && !state.items.some((item) => latestCandidate(item)?.url);

  let recovered = 0;
  for (const item of queue) {
    const payload = byUid.get(item.uid) || (allowCreateMissingTasks ? await recoverGeneratedImageFromDisk(item).catch(() => null) : null);
    if (!allowCreateMissingTasks && !recoveredPayloadBelongsToCurrentProject(payload)) continue;
    if (applyRecoveredImageToItem(item, payload)) recovered += 1;
  }
  if (shouldHydrateMissing && localIndex.length) {
    const existingUids = new Set(state.items.map((item) => item.uid));
    localIndex.forEach((payload, index) => {
      const uid = payload?.task?.uid || payload?.taskUid || "";
      if (!uid || existingUids.has(uid)) return;
      const item = createRecoveredItemFromPayload(payload, index, recoveredSkuIdFromPayload(payload, index));
      if (!item) return;
      state.items.push(item);
      existingUids.add(uid);
      if (applyRecoveredImageToItem(item, payload)) recovered += 1;
    });
  }
  const hydratedRegrouped = allowRegroup ? applyRecoveredTaskColumnGrouping(localIndex, { allowCreateMissingTasks }) : false;
  if (recovered || regrouped || hydratedRegrouped) {
    saveState();
    render();
  }
  if (notify) {
    showRunToast(
      recovered || regrouped || hydratedRegrouped ? "已从输出目录恢复" : "没有可恢复的新图片",
      [`恢复候选图 ${recovered} 张。`],
    );
  }
  return recovered;
}

async function recoverOutputsFromFolder() {
  const confirmed = window.confirm("将扫描 outputs/current 并恢复旧任务、旧候选图。可能会把历史输出重新分组到画布中，是否继续？");
  if (!confirmed) return;
  await recoverMissingLocalCandidateImages({
    allowCreateMissingTasks: true,
    allowRegroup: true,
    notify: true,
  });
}

async function loadLocalGeneratedImageIndex() {
  try {
    const response = await fetch("/api/generated-images?limit=120");
    if (!response.ok) return [];
    const payload = await response.json();
    return Array.isArray(payload?.items) ? payload.items.filter((entry) => entry?.url || entry?.currentUrl) : [];
  } catch {
    return [];
  }
}

function applyRecoveredTaskColumnGrouping(localIndex, options = {}) {
  if (!Array.isArray(localIndex) || !localIndex.length) return false;
  const allowCreateMissingTasks = Boolean(options.allowCreateMissingTasks);
  ensureSkus();
  const byUid = new Map(localIndex.map((payload, index) => [recoveredPayloadUid(payload), { payload, index }]).filter(([uid]) => uid));
  const grouped = new Map();
  let changed = false;

  state.items.forEach((item) => {
    const match = byUid.get(item.uid);
    if (!match) return;
    const { payload, index } = match;
    const skuId = recoveredSkuIdFromPayload(payload, index);
    if (!skuId) return;
    ensureRecoveredSkuFromPayload(payload, skuId);
    if ((item.skuId || DEFAULT_SKU_ID) !== skuId) {
      item.skuId = skuId;
      changed = true;
    }
    const task = payload?.task && typeof payload.task === "object" ? payload.task : {};
    if (task.sourceTaskNodeId && item.sourceTaskNodeId !== task.sourceTaskNodeId) {
      item.sourceTaskNodeId = task.sourceTaskNodeId;
      changed = true;
    }
    if (task.sourceRiskNodeId && item.sourceRiskNodeId !== task.sourceRiskNodeId) {
      item.sourceRiskNodeId = task.sourceRiskNodeId;
      changed = true;
    }
    if (task.role && item.role !== task.role) {
      item.role = task.role;
      changed = true;
    }
    const groupKey = recoveredTaskColumnKey(payload, skuId);
    if (!grouped.has(groupKey)) grouped.set(groupKey, { skuId, payloads: [] });
    grouped.get(groupKey).payloads.push(payload);
  });

  if (allowCreateMissingTasks) {
    localIndex.forEach((payload, index) => {
      const uid = recoveredPayloadUid(payload);
      if (!uid || state.items.some((item) => item.uid === uid)) return;
      const skuId = recoveredSkuIdFromPayload(payload, index);
      if (!skuId) return;
      ensureRecoveredSkuFromPayload(payload, skuId);
      const item = createRecoveredItemFromPayload(payload, index, skuId);
      if (!item) return;
      state.items.push(item);
      applyRecoveredImageToItem(item, payload);
      const groupKey = recoveredTaskColumnKey(payload, skuId);
      if (!grouped.has(groupKey)) grouped.set(groupKey, { skuId, payloads: [] });
      grouped.get(groupKey).payloads.push(payload);
      changed = true;
    });
  }

  Array.from(grouped.values()).forEach((group, index) => {
    if (ensureRecoveredTaskNodeForGroup(group.skuId, group.payloads, index)) changed = true;
  });

  if (pruneDuplicateRecoveredSupplementalItems(new Set(localIndex.map(recoveredPayloadUid).filter(Boolean)))) changed = true;
  if (pruneEmptySupplementalNodesAfterRecovery()) changed = true;
  if (pruneDuplicateSupplementalNodesAfterRecovery()) changed = true;
  if (pruneEmptyTaskNodesAfterRecovery()) changed = true;
  if (pruneRecoveredOnlyDownstreamNodes()) changed = true;
  state.skuCounter = Math.max(Number(state.skuCounter) || 2, nextSkuCounterFromSkus());
  return changed;
}

function recoveredPayloadUid(payload) {
  return payload?.task?.uid || payload?.taskUid || "";
}

function recoveredPayloadProjectId(payload) {
  return payload?.projectId || payload?.task?.projectId || payload?.project?.projectId || "";
}

function recoveredPayloadBelongsToCurrentProject(payload) {
  const projectId = recoveredPayloadProjectId(payload);
  return Boolean(projectId && projectId === state.projectId);
}

function recoveredSkuIdFromPayload(payload, index = 0) {
  const uid = recoveredPayloadUid(payload);
  const prefixed = String(uid).match(/^(sku_\d+)_/)?.[1];
  if (prefixed) return prefixed;
  const sourceTaskNodeId = payload?.task?.sourceTaskNodeId;
  if (sourceTaskNodeId) return `recovered_${safeFileName(sourceTaskNodeId).toLowerCase()}`;
  const platform = payload?.sku?.platformKey || "platform";
  const category = payload?.sku?.categoryKey || "category";
  const purpose = recoveredDeliveryPurposeId(payload) || "listing";
  return `recovered_${safeFileName(`${platform}_${category}_${purpose}`).toLowerCase()}`;
}

function recoveredTaskColumnKey(payload, skuId) {
  return payload?.task?.sourceTaskNodeId || skuId || DEFAULT_SKU_ID;
}

function recoveredDeliveryPurposeId(payload) {
  const task = payload?.task && typeof payload.task === "object" ? payload.task : {};
  if (task.deliveryPurposeId) return task.deliveryPurposeId;
  const byLabel = deliveryPurposeDefinitions.find((purpose) => purpose.label === task.deliveryPurpose || purpose.label === task.deliveryPurposeLabel);
  if (byLabel) return byLabel.id;
  const platformKey = payload?.sku?.platformKey;
  if (platformKey === "taobao") return "taobao_listing";
  if (platformKey === "xiaohongshu") return "xiaohongshu_seed";
  if (platformKey === "douyin") return "douyin_listing";
  return defaultDeliveryPurposes[0];
}

function ensureRecoveredSkuFromPayload(payload, skuId) {
  if (!skuId) return null;
  ensureSkus();
  const skuPayload = payload?.sku && typeof payload.sku === "object" ? payload.sku : {};
  const purposeId = recoveredDeliveryPurposeId(payload);
  const platformKey = skuPayload.platformKey || "douyin";
  const categoryKey = skuPayload.categoryKey || "dress";
  const styleKey = skuPayload.styleKey || "commute";
  const existing = state.skus.find((sku) => sku.id === skuId);
  const uidSuffix = skuId.match(/\d+$/)?.[0];
  const labelBase = payload?.task?.deliveryPurpose && payload.task.deliveryPurpose !== "风险补图"
    ? payload.task.deliveryPurpose
    : `${skuPayload.platform || platformNames[platformKey] || platformKey}任务`;
  const overrides = {
    label: uidSuffix ? `${labelBase} ${uidSuffix}` : labelBase,
    platform: platformNames[platformKey] ? platformKey : "custom",
    category: categoryNames[categoryKey] ? categoryKey : "custom",
    customCategory: categoryNames[categoryKey] ? "" : (skuPayload.category || categoryKey),
    style: styleNames[styleKey] ? styleKey : "custom",
    customStyle: styleNames[styleKey] ? "" : (skuPayload.style || styleKey),
    sellingPoints: skuPayload.sellingPoints || "显瘦、垂感",
    deliveryPurposes: [purposeId],
    garment: getReferenceImageForSku(DEFAULT_SKU_ID, "garment"),
    garmentFileName: state.referenceAssets?.garment?.fileName || "",
    model: getReferenceImageForSku(DEFAULT_SKU_ID, "model"),
    modelFileName: state.referenceAssets?.model?.fileName || "",
  };
  if (!existing) {
    state.skus.push(createSkuRecord(skuId, overrides));
    return state.skus.at(-1);
  }
  existing.label ||= overrides.label;
  existing.platform ||= overrides.platform;
  existing.category ||= overrides.category;
  existing.style ||= overrides.style;
  if (!Array.isArray(existing.deliveryPurposes) || !existing.deliveryPurposes.length) {
    existing.deliveryPurposes = overrides.deliveryPurposes;
  }
  if (!existing.sellingPoints) existing.sellingPoints = overrides.sellingPoints;
  return existing;
}

function ensureRecoveredTaskNodeForGroup(skuId, payloads, order = 0) {
  if (!skuId || !Array.isArray(payloads) || !payloads.length) return false;
  const preferredNodeId = payloads.find((payload) => payload?.task?.sourceTaskNodeId)?.task?.sourceTaskNodeId || "";
  const existingEntry = Object.entries(state.nodes || {}).find(([, node]) => node?.role === "tasks" && (node.skuId || DEFAULT_SKU_ID) === skuId);
  const nodeId = existingEntry?.[0] || (preferredNodeId && !state.nodes[preferredNodeId] ? preferredNodeId : `tasks_${state.nodeCounter++}`);
  const anchor = state.nodes.tasks || defaultNodes.tasks;
  const node = state.nodes[nodeId] || {};
  const sku = getSku(skuId);
  const x = Number(node.x);
  const y = Number(node.y);
  state.nodes[nodeId] = {
    ...node,
    role: "tasks",
    recoveredOnly: Boolean(node.recoveredOnly || !existingEntry || String(skuId).startsWith("recovered_")),
    skuId,
    title: node.title || `生图任务 · ${sku.label || skuId}`,
    type: node.type || "任务",
    x: Number.isFinite(x) ? x : (anchor.x || defaultNodes.tasks.x),
    y: Number.isFinite(y) ? y : (anchor.y || defaultNodes.tasks.y) + (order + 1) * ((anchor.height || defaultNodes.tasks.height) + 90),
    width: Math.max(Number(node.width) || 0, defaultNodes.tasks.width),
    height: Math.max(Number(node.height) || 0, defaultNodes.tasks.height),
    scale: Number(node.scale) || 100,
    notes: node.notes || `${sku.label || "平台任务"}的本地恢复图片任务列。`,
  };
  bumpNodeCounterForRecoveredNode(nodeId);
  ensureWorkflowConnection("sku_strategy", nodeId);
  return !existingEntry || preferredNodeId === nodeId;
}

function bumpNodeCounterForRecoveredNode(nodeId) {
  const suffix = String(nodeId || "").match(/_(\d+)$/)?.[1];
  const next = Number(suffix) + 1;
  if (Number.isFinite(next)) state.nodeCounter = Math.max(Number(state.nodeCounter) || 1, next);
}

function supplementalDedupKey(item) {
  if (!isSupplementalItem(item)) return "";
  return [
    item.skuId || DEFAULT_SKU_ID,
    item.sourceTaskNodeId || "",
    item.supplementKind || item.baseTaskId || item.taskId || "",
    item.aspectRatio || "",
  ].join("|");
}

function pruneDuplicateRecoveredSupplementalItems(preferredUids = new Set()) {
  const bestByKey = new Map();
  state.items.forEach((item, index) => {
    const key = supplementalDedupKey(item);
    if (!key) return;
    const score = (preferredUids.has(item.uid) ? 100 : 0) + (latestCandidate(item)?.url ? 10 : 0) + index / 10000;
    const current = bestByKey.get(key);
    if (!current || score > current.score) bestByKey.set(key, { item, score });
  });
  const keep = new Set(Array.from(bestByKey.values()).map((entry) => entry.item.uid));
  const before = state.items.length;
  state.items = state.items.filter((item) => {
    const key = supplementalDedupKey(item);
    return !key || keep.has(item.uid);
  });
  if (state.selectedId && !state.items.some((item) => item.uid === state.selectedId)) {
    state.selectedId = state.items[0]?.uid || null;
  }
  return state.items.length !== before;
}

function pruneEmptySupplementalNodesAfterRecovery() {
  const supplementalEntries = Object.entries(state.nodes || {}).filter(([, node]) => node?.role === "supplemental_tasks");
  const exactCounts = new Map(supplementalEntries.map(([nodeId]) => {
    const riskNodeId = resolveSupplementalRiskSourceForNode(nodeId);
    const count = riskNodeId ? state.items.filter((item) => item.sourceRiskNodeId === riskNodeId).length : 0;
    return [nodeId, count];
  }));
  const seenRiskNodeIds = new Set();
  const duplicateRiskNodes = [];
  supplementalEntries.forEach(([nodeId]) => {
    const riskNodeId = resolveSupplementalRiskSourceForNode(nodeId);
    if (!riskNodeId) return;
    if (seenRiskNodeIds.has(riskNodeId)) duplicateRiskNodes.push(nodeId);
    else seenRiskNodeIds.add(riskNodeId);
  });
  const hasExactBySku = new Map();
  supplementalEntries.forEach(([nodeId, node]) => {
    const skuId = node.skuId || DEFAULT_SKU_ID;
    if ((exactCounts.get(nodeId) || 0) > 0) hasExactBySku.set(skuId, true);
  });
  const removable = [...new Set([
    ...duplicateRiskNodes,
    ...supplementalEntries
    .filter(([nodeId, node]) => (exactCounts.get(nodeId) || 0) === 0 && hasExactBySku.get(node.skuId || DEFAULT_SKU_ID))
    .map(([nodeId]) => nodeId),
  ])];
  if (!removable.length) return false;
  removable.forEach((nodeId) => delete state.nodes[nodeId]);
  state.extraConnections = (Array.isArray(state.extraConnections) ? state.extraConnections : [])
    .filter(([from, to]) => !removable.includes(from) && !removable.includes(to));
  state.selectedNodeIds = state.selectedNodeIds.filter((nodeId) => state.nodes[nodeId]);
  if (state.selectedNodeId && removable.includes(state.selectedNodeId)) {
    state.selectedNodeId = state.selectedNodeIds[0] || null;
  }
  return true;
}

function pruneDuplicateSupplementalNodesAfterRecovery() {
  const seen = new Set();
  const removable = [];
  Object.entries(state.nodes || {}).forEach(([nodeId, node]) => {
    if (node?.role !== "supplemental_tasks") return;
    const itemKey = supplementalItemsForNode(nodeId).map((item) => item.uid).sort().join("|");
    if (!itemKey) return;
    if (seen.has(itemKey)) removable.push(nodeId);
    else seen.add(itemKey);
  });
  if (!removable.length) return false;
  removable.forEach((nodeId) => delete state.nodes[nodeId]);
  state.extraConnections = (Array.isArray(state.extraConnections) ? state.extraConnections : [])
    .filter(([from, to]) => !removable.includes(from) && !removable.includes(to));
  state.selectedNodeIds = state.selectedNodeIds.filter((nodeId) => state.nodes[nodeId]);
  if (state.selectedNodeId && removable.includes(state.selectedNodeId)) {
    state.selectedNodeId = state.selectedNodeIds[0] || null;
  }
  return true;
}

function pruneEmptyTaskNodesAfterRecovery() {
  const taskNodeIds = Object.entries(state.nodes || {})
    .filter(([, node]) => node?.role === "tasks")
    .map(([nodeId]) => nodeId);
  if (taskNodeIds.length <= 1) return false;
  const removable = taskNodeIds.filter((nodeId) => {
    const skuId = state.nodes[nodeId]?.skuId || DEFAULT_SKU_ID;
    return !state.items.some((item) => (
      (item.skuId || DEFAULT_SKU_ID) === skuId
      && !isSupplementalItem(item)
    ));
  });
  if (!removable.length) return false;
  removable.forEach((nodeId) => delete state.nodes[nodeId]);
  state.extraConnections = (Array.isArray(state.extraConnections) ? state.extraConnections : [])
    .filter(([from, to]) => !removable.includes(from) && !removable.includes(to));
  state.selectedNodeIds = state.selectedNodeIds.filter((nodeId) => state.nodes[nodeId]);
  if (!state.selectedNodeId || removable.includes(state.selectedNodeId)) {
    state.selectedNodeId = state.selectedNodeIds[0] || taskNodeIds.find((nodeId) => state.nodes[nodeId]) || null;
  }
  return true;
}

function sourceTaskNodeForWorkflowNode(nodeId) {
  const source = resolveWorkflowSourceForNode(nodeId);
  const sourceNode = source?.sourceNodeId ? state.nodes[source.sourceNodeId] : null;
  return sourceNode?.role === "tasks" ? sourceNode : null;
}

function taskNodeHasRegularItems(taskNode) {
  if (!taskNode || taskNode.role !== "tasks") return false;
  const skuId = taskNode.skuId || DEFAULT_SKU_ID;
  return state.items.some((item) => (
    (item.skuId || DEFAULT_SKU_ID) === skuId
    && !isSupplementalItem(item)
  ));
}

function pruneRecoveredOnlyDownstreamNodes() {
  const removable = [];
  Object.entries(state.nodes || {}).forEach(([nodeId, node]) => {
    if (!["copywriting", "return_risk", "supplemental_tasks"].includes(node?.role)) return;
    if (["copywriting", "return_risk", "supplemental_tasks"].includes(nodeId)) return;
    const sourceNode = sourceTaskNodeForWorkflowNode(nodeId);
    const sourceMissing = !sourceNode;
    const sourceRecoveredOnly = Boolean(sourceNode?.recoveredOnly);
    const sourceHasNoRegularItems = Boolean(sourceNode && !taskNodeHasRegularItems(sourceNode));
    if (node.role === "copywriting") {
      if ((sourceRecoveredOnly || sourceMissing || sourceHasNoRegularItems) && !node.copyData) removable.push(nodeId);
      return;
    }
    if (node.role === "return_risk") {
      if ((sourceRecoveredOnly || sourceMissing || sourceHasNoRegularItems) && !node.riskData) removable.push(nodeId);
      return;
    }
    const hasExactItems = supplementalItemsForNode(nodeId).length > 0;
    if ((sourceRecoveredOnly || sourceMissing || sourceHasNoRegularItems) && !hasExactItems) removable.push(nodeId);
  });
  if (!removable.length) return false;
  const removableSet = new Set(removable);
  removable.forEach((nodeId) => delete state.nodes[nodeId]);
  state.extraConnections = (Array.isArray(state.extraConnections) ? state.extraConnections : [])
    .filter(([from, to]) => !removableSet.has(from) && !removableSet.has(to));
  state.selectedNodeIds = state.selectedNodeIds.filter((nodeId) => state.nodes[nodeId]);
  if (state.selectedNodeId && removableSet.has(state.selectedNodeId)) {
    state.selectedNodeId = state.selectedNodeIds[0] || null;
  }
  return true;
}

function createRecoveredItemFromPayload(payload, index = 0, skuId = DEFAULT_SKU_ID) {
  const task = payload?.task && typeof payload.task === "object" ? payload.task : {};
  const uid = task.uid || payload?.taskUid || "";
  if (!uid) return null;
  const aspectRatio = task.aspectRatio || payload.requestedAspectRatio || "1:1";
  const baseTaskId = normalizeRecoveredBaseTaskId(task.baseTaskId || task.taskId || task.id || uid);
  const definition = taskDefinitionById(baseTaskId) || {};
  return {
    uid,
    skuId: skuId || DEFAULT_SKU_ID,
    taskId: task.id || task.taskId || `${baseTaskId}_${aspectKey(aspectRatio)}`,
    baseTaskId,
    label: task.label || definition.label || recoveredTaskLabel(baseTaskId),
    type: task.type || definition.type || (task.role === "supplemental" ? "supplemental_image" : "recovered_image"),
    purpose: task.purpose || definition.purpose || "从本地 outputs/current 恢复的生成结果。",
    aspectRatio,
    deliveryPurposeId: task.deliveryPurposeId || "",
    deliveryPurposeLabel: task.deliveryPurpose || task.deliveryPurposeLabel || "本地恢复",
    scale: 100,
    version: Number(task.version) || 1,
    status: "planned",
    prompt: task.prompt || "",
    promptEdited: Boolean(task.promptEdited),
    candidates: [],
    selectedImage: "",
    qualityChecks: createEmptyQualityChecks(),
    error: "",
    log: [{
      title: "已从本地输出目录恢复任务",
      body: payload.currentFilePath || payload.filePath || "outputs/current",
    }],
    role: task.role || (uid.includes("_supplement_") ? "supplemental" : ""),
    sourceRiskNodeId: task.sourceRiskNodeId || "",
    sourceTaskNodeId: task.sourceTaskNodeId || "",
    supplementKind: task.supplementKind || "",
    riskPoint: task.riskPoint || "",
    riskAction: task.riskAction || "",
    recoveredAt: new Date().toISOString(),
    recoveredSourcePath: payload.currentFilePath || payload.filePath || "",
    recoveredOrder: index,
  };
}

function normalizeRecoveredBaseTaskId(value) {
  const raw = String(value || "");
  if (raw.includes("supplement_size_fit")) return "supplement_size_fit";
  if (raw.includes("supplement_fabric_detail")) return "supplement_fabric_detail";
  if (raw.includes("supplement_side_back_fit")) return "supplement_side_back_fit";
  const known = ["detail_long", "xhs_note", "main", "cover", "clean", "model", "scene", "detail", "module"];
  const matched = known.find((id) => raw === id || raw.includes(`_${id}_`) || raw.endsWith(`_${id}`));
  if (matched) return matched;
  return "main";
}

function recoveredTaskLabel(baseTaskId) {
  return taskDefinitionById(baseTaskId)?.label || "恢复图片";
}

function videoStatusLabel(status) {
  return {
    idle: "未提交",
    submitting: "提交中",
    querying: "生成中",
    success: "已完成",
    failed: "失败",
  }[status] || status || "未提交";
}

function parseVideoDuration(value) {
  const duration = Number.parseInt(String(value || "5s").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(duration) ? duration : 5;
}

function videoAspectCssValue(ratio) {
  return {
    "9:16": "9 / 16",
    "1:1": "1 / 1",
    "16:9": "16 / 9",
  }[ratio] || "9 / 16";
}

function videoResultWidthForRatio(ratio) {
  return {
    "9:16": 320,
    "1:1": 420,
    "16:9": 560,
  }[ratio] || 320;
}

async function postVideoJson(endpoint, body) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `视频接口请求失败：HTTP ${response.status}`);
  }
  return payload;
}

function applyVideoPayloadToNode(node, payload) {
  node.videoSubmitId = payload.submitId || node.videoSubmitId || "";
  node.videoStatus = payload.videoUrl || payload.genStatus === "success" ? "success" : payload.genStatus || "querying";
  node.videoUrl = payload.videoUrl || node.videoUrl || "";
  node.videoFilePath = payload.videoFilePath || node.videoFilePath || "";
  node.videoOutputDir = payload.outputDir || node.videoOutputDir || "";
  node.videoError = payload.failReason || "";
  node.videoCommand = payload.command || node.videoCommand || "";
  node.videoMode = payload.mode || node.videoMode;
  node.videoModel = payload.modelVersion || node.videoModel;
  node.videoProvider = payload.provider || node.videoProvider || (String(node.videoModel || "").startsWith("kling-") ? "kling" : "dreamina");
  node.videoResolution = payload.resolution || node.videoResolution;
  node.videoGeneratedAt = new Date().toISOString();
}

function videoResultNodeFor(sourceNodeId) {
  return Object.entries(state.nodes || {}).find(([, node]) => (
    node?.role === "video_result" && node.sourceImageNodeId === sourceNodeId
  )) || null;
}

function ensureVideoResultNode(sourceNodeId) {
  const source = state.nodes[sourceNodeId];
  if (!source || source.role !== "image_asset") return null;
  if (source.linkedVideoNodeId && state.nodes[source.linkedVideoNodeId]) {
    normalizeVideoResultNode(state.nodes[source.linkedVideoNodeId]);
    return source.linkedVideoNodeId;
  }
  const existing = videoResultNodeFor(sourceNodeId);
  if (existing) {
    source.linkedVideoNodeId = existing[0];
    return existing[0];
  }
  const nodeId = `video_result_${state.nodeCounter++}`;
  state.nodes[nodeId] = normalizeVideoResultNode({
    role: "video_result",
    title: "视频结果",
    type: "输出",
    x: source.x + (source.width * ((source.scale || 100) / 100)) + 120,
    y: source.y,
    width: videoResultWidthForRatio(source.videoRatio || "9:16"),
    scale: 100,
    sourceImageNodeId: sourceNodeId,
    videoRatio: source.videoRatio || "9:16",
  });
  source.linkedVideoNodeId = nodeId;
  addExtraConnection(sourceNodeId, nodeId);
  return nodeId;
}

function syncVideoResultNode(sourceNodeId) {
  const source = state.nodes[sourceNodeId];
  if (!source || source.role !== "image_asset") return null;
  const resultNodeId = source.linkedVideoNodeId || videoResultNodeFor(sourceNodeId)?.[0];
  if (!resultNodeId || !state.nodes[resultNodeId]) return null;
  const result = normalizeVideoResultNode(state.nodes[resultNodeId]);
  result.videoStatus = source.videoStatus || result.videoStatus;
  result.videoSubmitId = source.videoSubmitId || result.videoSubmitId;
  result.videoUrl = source.videoUrl || result.videoUrl;
  result.videoFilePath = source.videoFilePath || result.videoFilePath;
  result.videoError = source.videoError || "";
  result.videoOutputDir = source.videoOutputDir || result.videoOutputDir;
  result.videoPrompt = source.videoPrompt || result.videoPrompt;
  result.videoMode = source.videoMode || result.videoMode;
  result.videoModel = source.videoModel || result.videoModel;
  result.videoRatio = source.videoRatio || result.videoRatio || "9:16";
  result.videoResolution = source.videoResolution || result.videoResolution;
  result.videoDuration = source.videoDuration || result.videoDuration;
  result.width = videoResultWidthForRatio(result.videoRatio);
  source.linkedVideoNodeId = resultNodeId;
  return resultNodeId;
}

function clearVideoPolling(nodeId) {
  const current = videoPollTimers.get(nodeId);
  if (current?.timer) clearTimeout(current.timer);
  videoPollTimers.delete(nodeId);
}

function scheduleVideoPolling(nodeId, attempt = 0) {
  const node = state.nodes[nodeId];
  if (!node || node.role !== "image_asset" || !node.videoSubmitId || node.videoUrl) {
    clearVideoPolling(nodeId);
    return;
  }
  if (attempt >= VIDEO_POLL_MAX_ATTEMPTS) {
    clearVideoPolling(nodeId);
    node.videoStatus = "querying";
    node.videoError = "视频任务仍在生成中，可以稍后点击“查询结果”。";
    syncVideoResultNode(nodeId);
    saveState();
    if (state.selectedNodeId === nodeId || state.selectedNodeId === node.linkedVideoNodeId) render();
    return;
  }
  clearVideoPolling(nodeId);
  const timer = setTimeout(async () => {
    const latestNode = state.nodes[nodeId];
    if (!latestNode || latestNode.role !== "image_asset" || !latestNode.videoSubmitId || latestNode.videoUrl) {
      clearVideoPolling(nodeId);
      return;
    }
    try {
      const payload = await postVideoJson("/api/query-video", {
        submitId: latestNode.videoSubmitId,
        context: {
          nodeId,
          sourceItemUid: latestNode.sourceItemUid || "",
        },
      });
      applyVideoPayloadToNode(latestNode, payload);
      syncVideoResultNode(nodeId);
      if (latestNode.videoUrl) {
        clearVideoPolling(nodeId);
        showRunToast("视频结果已自动同步", [`文件：${latestNode.videoFilePath}`]);
        render();
        return;
      }
    } catch (error) {
      latestNode.videoError = error.message || "自动查询视频失败";
      syncVideoResultNode(nodeId);
    }
    saveState();
    if (state.selectedNodeId === nodeId || state.selectedNodeId === latestNode.linkedVideoNodeId) render();
    scheduleVideoPolling(nodeId, attempt + 1);
  }, VIDEO_POLL_INTERVAL_MS);
  videoPollTimers.set(nodeId, { timer, attempt });
}

function restoreVideoPolling() {
  Object.entries(state.nodes || {}).forEach(([nodeId, node]) => {
    if (node?.role === "image_asset" && node.videoSubmitId && !node.videoUrl && ["submitting", "querying", "success"].includes(node.videoStatus)) {
      scheduleVideoPolling(nodeId, 0);
    }
  });
}

function imageAssetVideoRequest(node) {
  return {
    imageUrl: imageAssetUrl(node),
    imagePath: node.sourceFilePath || "",
    endImageUrl: node.videoEndFrame || "",
    prompt: node.videoPrompt || "",
    mode: node.videoMode || "multimodal",
    ratio: node.videoRatio || "9:16",
    duration: parseVideoDuration(node.videoDuration),
    modelVersion: node.videoModel || "seedance2.0fast",
    provider: String(node.videoModel || "").startsWith("kling-") ? "kling" : node.videoProvider || "",
    resolution: node.videoResolution || "720p",
    context: {
      nodeId: state.selectedNodeId,
      sourceItemUid: node.sourceItemUid || "",
      sourceLabel: node.sourceLabel || "",
    },
  };
}

async function generateVideoForNode(nodeId) {
  const node = state.nodes[nodeId];
  if (!node || node.role !== "image_asset") return;
  normalizeImageAssetNode(node);
  const imageUrl = imageAssetUrl(node);
  if (!imageUrl) {
    showRunToast("缺少图片素材", ["请先从生图任务里拖出一张已有候选图。"]);
    return;
  }
  if (!node.videoPrompt.trim()) {
    showRunToast("缺少视频提示词", ["请先填写这张图片要生成的视频动作、镜头和商品展示要求。"]);
    return;
  }
  if (node.videoMode === "frames" && !node.videoEndFrame) {
    showRunToast("缺少尾帧图片", ["首尾帧模式需要再上传一张尾帧图，或切回“全能参考”。"]);
    return;
  }
  const providerName = String(node.videoModel || "").startsWith("kling-") ? "可灵 API" : "即梦 CLI";
  const confirmed = window.confirm(`这会调用${providerName}生成视频并消耗额度，是否继续？`);
  if (!confirmed) return;
  const resultNodeId = ensureVideoResultNode(nodeId);
  node.videoStatus = "submitting";
  node.videoError = "";
  syncVideoResultNode(nodeId);
  setSelectedNode(resultNodeId || nodeId);
  render();
  try {
    const payload = await postVideoJson("/api/generate-video", imageAssetVideoRequest(node));
    applyVideoPayloadToNode(node, payload);
    syncVideoResultNode(nodeId);
    if (node.videoSubmitId && !node.videoUrl) {
      scheduleVideoPolling(nodeId);
    }
    showRunToast(
      node.videoUrl ? "视频已生成" : "视频任务已提交",
      [
        node.videoSubmitId ? `submit_id：${node.videoSubmitId}` : "",
        node.videoUrl ? `文件：${node.videoFilePath}` : "生成完成后会自动同步，也可以稍后点击“查询结果”。",
      ].filter(Boolean),
    );
  } catch (error) {
    node.videoStatus = "failed";
    node.videoError = error.message || "视频生成失败";
    syncVideoResultNode(nodeId);
    showRunToast("视频生成失败", [node.videoError]);
  }
  saveState();
  setSelectedNode(node.linkedVideoNodeId || nodeId);
  render();
}

async function queryVideoForNode(nodeId) {
  const target = state.nodes[nodeId];
  const sourceNodeId = target?.role === "video_result" ? target.sourceImageNodeId : nodeId;
  const node = state.nodes[sourceNodeId];
  if (!node?.videoSubmitId) return;
  normalizeImageAssetNode(node);
  node.videoStatus = "querying";
  node.videoError = "";
  syncVideoResultNode(sourceNodeId);
  setSelectedNode(node.linkedVideoNodeId || sourceNodeId);
  render();
  try {
    const payload = await postVideoJson("/api/query-video", {
      submitId: node.videoSubmitId,
      provider: node.videoProvider || (String(node.videoModel || "").startsWith("kling-") ? "kling" : ""),
      modelVersion: node.videoModel || "",
      mode: node.videoMode || "multimodal",
      duration: parseVideoDuration(node.videoDuration),
      resolution: node.videoResolution || "720p",
      context: {
        nodeId: sourceNodeId,
        sourceItemUid: node.sourceItemUid || "",
      },
    });
    applyVideoPayloadToNode(node, payload);
    syncVideoResultNode(sourceNodeId);
    if (node.videoSubmitId && !node.videoUrl) {
      scheduleVideoPolling(sourceNodeId);
    } else {
      clearVideoPolling(sourceNodeId);
    }
    showRunToast(
      node.videoUrl ? "视频结果已下载" : "视频仍在生成",
      [node.videoUrl ? `文件：${node.videoFilePath}` : `submit_id：${node.videoSubmitId}`],
    );
  } catch (error) {
    node.videoStatus = "failed";
    node.videoError = error.message || "查询视频失败";
    syncVideoResultNode(sourceNodeId);
    showRunToast("查询视频失败", [node.videoError]);
  }
  saveState();
  setSelectedNode(node.linkedVideoNodeId || sourceNodeId);
  render();
}

function resetItemsForRegeneration(items) {
  items.forEach((item) => {
    item.status = "needs_revision";
    item.error = "";
    item.log ||= [];
    item.log.push({
      title: `${item.label} 准备重新生成`,
      body: "旧候选图仍保留在历史记录和 outputs/history 文件夹中，新图会替换当前候选图。",
    });
  });
}

function candidateStorageLabel(candidate) {
  if (!candidate) return "";
  if (candidate.filePath) return candidate.filePath;
  if (candidate.url?.startsWith("/outputs/")) return candidate.url.replace(/^\//, "");
  return "";
}

function renderResultPreview(item) {
  if (!item) {
    els.resultPreview.classList.add("hidden");
    els.resultPreview.innerHTML = "";
    els.generateButton.classList.add("hidden");
    return;
  }
  els.resultPreview.classList.remove("hidden");
  els.generateButton.classList.remove("hidden");
  els.generateButton.disabled = item.status === "generating";
  els.generateButton.textContent = item.status === "generating"
    ? "生成中..."
    : item.status === "failed" || item.status === "generated"
      ? "重新生成候选图"
      : "生成候选图";

  if (item.status === "generating") {
    els.resultPreview.innerHTML = `<div class="result-preview-empty">正在请求生图接口，通常需要 1-4 分钟。超过 4 分钟会停止等待，并自动检查本地输出目录。</div>`;
    return;
  }

  if (item.status === "failed") {
    els.resultPreview.innerHTML = `<div class="result-preview-empty">生成失败：${escapeHtml(item.error || "接口没有返回可用图片")}<br />可以直接点击“重新生成候选图”重试。</div>`;
    return;
  }

  refreshComputedQualityChecks(item);
  const latest = latestCandidate(item);
  if (latest?.url) {
    const images = allCandidateImages(item);
    els.resultPreview.innerHTML = `
      <img src="${latest.url}" alt="${item.label}候选图预览" data-preview-src="${latest.url}" data-preview-caption="${item.label}候选图预览" data-preview-item="${item.uid}" />
      <div class="result-preview-meta">
        <span>${statusLabel(item.status) || item.status} · v${item.version}</span>
        <span>${latest.source === "mock" ? "本地预览" : latest.model || "API"} · ${latest.createdAt || ""}</span>
      </div>
      ${candidateStorageLabel(latest) ? `<div class="result-file-path">${escapeHtml(candidateStorageLabel(latest))}</div>` : ""}
      <div class="candidate-strip">
        ${images.map((image, index) => `
          <button type="button" class="${image.url === latest.url ? "active" : ""}" data-preview-src="${image.url}" data-preview-caption="${image.caption}" data-preview-item="${item.uid}">
            v${image.candidate.version || item.version}.${index + 1}
          </button>
        `).join("")}
        ${images.length > 1 ? `<button type="button" data-compare-item="${item.uid}">对比</button>` : ""}
      </div>
    `;
    return;
  }
  const message = item.status === "failed" && item.error
    ? `生成失败：${item.error}`
    : "还没有候选图。点击“生成候选图”后，这里会显示图片结果。";
  els.resultPreview.innerHTML = `<div class="result-preview-empty">${message}</div>`;
}

function getProjectChecks() {
  const generatedCount = generatedItems().length;
  const approvedCount = approvedItems().length;
  const failedCount = failedItems().length;
  const checks = [
    {
      label: "服装图",
      ok: hasGarmentReference(),
      blocking: true,
      detail: hasGarmentReference() ? "已上传服装图" : "缺少服装图，批量生图会被拦截。",
    },
    {
      label: "模特图",
      ok: Boolean(getReferenceImage("model")),
      blocking: false,
      detail: getReferenceImage("model")
        ? "已上传模特图，生成时会作为人物参考。"
        : "未上传模特图，系统会生成默认电商模特。",
    },
    {
      label: "SKU 信息",
      ok: Boolean(els.platform.value && els.category.value && els.style.value && els.sellingPoints.value.trim()),
      blocking: true,
      detail: `${platformNames[els.platform.value]} / ${getSelectedCategoryLabel()} / ${getSelectedStyleLabel()}`,
    },
    {
      label: "图片任务",
      ok: state.items.length > 0,
      blocking: true,
      detail: state.items.length
        ? `${state.items.length} 个任务`
        : "当前没有生图任务。请先点击左侧“生成任务包”，或手动添加图片任务。",
    },
    {
      label: "生成结果",
      ok: generatedCount > 0,
      blocking: false,
      detail: `${generatedCount}/${state.items.length || 0} 张已有候选图`,
    },
    {
      label: "失败任务",
      ok: failedCount === 0,
      blocking: false,
      detail: failedCount ? `${failedCount} 个失败任务可单独重试或批量重跑。` : "暂无失败任务",
    },
    {
      label: "已通过图片",
      ok: approvedCount > 0,
      blocking: false,
      detail: `${approvedCount} 张已通过，导出会同时保留全部候选图。`,
    },
  ];
  return checks;
}

function blockingProjectIssues() {
  return getProjectChecks().filter((check) => check.blocking && !check.ok);
}

function skuIssueLabel(skuId) {
  const sku = getSku(skuId || DEFAULT_SKU_ID);
  const ctx = getSkuContext(skuId || DEFAULT_SKU_ID);
  return sku?.label ? `${sku.label}（${ctx.category}）` : ctx.category;
}

function blockingQueueIssues(queue = state.items) {
  const targetItems = Array.isArray(queue) ? queue : [];
  if (!targetItems.length) return [];
  const issues = [];
  const missingGarmentSkuIds = [...new Set(targetItems
    .filter((item) => !getReferenceImageForSku(item.skuId || DEFAULT_SKU_ID, "garment"))
    .map((item) => item.skuId || DEFAULT_SKU_ID))];
  if (missingGarmentSkuIds.length) {
    issues.push({
      label: "服装图",
      ok: false,
      blocking: true,
      detail: missingGarmentSkuIds.length === 1
        ? `${skuIssueLabel(missingGarmentSkuIds[0])} 缺少服装图。`
        : `${missingGarmentSkuIds.length} 个 SKU 缺少服装图：${missingGarmentSkuIds.map(skuIssueLabel).join("、")}。`,
    });
  }
  const missingInfoSkuIds = [...new Set(targetItems
    .filter((item) => {
      const ctx = getSkuContext(item.skuId || DEFAULT_SKU_ID);
      return !ctx.platformKey || !ctx.category || !ctx.style || !String(ctx.sellingPoints || "").trim();
    })
    .map((item) => item.skuId || DEFAULT_SKU_ID))];
  if (missingInfoSkuIds.length) {
    issues.push({
      label: "SKU 信息",
      ok: false,
      blocking: true,
      detail: missingInfoSkuIds.length === 1
        ? `${skuIssueLabel(missingInfoSkuIds[0])} 的平台、品类、风格或卖点还不完整。`
        : `${missingInfoSkuIds.length} 个 SKU 的策略信息不完整：${missingInfoSkuIds.map(skuIssueLabel).join("、")}。`,
    });
  }
  return issues;
}

function showRunToast(title, details = []) {
  els.runToast.innerHTML = `
    <strong>${escapeHtml(title)}</strong>
    ${details.length ? `<ul>${details.map((detail) => `<li>${escapeHtml(detail)}</li>`).join("")}</ul>` : ""}
  `;
  els.runToast.classList.remove("hidden");
  clearTimeout(showRunToast.timer);
  showRunToast.timer = setTimeout(() => {
    els.runToast.classList.add("hidden");
  }, 5200);
}

function openRailTool(tool) {
  state.railTool = tool;
  renderRailToolPanel();
}

function closeRailToolPanel() {
  state.railTool = null;
  els.railToolPanel.classList.add("hidden");
  els.railAddButton.classList.add("active");
  els.railProjectsButton.classList.remove("active");
  els.railAssetsButton.classList.remove("active");
  els.railHistoryButton.classList.remove("active");
}

function renderRailToolPanel() {
  if (!state.railTool) {
    closeRailToolPanel();
    return;
  }
  const toolConfig = {
    projects: { eyebrow: "Projects", title: "项目" },
    assets: { eyebrow: "Assets", title: "素材库" },
    history: { eyebrow: "History", title: "生成历史" },
  }[state.railTool] || { eyebrow: "Tools", title: "工具" };
  const isProjects = state.railTool === "projects";
  const isAssets = state.railTool === "assets";
  els.railAddButton.classList.remove("active");
  els.railToolEyebrow.textContent = toolConfig.eyebrow;
  els.railToolTitle.textContent = toolConfig.title;
  els.railProjectsButton.classList.toggle("active", isProjects);
  els.railAssetsButton.classList.toggle("active", isAssets);
  els.railHistoryButton.classList.toggle("active", state.railTool === "history");
  if (isProjects) {
    els.railToolBody.innerHTML = `<div class="tool-empty"><strong>正在读取项目</strong><span>当前画布仍会继续自动保存。</span></div>`;
    els.railToolPanel.classList.remove("hidden");
    void refreshProjectRailPanel();
    return;
  }
  els.railToolBody.innerHTML = isAssets ? renderAssetLibraryMarkup() : renderHistoryMarkup();
  bindRailToolPanelEvents();
  els.railToolPanel.classList.remove("hidden");
}

function formatProjectTime(value) {
  if (!value) return "未记录时间";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "未记录时间";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function renderProjectRailMarkup(records) {
  const currentArchive = records.find((record) => record.id === state.projectId);
  const historical = records.filter((record) => record.id !== state.projectId);
  const currentPreview = generatedHistoryEntries()[0]?.url || "";
  return `
    <section class="current-project-block">
      <div class="project-section-label">
        <span>当前项目</span>
        <em>自动保存中</em>
      </div>
      <article class="project-card current">
        ${currentPreview
          ? `<div class="project-preview"><img src="${escapeHtml(currentPreview)}" alt="${escapeHtml(projectDisplayName())}" /></div>`
          : `<div class="project-preview empty"><span>暂无生成预览</span></div>`}
        <div class="project-card-body">
          <strong>${escapeHtml(projectDisplayName())}</strong>
          <span>${escapeHtml(getSkuContext().platform)} · ${escapeHtml(getSkuContext().category)} · ${escapeHtml(getSkuContext().style)}</span>
          <small>${generatedItems().length}/${state.items.length} 已生成 · ${approvedItems().length} 已通过</small>
          <small>${currentArchive ? `最近归档 ${formatProjectTime(currentArchive.updatedAt)}` : "尚未归档到历史项目"}</small>
        </div>
        <div class="project-card-actions">
          <button type="button" data-project-archive>归档当前版本</button>
          <button type="button" data-project-new>新建项目</button>
          <button type="button" data-project-recover-outputs>从输出目录恢复</button>
        </div>
      </article>
    </section>
    <section class="historical-project-block">
      <div class="project-section-label">
        <span>历史项目</span>
        <em>${historical.length} 个</em>
      </div>
      ${historical.length
        ? `<div class="project-history-list">
          ${historical.map((record) => `
            <article class="project-card historical">
              ${record.previewUrl
                ? `<div class="project-preview"><img src="${escapeHtml(record.previewUrl)}" alt="${escapeHtml(record.name || "历史项目")}" /></div>`
                : `<div class="project-preview empty"><span>暂无预览</span></div>`}
              <div class="project-card-body">
                <strong>${escapeHtml(record.name || "未命名项目")}</strong>
                <span>${escapeHtml(record.platform || "未设置平台")} · ${escapeHtml(record.category || "未设置品类")}</span>
                <small>${Number(record.generatedCount) || 0}/${Number(record.taskCount) || 0} 已生成 · ${Number(record.approvedCount) || 0} 已通过</small>
                <small>更新于 ${formatProjectTime(record.updatedAt)}</small>
              </div>
              <div class="project-card-actions">
                <button type="button" data-project-open="${escapeHtml(record.id)}">打开</button>
                <button type="button" class="danger" data-project-delete="${escapeHtml(record.id)}">删除</button>
              </div>
            </article>
          `).join("")}
        </div>`
        : `<div class="tool-empty compact"><strong>暂无历史项目</strong><span>归档当前项目或新建项目后，旧项目会出现在这里。</span></div>`}
    </section>
  `;
}

let projectRailRenderVersion = 0;

async function refreshProjectRailPanel() {
  const renderVersion = ++projectRailRenderVersion;
  try {
    const records = await readProjectArchives();
    if (renderVersion !== projectRailRenderVersion || state.railTool !== "projects") return;
    els.railToolBody.innerHTML = renderProjectRailMarkup(records);
    bindRailToolPanelEvents();
  } catch (error) {
    if (state.railTool !== "projects") return;
    els.railToolBody.innerHTML = `
      <div class="tool-empty">
        <strong>项目历史不可用</strong>
        <span>${escapeHtml(error?.message || "浏览器数据库打开失败。")}</span>
      </div>
    `;
  }
}

async function openAssetPicker(assetId) {
  state.assetPicker = { open: true, assetId };
  renderAssetPicker();
  await refreshAssetLibraryFromFolder(assetId);
  renderAssetPicker();
}

function closeAssetPicker() {
  state.assetPicker = { open: false, assetId: null };
  els.assetPickerModal.classList.add("hidden");
  els.assetPickerBody.innerHTML = "";
}

function renderAssetPicker() {
  if (!state.assetPicker.open || !state.assetPicker.assetId) {
    closeAssetPicker();
    return;
  }
  const definition = referenceAssetDefinitions.find((asset) => asset.id === state.assetPicker.assetId);
  const entries = assetLibraryEntries(state.assetPicker.assetId);
  els.assetPickerSubtitle.textContent = state.assetPicker.assetId === "garment" ? "Garment Library" : "Model Library";
  els.assetPickerTitle.textContent = state.assetPicker.assetId === "garment" ? "服装库" : "模特库";
  els.assetPickerBody.innerHTML = `
    <label class="asset-dropzone" data-asset-dropzone>
      <input type="file" accept="image/*" multiple data-asset-picker-upload />
      <strong>拖动图片到这里上传</strong>
      <span>支持多张图片，会加入当前${definition?.label || "素材"}库，上传后可直接看到缩略图。</span>
    </label>
    ${entries.length
      ? `
      <div class="asset-picker-grid">
        ${entries.map((entry, index) => `
          <article class="asset-picker-card">
            <button type="button" class="asset-picker-thumb" data-picker-preview="${escapeHtml(entry.image)}" data-picker-caption="${escapeHtml(entry.label)}">
              <img src="${entry.image}" alt="${escapeHtml(entry.label)}" />
            </button>
            <div class="asset-picker-meta">
              <strong>${escapeHtml(entry.label)}</strong>
              <span>${escapeHtml(entry.note || definition?.purpose || "")}</span>
            </div>
            <div class="asset-picker-actions">
              <button type="button" class="asset-picker-use" data-picker-use="${index}">选用</button>
              ${entry.source === "current"
                ? `<button type="button" class="asset-picker-remove" data-picker-remove-current="${escapeHtml(entry.id)}">移除当前</button>`
                : entry.source !== "sample"
                  ? `<button type="button" class="asset-picker-remove" data-picker-delete="${escapeHtml(entry.id)}">删除</button>`
                  : ""}
            </div>
          </article>
        `).join("")}
      </div>
    `
      : `<div class="tool-empty"><strong>暂无可用素材</strong><span>先上传一张${definition?.label || "素材"}，它会自动沉淀到这里。</span></div>`}
  `;

  const uploadInput = els.assetPickerBody.querySelector("[data-asset-picker-upload]");
  uploadInput?.addEventListener("change", () => {
    addFilesToAssetLibrary(state.assetPicker.assetId, uploadInput.files);
  });
  const dropzone = els.assetPickerBody.querySelector("[data-asset-dropzone]");
  ["dragenter", "dragover"].forEach((eventName) => {
    dropzone?.addEventListener(eventName, (event) => {
      event.preventDefault();
      event.stopPropagation();
      dropzone.classList.add("drag-over");
    });
  });
  ["dragleave", "drop"].forEach((eventName) => {
    dropzone?.addEventListener(eventName, (event) => {
      event.preventDefault();
      event.stopPropagation();
      dropzone.classList.remove("drag-over");
      if (eventName === "drop") {
        addFilesToAssetLibrary(state.assetPicker.assetId, event.dataTransfer?.files);
      }
    });
  });
  els.assetPickerBody.querySelectorAll("[data-picker-use]").forEach((button) => {
    button.addEventListener("click", () => {
      const entry = entries[Number(button.dataset.pickerUse)];
      setReferenceAssetFromLibrary(state.assetPicker.assetId, entry);
    });
  });
  els.assetPickerBody.querySelectorAll("[data-picker-delete]").forEach((button) => {
    button.addEventListener("click", async () => {
      await deleteAssetFromLibrary(state.assetPicker.assetId, button.dataset.pickerDelete);
    });
  });
  els.assetPickerBody.querySelectorAll("[data-picker-remove-current]").forEach((button) => {
    button.addEventListener("click", () => {
      clearReferenceAsset(state.assetPicker.assetId);
      openAssetPicker(state.assetPicker.assetId);
    });
  });
  els.assetPickerBody.querySelectorAll("[data-picker-preview]").forEach((button) => {
    button.addEventListener("click", () => {
      const images = entries.map((entry) => ({
        url: entry.image,
        caption: entry.label,
        itemUid: null,
      }));
      const startIndex = images.findIndex((image) => image.url === button.dataset.pickerPreview);
      openImageLightbox(button.dataset.pickerPreview, button.dataset.pickerCaption || "素材预览", images);
      state.lightbox.index = Math.max(0, startIndex);
      renderLightbox();
    });
  });
  els.assetPickerModal.classList.remove("hidden");
}

function renderGeneratedAssetLibraryMarkup(entries) {
  const visibleEntries = entries.slice(0, 18);
  if (!visibleEntries.length) {
    return `
      <div class="tool-empty compact">
        <strong>暂无生成素材</strong>
        <span>主图、补图等候选图生成成功后，会同步出现在这里。</span>
      </div>
    `;
  }
  return `
    <div class="generated-asset-grid">
      ${visibleEntries.map((entry) => {
        const roleLabel = isSupplementalItem(entry.item)
          ? "风险补图"
          : entry.item.deliveryPurposeLabel || "生图任务";
        const storageLabel = candidateStorageLabel(entry.candidate);
        return `
          <article class="generated-asset-card">
            <button type="button" class="generated-asset-thumb" data-rail-preview-src="${escapeHtml(entry.url)}" data-rail-preview-caption="${escapeHtml(entry.caption)}" data-rail-preview-item="${escapeHtml(entry.item.uid)}">
              <img src="${escapeHtml(entry.url)}" alt="${escapeHtml(entry.caption)}" />
            </button>
            <div class="generated-asset-meta">
              <strong>${escapeHtml(entry.item.label)}</strong>
              <span>${escapeHtml(roleLabel)} · ${escapeHtml(entry.item.aspectRatio || "1:1")} · v${entry.candidate.version || entry.item.version}</span>
              ${storageLabel ? `<small>${escapeHtml(storageLabel)}</small>` : ""}
            </div>
            <button type="button" class="generated-asset-locate" data-history-select="${escapeHtml(entry.item.uid)}">定位</button>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function renderAssetLibraryMarkup() {
  const garmentReady = hasGarmentReference();
  const modelReady = Boolean(getReferenceImage("model"));
  const generatedEntries = generatedHistoryEntries();
  return `
    <div class="tool-summary asset-summary">
      <div>
        <strong>${activeReferenceAssets().length}/${referenceAssetDefinitions.length}</strong>
        <span>参考素材</span>
      </div>
      <p>${garmentReady ? "服装图已就绪，可以进入生成。" : "还缺服装图，一键生成会被拦截。"}${modelReady ? " 模特图会作为人物参考。" : " 未上传模特图时会生成默认模特。"}</p>
    </div>
    <div class="asset-library-list">
      ${referenceAssetDefinitions.map((definition) => {
        const asset = getReferenceAsset(definition.id);
        return `
          <section class="asset-card ${asset.image ? "filled" : ""}">
            <div class="asset-card-head">
              <div>
                <strong>${escapeHtml(definition.label)}${definition.required ? " *" : ""}</strong>
                <small>${escapeHtml(definition.purpose)}</small>
              </div>
              <span>${asset.image ? "已上传" : definition.required ? "必填" : "可选"}</span>
            </div>
            <div class="asset-thumb ${asset.image ? "" : "empty"}">
              ${asset.image
                ? `<button type="button" data-rail-preview-src="${escapeHtml(asset.image)}" data-rail-preview-caption="${escapeHtml(definition.label)}"><img src="${asset.image}" alt="${escapeHtml(definition.label)}" /></button>`
                : `<span>${escapeHtml(definition.purpose)}</span>`}
            </div>
            <div class="asset-card-actions">
              <label>
                ${asset.image ? "替换" : "上传"}
                <input type="file" accept="image/*" data-rail-asset-upload="${definition.id}" />
              </label>
              ${asset.image ? `<button type="button" data-rail-asset-clear="${definition.id}">移除</button>` : ""}
              ${asset.image ? `<button type="button" data-rail-preview-src="${escapeHtml(asset.image)}" data-rail-preview-caption="${escapeHtml(definition.label)}">放大</button>` : ""}
            </div>
            ${asset.fileName ? `<p>${escapeHtml(asset.fileName)}</p>` : ""}
          </section>
        `;
      }).join("")}
    </div>
    <section class="generated-asset-section">
      <div class="asset-section-head">
        <div>
          <strong>生成素材</strong>
          <span>候选图、补图和后续可复用图片</span>
        </div>
        <em>${generatedEntries.length} 张</em>
      </div>
      ${renderGeneratedAssetLibraryMarkup(generatedEntries)}
    </section>
  `;
}

function renderHistoryMarkup() {
  const entries = generatedHistoryEntries();
  const taskCount = new Set(entries.map((entry) => entry.item.uid)).size;
  const approvedCount = entries.filter((entry) => entry.item.status === "approved" && entry.item.selectedImage === entry.url).length;
  if (!entries.length) {
    return `
      <div class="tool-empty">
        <strong>暂无生成历史</strong>
        <span>生成成功后，候选图会出现在这里。图片可放大、可定位任务，也可以在导出 ZIP 后写入 outputs/candidates。</span>
      </div>
    `;
  }
  return `
    <div class="tool-summary history-summary">
      <div>
        <strong>${entries.length}</strong>
        <span>候选图</span>
      </div>
      <p>${taskCount} 个任务已有记录，${approvedCount} 张已选为最终图。</p>
    </div>
    <div class="history-toolbar">
      <button type="button" data-history-filter="all" class="active">全部</button>
      <button type="button" data-history-filter="approved">已通过</button>
      <button type="button" data-history-filter="failed">失败任务</button>
    </div>
    <div class="history-list">
      ${entries.map((entry) => `
        <article class="history-card" data-history-card data-history-status="${escapeHtml(entry.item.status)}">
          <button type="button" class="history-thumb" data-rail-preview-src="${escapeHtml(entry.url)}" data-rail-preview-caption="${escapeHtml(entry.caption)}" data-rail-preview-item="${escapeHtml(entry.item.uid)}">
            <img src="${entry.url}" alt="${escapeHtml(entry.caption)}" />
          </button>
          <div class="history-meta">
            <strong>${escapeHtml(entry.item.label)}</strong>
            <span>${escapeHtml(statusLabel(entry.item.status) || entry.item.status)} · v${entry.candidate.version || entry.item.version}</span>
            <small>${escapeHtml(entry.candidate.createdAt || "未记录时间")}</small>
            ${candidateStorageLabel(entry.candidate) ? `<small>${escapeHtml(candidateStorageLabel(entry.candidate))}</small>` : ""}
            ${entry.item.selectedImage === entry.url ? `<em>当前选中</em>` : ""}
          </div>
          <div class="history-actions">
            <button type="button" data-history-select="${escapeHtml(entry.item.uid)}">任务</button>
            <button type="button" data-history-approve="${escapeHtml(entry.item.uid)}" data-history-candidate-index="${entry.index}">通过</button>
            ${(entry.item.candidates || []).filter((candidate) => candidate.url).length > 1 ? `<button type="button" data-rail-compare="${escapeHtml(entry.item.uid)}">对比</button>` : ""}
          </div>
        </article>
      `).join("")}
    </div>
  `;
}

function bindRailToolPanelEvents() {
  els.railToolBody.querySelector("[data-project-archive]")?.addEventListener("click", () => {
    void archiveCurrentProject();
  });
  els.railToolBody.querySelector("[data-project-new]")?.addEventListener("click", () => {
    void createNewProject();
  });
  els.railToolBody.querySelector("[data-project-recover-outputs]")?.addEventListener("click", () => {
    void recoverOutputsFromFolder();
  });
  els.railToolBody.querySelectorAll("[data-project-open]").forEach((button) => {
    button.addEventListener("click", () => {
      void openArchivedProject(button.dataset.projectOpen);
    });
  });
  els.railToolBody.querySelectorAll("[data-project-delete]").forEach((button) => {
    button.addEventListener("click", () => {
      void deleteArchivedProject(button.dataset.projectDelete);
    });
  });
  els.railToolBody.querySelectorAll("[data-rail-preview-src]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = state.items.find((candidateItem) => candidateItem.uid === button.dataset.railPreviewItem);
      openImageLightbox(
        button.dataset.railPreviewSrc,
        button.dataset.railPreviewCaption || "图片预览",
        item ? candidateImageGroup(item) : null,
      );
    });
  });
  els.railToolBody.querySelectorAll("[data-rail-asset-upload]").forEach((input) => {
    stopNodeControlEvents(input);
    input.addEventListener("change", () => {
      setReferenceAssetFromFile(input.dataset.railAssetUpload, input.files?.[0]);
    });
  });
  els.railToolBody.querySelectorAll("[data-rail-asset-clear]").forEach((button) => {
    button.addEventListener("click", () => {
      clearReferenceAsset(button.dataset.railAssetClear);
    });
  });
  els.railToolBody.querySelectorAll("[data-history-select]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = state.items.find((candidateItem) => candidateItem.uid === button.dataset.historySelect);
      const targetNodeId = canvasNodeIdForItem(item);
      state.selectedId = button.dataset.historySelect;
      state.selectedNodeId = targetNodeId;
      state.selectedNodeIds = [targetNodeId];
      render();
    });
  });
  els.railToolBody.querySelectorAll("[data-history-approve]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = state.items.find((candidateItem) => candidateItem.uid === button.dataset.historyApprove);
      if (!item) return;
      const candidate = (item.candidates || []).filter((entry) => entry.url)[Number(button.dataset.historyCandidateIndex) || 0];
      if (!candidate?.url) return;
      item.status = "approved";
      item.selectedImage = candidate.url;
      item.log ||= [];
      item.log.push({ title: `${item.label} 已通过`, body: "在生成历史中选择为最终图。" });
      const targetNodeId = canvasNodeIdForItem(item);
      state.selectedId = item.uid;
      state.selectedNodeId = targetNodeId;
      state.selectedNodeIds = [targetNodeId];
      render();
    });
  });
  els.railToolBody.querySelectorAll("[data-rail-compare]").forEach((button) => {
    button.addEventListener("click", () => {
      openVersionCompare(button.dataset.railCompare);
    });
  });
  els.railToolBody.querySelectorAll("[data-history-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      const filter = button.dataset.historyFilter;
      els.railToolBody.querySelectorAll("[data-history-filter]").forEach((current) => current.classList.toggle("active", current === button));
      els.railToolBody.querySelectorAll("[data-history-card]").forEach((card) => {
        const status = card.dataset.historyStatus;
        const visible = filter === "all" || status === filter;
        card.classList.toggle("hidden", !visible);
      });
    });
  });
}

function openImageLightbox(src, caption = "图片预览", images = null) {
  if (!src) return;
  state.lightbox.images = images?.length ? images : [{ url: src, caption, itemUid: null }];
  state.lightbox.index = Math.max(0, state.lightbox.images.findIndex((image) => image.url === src));
  if (state.lightbox.index === -1) state.lightbox.index = 0;
  renderLightbox();
  els.imageLightbox.classList.remove("hidden");
}

function closeImageLightbox() {
  els.imageLightbox.classList.add("hidden");
  els.lightboxImage.removeAttribute("src");
  els.lightboxCaption.textContent = "";
  state.lightbox.images = [];
  state.lightbox.index = 0;
  state.lightbox.itemUid = null;
}

function renderLightbox() {
  const images = state.lightbox.images;
  const current = images[state.lightbox.index];
  if (!current) return;
  state.lightbox.itemUid = current.itemUid || null;
  els.lightboxImage.src = current.url;
  els.lightboxCaption.textContent = images.length > 1
    ? `${current.caption || "图片预览"} (${state.lightbox.index + 1}/${images.length})`
    : current.caption || "图片预览";
  els.lightboxPrev.disabled = images.length <= 1;
  els.lightboxNext.disabled = images.length <= 1;
  els.lightboxApprove.classList.toggle("hidden", !current.itemUid);
}

function renderVersionCompare() {
  if (!els.versionCompareModal) return;
  const item = state.items.find((candidateItem) => candidateItem.uid === state.compare.itemUid);
  const images = item ? allCandidateImages(item) : [];
  if (!item || images.length < 2) {
    els.versionCompareModal.classList.add("hidden");
    return;
  }

  state.compare.leftIndex = clampIndex(state.compare.leftIndex, images.length);
  state.compare.rightIndex = clampIndex(state.compare.rightIndex, images.length);
  if (state.compare.leftIndex === state.compare.rightIndex) {
    state.compare.rightIndex = state.compare.leftIndex === 0 ? 1 : 0;
  }

  const options = images.map((image, index) => {
    const label = `候选 ${index + 1} · v${image.candidate.version || item.version}`;
    return `<option value="${index}">${escapeHtml(label)}</option>`;
  }).join("");
  els.compareTitle.textContent = `${item.label} / ${item.uid}`;
  els.compareLeftSelect.innerHTML = options;
  els.compareRightSelect.innerHTML = options;
  els.compareLeftSelect.value = String(state.compare.leftIndex);
  els.compareRightSelect.value = String(state.compare.rightIndex);
  const left = images[state.compare.leftIndex];
  const right = images[state.compare.rightIndex];
  els.compareLeftImage.src = left.url;
  els.compareRightImage.src = right.url;
  els.compareLeftCaption.textContent = left.caption;
  els.compareRightCaption.textContent = right.caption;
  els.versionCompareModal.classList.remove("hidden");
}

function clampIndex(index, length) {
  if (!length) return 0;
  return Math.min(Math.max(Number(index) || 0, 0), length - 1);
}

function openVersionCompare(itemUid = state.selectedId) {
  const item = state.items.find((candidateItem) => candidateItem.uid === itemUid);
  const images = item ? allCandidateImages(item) : [];
  if (!item || images.length < 2) {
    showRunToast("暂时不能对比版本", ["当前任务至少需要 2 张候选图。"]);
    return;
  }
  state.compare.itemUid = item.uid;
  state.compare.leftIndex = Math.max(0, images.length - 2);
  state.compare.rightIndex = images.length - 1;
  renderVersionCompare();
}

function closeVersionCompare() {
  els.versionCompareModal.classList.add("hidden");
}

function approveCompareCandidate(side) {
  const item = state.items.find((candidateItem) => candidateItem.uid === state.compare.itemUid);
  const images = item ? allCandidateImages(item) : [];
  if (!item || !images.length) return;
  const index = side === "left" ? state.compare.leftIndex : state.compare.rightIndex;
  const selected = images[clampIndex(index, images.length)];
  if (!selected?.url) return;
  item.status = "approved";
  item.selectedImage = selected.url;
  item.log.push({
    title: `${item.label} 候选 ${index + 1} 已通过`,
    body: "在版本对比中选择为最终图。",
  });
  state.selectedId = item.uid;
  render();
  renderVersionCompare();
}

function moveLightbox(step) {
  const images = state.lightbox.images;
  if (images.length <= 1) return;
  state.lightbox.index = (state.lightbox.index + step + images.length) % images.length;
  renderLightbox();
}

function approveLightboxImage() {
  const current = state.lightbox.images[state.lightbox.index];
  if (!current?.itemUid) return;
  const item = state.items.find((candidateItem) => candidateItem.uid === current.itemUid);
  if (!item) return;
  item.status = "approved";
  item.selectedImage = current.url;
  item.log.push({ title: `${item.label} v${item.version} 已通过`, body: "在大图预览中通过当前候选图。" });
  state.selectedId = item.uid;
  render();
  renderLightbox();
}

function renderProjectChecks() {
  const running = state.batch.running || state.batch.exporting;
  const total = state.items.length || 0;
  const generatedCount = generatedItems().length;
  const failedCount = failedItems().length;
  const queue = runnableItems();
  const hasReference = hasGarmentReference();
  const referenceLabel = referenceAssetStatusText();
  const taskLabel = `${total} 任务`;
  els.batchRunStatus.textContent = running
    ? `${state.batch.current}/${state.batch.total || total} 运行中`
    : failedCount
      ? `${referenceLabel} · ${taskLabel} · ${generatedCount}/${total} 已生成 · ${failedCount} 失败`
      : `${referenceLabel} · ${taskLabel} · ${generatedCount}/${total} 已生成`;
  els.batchRunStatus.className = `run-status ${running ? "running" : !hasReference || failedCount ? "attention" : generatedCount && generatedCount === total && total ? "ready" : ""}`;

  els.batchGenerateButton.disabled = running;
  els.retryFailedButton.disabled = running || failedCount === 0;
  els.queueToggleButton.classList.toggle("active", state.queuePanelOpen);
  els.exportZipButton.disabled = running || generatedItems().length === 0;
  els.batchGenerateButton.textContent = state.batch.running
    ? "批量生成中..."
    : state.batch.exporting
      ? "正在导出..."
      : "一键生成";
  els.retryFailedButton.textContent = failedCount ? `重试失败 ${failedCount}` : "重试失败";

  if (!running && !state.batch.message && !state.queuePanelOpen) {
    els.batchProgress.classList.add("hidden");
    els.batchProgress.innerHTML = "";
    return;
  }
  els.batchProgress.classList.remove("hidden");
  const progressTotal = state.batch.total || total;
  const pct = progressTotal ? Math.round((state.batch.current / progressTotal) * 100) : 0;
  els.batchProgress.innerHTML = `
    <div class="batch-progress-head">
      <strong>${escapeHtml(state.batch.message || "运行队列")}</strong>
      <span>${running ? `${state.batch.current}/${progressTotal}` : `${queue.length} 待运行`}</span>
    </div>
    ${running ? `<div class="batch-bar"><span style="width: ${pct}%"></span></div>` : ""}
    <div class="batch-stats">${running ? `成功 ${state.batch.success} · 失败 ${state.batch.failed}` : `已跳过 ${skippedItems().length} · 失败 ${failedCount}`}</div>
    ${state.queuePanelOpen ? renderQueueList(queue) : ""}
  `;
}

function renderSkuOverview() {
  const ctx = getSkuContext();
  const total = state.items.length || 0;
  const generatedCount = generatedItems().length;
  const approvedCount = approvedItems().length;
  const failedCount = failedItems().length;
  const hasGarment = hasGarmentReference();
  const hasModel = Boolean(getReferenceImage("model"));
  const title = `${ctx.platform}${ctx.style}${ctx.category}视觉上架`;
  const assetParts = [
    hasGarment ? "服装图已上传" : "缺服装图",
    hasModel ? "模特图已上传" : "模特图可选",
  ];
  const nextAction = getNextProjectAction({ total, generatedCount, approvedCount, failedCount, hasGarment });

  els.overviewTitle.textContent = title;
  els.overviewSubtitle.textContent = `${ctx.sellingPoints} · ${activeDeliveryPurposeDefinitions().map((purpose) => purpose.label).join("、")}。`;
  els.overviewSkuMeta.textContent = `${ctx.platform} / ${ctx.category} / ${ctx.style} / ${state.items.length} 个规格`;
  els.overviewAssetStatus.textContent = assetParts.join(" · ");
  els.overviewTaskProgress.textContent = `${generatedCount}/${total} 已生成 · ${approvedCount}/${total} 已通过`;
  els.overviewNextAction.textContent = nextAction;
}

function getNextProjectAction({ total, generatedCount, approvedCount, failedCount, hasGarment }) {
  if (!hasGarment) return "先上传服装图";
  if (total === 0) return "生成图片任务包";
  if (failedCount > 0) return `重试 ${failedCount} 个失败任务`;
  if (generatedCount === 0) return "先生成主图和模特图";
  if (generatedCount < total) return `继续生成剩余 ${total - generatedCount} 张`;
  if (approvedCount < total) return "进入人工审片并通过图片";
  return "导出上架素材包";
}

function renderQueueList(queue = runnableItems()) {
  const rows = getQueueRows(queue);
  if (!rows.length) {
    return `<div class="queue-list empty">暂无任务。请先生成任务包或添加图片任务。</div>`;
  }
  return `
    <div class="queue-list">
      ${rows.map(({ item, queueStatus, inQueue }) => `
        <button type="button" class="queue-row ${inQueue ? "queued" : ""} ${item.status === "failed" ? "failed" : ""}" data-queue-item="${escapeHtml(item.uid)}">
          <span>${escapeHtml(item.label)}</span>
          <strong>${escapeHtml(queueStatus)}</strong>
        </button>
      `).join("")}
    </div>
  `;
}

function renderImageAssetInspectorPreview(node) {
  const imageUrl = imageAssetUrl(node);
  els.resultPreview.classList.remove("hidden");
  els.generateButton.classList.add("hidden");
  if (!imageUrl) {
    els.resultPreview.innerHTML = `<div class="result-preview-empty">这个图片素材节点还没有绑定图片。</div>`;
    return;
  }
  const caption = `${node.sourceLabel || node.title || "图片素材"} · ${node.sourceVersion ? `v${node.sourceVersion}` : "视频准备"}`;
  els.resultPreview.innerHTML = `
    <img src="${imageUrl}" alt="${escapeHtml(caption)}" data-preview-src="${imageUrl}" data-preview-caption="${escapeHtml(caption)}" />
    ${node.videoUrl ? `<video class="inspector-video-preview" src="${node.videoUrl}" controls></video>` : ""}
    <div class="result-preview-meta">
      <span>${escapeHtml(caption)}</span>
      <span>${escapeHtml(videoStatusLabel(node.videoStatus))} · ${node.videoMode === "frames" ? "首尾帧" : "全能参考"} · ${escapeHtml(node.videoResolution || "720p")} · ${escapeHtml(node.videoDuration || "5s")}</span>
    </div>
    ${node.sourceFilePath ? `<div class="result-file-path">${escapeHtml(node.sourceFilePath)}</div>` : ""}
    ${node.videoFilePath ? `<div class="result-file-path">${escapeHtml(node.videoFilePath)}</div>` : ""}
  `;
}

function renderVideoResultInspectorPreview(node) {
  els.resultPreview.classList.remove("hidden");
  els.generateButton.classList.add("hidden");
  const source = state.nodes[node.sourceImageNodeId];
  const posterUrl = source?.role === "image_asset" ? imageAssetUrl(source) : "";
  const statusText = videoStatusLabel(node.videoStatus);
  els.resultPreview.innerHTML = `
    ${node.videoUrl
      ? `<video class="inspector-video-preview" src="${node.videoUrl}" controls poster="${posterUrl || ""}"></video>`
      : posterUrl
        ? `<img src="${posterUrl}" alt="视频来源图" data-preview-src="${posterUrl}" data-preview-caption="视频来源图" />`
        : `<div class="result-preview-empty">视频结果还没有返回。</div>`}
    <div class="result-preview-meta">
      <span>${escapeHtml(statusText)}</span>
      <span>${escapeHtml(node.videoMode === "frames" ? "首尾帧" : "全能参考")} · ${escapeHtml(node.videoResolution || "720p")} · ${escapeHtml(node.videoDuration || "5s")}</span>
    </div>
    ${node.videoSubmitId ? `<div class="result-file-path">submit_id：${escapeHtml(node.videoSubmitId)}</div>` : ""}
    ${node.videoFilePath ? `<div class="result-file-path">${escapeHtml(node.videoFilePath)}</div>` : ""}
    ${node.videoError ? `<div class="video-api-hint failed">${escapeHtml(node.videoError)}</div>` : ""}
  `;
}

function renderInspector() {
  const item = selectedItem();
  const selectedNodes = state.selectedNodeIds.filter((nodeId) => state.nodes[nodeId]);
  if (!item && selectedNodes.length > 1) {
    els.emptyInspector.classList.add("hidden");
    els.inspector.classList.remove("hidden");
    renderResultPreview(null);
    els.selectionValue.textContent = `已选中 ${selectedNodes.length} 个节点`;
    const firstNode = state.nodes[selectedNodes[0]];
    els.itemScale.value = firstNode.scale || 100;
    els.statusControl.classList.add("hidden");
    els.aspectControl?.classList.add("hidden");
    els.promptTitle.textContent = "批量选择";
    els.promptText.value = selectedNodes.map((nodeId) => state.nodes[nodeId].title).join("、");
    els.deleteSelected.textContent = `删除 ${selectedNodes.length} 个节点`;
    return;
  }
  if (!item) {
    const node = state.nodes[state.selectedNodeId];
    if (!node) {
      els.emptyInspector.classList.remove("hidden");
      els.inspector.classList.add("hidden");
      els.selectionValue.textContent = "未选中元素";
      els.aspectControl?.classList.add("hidden");
      renderResultPreview(null);
      return;
    }
    els.emptyInspector.classList.add("hidden");
    els.inspector.classList.remove("hidden");
    els.selectionValue.textContent = node.title;
    els.itemScale.value = node.scale || 100;
    els.statusControl.classList.add("hidden");
    els.aspectControl?.classList.add("hidden");
    if (node.role === "image_asset") {
      normalizeImageAssetNode(node);
      renderImageAssetInspectorPreview(node);
      els.promptTitle.textContent = "视频提示词";
      els.promptText.value = node.videoPrompt || "";
    } else if (node.role === "video_result") {
      normalizeVideoResultNode(node);
      renderVideoResultInspectorPreview(node);
      els.promptTitle.textContent = "视频生成记录";
      els.promptText.value = node.videoPrompt || node.notes || "";
    } else {
      renderResultPreview(null);
      els.promptTitle.textContent = "节点说明";
      els.promptText.value = node.notes || `${node.title}节点`;
    }
    els.deleteSelected.textContent = "删除选中节点";
    return;
  }
  els.emptyInspector.classList.add("hidden");
  els.inspector.classList.remove("hidden");
  els.selectionValue.textContent = item.label;
  els.itemScale.value = item.scale;
  els.statusControl.classList.remove("hidden");
  els.itemStatus.value = item.status;
  els.aspectControl?.classList.remove("hidden");
  if (els.itemAspectRatio) els.itemAspectRatio.value = supportedImageAspectRatios().includes(item.aspectRatio) ? item.aspectRatio : "1:1";
  els.promptTitle.textContent = "当前提示词";
  els.promptText.value = item.prompt;
  els.deleteSelected.textContent = "删除选中任务";
  renderResultPreview(item);
}

function renderVersionLog() {
  const item = selectedItem();
  els.versionLog.innerHTML = "";
  if (!item) return;
  const candidates = allCandidateImages(item);
  if (candidates.length) {
    const candidateList = document.createElement("div");
    candidateList.className = "candidate-list";
    candidateList.innerHTML = `
      <strong>候选版本</strong>
      <div>
        ${candidates.map((image, index) => `
          <button type="button" data-preview-src="${image.url}" data-preview-caption="${image.caption}" data-preview-item="${item.uid}">
            ${index + 1}
          </button>
        `).join("")}
        ${candidates.length > 1 ? `<button type="button" data-compare-item="${item.uid}">对比</button>` : ""}
      </div>
    `;
    els.versionLog.appendChild(candidateList);
  }
  if (item.log.length === 0) return;
  item.log.slice().reverse().forEach((entry) => {
    const node = document.createElement("div");
    node.className = "log-entry";
    node.innerHTML = `<strong>${entry.title}</strong><span>${entry.body}</span>`;
    els.versionLog.appendChild(node);
  });
}

function renderQualityPanel() {
  if (!els.qualityPanel) return;
  const item = selectedItem();
  if (!item) {
    els.qualityPanel.innerHTML = `<div class="quality-empty">选择一张生图任务后，可逐项确认是否能进入最终图片包。</div>`;
    return;
  }

  refreshComputedQualityChecks(item);
  const stats = qualityCheckStats(item);
  const latest = latestCandidate(item);
  const statusText = stats.complete ? "质检通过，可加入最终图片包" : `还需确认 ${stats.missing} 项`;

  els.qualityPanel.innerHTML = `
    <div class="quality-summary ${stats.complete ? "passed" : ""}">
      <div>
        <span>${escapeHtml(item.label)} · v${item.version}</span>
        <strong>${statusText}</strong>
      </div>
      <em>${stats.passed}/${stats.total}</em>
    </div>
    <div class="quality-groups">
      ${qualityCheckGroups.map((group) => `
        <div class="quality-group">
          <div class="quality-group-title">${escapeHtml(group.title)}</div>
          ${group.checks.map(([id, label]) => `
            <label class="quality-check">
              <input type="checkbox" data-quality-check="${escapeHtml(id)}" ${item.qualityChecks[id] ? "checked" : ""} ${computedQualityCheckIds.has(id) ? "disabled" : ""} />
              <span>${escapeHtml(label)}</span>
            </label>
          `).join("")}
        </div>
      `).join("")}
    </div>
    <button class="quality-approve" id="qualityApproveButton" type="button" ${!latest?.url || !stats.complete ? "disabled" : ""}>
      按质检通过
    </button>
  `;
}

function renderExportTree() {
  const slug = getProjectSlug();
  const selected = state.items.filter((item) => item.status === "approved");
  els.exportTree.textContent =
    `${slug}.zip\n` +
    `${slug}/\n` +
    `  input/\n` +
    `    references/\n` +
    `      garment.{png|jpg|webp}\n` +
    `      model.{png|jpg|webp}\n` +
    `    product-info.json\n` +
    `  tasks/\n` +
    `    visual-plan.md\n` +
    `    image-tasks.json\n` +
    `  prompts/\n` +
    state.items.map((item) => `    ${safeFileName(item.uid)}_v${item.version}.txt\n`).join("") +
    `  outputs/\n` +
    `    candidates/\n` +
    state.items.map((item) => `      ${item.uid}/v${item.version}/\n`).join("") +
    `    selected/\n` +
    (selected.length ? selected.map((item) => `      ${item.uid}.png\n`).join("") : `      暂无通过图片\n`) +
    `  review/\n` +
    `    feedback-log.md\n` +
    `    quality-report.md\n` +
    `    version-history.json\n` +
    `  export/\n` +
    `    platform-package/`;
}

function renderStage() {
  els.stage.style.transform = `translate(${state.panX}px, ${state.panY}px)`;
  els.artboard.style.transform = `scale(${state.zoom})`;
  els.zoomValue.textContent = `${Math.round(state.zoom * 100)}%`;
  els.zoomReset.textContent = `${Math.round(state.zoom * 100)}%`;
}

function renderShellLayout() {
  els.appShell?.classList.toggle("panel-collapsed", state.rightPanelCollapsed);
  if (els.panelToggleButton) {
    els.panelToggleButton.classList.toggle("active", state.rightPanelCollapsed);
    els.panelToggleButton.textContent = state.rightPanelCollapsed ? "显示详情" : "收起详情";
  }
}

function render() {
  renderNodes();
  renderProjectChecks();
  renderSkuOverview();
  renderInspector();
  renderVersionLog();
  renderQualityPanel();
  renderExportTree();
  renderRailToolPanel();
  renderBatchReview();
  renderShellLayout();
  renderStage();
  saveState();
}

function refreshPrompts(shouldRender = true) {
  const selectedItemRef = selectedItem();
  state.items.forEach((item, index) => {
    const task = getTaskDefinitionForItem(item);
    if (!task) return;
    const skuId = item.skuId || DEFAULT_SKU_ID;
    item.prompt = makePrompt(task, skuId);
    item.uid = buildTaskItemUid(item.taskId, skuId, taskUidOrdinal(item, index));
  });
  if (selectedItemRef) {
    state.selectedId = selectedItemRef.uid;
  }
  if (shouldRender) render();
}

function reviseSelected() {
  const item = selectedItem();
  const feedback = els.feedbackText.value.trim();
  if (!item || !feedback) return;

  if (item.version >= 3) {
    item.log.push({
      title: "已达到 3 轮修改",
      body: "建议切换模特姿势、场景方向、图片类型，或重新规划这张图。",
    });
    render();
    return;
  }

  const previousVersion = item.version;
  item.version += 1;
  item.status = "needs_revision";
  item.prompt =
    `请基于任务 ${item.uid} 的上一版结果进行修改。\n` +
    `保持不变：参考服装的原始色系、廓形、长度、领口、腰线、袖型、下摆和可见结构细节。\n` +
    `用户反馈：${feedback}\n` +
    `新的画面方向：把用户反馈合并进画面，同时继续保持商品清楚、服装还原、适合电商展示。\n` +
    `不要再次出现上一版被否定的问题。生成 v${item.version} 版本。`;
  item.log.push({ title: `${item.label} v${previousVersion} -> v${item.version}`, body: feedback });
  els.feedbackText.value = "";
  state.selectedNodeId = "tasks";
  render();
}

function approveSelected() {
  const item = selectedItem();
  if (!item) return;
  item.status = "approved";
  item.selectedImage ||= latestCandidate(item)?.url || "";
  item.log.push({ title: `${item.label} v${item.version} 已通过`, body: "已加入最终图片包。" });
  state.selectedNodeId = "tasks";
  render();
}

function approveSelectedByQuality() {
  const item = selectedItem();
  if (!item) return;
  const latest = latestCandidate(item);
  const stats = qualityCheckStats(item);
  if (!latest?.url || !stats.complete) return;
  item.status = "approved";
  item.selectedImage = latest.url;
  item.log.push({
    title: `${item.label} v${item.version} 质检通过`,
    body: "业务质检项已全部确认，已加入最终图片包。",
  });
  state.selectedNodeId = "tasks";
  render();
}

function batchReviewItems() {
  return generatedItems().sort((a, b) => {
    const aTime = latestCandidate(a)?.createdAt || "";
    const bTime = latestCandidate(b)?.createdAt || "";
    return String(bTime).localeCompare(String(aTime));
  });
}

function openBatchReview() {
  const items = batchReviewItems();
  if (!items.length) {
    showRunToast("暂无可审图片", ["至少先完成一张图片生成。"]);
    return;
  }
  state.batchReview.open = true;
  state.batchReview.selectedUids = items
    .filter((item) => item.status !== "approved")
    .map((item) => item.uid);
  renderBatchReview();
}

function closeBatchReview() {
  state.batchReview.open = false;
  state.batchReview.selectedUids = [];
  els.batchReviewModal.classList.add("hidden");
}

function setBatchReviewSelection(mode) {
  const items = batchReviewItems();
  if (mode === "all") {
    state.batchReview.selectedUids = items.map((item) => item.uid);
  } else if (mode === "pending") {
    state.batchReview.selectedUids = items
      .filter((item) => item.status !== "approved")
      .map((item) => item.uid);
  } else {
    state.batchReview.selectedUids = [];
  }
  renderBatchReview();
}

function updateBatchReviewSelectionUi() {
  const items = batchReviewItems();
  const selected = new Set(state.batchReview.selectedUids);
  const pendingCount = items.filter((item) => item.status !== "approved").length;
  els.batchReviewSummary.textContent = `${pendingCount} 张待审 · ${items.length} 张已生成`;
  els.batchReviewSelection.textContent = `已选择 ${selected.size} 张`;
  els.batchApproveButton.disabled = selected.size === 0;
  els.batchApproveButton.textContent = selected.size ? `批量通过 ${selected.size} 张` : "批量通过";
  els.batchReviewGrid.querySelectorAll("[data-batch-review-item]").forEach((input) => {
    const isSelected = selected.has(input.dataset.batchReviewItem);
    input.checked = isSelected;
    input.closest(".batch-review-card")?.classList.toggle("selected", isSelected);
  });
}

function renderBatchReview() {
  if (!state.batchReview.open) {
    els.batchReviewModal.classList.add("hidden");
    return;
  }
  const items = batchReviewItems();
  const availableUids = new Set(items.map((item) => item.uid));
  state.batchReview.selectedUids = [...new Set(state.batchReview.selectedUids)]
    .filter((uid) => availableUids.has(uid));
  const selected = new Set(state.batchReview.selectedUids);
  els.batchReviewGrid.innerHTML = items.map((item) => {
    const candidate = latestCandidate(item);
    const context = getSkuContext(item.skuId || DEFAULT_SKU_ID);
    const stats = qualityCheckStats(item);
    const isSelected = selected.has(item.uid);
    const isApproved = item.status === "approved" && item.selectedImage === candidate?.url;
    return `
      <article class="batch-review-card ${isSelected ? "selected" : ""} ${isApproved ? "approved" : ""}">
        <label class="batch-review-check" title="选择此图片">
          <input type="checkbox" data-batch-review-item="${escapeHtml(item.uid)}" ${isSelected ? "checked" : ""} />
          <span></span>
        </label>
        <button type="button" class="batch-review-image" data-batch-review-preview="${escapeHtml(item.uid)}">
          <img src="${escapeHtml(candidate?.url || "")}" alt="${escapeHtml(item.label)}" />
        </button>
        <div class="batch-review-meta">
          <div>
            <strong>${escapeHtml(item.label)}</strong>
            <span>${escapeHtml(context.platform)} · ${escapeHtml(item.aspectRatio || "1:1")} · v${candidate?.version || item.version}</span>
          </div>
          <em class="${isApproved ? "passed" : ""}">${isApproved ? "已通过" : `质检 ${stats.passed}/${stats.total}`}</em>
        </div>
      </article>
    `;
  }).join("");
  els.batchReviewGrid.querySelectorAll("[data-batch-review-preview]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = state.items.find((entry) => entry.uid === button.dataset.batchReviewPreview);
      const candidate = latestCandidate(item);
      if (!candidate?.url) return;
      openImageLightbox(candidate.url, `${item.label} · 最新候选图`, allCandidateImages(item));
    });
  });
  updateBatchReviewSelectionUi();
  els.batchReviewModal.classList.remove("hidden");
}

function approveBatchReviewSelection() {
  const selected = new Set(state.batchReview.selectedUids);
  const items = batchReviewItems().filter((item) => selected.has(item.uid));
  let approvedCount = 0;
  items.forEach((item) => {
    const candidate = latestCandidate(item);
    if (!candidate?.url) return;
    const alreadyApproved = item.status === "approved" && item.selectedImage === candidate.url;
    item.status = "approved";
    item.selectedImage = candidate.url;
    refreshComputedQualityChecks(item);
    if (!alreadyApproved) {
      item.log ||= [];
      item.log.push({
        title: `${item.label} v${candidate.version || item.version} 批量通过`,
        body: "在一键审片中选为最终图，已加入最终图片包。",
      });
      approvedCount += 1;
    }
  });
  state.batchReview.selectedUids = [];
  render();
  showRunToast("批量审片完成", [
    approvedCount ? `${approvedCount} 张图片已加入最终图片包。` : "所选图片此前已经通过。",
  ]);
}

async function generateSelectedImage() {
  const item = selectedItem();
  if (!item || item.status === "generating") return;
  await generateImageForItem(item, { renderBefore: true, renderAfter: true });
}

async function generateImageForItem(item, options = {}) {
  const { renderBefore = true, renderAfter = true } = options;
  if (item.status === "failed" || item.status === "generating") {
    const recovered = await recoverGeneratedImageFromDisk(item).catch(() => null);
    if (applyRecoveredImageToItem(item, recovered)) {
      if (renderAfter) render();
      return item;
    }
  }
  item.status = "generating";
  item.error = "";
  item.candidates = (item.candidates || []).filter((candidate) => candidate.version !== item.version || candidate.source !== "mock");
  item.selectedImage = "";
  item.qualityChecks = createEmptyQualityChecks();
  item.log.push({ title: `${item.label} v${item.version} 开始生成`, body: "正在请求本地 API 代理，成功后会把候选图写入右侧预览。" });
  if (renderBefore) render();

  try {
    const latestItem = state.items.find((current) => current.uid === item.uid);
    if (!latestItem) return null;
    const result = await requestCandidateImage(latestItem);
    latestItem.status = "generated";
    latestItem.selectedImage = result.url;
    latestItem.candidates.push({
      url: result.url,
      filePath: result.filePath || "",
      currentUrl: result.currentUrl || "",
      currentFilePath: result.currentFilePath || "",
      originalUrl: result.originalUrl || "",
      width: result.width || null,
      height: result.height || null,
      requestedAspectRatio: result.requestedAspectRatio || latestItem.aspectRatio || "",
      requestedSize: result.requestedSize || "",
      version: latestItem.version,
      createdAt: new Date().toLocaleString("zh-CN", { hour12: false }),
      source: result.source || "api",
      model: result.model || "",
      note: result.note || (result.filePath ? `已保存到 ${result.filePath}` : ""),
    });
    latestItem.log.push({
      title: `${latestItem.label} v${latestItem.version} 已生成候选图`,
      body: result.note || "已写入右侧候选图预览，可继续人工审片或生成下一版提示词。",
    });
    return latestItem;
  } catch (error) {
    item.status = "failed";
    item.error = error?.message || "生成失败";
    item.log.push({ title: `${item.label} v${item.version} 生成失败`, body: item.error });
    return null;
  } finally {
    if (renderAfter) render();
  }
}

function prepareBatchRun() {
  recoverInterruptedGeneratingItems();
  state.items.forEach((item) => {
    item.candidates ||= [];
    item.log ||= [];
    item.error ||= "";
  });
}

async function runGenerationQueue(queue, options = {}) {
  const {
    emptyTitle = "当前没有可运行任务",
    emptyDetails = ["所有任务已有候选图，可直接导出。"],
    confirmLines = [],
    cancelTitle = "已取消运行",
    initialMessage = "批量生成准备中",
    itemMessagePrefix = "正在生成",
    completedMessage = "批量完成",
  } = options;

  if (state.batch.running) return false;
  prepareBatchRun();
  if (state.items.length === 0) {
    state.batch.message = "";
    showRunToast("当前没有生图任务", [
      "一键生成只运行已有任务，不会自动搭建工作流。",
      "请先点击左侧“生成任务包”，或手动添加“生图任务”节点。",
    ]);
    render();
    return false;
  }
  if (queue.length === 0) {
    state.batch.message = "";
    showRunToast(emptyTitle, emptyDetails);
    render();
    return true;
  }
  const blockers = blockingQueueIssues(queue);
  if (blockers.length) {
    state.batch.message = "";
    showRunToast("还不能生成", blockers.map((item) => item.detail));
    render();
    return false;
  }

  const summary = confirmLines.length
    ? confirmLines.join("\n")
    : [
        `将运行 ${queue.length} 个任务。`,
        "运行只更新任务状态和候选图，不会修改画布结构。",
      ].join("\n");
  if (!window.confirm(summary)) {
    state.batch.message = "";
    showRunToast(cancelTitle, ["画布和任务没有变化。"]);
    render();
    return false;
  }

  state.batch = {
    running: true,
    current: 0,
    total: queue.length,
    success: 0,
    failed: 0,
    message: initialMessage,
    exporting: false,
  };
  render();

  for (const item of queue) {
    state.selectedId = item.uid;
    state.batch.current += 1;
    state.batch.message = `${itemMessagePrefix}：${item.label}`;
    render();
    const result = await generateImageForItem(item, { renderBefore: false, renderAfter: false });
    if (result) {
      state.batch.success += 1;
    } else {
      state.batch.failed += 1;
    }
    render();
  }

  state.batch.running = false;
  state.batch.message = state.batch.failed
    ? `${completedMessage}：${state.batch.success} 张成功，${state.batch.failed} 张失败`
    : `${completedMessage}：${state.batch.success} 张成功`;
  render();
  return state.batch.success > 0;
}

async function generateAllImages() {
  prepareBatchRun();
  let queue = runnableItems();
  if (queue.length === 0 && state.items.length > 0 && generatedItems().length === state.items.length) {
    const confirmed = window.confirm([
      "所有任务都已经有当前候选图。",
      "是否重新生成全部任务？",
      "新图会替换画布里的当前图，旧图会继续保留在 outputs/history 文件夹和生成历史中。",
    ].join("\n"));
    if (!confirmed) {
      showRunToast("已保留当前图片", ["没有重新生成，当前候选图保持不变。"]);
      render();
      return false;
    }
    resetItemsForRegeneration(state.items);
    queue = runnableItems();
  }
  return runGenerationQueue(queue, {
    emptyTitle: "没有需要生成的任务",
    emptyDetails: describeEmptyGenerationQueue(),
    confirmLines: [
      `将运行 ${queue.length} 个任务。`,
      `跳过已生成且已通过/待审核的任务 ${state.items.length - queue.length} 个。`,
      "一键生成只更新任务状态和候选图，不会修改画布结构。",
    ],
    cancelTitle: "已取消一键生成",
    initialMessage: "批量生成准备中",
    itemMessagePrefix: "正在生成",
    completedMessage: "批量完成",
  });
}

async function retryFailedImages() {
  prepareBatchRun();
  const queue = failedItems();
  return runGenerationQueue(queue, {
    emptyTitle: "暂无失败任务",
    emptyDetails: ["当前没有需要重试的失败项。"],
    confirmLines: [
      `将只重试 ${queue.length} 个失败任务。`,
      "已生成或已通过的任务会保持不变。",
      "重试只更新失败任务的状态和候选图，不会修改画布结构。",
    ],
    cancelTitle: "已取消失败重试",
    initialMessage: "失败任务重试准备中",
    itemMessagePrefix: "正在重试",
    completedMessage: "失败重试完成",
  });
}

async function generateColumnImages(skuId) {
  prepareBatchRun();
  state.activeSkuId = skuId || DEFAULT_SKU_ID;
  const inColumn = (item) => (item.skuId || DEFAULT_SKU_ID) === skuId;
  let queue = runnableItems().filter(inColumn);
  const columnItems = state.items.filter(inColumn);
  if (queue.length === 0 && columnItems.length > 0 && columnItems.every((item) => latestCandidate(item)?.url)) {
    const confirmed = window.confirm([
      "这一列的任务都已经有候选图。",
      "是否重新生成本列全部任务？",
    ].join("\n"));
    if (!confirmed) {
      showRunToast("已保留本列图片", ["没有重新生成，当前候选图保持不变。"]);
      render();
      return false;
    }
    resetItemsForRegeneration(columnItems);
    queue = runnableItems().filter(inColumn);
  }
  const ctx = getSkuContext(skuId);
  return runGenerationQueue(queue, {
    emptyTitle: "本列没有需要生成的任务",
    emptyDetails: ["这一列的任务都已生成或已通过。"],
    confirmLines: [
      `将运行「${ctx.category}」这一列的 ${queue.length} 个任务。`,
      "只生成本列，其它 SKU 不受影响。",
    ],
    cancelTitle: "已取消本列生成",
    initialMessage: `「${ctx.category}」列生成准备中`,
    itemMessagePrefix: "正在生成",
    completedMessage: `「${ctx.category}」列完成`,
  });
}

async function generateSupplementalImagesForNode(nodeId) {
  const riskNodeId = resolveSupplementalRiskSourceForNode(nodeId);
  prepareBatchRun();
  const node = normalizeSupplementalTasksNode(state.nodes[nodeId]);
  await recoverMissingLocalCandidateImages();
  if (!riskNodeId && !supplementalItemsForNode(nodeId).length) {
    showRunToast("补图任务还没有上游风险节点", ["请先从退货风险提示节点生成补图任务，或者选择已有补图任务卡重试。"]);
    render();
    return false;
  }
  if (riskNodeId && !supplementalItemsForNode(nodeId).length) {
    upsertSupplementalItemsForRiskNode(riskNodeId);
  }
  const itemUids = new Set(supplementalItemsForNode(nodeId).map((item) => item.uid));
  const inSupplement = (item) => itemUids.has(item.uid);
  let queue = runnableItems().filter(inSupplement);
  const columnItems = state.items.filter(inSupplement);
  if (queue.length === 0 && columnItems.length > 0 && columnItems.every((item) => latestCandidate(item)?.url)) {
    const confirmed = window.confirm([
      "这个补图节点里的任务都已经有候选图。",
      "是否重新生成全部补图任务？",
    ].join("\n"));
    if (!confirmed) {
      showRunToast("已保留补图候选", ["没有重新生成，当前补图候选图保持不变。"]);
      render();
      return false;
    }
    resetItemsForRegeneration(columnItems);
    queue = runnableItems().filter(inSupplement);
  }
  const ctx = getSkuContext(node?.skuId || DEFAULT_SKU_ID);
  return runGenerationQueue(queue, {
    emptyTitle: "没有需要生成的补图任务",
    emptyDetails: ["这个补图节点里的任务都已生成或已通过。"],
    confirmLines: [
      `将运行「${ctx.category}」的 ${queue.length} 个补图任务。`,
      "只生成当前补图节点，不会影响原平台生图任务列。",
    ],
    cancelTitle: "已取消补图生成",
    initialMessage: "补图任务生成准备中",
    itemMessagePrefix: "正在生成补图",
    completedMessage: "补图任务完成",
  });
}

function describeEmptyGenerationQueue() {
  if (state.items.length === 0) {
    return ["当前没有生图任务。"];
  }
  const generatedCount = generatedItems().length;
  const approvedCount = approvedItems().length;
  const failedCount = failedItems().length;
  const generatingCount = state.items.filter((item) => item.status === "generating").length;
  if (generatedCount === state.items.length || approvedCount === state.items.length) {
    return ["所有任务都有候选图，可直接导出 ZIP 或进入历史记录查看。"];
  }
  if (failedCount > 0) {
    return [`当前有 ${failedCount} 个失败任务，可以点击“重试失败”。`];
  }
  if (generatingCount > 0) {
    return ["仍有任务显示为生成中，请稍等；如果长时间不动，刷新后系统会恢复为可重试。"];
  }
  return ["没有发现可运行任务。请检查任务状态，或手动把任务设为“待修改/失败”后重试。"];
}

async function generateAndExportPackage() {
  const generated = await generateAllImages();
  if (!generated) return;
  await exportCurrentPackage();
}

async function exportCurrentPackage() {
  if (state.batch.running || state.batch.exporting) return;
  if (generatedItems().length === 0) {
    state.batch.message = "";
    showRunToast("暂无可导出图片", ["请先生成至少一张候选图，再导出 ZIP。"]);
    render();
    return;
  }
  state.batch.exporting = true;
  state.batch.message = "正在打包 ZIP";
  render();
  try {
    const slug = getProjectSlug();
    const files = await buildPackageFiles(slug);
    const zipBlob = buildZip(files);
    downloadBlob(zipBlob, `${slug}.zip`);
    state.batch.message = `已导出 ${files.length} 个文件：${slug}.zip`;
  } catch (error) {
    state.batch.message = `导出失败：${error?.message || "未知错误"}`;
  } finally {
    state.batch.exporting = false;
    render();
  }
}

async function buildPackageFiles(slug) {
  ensureSkus();
  syncDefaultSkuFromDom();
  const ctx = getSkuContext();
  const skuList = ensureSkus();
  const skuFolderMap = new Map(skuList.map((sku, index) => [
    sku.id,
    `skus/${String(index + 1).padStart(2, "0")}_${safeFileName(sku.label || sku.id)}`,
  ]));
  const itemsBySku = new Map(skuList.map((sku) => [sku.id, []]));
  state.items.forEach((item) => {
    const skuId = item.skuId || DEFAULT_SKU_ID;
    if (!itemsBySku.has(skuId)) itemsBySku.set(skuId, []);
    itemsBySku.get(skuId).push(item);
  });
  const skuReferenceSummaries = (skuId) => referenceAssetDefinitions
    .map((definition) => {
      const image = getReferenceImageForSku(skuId, definition.id);
      if (!image) return null;
      const sku = getSku(skuId);
      const fileName = skuId === DEFAULT_SKU_ID
        ? getReferenceAsset(definition.id).fileName
        : sku[`${definition.id}FileName`];
      return {
        id: definition.id,
        label: definition.label,
        fileName: fileName || "",
        purpose: definition.purpose,
      };
    })
    .filter(Boolean);
  const skuExportSummary = (sku) => {
    const skuId = sku.id || DEFAULT_SKU_ID;
    const skuItems = itemsBySku.get(skuId) || [];
    const skuGenerated = skuItems.filter((item) => latestCandidate(item)?.url).length;
    const skuApproved = skuItems.filter((item) => item.status === "approved").length;
    const skuFailed = skuItems.filter((item) => item.status === "failed").length;
    return {
      id: skuId,
      label: sku.label || skuId,
      folder: skuFolderMap.get(skuId) || `skus/${safeFileName(skuId)}`,
      context: getSkuContext(skuId),
      deliveryPurposes: activeDeliveryPurposeDefinitionsForSku(skuId).map((purpose) => ({
        id: purpose.id,
        label: purpose.label,
        summary: purpose.summary,
      })),
      deliverySummary: selectedDeliverySummaryForSku(skuId),
      references: skuReferenceSummaries(skuId),
      taskCount: skuItems.length,
      generatedCount: skuGenerated,
      approvedCount: skuApproved,
      failedCount: skuFailed,
    };
  };
  const files = [];
  const addText = (filePath, content) => {
    files.push({ path: `${slug}/${filePath}`, data: new TextEncoder().encode(content) });
  };
  const addBinary = (filePath, data) => {
    files.push({ path: `${slug}/${filePath}`, data });
  };

  addText("input/product-info.json", JSON.stringify({
    canvasTitle: els.canvasTitle.value.trim() || "未命名画布",
    sku: ctx,
    deliveryPurposes: activeDeliveryPurposeDefinitions().map((purpose) => ({
      id: purpose.id,
      label: purpose.label,
      summary: purpose.summary,
    })),
    deliverySummary: selectedDeliverySummary(),
    references: activeReferenceAssets().map((asset) => ({
      id: asset.id,
      label: asset.label,
      fileName: asset.fileName || "",
      purpose: asset.purpose,
    })),
    createdAt: new Date().toISOString(),
    taskCount: state.items.length,
    skus: skuList.map(skuExportSummary),
  }, null, 2));

  for (const asset of activeReferenceAssets()) {
    const reference = await imageUrlToFile(asset.image, asset.id);
    addBinary(`input/references/${safeFileName(asset.id)}.${reference.extension}`, reference.data);
  }

  addText("tasks/visual-plan.md", [
    `# ${els.canvasTitle.value.trim() || "服装视觉生产任务"}`,
    "",
    `- 平台：${ctx.platform}`,
    `- 品类：${ctx.category}`,
    `- 风格：${ctx.style}`,
    `- 卖点：${ctx.sellingPoints}`,
    `- 平台任务：${activeDeliveryPurposeDefinitions().map((purpose) => purpose.label).join("、")}`,
    `- 交付规格：${selectedDeliverySummary()}`,
    `- 任务数：${state.items.length}`,
    "",
    "## 图片任务",
    ...state.items.map((item) => `- ${item.label}（${item.aspectRatio || "1:1"} / ${item.deliveryPurposeLabel || "交付任务"}）：${item.purpose}`),
  ].join("\n"));

  addText("tasks/image-tasks.json", JSON.stringify(state.items.map((item) => ({
    uid: item.uid,
    skuId: item.skuId || DEFAULT_SKU_ID,
    skuLabel: getSku(item.skuId || DEFAULT_SKU_ID)?.label || "",
    taskId: item.taskId,
    label: item.label,
    type: item.type,
    baseTaskId: item.baseTaskId || item.taskId,
    aspectRatio: item.aspectRatio || "1:1",
    deliveryPurposeId: item.deliveryPurposeId || "",
    deliveryPurposeLabel: item.deliveryPurposeLabel || "",
    role: item.role || "",
    sourceRiskNodeId: item.sourceRiskNodeId || "",
    sourceTaskNodeId: item.sourceTaskNodeId || "",
    supplementKind: item.supplementKind || "",
    riskPoint: item.riskPoint || "",
    riskAction: item.riskAction || "",
    status: item.status,
    version: item.version,
    purpose: item.purpose,
    promptFile: `prompts/${safeFileName(item.uid)}_v${item.version}.txt`,
    candidateCount: item.candidates?.length || 0,
    qualityChecks: normalizeQualityChecks(item.qualityChecks),
    qualityStats: qualityCheckStats(item),
  })), null, 2));

  for (const item of state.items) {
    addText(`prompts/${safeFileName(item.uid)}_v${item.version}.txt`, item.prompt);
  }

  for (const item of state.items) {
    const candidates = item.candidates || [];
    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index];
      if (!candidate.url) continue;
      const image = await imageUrlToFile(candidate.url, `${safeFileName(item.uid)}_${index + 1}`);
      addBinary(`outputs/candidates/${safeFileName(item.uid)}/v${candidate.version || item.version}/${String(index + 1).padStart(2, "0")}_${safeFileName(item.label)}.${image.extension}`, image.data);
    }
    const selected = latestCandidate(item);
    if (item.status === "approved" && selected?.url) {
      const image = await imageUrlToFile(selected.url, safeFileName(item.uid));
      addBinary(`outputs/selected/${safeFileName(item.uid)}.${image.extension}`, image.data);
    }
  }

  for (const sku of skuList) {
    const skuId = sku.id || DEFAULT_SKU_ID;
    const skuCtx = getSkuContext(skuId);
    const skuFolder = skuFolderMap.get(skuId) || `skus/${safeFileName(skuId)}`;
    const skuItems = itemsBySku.get(skuId) || [];
    const skuCopyNodes = Object.values(state.nodes).filter((node) => node?.role === "copywriting" && node.copyData && (node.skuId || DEFAULT_SKU_ID) === skuId);
    const skuRiskNodes = Object.values(state.nodes).filter((node) => node?.role === "return_risk" && node.riskData && (node.skuId || DEFAULT_SKU_ID) === skuId);

    addText(`${skuFolder}/input/product-info.json`, JSON.stringify(skuExportSummary(sku), null, 2));

    for (const definition of referenceAssetDefinitions) {
      const imageUrl = getReferenceImageForSku(skuId, definition.id);
      if (!imageUrl) continue;
      const reference = await imageUrlToFile(imageUrl, `${skuId}_${definition.id}`);
      addBinary(`${skuFolder}/input/references/${safeFileName(definition.id)}.${reference.extension}`, reference.data);
    }

    addText(`${skuFolder}/tasks/visual-plan.md`, [
      `# ${sku.label || skuId} 视觉生产任务`,
      "",
      `- 平台：${skuCtx.platform}`,
      `- 品类：${skuCtx.category}`,
      `- 风格：${skuCtx.style}`,
      `- 卖点：${skuCtx.sellingPoints}`,
      `- 平台任务：${activeDeliveryPurposeDefinitionsForSku(skuId).map((purpose) => purpose.label).join("、")}`,
      `- 交付规格：${selectedDeliverySummaryForSku(skuId)}`,
      `- 任务数：${skuItems.length}`,
      "",
      "## 图片任务",
      ...skuItems.map((item) => `- ${item.label}（${item.aspectRatio || "1:1"} / ${item.deliveryPurposeLabel || "交付任务"}）：${item.purpose}`),
    ].join("\n"));

    addText(`${skuFolder}/tasks/image-tasks.json`, JSON.stringify(skuItems.map((item) => ({
      uid: item.uid,
      skuId,
      taskId: item.taskId,
      label: item.label,
      type: item.type,
      baseTaskId: item.baseTaskId || item.taskId,
      aspectRatio: item.aspectRatio || "1:1",
      deliveryPurposeId: item.deliveryPurposeId || "",
      deliveryPurposeLabel: item.deliveryPurposeLabel || "",
      role: item.role || "",
      sourceRiskNodeId: item.sourceRiskNodeId || "",
      sourceTaskNodeId: item.sourceTaskNodeId || "",
      supplementKind: item.supplementKind || "",
      riskPoint: item.riskPoint || "",
      riskAction: item.riskAction || "",
      status: item.status,
      version: item.version,
      purpose: item.purpose,
      promptFile: `prompts/${safeFileName(item.uid)}_v${item.version}.txt`,
      candidateCount: item.candidates?.length || 0,
      qualityChecks: normalizeQualityChecks(item.qualityChecks),
      qualityStats: qualityCheckStats(item),
    })), null, 2));

    for (const item of skuItems) {
      addText(`${skuFolder}/prompts/${safeFileName(item.uid)}_v${item.version}.txt`, item.prompt);
      const candidates = item.candidates || [];
      for (let index = 0; index < candidates.length; index += 1) {
        const candidate = candidates[index];
        if (!candidate.url) continue;
        const image = await imageUrlToFile(candidate.url, `${safeFileName(item.uid)}_${index + 1}`);
        addBinary(`${skuFolder}/outputs/candidates/${safeFileName(item.uid)}/v${candidate.version || item.version}/${String(index + 1).padStart(2, "0")}_${safeFileName(item.label)}.${image.extension}`, image.data);
      }
      const selected = latestCandidate(item);
      if (item.status === "approved" && selected?.url) {
        const image = await imageUrlToFile(selected.url, safeFileName(item.uid));
        addBinary(`${skuFolder}/outputs/selected/${safeFileName(item.uid)}.${image.extension}`, image.data);
      }
    }

    addText(`${skuFolder}/review/feedback-log.md`, skuItems.flatMap((item) => [
      `## ${item.label} / ${item.uid}`,
      ...(item.log?.length ? item.log.map((entry) => `- ${entry.title}: ${entry.body}`) : ["- 暂无反馈"]),
      "",
    ]).join("\n"));

    addText(`${skuFolder}/review/quality-report.md`, skuItems.flatMap((item) => {
      const checks = normalizeQualityChecks(item.qualityChecks);
      const stats = qualityCheckStats(item);
      return [
        `## ${item.label} / ${item.uid}`,
        `- 状态：${statusLabel(item.status) || item.status}`,
        `- 质检进度：${stats.passed}/${stats.total}`,
        ...qualityCheckGroups.flatMap((group) => [
          `- ${group.title}`,
          ...group.checks.map(([id, label]) => `  - ${checks[id] ? "[x]" : "[ ]"} ${label}`),
        ]),
        "",
      ];
    }).join("\n"));

    addText(`${skuFolder}/review/version-history.json`, JSON.stringify(skuItems.map((item) => ({
      uid: item.uid,
      label: item.label,
      role: item.role || "",
      sourceRiskNodeId: item.sourceRiskNodeId || "",
      supplementKind: item.supplementKind || "",
      riskPoint: item.riskPoint || "",
      riskAction: item.riskAction || "",
      version: item.version,
      status: item.status,
      error: item.error || "",
      qualityChecks: normalizeQualityChecks(item.qualityChecks),
      qualityStats: qualityCheckStats(item),
      candidates: (item.candidates || []).map(summarizeCandidate),
      log: item.log || [],
    })), null, 2));

    if (skuCopyNodes.length) {
      addText(`${skuFolder}/copy/商品文案.md`, skuCopyNodes.flatMap((node, index) => {
        const data = node.copyData;
        return [
          skuCopyNodes.length > 1 ? `# 文案方案 ${index + 1}` : "# 商品文案",
          `> 卖点：${data.sellingPoints || skuCtx.sellingPoints}`,
          "",
          "## 商品标题",
          ...(data.titles || []).map((t) => `- ${t}`),
          "",
          "## 详情页卖点",
          ...(data.detail || []).map((t) => `- ${t}`),
          "",
          "## 种草短文",
          data.seeding || "",
          "",
        ];
      }).join("\n"));
    }

    if (skuRiskNodes.length) {
      addText(`${skuFolder}/review/return-risk.md`, skuRiskNodes.flatMap((node) => {
        const data = node.riskData;
        return [
          `# 退货风险预判 · ${data.level || "中"}`,
          `> ${data.summary || ""}`,
          "",
          ...(data.risks || []).flatMap((r) => [
            `## ${r.point || ""}`,
            `- 原因：${r.reason || ""}`,
            `- 应对：${r.action || ""}`,
          ]),
          data.note ? `\n_${data.note}_` : "",
          "",
        ];
      }).join("\n"));
    }
  }

  addText("review/feedback-log.md", state.items.flatMap((item) => [
    `## ${item.label} / ${item.uid}`,
    ...(item.log?.length ? item.log.map((entry) => `- ${entry.title}: ${entry.body}`) : ["- 暂无反馈"]),
    "",
  ]).join("\n"));

  addText("review/quality-report.md", state.items.flatMap((item) => {
    const checks = normalizeQualityChecks(item.qualityChecks);
    const stats = qualityCheckStats(item);
    return [
      `## ${item.label} / ${item.uid}`,
      `- 状态：${statusLabel(item.status) || item.status}`,
      `- 质检进度：${stats.passed}/${stats.total}`,
      ...qualityCheckGroups.flatMap((group) => [
        `- ${group.title}`,
        ...group.checks.map(([id, label]) => `  - ${checks[id] ? "[x]" : "[ ]"} ${label}`),
      ]),
      "",
    ];
  }).join("\n"));

  addText("review/version-history.json", JSON.stringify(state.items.map((item) => ({
    uid: item.uid,
    label: item.label,
    role: item.role || "",
    sourceRiskNodeId: item.sourceRiskNodeId || "",
    supplementKind: item.supplementKind || "",
    riskPoint: item.riskPoint || "",
    riskAction: item.riskAction || "",
    version: item.version,
    status: item.status,
    error: item.error || "",
    qualityChecks: normalizeQualityChecks(item.qualityChecks),
    qualityStats: qualityCheckStats(item),
    candidates: (item.candidates || []).map(summarizeCandidate),
    log: item.log || [],
  })), null, 2));

  const copyNodes = Object.values(state.nodes).filter((node) => node?.role === "copywriting" && node.copyData);
  if (copyNodes.length) {
    addText("copy/商品文案.md", copyNodes.flatMap((node, index) => {
      const data = node.copyData;
      return [
        copyNodes.length > 1 ? `# 文案方案 ${index + 1}` : "# 商品文案",
        `> 卖点：${data.sellingPoints || ctx.sellingPoints}`,
        "",
        "## 商品标题",
        ...(data.titles || []).map((t) => `- ${t}`),
        "",
        "## 详情页卖点",
        ...(data.detail || []).map((t) => `- ${t}`),
        "",
        "## 种草短文",
        data.seeding || "",
        "",
      ];
    }).join("\n"));
  }

  const riskNodes = Object.values(state.nodes).filter((node) => node?.role === "return_risk" && node.riskData);
  if (riskNodes.length) {
    addText("review/return-risk.md", riskNodes.flatMap((node) => {
      const data = node.riskData;
      return [
        `# 退货风险预判 · ${data.level || "中"}`,
        `> ${data.summary || ""}`,
        "",
        ...(data.risks || []).flatMap((r) => [
          `## ${r.point || ""}`,
          `- 原因：${r.reason || ""}`,
          `- 应对：${r.action || ""}`,
        ]),
        data.note ? `\n_${data.note}_` : "",
        "",
      ];
    }).join("\n"));
  }

  addText("manifest.json", JSON.stringify({
    slug,
    exportedAt: new Date().toISOString(),
    platform: ctx.platform,
    category: ctx.category,
    style: ctx.style,
    sellingPoints: ctx.sellingPoints,
    skus: skuList.map(skuExportSummary),
    generatedCount: generatedItems().length,
    approvedCount: approvedItems().length,
    failedCount: failedItems().length,
  }, null, 2));

  return files;
}

function summarizeCandidate(candidate) {
  return {
    version: candidate.version,
    createdAt: candidate.createdAt || "",
    source: candidate.source || "",
    model: candidate.model || "",
    note: candidate.note || "",
    filePath: candidate.filePath || "",
    currentFilePath: candidate.currentFilePath || "",
    hasImage: Boolean(candidate.url),
  };
}

async function imageUrlToFile(url, fallbackName) {
  if (url.startsWith("data:")) {
    return dataUrlToFile(url, fallbackName);
  }
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const type = response.headers.get("content-type") || "image/png";
    const data = new Uint8Array(await response.arrayBuffer());
    return { data, extension: extensionFromMime(type) };
  } catch {
    const text = `图片 URL 无法在浏览器内打包，请手动下载：\n${url}\n`;
    return { data: new TextEncoder().encode(text), extension: "txt" };
  }
}

function dataUrlToFile(dataUrl, fallbackName) {
  const match = dataUrl.match(/^data:([^,]*),(.*)$/);
  if (!match) {
    return { data: new TextEncoder().encode(dataUrl), extension: "txt" };
  }
  const meta = match[1] || "";
  const mimeType = meta.split(";")[0] || "application/octet-stream";
  const isBase64 = /;base64/i.test(meta);
  if (!isBase64) {
    return { data: new TextEncoder().encode(decodeURIComponent(match[2])), extension: extensionFromMime(mimeType, fallbackName) };
  }
  const raw = atob(match[2]);
  const data = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) data[index] = raw.charCodeAt(index);
  return { data, extension: extensionFromMime(mimeType, fallbackName) };
}

function extensionFromMime(mimeType) {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
  if (mimeType.includes("webp")) return "webp";
  if (mimeType.includes("svg")) return "svg";
  if (mimeType.includes("json")) return "json";
  if (mimeType.includes("text")) return "txt";
  return "png";
}

function safeFileName(value) {
  return String(value || "file")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 80) || "file";
}

function buildZip(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((Math.floor(now.getSeconds() / 2)) & 31);
  const dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

  files.forEach((file) => {
    const name = encoder.encode(file.path.replace(/\\/g, "/"));
    const data = file.data instanceof Uint8Array ? file.data : new Uint8Array(file.data);
    const crc = crc32(data);
    const localHeader = new Uint8Array(30 + name.length);
    const local = new DataView(localHeader.buffer);
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    localHeader.set(name, 30);
    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + name.length);
    const central = new DataView(centralHeader.buffer);
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x0800, true);
    central.setUint16(10, 0, true);
    central.setUint16(12, dosTime, true);
    central.setUint16(14, dosDate, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, data.length, true);
    central.setUint32(24, data.length, true);
    central.setUint16(28, name.length, true);
    central.setUint32(42, offset, true);
    centralHeader.set(name, 46);
    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  });

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  return new Blob([...localParts, ...centralParts, end], { type: "application/zip" });
}

function crc32(data) {
  let crc = 0xffffffff;
  for (let index = 0; index < data.length; index += 1) {
    crc ^= data[index];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function saveProjectJson() {
  await archiveCurrentProject({ notify: false });
  const slug = getProjectSlug();
  const json = JSON.stringify(serializeProjectFile(), null, 2);
  downloadBlob(new Blob([json], { type: "application/json;charset=utf-8" }), `${slug}-project.json`);
  showRunToast("项目 JSON 已保存", [`文件名：${slug}-project.json`]);
}

function openProjectFilePicker() {
  els.projectFileInput.value = "";
  els.projectFileInput.click();
}

function loadProjectJsonFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onerror = () => {
    showRunToast("打开项目失败", ["项目文件读取失败。"]);
  };
  reader.onload = () => {
    try {
      const payload = JSON.parse(String(reader.result || "{}"));
      applyProjectFile(payload);
      showRunToast("项目已打开", [`已载入：${file.name}`]);
    } catch (error) {
      showRunToast("打开项目失败", [error?.message || "JSON 格式不正确。"]);
    }
  };
  reader.readAsText(file, "utf-8");
}

function setZoom(nextZoom) {
  state.zoom = Math.min(1.6, Math.max(0.12, nextZoom));
  renderStage();
  saveState();
}

function fitBoard() {
  const rect = els.viewport.getBoundingClientRect();
  const nodes = Object.values(state.nodes);
  const minX = Math.min(...nodes.map((node) => node.x));
  const minY = Math.min(...nodes.map((node) => node.y));
  const maxX = Math.max(...nodes.map((node) => node.x + node.width * (node.scale || 100) / 100));
  const maxY = Math.max(...nodes.map((node) => node.y + 260 * (node.scale || 100) / 100));
  const contentWidth = Math.max(900, maxX - minX);
  const contentHeight = Math.max(520, maxY - minY);
  const padding = 180;
  const scaleX = (rect.width - padding) / contentWidth;
  const scaleY = (rect.height - padding) / contentHeight;
  state.zoom = Math.min(FIT_CANVAS_MAX_ZOOM, Math.max(0.12, Math.min(scaleX, scaleY)));
  state.panX = (rect.width - contentWidth * state.zoom) / 2 - minX * state.zoom;
  state.panY = (rect.height - contentHeight * state.zoom) / 2 - minY * state.zoom;
  renderStage();
  saveState();
}

function getNodeCanvasRect(nodeId) {
  const node = state.nodes[nodeId];
  const element = els.nodeLayer.querySelector(`[data-node-id="${nodeId}"]`);
  if (!node || !element) return null;
  const scale = (node.scale || 100) / 100;
  return {
    left: node.x,
    top: node.y,
    right: node.x + node.width * scale,
    bottom: node.y + element.offsetHeight * scale,
  };
}

function rectsIntersect(a, b) {
  return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
}

function showSelectionMarquee(start, current) {
  const viewportRect = els.viewport.getBoundingClientRect();
  const left = Math.min(start.x, current.x) - viewportRect.left;
  const top = Math.min(start.y, current.y) - viewportRect.top;
  const width = Math.abs(current.x - start.x);
  const height = Math.abs(current.y - start.y);
  els.selectionMarquee.classList.remove("hidden");
  els.selectionMarquee.style.left = `${left}px`;
  els.selectionMarquee.style.top = `${top}px`;
  els.selectionMarquee.style.width = `${width}px`;
  els.selectionMarquee.style.height = `${height}px`;
}

function hideSelectionMarquee() {
  els.selectionMarquee.classList.add("hidden");
  els.selectionMarquee.removeAttribute("style");
}

function selectNodesInRect(startCanvas, endCanvas) {
  const selectionRect = {
    left: Math.min(startCanvas.x, endCanvas.x),
    top: Math.min(startCanvas.y, endCanvas.y),
    right: Math.max(startCanvas.x, endCanvas.x),
    bottom: Math.max(startCanvas.y, endCanvas.y),
  };
  const selected = Object.keys(state.nodes).filter((nodeId) => {
    const nodeRect = getNodeCanvasRect(nodeId);
    return nodeRect && rectsIntersect(selectionRect, nodeRect);
  });
  state.selectedNodeIds = selected;
  state.selectedNodeId = selected.at(-1) || null;
  state.selectedId = null;
}

function showCanvasAddPopover(clientX, clientY) {
  const viewportRect = els.viewport.getBoundingClientRect();
  state.pendingAddPosition = viewportPointToCanvas(clientX, clientY);
  els.canvasAddPopover.classList.remove("hidden");
  const popoverRect = els.canvasAddPopover.getBoundingClientRect();
  const left = Math.min(Math.max(12, clientX - viewportRect.left), viewportRect.width - popoverRect.width - 12);
  const top = Math.min(Math.max(12, clientY - viewportRect.top), viewportRect.height - popoverRect.height - 12);
  els.canvasAddPopover.style.left = `${left}px`;
  els.canvasAddPopover.style.top = `${top}px`;
}

function parseTaskImageDragPayload(dataTransfer) {
  if (!dataTransfer) return null;
  const raw = dataTransfer.getData(TASK_IMAGE_DRAG_TYPE) || dataTransfer.getData("text/plain");
  if (!raw) return null;
  try {
    const payload = JSON.parse(raw);
    return payload?.type === "generated-image" ? payload : null;
  } catch (error) {
    return null;
  }
}

function hasTaskImageDragPayload(dataTransfer) {
  return Array.from(dataTransfer?.types || []).includes(TASK_IMAGE_DRAG_TYPE);
}

function setupTaskImageDrop() {
  els.viewport.addEventListener("dragover", (event) => {
    if (!hasTaskImageDragPayload(event.dataTransfer)) return;
    if (event.target.closest(".workflow-node, .canvas-add-popover")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });

  els.viewport.addEventListener("drop", (event) => {
    const payload = parseTaskImageDragPayload(event.dataTransfer);
    if (!payload) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.target.closest(".workflow-node, .canvas-add-popover")) return;
    const item = state.items.find((current) => current.uid === payload.itemUid);
    const candidate = item?.candidates?.find((current) => current.url === payload.imageUrl)
      || (payload.imageUrl ? { url: payload.imageUrl, version: payload.version } : null);
    if (!candidate?.url) {
      showRunToast("没有可用图片", ["请先生成候选图，再把缩略图拖到画布空白处。"]);
      return;
    }
    const position = viewportPointToCanvas(event.clientX, event.clientY);
    createImageAssetNodeFromTask(item, candidate, {
      x: position.x - 170,
      y: position.y - 120,
    });
  });
}

function setupPan() {
  let mode = null;
  let startX = 0;
  let startY = 0;
  let originX = 0;
  let originY = 0;
  let moved = false;
  let startCanvas = null;

  els.viewport.addEventListener("pointerdown", (event) => {
    if (event.target.closest(".canvas-add-popover")) return;
    if (event.target.closest(".workflow-node")) return;
    if (event.button !== 0 && event.button !== 1) return;
    event.preventDefault();
    closeCanvasPopover();
    mode = event.button === 1 || event.altKey ? "pan" : "select";
    moved = false;
    startX = event.clientX;
    startY = event.clientY;
    originX = state.panX;
    originY = state.panY;
    startCanvas = viewportPointToCanvas(event.clientX, event.clientY);
    els.viewport.classList.add(mode === "pan" ? "dragging" : "selecting");
    els.viewport.setPointerCapture(event.pointerId);
  });

  els.viewport.addEventListener("pointermove", (event) => {
    if (!mode) return;
    const distance = Math.hypot(event.clientX - startX, event.clientY - startY);
    if (distance > 4) moved = true;
    if (mode === "pan") {
      state.panX = originX + event.clientX - startX;
      state.panY = originY + event.clientY - startY;
      renderStage();
      return;
    }
    if (moved) {
      showSelectionMarquee({ x: startX, y: startY }, { x: event.clientX, y: event.clientY });
    }
  });

  els.viewport.addEventListener("pointerup", (event) => {
    if (!mode) return;
    if (mode === "select" && moved && startCanvas) {
      selectNodesInRect(startCanvas, viewportPointToCanvas(event.clientX, event.clientY));
      state.suppressNextViewportClick = true;
      render();
    } else if (mode === "pan" && moved) {
      saveState();
    }
    hideSelectionMarquee();
    mode = null;
    startCanvas = null;
    els.viewport.classList.remove("dragging", "selecting");
  });

  els.viewport.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    setZoom(state.zoom + (event.deltaY > 0 ? -0.06 : 0.06));
  }, { passive: false });

  els.viewport.addEventListener("dblclick", (event) => {
    if (event.target.closest(".workflow-node") || event.target.closest(".canvas-add-popover")) return;
    event.preventDefault();
    event.stopPropagation();
    showCanvasAddPopover(event.clientX, event.clientY);
  });

  els.viewport.addEventListener("pointerleave", () => {
    if (state.tempConnection) clearTempConnection();
  });
}

function setupEvents() {
  let flyoutCloseTimer = null;
  function openNodeFlyout() {
    clearTimeout(flyoutCloseTimer);
    els.railAddZone.classList.add("open");
  }
  function closeNodeFlyoutSoon() {
    flyoutCloseTimer = setTimeout(() => {
      els.railAddZone.classList.remove("open");
    }, 160);
  }
  els.railAddZone.addEventListener("mouseenter", () => {
    openNodeFlyout();
  });
  els.railAddZone.addEventListener("mouseleave", () => {
    closeNodeFlyoutSoon();
  });
  els.railAddButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (state.railTool) closeRailToolPanel();
    els.railAddZone.classList.toggle("open");
  });
  els.railAddZone.addEventListener("click", (event) => {
    event.stopPropagation();
  });
  els.railProjectsButton.addEventListener("click", (event) => {
    event.stopPropagation();
    if (state.railTool === "projects") {
      closeRailToolPanel();
    } else {
      openRailTool("projects");
    }
  });
  els.railAssetsButton.addEventListener("click", (event) => {
    event.stopPropagation();
    if (state.railTool === "assets") {
      closeRailToolPanel();
    } else {
      openRailTool("assets");
    }
  });
  els.railHistoryButton.addEventListener("click", (event) => {
    event.stopPropagation();
    if (state.railTool === "history") {
      closeRailToolPanel();
    } else {
      openRailTool("history");
    }
  });
  els.closeRailToolPanel.addEventListener("click", closeRailToolPanel);
  ["click", "pointerdown", "dblclick"].forEach((eventName) => {
    els.railToolPanel.addEventListener(eventName, (event) => event.stopPropagation());
  });
  els.nodeButtons.addEventListener("click", (event) => {
    const button = event.target.closest("[data-node-role]");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    addWorkflowNode(button.dataset.nodeRole);
  });
  els.canvasNodeButtons.addEventListener("click", (event) => {
    const button = event.target.closest("[data-node-role]");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    const position = state.pendingAddSource ? null : state.pendingAddPosition;
    addWorkflowNode(button.dataset.nodeRole, position);
  });
  els.taskButtons?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-task-id]");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    addTask(button.dataset.taskId);
  });
  els.canvasTaskButtons?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-task-id]");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    addTask(button.dataset.taskId);
  });
  els.planButton?.addEventListener("click", createDefaultPlan);
  els.zoomOut.addEventListener("click", () => setZoom(state.zoom - 0.1));
  els.zoomIn.addEventListener("click", () => setZoom(state.zoom + 0.1));
  els.zoomReset.addEventListener("click", () => setZoom(DEFAULT_CANVAS_ZOOM));
  els.fitBoard.addEventListener("click", fitBoard);
  els.itemScale.addEventListener("input", () => {
    const item = selectedItem();
    if (item) {
      item.scale = Number(els.itemScale.value);
      renderNodes();
      saveState();
      return;
    }
    const selectedNodes = state.selectedNodeIds.filter((nodeId) => state.nodes[nodeId]);
    if (selectedNodes.length > 1) {
      selectedNodes.forEach((nodeId) => {
        state.nodes[nodeId].scale = Number(els.itemScale.value);
      });
      renderNodes();
      drawConnections();
      saveState();
      return;
    }
    const node = state.nodes[state.selectedNodeId];
    if (!node) return;
    node.scale = Number(els.itemScale.value);
    renderNodes();
    drawConnections();
    saveState();
  });
  els.itemStatus.addEventListener("change", () => {
    const item = selectedItem();
    if (!item) return;
    item.status = els.itemStatus.value;
    render();
  });
  els.itemAspectRatio?.addEventListener("change", () => {
    updateSelectedItemAspectRatio(els.itemAspectRatio.value);
  });
  els.promptText.addEventListener("input", () => {
    const item = selectedItem();
    if (item) {
      item.prompt = els.promptText.value;
      if (isSupplementalItem(item)) item.promptEdited = true;
      saveState();
      return;
    }
    if (state.selectedNodeIds.length > 1) return;
    const node = state.nodes[state.selectedNodeId];
    if (node) {
      if (node.role === "image_asset") {
        node.videoPrompt = els.promptText.value;
        const nodePrompt = els.nodeLayer.querySelector(`[data-node-id="${state.selectedNodeId}"] [data-video-prompt]`);
        if (nodePrompt && document.activeElement !== nodePrompt) nodePrompt.value = node.videoPrompt;
      } else if (node.role === "video_result") {
        node.videoPrompt = els.promptText.value;
      } else {
        node.notes = els.promptText.value;
      }
      saveState();
    }
  });
  els.copyPrompt.addEventListener("click", async () => {
    await navigator.clipboard.writeText(els.promptText.value);
  });
  els.canvasTitle.addEventListener("input", () => {
    document.title = `${els.canvasTitle.value.trim() || "未命名画布"} - 服装电商视觉上架 Demo`;
    saveState();
  });
  els.queueToggleButton.addEventListener("click", () => {
    state.queuePanelOpen = !state.queuePanelOpen;
    renderProjectChecks();
  });
  els.panelToggleButton?.addEventListener("click", () => {
    state.rightPanelCollapsed = !state.rightPanelCollapsed;
    renderShellLayout();
    requestAnimationFrame(drawConnections);
    saveState();
  });
  els.batchProgress.addEventListener("click", (event) => {
    const row = event.target.closest("[data-queue-item]");
    if (!row) return;
    state.selectedId = row.dataset.queueItem;
    state.selectedNodeId = "tasks";
    state.selectedNodeIds = ["tasks"];
    render();
  });
  els.retryFailedButton.addEventListener("click", retryFailedImages);
  els.batchReviewButton.addEventListener("click", openBatchReview);
  els.batchGenerateButton.addEventListener("click", generateAllImages);
  els.exportZipButton.addEventListener("click", exportCurrentPackage);
  els.saveProjectButton.addEventListener("click", saveProjectJson);
  els.loadProjectButton.addEventListener("click", openProjectFilePicker);
  els.projectFileInput.addEventListener("change", () => {
    loadProjectJsonFile(els.projectFileInput.files?.[0]);
  });
  els.generateButton.addEventListener("click", generateSelectedImage);
  els.reviseButton.addEventListener("click", reviseSelected);
  els.approveButton.addEventListener("click", approveSelected);
  els.qualityPanel.addEventListener("change", (event) => {
    const input = event.target.closest("[data-quality-check]");
    const item = selectedItem();
    if (!input || !item) return;
    if (computedQualityCheckIds.has(input.dataset.qualityCheck)) return;
    item.qualityChecks = normalizeQualityChecks(item.qualityChecks);
    item.qualityChecks[input.dataset.qualityCheck] = input.checked;
    saveState();
    renderQualityPanel();
  });
  els.qualityPanel.addEventListener("click", (event) => {
    if (!event.target.closest("#qualityApproveButton")) return;
    approveSelectedByQuality();
  });
  els.deleteSelected.addEventListener("click", deleteSelectedNode);
  els.closeCanvasPopover.addEventListener("click", closeCanvasPopover);
  els.closeLightbox.addEventListener("click", closeImageLightbox);
  els.lightboxPrev.addEventListener("click", (event) => {
    event.stopPropagation();
    moveLightbox(-1);
  });
  els.lightboxNext.addEventListener("click", (event) => {
    event.stopPropagation();
    moveLightbox(1);
  });
  els.lightboxApprove.addEventListener("click", (event) => {
    event.stopPropagation();
    approveLightboxImage();
  });
  els.imageLightbox.addEventListener("click", (event) => {
    if (event.target === els.imageLightbox) closeImageLightbox();
  });
  els.closeCompare.addEventListener("click", closeVersionCompare);
  els.versionCompareModal.addEventListener("click", (event) => {
    if (event.target === els.versionCompareModal) closeVersionCompare();
  });
  els.closeAssetPicker.addEventListener("click", closeAssetPicker);
  els.assetPickerModal.addEventListener("click", (event) => {
    if (event.target === els.assetPickerModal) closeAssetPicker();
  });
  els.closeBatchReview.addEventListener("click", closeBatchReview);
  els.batchReviewModal.addEventListener("click", (event) => {
    if (event.target === els.batchReviewModal) closeBatchReview();
  });
  els.batchReviewGrid.addEventListener("change", (event) => {
    const input = event.target.closest("[data-batch-review-item]");
    if (!input) return;
    const selected = new Set(state.batchReview.selectedUids);
    if (input.checked) selected.add(input.dataset.batchReviewItem);
    else selected.delete(input.dataset.batchReviewItem);
    state.batchReview.selectedUids = [...selected];
    updateBatchReviewSelectionUi();
  });
  els.selectPendingReview.addEventListener("click", () => setBatchReviewSelection("pending"));
  els.selectAllReview.addEventListener("click", () => setBatchReviewSelection("all"));
  els.clearBatchReview.addEventListener("click", () => setBatchReviewSelection("clear"));
  els.batchApproveButton.addEventListener("click", approveBatchReviewSelection);
  ["click", "pointerdown", "dblclick"].forEach((eventName) => {
    els.assetPickerModal.querySelector(".asset-picker-panel").addEventListener(eventName, (event) => event.stopPropagation());
  });
  ["click", "pointerdown", "dblclick"].forEach((eventName) => {
    els.batchReviewModal.querySelector(".batch-review-panel").addEventListener(eventName, (event) => event.stopPropagation());
  });
  els.compareLeftSelect.addEventListener("change", () => {
    state.compare.leftIndex = Number(els.compareLeftSelect.value);
    renderVersionCompare();
  });
  els.compareRightSelect.addEventListener("change", () => {
    state.compare.rightIndex = Number(els.compareRightSelect.value);
    renderVersionCompare();
  });
  els.approveCompareLeft.addEventListener("click", () => approveCompareCandidate("left"));
  els.approveCompareRight.addEventListener("click", () => approveCompareCandidate("right"));
  document.addEventListener("click", (event) => {
    const compareButton = event.target.closest("[data-compare-item]");
    if (compareButton) {
      event.preventDefault();
      event.stopPropagation();
      openVersionCompare(compareButton.dataset.compareItem);
      return;
    }
    const preview = event.target.closest("[data-preview-src]");
    if (!preview) return;
    event.preventDefault();
    event.stopPropagation();
    const item = state.items.find((candidateItem) => candidateItem.uid === preview.dataset.previewItem);
    openImageLightbox(
      preview.dataset.previewSrc,
      preview.dataset.previewCaption || preview.alt || "图片预览",
      item ? allCandidateImages(item) : null,
    );
  });
  function bindHeaderReferenceUpload(input, assetId) {
    if (!input) return;
    input.addEventListener("change", () => {
      setReferenceAssetFromFile(assetId, input.files?.[0]);
    });
  }
  bindHeaderReferenceUpload(els.imageUpload, "garment");
  bindHeaderReferenceUpload(els.modelImageUpload, "model");
  ["click", "pointerdown", "dblclick"].forEach((eventName) => {
    els.canvasAddPopover.addEventListener(eventName, (event) => event.stopPropagation());
  });
  [els.platform, els.category, els.style, els.customCategory, els.customStyle, els.sellingPoints].forEach((input) => {
    input.addEventListener("change", refreshPrompts);
    input.addEventListener("input", () => {
      renderCustomSkuInputs();
      refreshPrompts(false);
      renderSkuOverview();
      saveState();
    });
  });
  [els.category, els.style].forEach((input) => {
    input.addEventListener("change", renderCustomSkuInputs);
  });
  els.viewport.addEventListener("click", () => {
    if (state.suppressNextViewportClick) {
      state.suppressNextViewportClick = false;
      return;
    }
    clearSelection();
    closeCanvasPopover();
    els.railAddZone.classList.remove("open");
    closeRailToolPanel();
    closeAssetPicker();
    render();
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest(".rail-add-zone")) return;
    if (event.target.closest("#railToolPanel")) return;
    els.railAddZone.classList.remove("open");
  });
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const isEditing =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target?.isContentEditable;
    if (event.key === "Escape") {
      if (state.batchReview.open) {
        closeBatchReview();
        return;
      }
      closeAssetPicker();
      return;
    }
    if (event.key !== "Delete" || isEditing) return;
    if (!state.selectedId && !state.selectedNodeId) return;
    event.preventDefault();
    deleteSelectedNode();
  });
  document.addEventListener("pointerup", clearTempConnection);
  document.addEventListener("pointercancel", clearTempConnection);
  window.addEventListener("blur", clearTempConnection);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && projectPersistenceReady) {
      void saveState({ immediate: true });
    }
  });
  window.addEventListener("pagehide", () => {
    if (projectPersistenceReady) void saveState({ immediate: true });
  });
  setupTaskImageDrop();
  setupPan();
}

renderTaskButtons();
renderNodeButtons();
setupEvents();
void initializeWorkbench();

async function initializeWorkbench() {
  setProjectSaveStatus("saving", "正在恢复");
  let restoredState = false;
  let createdDefault = false;
  try {
    sessionStorage.removeItem(NEW_PROJECT_SESSION_KEY);
    renderCustomSkuInputs();
    await backupBrowserPersistenceToServer();
    await migrateLegacyProjectArchivesToServer();
    const serverProject = await readCurrentProjectFromServer();
    if (serverProject) {
      restoredState = applySavedState(serverProject);
    }
    if (!restoredState) {
      const localProject = readLocalStorageProject();
      if (localProject) {
        restoredState = applySavedState(localProject);
      }
    }
    projectPersistenceReady = true;
    if (!restoredState) {
      createDefaultPlan();
      createdDefault = true;
    }
    renderCustomSkuInputs();
    render();
    restoreVideoPolling();
    await saveState({ immediate: true });
    if (restoredState) {
      void recoverMissingLocalCandidateImages();
    }
    if (createdDefault) requestAnimationFrame(fitBoard);
    setProjectSaveStatus("saved");
  } catch (error) {
    console.warn("初始化项目状态失败", error);
    const localProject = readLocalStorageProject();
    if (localProject) {
      restoredState = applySavedState(localProject);
    }
    projectPersistenceReady = true;
    if (!restoredState) {
      createDefaultPlan();
      createdDefault = true;
    }
    renderCustomSkuInputs();
    render();
    restoreVideoPolling();
    await saveState({ immediate: true });
    if (createdDefault) requestAnimationFrame(fitBoard);
  }
}
