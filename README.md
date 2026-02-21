# CF AI Proxy

基于 Cloudflare Workers 的 AI API 代理，支持多渠道负载均衡、自动格式转换和流式响应。完全免费部署。

## 特性

- **多渠道负载均衡** — 加权轮询 + 自动故障切换
- **多协议支持** — OpenAI Chat Completions、OpenAI Responses API 自动转换
- **流式响应** — 完整 SSE 支持，Responses API 流自动转为 Chat Completions 格式
- **Web 管理面板** — 渠道管理、用户管理、用量统计、在线测试
- **用户额度管理** — Token 计费和配额控制
- **零成本** — Cloudflare Workers 免费计划 + Pages 免费托管

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 登录 Cloudflare

```bash
npx wrangler login
```

### 3. 创建 KV 命名空间

```bash
npx wrangler kv namespace create KV
npx wrangler kv namespace create KV --preview
```

将输出的 `id` 和 `preview_id` 填入 `wrangler.toml`。

### 4. 设置管理员密钥

```bash
# 生产环境 (加密存储)
npx wrangler secret put ADMIN_API_KEY

# 本地开发: 复制 .dev.vars.example 为 .dev.vars
cp .dev.vars.example .dev.vars
```

### 5. 部署

```bash
npm run deploy
```

### 6. 部署管理面板 (可选)

```bash
npx wrangler pages project create cf-ai-proxy-admin --production-branch=main
mkdir -p public && cp admin.html public/index.html
npx wrangler pages deploy public --project-name=cf-ai-proxy-admin
```

## 使用

### 管理面板

打开管理面板页面，填入 Worker URL 和管理员 API Key，即可：
- 添加/编辑/删除渠道
- 创建用户和分配额度
- 在线测试 API（普通 + 流式）
- 查看用量统计

### 渠道类型

| 类型 | 说明 | 转发路径 |
|------|------|----------|
| `openai` | OpenAI 兼容 (默认) | `/v1/chat/completions` |
| `openai-responses` | OpenAI Responses API | `/v1/responses` (自动转换请求/响应格式) |
| `claude` | Anthropic 原生 API | `/v1/messages` |

选 `openai-responses` 时，Worker 会自动完成双向格式转换，客户端始终使用标准 Chat Completions 格式。

### 客户端接入

兼容所有 OpenAI SDK 的客户端（Cherry Studio、OpenClaw 等）：

```python
import openai

client = openai.OpenAI(
    api_key="sk-your-user-api-key",
    base_url="https://your-worker.workers.dev/v1"
)

response = client.chat.completions.create(
    model="gpt-4",
    messages=[{"role": "user", "content": "Hello!"}]
)
```

更多示例见 [example-nodejs.js](example-nodejs.js) 和 [example-python.py](example-python.py)。

## 项目结构

```
├── src/
│   ├── index.js          # 主入口 & 路由
│   ├── config.js         # KV 配置管理
│   ├── loadbalancer.js   # 加权轮询负载均衡
│   ├── auth.js           # 认证中间件
│   ├── proxy.js          # 代理 & 格式转换
│   └── admin.js          # 管理 API
├── admin.html            # Web 管理面板
├── wrangler.toml         # Workers 配置
└── package.json
```

## API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/v1/chat/completions` | 代理请求 (用户 Key) |
| GET | `/v1/models` | 获取可用模型列表 |
| GET | `/health` | 健康检查 |
| GET/POST | `/admin/channels` | 渠道管理 (管理员 Key) |
| GET/POST | `/admin/users` | 用户管理 (管理员 Key) |

## License

MIT
