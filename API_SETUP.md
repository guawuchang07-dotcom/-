# API 接入说明

本项目现在通过本地 Node 代理调用生图接口，前端不会直接持有 API Key。

## 1. 配置密钥

复制 `.env.example` 为 `.env`，填入新的中转站 key：

```env
LCONAI_BASE_URL=https://s.lconai.com/v1
LCONAI_API_KEY=你的新 key
IMAGE_MODEL=gpt-image-2
PORT=5178
```

不要把 `.env` 提交到仓库。

## 2. 启动代理服务

```powershell
node server.js
```

打开：

```text
http://127.0.0.1:5178/index.html
```

## 3. 当前尝试顺序

点击右侧“生成候选图”时，后端会按顺序尝试：

1. `POST /v1/images/generations`，带 `response_format: b64_json`
2. `POST /v1/images/generations`，不带 `response_format`
3. `POST /v1/responses`，使用 `image_generation` 工具

拿到真实返回后，前端会把图片显示到“候选图预览”里。
