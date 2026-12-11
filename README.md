# OCS × AI 题库配置生成器

一个**零构建、纯本地运行**的单文件网页工具，用于快速生成符合 [OCS 网课助手](https://docs.ocsjs.com/docs/other/api#AnswererWrapper) `AnswererWrapper` 规范的大模型题库配置（支持 DeepSeek、通义千问、Kimi 及任意 OpenAI 兼容接口）。

## 核心特性

- **开箱即用，纯本地运行**：仅需一个 `index.html`，双击即可在浏览器运行，也适合直接托管在 GitHub Pages；API Key **仅保存在当前页面内存中**，不会上传到任何第三方服务器，也不会写入 `localStorage`。
- **内置主流模型与参数避坑**：
  - **DeepSeek**：预设 `deepseek-flash`（支持视觉/公式题）、`deepseek-v4-pro` 等，默认附加 `{"thinking":{"type":"disabled"}}` 避免 60 秒超时。
  - **通义千问（阿里云百炼）**：预设 `qwen3.8-max`、`qwen4-max`、`qwen3.7-plus`、`qwen3.8-flash`，默认附加 `{"enable_thinking":false}`。
  - **Kimi（月之暗面）**：预设 `kimi-k3.1-pro`、`kimi-k3` 等，自动省略固定的 `temperature` 参数（防止 K3 系列传 `0` 报 400 错误），默认设置 `{"reasoning_effort":"low"}` 与 `max_tokens: 2048`。
  - **自定义接口**：支持任意 OpenAI 兼容的 `/chat/completions` 接口（中转、Ollama、vLLM、OneAPI 等）。
- **多题型在线实测**：支持在页面内直接切换 **单选题 / 多选题 / 判断题 / 填空题 / 图片公式题（视觉）** 真实调用接口，并自动校验 `handler` 解析结果是否符合预期。
- **贴合 OCS 解析规范**：
  - 兼容 OCS 图片题优化变量 `env.suggestion_title`、`env.suggestion_options` 与 `env.images`。
  - 自动剥离 `<think>...</think>` 推理标签与 Markdown 围栏。
  - AI 判定「无法确定」时返回 `undefined`，使 OCS 自动继续查询后续备用题库。
  - 避免把 `FACE`、`CAD`、`BED` 等英文填空单词误拆为多选字母。

## 快速开始

### 方式一：在线使用（GitHub Pages）

1. 直接访问在线页面：https://grerat666708.github.io/ocs-ai-config/
2. 选择服务商并填入 API Key → 选择题型点击「测试连接」→「复制配置」或「下载 .json」。
3. 打开 OCS 网课助手 → 题库配置 → 粘贴生成的 JSON 数组 → 保存并勾选启用。

### 方式二：本地离线使用

直接前往 [Releases 页面](https://github.com/GRERAT666708/ocs-ai-config/releases) 下载 [`ocs-ai-config.html`](https://github.com/GRERAT666708/ocs-ai-config/releases/latest/download/ocs-ai-config.html)（或下载仓库的 [`index.html`](./index.html)），用浏览器双击打开即可使用；也可以启动任意静态服务：

```bash
python3 -m http.server 8080
```

## 关于跨域（CORS）

- 页面内的「测试连接」运行在普通浏览器环境中，若目标中转站或服务商未配置 CORS 响应头，浏览器会拦截 `fetch`。
- **这不代表 OCS 无法使用**：在“高级设置”中将 OCS 请求方式（`type`）切换为 `GM_xmlhttpRequest`，并在油猴/脚本管理器中放行对应接口域名（或开启脚本管理器宽松跨域模式）即可正常使用。

## 本地开发与测试

项目采用零构建单文件结构，使用 Node.js 原生测试运行器校验模板编译、多题型消息构造、`handler` 边界解析与配置生成逻辑（需 Node.js >= 18）：

```bash
node --test tests/run-tests.mjs
```

## 开源贡献与 OCS 社区

- 如果你想把这个工具或 AI 题库配置示例分享给更多 OCS 用户，可参考 [`docs/ocs-docs-pr-draft.md`](./docs/ocs-docs-pr-draft.md) 中的指南，向 [ocsjs/ocs-docs](https://github.com/ocsjs/ocs-docs) 提交文档 Pull Request。
- 仓库地址：https://github.com/GRERAT666708/ocs-ai-config
- 欢迎提交 Issue 或 PR 补充新的 OpenAI 兼容服务商预设、解析边界用例与提示词优化。

## 免责声明与安全提示

- 每次答题都会真实调用所配置的模型 API 并产生对应 Token 费用，建议在服务商控制台为 API Key 设置**额度上限**。
- 导出的 JSON 配置中**包含明文 API Key**，请勿截图分享、公开上传或提交到 Git 仓库。
- 本工具仅用于学习辅助与技术研究，请遵守所在学校或平台的使用规范。

## License

[MIT](./LICENSE)
