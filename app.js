const taskDefinitions = [
  { id: "main", label: "主图", type: "main_image", purpose: "商品卡/列表第一视觉，快速看清商品和版型。" },
  { id: "clean", label: "干净商品图", type: "clean_product_image", purpose: "白底或极简背景，展示服装轮廓和基础细节。" },
  { id: "model", label: "模特图", type: "model_image", purpose: "展示上身效果、腰线、裙长和穿着比例。" },
  { id: "scene", label: "场景图", type: "scene_image", purpose: "展示通勤、生活方式或平台种草场景。" },
  { id: "detail", label: "细节图", type: "detail_image", purpose: "展示腰线、裙摆、面料、拉链、纽扣等局部证据。" },
  { id: "module", label: "卖点模块", type: "selling_module", purpose: "把显瘦、垂感、通勤等卖点整理成详情页素材。" },
];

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
const CURRENT_LAYOUT_VERSION = 2;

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

const flowConnections = [
  ["platform", "category"],
  ["category", "style"],
  ["style", "selling"],
  ["selling", "reference", "secondary"],
  ["reference", "package"],
  ["package", "tasks"],
];

const nodeTemplates = [
  { role: "platform", title: "平台选择", type: "输入", width: 220 },
  { role: "category", title: "品类判断", type: "输入", width: 220 },
  { role: "style", title: "风格方向", type: "输入", width: 220 },
  { role: "selling", title: "卖点补充", type: "输入", width: 250 },
  { role: "reference", title: "参考素材", type: "素材", width: 300 },
  { role: "package", title: "图片包规划", type: "规划", width: 280 },
  { role: "tasks", title: "生图任务", type: "任务", width: 340 },
  { role: "image_asset", title: "视频节点", type: "视频准备", width: 560 },
  { role: "video_result", title: "视频结果", type: "输出", width: 560 },
  { role: "custom", title: "自定义节点", type: "补充", width: 260 },
];

const roleIcons = {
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

const defaultNodes = {
  platform: { role: "platform", title: "平台选择", type: "输入", x: 120, y: 170, width: 220, scale: 100, notes: "选择目标平台，决定主图、场景图和详情模块的视觉侧重。" },
  category: { role: "category", title: "品类判断", type: "输入", x: 420, y: 170, width: 220, scale: 100, notes: "选择服装大类，决定需要重点保护哪些结构和细节。" },
  style: { role: "style", title: "风格方向", type: "输入", x: 720, y: 170, width: 220, scale: 100, notes: "选择视觉风格，影响模特姿势、背景和画面语气。" },
  selling: { role: "selling", title: "卖点补充", type: "输入", x: 1020, y: 170, width: 250, scale: 100, notes: "把用户的自然语言卖点转成后续 prompt 的强化方向。" },
  reference: { role: "reference", title: "参考素材", type: "素材", x: 1020, y: 430, width: 300, scale: 100, notes: "上传服装图和模特图。服装图是必填素材，模特图用于约束人物气质和出镜感觉。" },
  package: { role: "package", title: "图片包规划", type: "规划", x: 210, y: 560, width: 280, scale: 100, notes: "根据平台、品类和风格推荐基础图片包。" },
  tasks: { role: "tasks", title: "生图任务", type: "任务", x: 600, y: 550, width: 340, scale: 100, notes: "每张图片都是一个可审片、可改提示词、可迭代的任务。" },
};

function createEmptyReferenceAssets() {
  return Object.fromEntries(referenceAssetDefinitions.map((asset) => [asset.id, {
    id: asset.id,
    image: "",
    fileName: "",
    updatedAt: "",
  }]));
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
  node.videoModel ||= "seedance2.0fast";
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
  node.notes ||= "即梦生成后的视频结果节点。";
  node.sourceImageNodeId ||= "";
  node.videoStatus ||= "idle";
  node.videoSubmitId ||= "";
  node.videoUrl ||= "";
  node.videoFilePath ||= "";
  node.videoError ||= "";
  node.videoOutputDir ||= "";
  node.videoPrompt ||= "";
  node.videoMode ||= "multimodal";
  node.videoModel ||= "seedance2.0fast";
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
  zoom: DEFAULT_CANVAS_ZOOM,
  panX: 24,
  panY: 24,
  selectedNodeId: "platform",
  selectedNodeIds: ["platform"],
  selectedId: null,
  uploadedImage: "",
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
  promptTitle: document.querySelector("#promptTitle"),
  promptText: document.querySelector("#promptText"),
  copyPrompt: document.querySelector("#copyPrompt"),
  deleteSelected: document.querySelector("#deleteSelected"),
  generateButton: document.querySelector("#generateButton"),
  resultPreview: document.querySelector("#resultPreview"),
  railAddButton: document.querySelector("#railAddButton"),
  railAddZone: document.querySelector(".rail-add-zone"),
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

function getSkuContext() {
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

function describeReferenceInputs() {
  const garment = hasGarmentReference()
    ? "已提供服装参考图，必须以它约束服装颜色、版型、长度和结构细节。"
    : "缺少服装参考图，生成前需要补充。";
  const model = getReferenceImage("model")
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

function makePrompt(task) {
  const ctx = getSkuContext();
  const references = describeReferenceInputs();
  const stable = `${references}必须保持服装参考图的原始色系、廓形、长度、领口、腰线、袖型、下摆和可见结构细节。`;
  const prompts = {
    main: `为${ctx.platform}生成一张电商主图，主体是服装参考图中的${ctx.category}。视觉目标是快速展示${ctx.style}风格和${ctx.sellingPoints}卖点。${stable}画面需要商品突出、移动端易读，适合商品卡或列表第一视觉。避免杂乱背景、文字、水印、服装细节变形、夸张摆拍或过度写真感。`,
    clean: `为服装参考图中的${ctx.category}生成一张干净商品展示图。使用白色或极简背景，商品居中，轮廓清晰，方便用户检查版型和细节。${stable}不要添加模特身体、道具、文字、Logo、水印或参考图中不存在的设计细节。`,
    model: `生成一张真实可信的电商模特图，模特穿着服装参考图中的${ctx.category}。目标风格是${ctx.style}，卖点是${ctx.sellingPoints}。使用自然全身站姿，清楚展示腰线、长度、正面廓形和穿着比例。${stable}如果提供了模特参考图，需要让模特身份和气质明显来自模特参考图；模特和姿势要服务于商品展示，不要抢走服装主体。`,
    scene: `为${ctx.platform}生成一张${ctx.category}场景图。场景方向是干净可信的${ctx.style}生活场景。画面要支持${ctx.sellingPoints}卖点。${stable}使用干净构图和自然光线，避免背景过乱、额外文字和服装设计变化。`,
    detail: `生成一张电商细节图，重点展示服装参考图中${ctx.category}的腰线、下摆、面料或结构细节。目标是表现${ctx.sellingPoints}。如果没有真实细节参考图，只做通用可信表达，不要编造精确结构、虚假标签、Logo 或参考服装中不存在的细节。`,
    module: `为${ctx.platform}生成一张商品详情模块图，用来说明${ctx.sellingPoints}。以服装参考图中的${ctx.category}作为视觉主体，结合简短辅助文案，整体设计干净。${stable}避免文字过密、夸大宣传和干扰服装展示的视觉元素。`,
  };
  return prompts[task.id];
}

function createItem(task, index) {
  const ctx = getSkuContext();
  return {
    uid: `${ctx.platformKey}_${ctx.categoryKey}_${task.id}_${String(index + 1).padStart(3, "0")}`,
    taskId: task.id,
    label: task.label,
    type: task.type,
    purpose: task.purpose,
    scale: 100,
    version: 1,
    status: "planned",
    prompt: makePrompt(task),
    candidates: [],
    selectedImage: "",
    qualityChecks: createEmptyQualityChecks(),
    error: "",
    log: [],
  };
}

function createDefaultPlan() {
  ensureDefaultWorkflowNodes();
  state.items = taskDefinitions.map(createItem);
  state.selectedNodeId = "tasks";
  state.selectedNodeIds = ["tasks"];
  state.selectedId = state.items[0]?.uid || null;
  state.tempConnection = null;
  closeCanvasPopover();
  render();
}

function ensureDefaultWorkflowNodes() {
  Object.entries(defaultNodes).forEach(([nodeId, defaultNode]) => {
    if (state.nodes[nodeId]) return;
    state.nodes[nodeId] = structuredClone(defaultNode);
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
    x: nextX,
    y: position ? position.y : placementSource.y + 40,
    width: template.width,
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
  return item.candidates?.filter((candidate) => candidate.version === item.version).at(-1) || null;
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
  const ctx = getSkuContext();
  const sourceItem = imageAssetSourceItem(node);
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
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    layoutVersion: CURRENT_LAYOUT_VERSION,
    zoom: state.zoom,
    panX: state.panX,
    panY: state.panY,
    rightPanelCollapsed: state.rightPanelCollapsed,
    selectedNodeId: state.selectedNodeId,
    selectedNodeIds: state.selectedNodeIds,
    selectedId: state.selectedId,
    uploadedImage: state.uploadedImage,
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

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeState()));
  } catch (error) {
    console.warn("保存画布状态失败", error);
  }
}

function applySavedState(saved) {
  if (!saved || typeof saved !== "object") return false;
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
  state.uploadedImage = saved.uploadedImage || "";
  state.referenceAssets = normalizeReferenceAssets(saved.referenceAssets, saved.uploadedImage);
  state.assetLibrary = normalizeAssetLibrary(saved.assetLibrary);
  state.items = Array.isArray(saved.items) ? saved.items : [];
  state.items.forEach((item) => {
    item.candidates ||= [];
    item.selectedImage ||= "";
    item.qualityChecks = normalizeQualityChecks(item.qualityChecks);
    refreshComputedQualityChecks(item);
    item.error ||= "";
    item.log ||= [];
  });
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

function sanitizeLoadedState() {
  state.referenceAssets = normalizeReferenceAssets(state.referenceAssets, state.uploadedImage);
  state.assetLibrary = normalizeAssetLibrary(state.assetLibrary);
  ["review", "export"].forEach((nodeId) => {
    if (state.nodes?.[nodeId]) delete state.nodes[nodeId];
  });
  Object.values(state.nodes || {}).forEach((node) => {
    if (node?.role === "image_asset") normalizeImageAssetNode(node);
    if (node?.role === "video_result") normalizeVideoResultNode(node);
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
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.has("reset")) {
      localStorage.removeItem(STORAGE_KEY);
      return false;
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? applySavedState(JSON.parse(raw)) : false;
  } catch (error) {
    console.warn("读取画布状态失败", error);
    return false;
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
  if (side === "left") return role !== "platform" && !nodeHasIncoming(nodeId);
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

function createNode(nodeId) {
  const node = state.nodes[nodeId];
  const role = node.role || nodeId;
  const wrapper = document.createElement("section");
  const isSelected = state.selectedNodeIds.includes(nodeId);
  const selectionClass = state.selectedNodeId === nodeId ? "selected" : isSelected ? "multi-selected" : "";
  wrapper.className = `workflow-node role-${role} ${node.width >= 300 ? "wide" : ""} ${["tasks", "review", "image_asset", "video_result"].includes(role) ? "tall" : ""} ${selectionClass}`;
  wrapper.dataset.nodeId = nodeId;
  wrapper.style.left = `${node.x}px`;
  wrapper.style.top = `${node.y}px`;
  wrapper.style.width = `${node.width}px`;
  wrapper.style.transform = `scale(${(node.scale || 100) / 100})`;

  const label = document.createElement("div");
  label.className = "node-floating-title";
  label.innerHTML = `<span class="node-title-icon">${roleIcons[role] || roleIcons.custom}</span><span>${node.title}</span>`;
  wrapper.appendChild(label);

  const header = document.createElement("div");
  header.className = "node-header";
  header.innerHTML = `<span></span><span class="node-type">${node.type}</span>`;
  wrapper.appendChild(header);

  if (role !== "platform" || nodeId !== "platform") {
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

function fillNodeBody(nodeId, body) {
  const ctx = getSkuContext();
  const node = state.nodes[nodeId];
  const role = node.role || nodeId;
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
    const list = document.createElement("div");
    list.className = "task-pack-grid";
    state.items.forEach((item) => {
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
          <span class="task-pack-state">${escapeHtml(statusLabel(item.status) || item.status)} · v${item.version}</span>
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
      task.addEventListener("click", (event) => {
        event.stopPropagation();
        state.selectedNodeId = "tasks";
        state.selectedNodeIds = ["tasks"];
        state.selectedId = item.uid;
        render();
      });
      list.appendChild(task);
    });
    body.innerHTML = `<p>每张图片都是一个可审片、可改提示词、可迭代的任务。</p>`;
    body.appendChild(list);
  }
  if (role === "image_asset") {
    normalizeImageAssetNode(node);
    const imageUrl = imageAssetUrl(node);
    const sourceLabel = node.sourceLabel || "生成图";
    const versionLabel = node.sourceVersion ? `v${node.sourceVersion}` : "未绑定版本";
    const isVideoBusy = ["submitting", "querying"].includes(node.videoStatus);
    const expanded = state.selectedNodeId === nodeId && !state.selectedId;
    const isFramesMode = node.videoMode === "frames";
    const modelOptions = isFramesMode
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
              <label class="video-inline-field">清晰度<select data-video-resolution ${node.videoMode === "multimodal" ? "disabled" : ""}><option value="720p" ${node.videoResolution === "720p" ? "selected" : ""}>720p</option><option value="1080p" ${node.videoResolution === "1080p" ? "selected" : ""}>1080p</option></select></label>
              <label class="video-inline-field">时长<select data-video-duration>${["5s", "8s", "10s", "15s"].map((duration) => `<option value="${duration}" ${node.videoDuration === duration ? "selected" : ""}>${duration}</option>`).join("")}</select></label>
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
        node.videoResolution = "720p";
        if (!["seedance2.0fast", "seedance2.0", "seedance2.0fast_vip", "seedance2.0_vip"].includes(node.videoModel)) {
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
      if (!["3.0", "3.5pro"].includes(node.videoModel)) node.videoResolution = "720p";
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
  return Boolean(target.closest("button, input, select, textarea, label, .mini-task, .task-pack-card, .video-compose-popover, .connector-plus"));
}

function setupNodeDrag(wrapper) {
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let originX = 0;
  let originY = 0;
  let groupOrigins = [];
  let hasMoved = false;
  const nodeId = wrapper.dataset.nodeId;

  wrapper.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || isNodeControlTarget(event.target)) return;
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
    groupOrigins = state.selectedNodeIds
      .filter((id) => state.nodes[id])
      .map((id) => ({ id, x: state.nodes[id].x, y: state.nodes[id].y }));
    wrapper.setPointerCapture(event.pointerId);
  });

  wrapper.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const dx = (event.clientX - startX) / state.zoom;
    let dy = (event.clientY - startY) / state.zoom;
    if (!hasMoved && Math.hypot(event.clientX - startX, event.clientY - startY) > 3) {
      hasMoved = true;
      wrapper.dataset.wasDragged = "true";
    }
    const activeHeight = getNodeRenderedHeight(nodeId);
    const activeCenter = originY + dy + activeHeight / 2;
    const snapTarget = Object.keys(state.nodes)
      .filter((id) => !groupOrigins.some((origin) => origin.id === id))
      .map((id) => state.nodes[id].y + getNodeRenderedHeight(id) / 2)
      .find((centerY) => Math.abs(centerY - activeCenter) <= 14);
    if (snapTarget !== undefined) {
      dy += snapTarget - activeCenter;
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
  });

  wrapper.addEventListener("pointerup", () => {
    dragging = false;
    if (hasMoved) saveState();
  });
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
  const ctx = getSkuContext();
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
  const response = await fetch("/api/generate-image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: item.prompt,
      task: {
        uid: item.uid,
        label: item.label,
        type: item.type,
        version: item.version,
      },
      sku: getSkuContext(),
      referenceImage: getReferenceImage("garment"),
      referenceImages: referenceAssetPayload(),
    }),
  });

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
  const confirmed = window.confirm("这会调用即梦 CLI 生成视频并消耗即梦额度，是否继续？");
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
    els.resultPreview.innerHTML = `<div class="result-preview-empty">正在请求生图接口，通常需要 1-2 分钟，请不要重复点击。</div>`;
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
  els.railAssetsButton.classList.remove("active");
  els.railHistoryButton.classList.remove("active");
}

function renderRailToolPanel() {
  if (!state.railTool) {
    closeRailToolPanel();
    return;
  }
  const isAssets = state.railTool === "assets";
  els.railToolEyebrow.textContent = isAssets ? "Assets" : "History";
  els.railToolTitle.textContent = isAssets ? "素材库" : "生成历史";
  els.railAssetsButton.classList.toggle("active", isAssets);
  els.railHistoryButton.classList.toggle("active", !isAssets);
  els.railToolBody.innerHTML = isAssets ? renderAssetLibraryMarkup() : renderHistoryMarkup();
  bindRailToolPanelEvents();
  els.railToolPanel.classList.remove("hidden");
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

function renderAssetLibraryMarkup() {
  const garmentReady = hasGarmentReference();
  const modelReady = Boolean(getReferenceImage("model"));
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
      state.selectedId = button.dataset.historySelect;
      state.selectedNodeId = "tasks";
      state.selectedNodeIds = ["tasks"];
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
      state.selectedId = item.uid;
      state.selectedNodeId = "tasks";
      state.selectedNodeIds = ["tasks"];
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
  els.overviewSubtitle.textContent = `${ctx.sellingPoints} · 从参考素材到主图、模特图、场景图、细节图和卖点模块。`;
  els.overviewSkuMeta.textContent = `${ctx.platform} / ${ctx.category} / ${ctx.style}`;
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
      renderResultPreview(null);
      return;
    }
    els.emptyInspector.classList.add("hidden");
    els.inspector.classList.remove("hidden");
    els.selectionValue.textContent = node.title;
    els.itemScale.value = node.scale || 100;
    els.statusControl.classList.add("hidden");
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
  renderShellLayout();
  renderStage();
  saveState();
}

function refreshPrompts(shouldRender = true) {
  const selectedItemRef = selectedItem();
  state.items.forEach((item) => {
    const task = taskDefinitions.find((definition) => definition.id === item.taskId);
    if (!task) return;
    item.prompt = makePrompt(task);
    const ctx = getSkuContext();
    item.uid = `${ctx.platformKey}_${ctx.categoryKey}_${item.taskId}_${item.uid.slice(-3)}`;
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

async function generateSelectedImage() {
  const item = selectedItem();
  if (!item || item.status === "generating") return;
  await generateImageForItem(item, { renderBefore: true, renderAfter: true });
}

async function generateImageForItem(item, options = {}) {
  const { renderBefore = true, renderAfter = true } = options;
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
  const blockers = blockingProjectIssues();
  if (blockers.length) {
    state.batch.message = "";
    showRunToast("还不能一键生成", blockers.map((item) => item.detail));
    render();
    return false;
  }

  if (queue.length === 0) {
    state.batch.message = "";
    showRunToast(emptyTitle, emptyDetails);
    render();
    return true;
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
  const ctx = getSkuContext();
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
    references: activeReferenceAssets().map((asset) => ({
      id: asset.id,
      label: asset.label,
      fileName: asset.fileName || "",
      purpose: asset.purpose,
    })),
    createdAt: new Date().toISOString(),
    taskCount: state.items.length,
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
    `- 任务数：${state.items.length}`,
    "",
    "## 图片任务",
    ...state.items.map((item) => `- ${item.label}：${item.purpose}`),
  ].join("\n"));

  addText("tasks/image-tasks.json", JSON.stringify(state.items.map((item) => ({
    uid: item.uid,
    taskId: item.taskId,
    label: item.label,
    type: item.type,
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
    version: item.version,
    status: item.status,
    error: item.error || "",
    qualityChecks: normalizeQualityChecks(item.qualityChecks),
    qualityStats: qualityCheckStats(item),
    candidates: (item.candidates || []).map(summarizeCandidate),
    log: item.log || [],
  })), null, 2));

  addText("manifest.json", JSON.stringify({
    slug,
    exportedAt: new Date().toISOString(),
    platform: ctx.platform,
    category: ctx.category,
    style: ctx.style,
    sellingPoints: ctx.sellingPoints,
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

function saveProjectJson() {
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
    els.railAddZone.classList.toggle("open");
  });
  els.railAddZone.addEventListener("click", (event) => {
    event.stopPropagation();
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
  els.promptText.addEventListener("input", () => {
    const item = selectedItem();
    if (item) {
      item.prompt = els.promptText.value;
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
  ["click", "pointerdown", "dblclick"].forEach((eventName) => {
    els.assetPickerModal.querySelector(".asset-picker-panel").addEventListener(eventName, (event) => event.stopPropagation());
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
  setupTaskImageDrop();
  setupPan();
}

renderTaskButtons();
renderNodeButtons();
setupEvents();
const restoredState = loadSavedState();
renderCustomSkuInputs();
if (restoredState) {
  render();
  restoreVideoPolling();
} else {
  createDefaultPlan();
  requestAnimationFrame(fitBoard);
}
