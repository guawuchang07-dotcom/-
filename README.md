# 服装电商视觉上架工作台

一个单页本地工作台，用节点画布串联服装电商素材准备、图片生成、人工反馈、素材库管理、图生视频和导出流程。界面参考 ComfyUI / Liblib 的画布交互，但业务目标聚焦单个服装 SKU 的视觉上架。

## 功能

- 无限画布节点工作流：平台、品类、风格、卖点、参考素材、图片包规划、生图任务、视频节点。
- 参考素材管理：服装图和模特图支持上传、拖拽、素材库复用。
- 本地素材库：上传素材会保存到 `asset-library/garment/` 和 `asset-library/model/`，刷新后仍可读取。
- 图片生成：通过本地 Node 代理调用生图接口，前端不暴露 API Key。
- 图生视频：可从生成图拖出视频节点，调用即梦 CLI 生成视频结果。
- 项目导出：右上角支持导出 ZIP，包含任务、提示词、候选图、反馈记录和质检报告。

## 启动

复制环境变量示例：

```powershell
Copy-Item .env.example .env
```

在 `.env` 中填写接口 Key 后启动：

```powershell
node server.js
```

默认访问：

```text
http://127.0.0.1:5178/index.html
```

如端口冲突，可临时指定端口：

```powershell
$env:PORT='5300'; node server.js
```

也可以使用 npm 启动：

```powershell
npm start
```

## 部署试玩

如果部署到 Render、Railway 或类似 Node 平台：

- 启动命令使用 `npm start`。
- 环境变量里配置 `LCONAI_BASE_URL`、`LCONAI_API_KEY`、`IMAGE_MODEL`、`TEXT_MODEL`。
- 如果要公开视频生成功能，再配置 `VIDEO_PROVIDER`、`KLING_ACCESS_KEY`、`KLING_SECRET_KEY`、`KLING_BASE_URL`。
- 云端环境建议设置 `HOST=0.0.0.0`；本地默认使用 `127.0.0.1`。
- 不要上传 `.env`、`outputs/`、`asset-library/`。这些已经在 `.gitignore` 中排除。

给别人试玩时，建议先小范围发链接。当前版本会消耗你配置的生图/视频额度，公开视频前最好先控制访问范围或限制生成次数。

## 本地数据

以下目录不会提交到 Git：

- `.env`
- `outputs/`
- `asset-library/`
- `node_modules/`

`outputs/` 保存生成图片和视频历史，`asset-library/` 保存本地服装库和模特库素材。
