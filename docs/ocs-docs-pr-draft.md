# 向 ocsjs/ocs-docs 贡献文档 PR 指南与草稿

在开源社区中，向主项目提交 **“实用且通用、不强绑定个人推广、遵循官方规范”** 的文档或配置示例是最稳妥的贡献方式。

下面是一份针对 [ocsjs/ocs-docs](https://github.com/ocsjs/ocs-docs) 的贡献流程与文档 PR 草稿。

---

## 一、提交 PR 标准步骤

1. **Fork 文档仓库**：访问 `https://github.com/ocsjs/ocs-docs`，点击右上角 `Fork` 到你的 GitHub 账号。
2. **克隆并创建新分支**：
   ```bash
   git clone https://github.com/GRERAT666708/ocs-docs.git
   cd ocs-docs
   git checkout -b docs/add-openai-compatible-answerer-example
   ```
3. **定位文档文件**：
   查看 `docs/other/api.md`（对应官网 `https://docs.ocsjs.com/docs/other/api`），确认当前最新结构与社区示例板块位置。
4. **本地预览（可选）**：
   如果仓库使用 Docusaurus/VitePress，按其 `package.json` 的 `dev` / `build` 脚本本地验证排版无误。
5. **提交并创建 Pull Request**：
   ```bash
   git add docs/other/api.md
   git commit -m "docs: add OpenAI-compatible AI AnswererWrapper configuration example"
   git push origin docs/add-openai-compatible-answerer-example
   ```
   在 GitHub 上发起 PR 到 `ocsjs/ocs-docs` 的主分支。

---

## 二、建议添加到 `other/api` 的示例草稿（可直接参考修改）

> 注意：PR 正文中尽量以“通用的 OpenAI 兼容接口 `AnswererWrapper` 示例”为主，附上本工具仓库链接作为可选的在线配置生成器参考即可，避免像广告软文。

````markdown
### 对接 OpenAI 兼容大模型接口示例（DeepSeek / 千问 / Kimi 等）

`AnswererWrapper` 的 `data` 字段支持传入 `{ "handler": "return (env) => ..." }` 动态构造请求体，因此可以直接对接任意 OpenAI `/chat/completions` 兼容接口，并支持 OCS 的「图片题优化」变量（`env.suggestion_title`、`env.suggestion_options`、`env.images`）：

```json
[
  {
    "name": "AI 题库（OpenAI 兼容）",
    "homepage": "https://platform.deepseek.com",
    "url": "https://api.deepseek.com/chat/completions",
    "method": "post",
    "contentType": "json",
    "type": "GM_xmlhttpRequest",
    "headers": {
      "Content-Type": "application/json",
      "Authorization": "Bearer 替换为你的APIKey"
    },
    "data": {
      "model": "deepseek-flash",
      "temperature": 0,
      "max_tokens": 1024,
      "stream": false,
      "thinking": { "type": "disabled" },
      "messages": {
        "handler": "return (env) => { var title = (env.suggestion_title || env.title || '').trim(); var options = (env.suggestion_options || env.options || '').trim(); var user = '题型：' + (env.type || '') + '\\n题目：' + title + (options ? '\\n选项：\\n' + options : ''); return [{ role: 'system', content: '只输出最终答案：单选输出字母如 A；多选输出字母用 # 连接如 A#C；判断输出 正确/错误；无法确定输出 无法确定。' }, { role: 'user', content: user }]; }"
      }
    },
    "handler": "return (res) => { var text = res && res.choices && res.choices[0] && res.choices[0].message && res.choices[0].message.content; if (!text) return undefined; text = String(text).replace(/<think>[\\s\\S]*?<\\/think>/gi, '').trim(); if (!text || /^无法确定/.test(text)) return undefined; return [undefined, text]; }"
  }
]
```

> 提示：
> - 若使用 `GM_xmlhttpRequest`，请确保脚本管理器的 `@connect` 规则放行了对应 API 域名。
> - 社区配置生成器参考：[ocs-ai-config](https://github.com/GRERAT666708/ocs-ai-config)（[在线体验](https://grerat666708.github.io/ocs-ai-config/)，纯本地运行，支持单选/多选/判断/填空/图片题在线测试）。
````

---

## 三、PR 标题与描述模板

**PR 标题**：
`docs(api): add OpenAI-compatible AI AnswererWrapper configuration example`

**PR 描述**：
```markdown
## 背景
不少用户希望通过 `AnswererWrapper` 的 `data.messages.handler` 直接接入 DeepSeek / 通义千问 / Kimi 等 OpenAI 兼容接口作为备用题库，但在实际配置时容易踩到以下问题：
- 思考模式（`thinking` / `enable_thinking` / `reasoning_effort`）耗时过长触发 60s 超时或挤占 `max_tokens`
- 模型返回「无法确定」时未返回 `undefined`，导致无法顺延查询下一个题库
- 图片题优化变量（`suggestion_title` / `suggestion_options` / `images`）的正确读取方式

## 修改内容
- 在 `other/api` 文档中补充了一段精简、通用的 OpenAI 兼容 `AnswererWrapper` JSON 配置示例与注意事项。
- （可选）附带了纯本地开源配置生成器链接供有可视化调试需求的用户参考。
```
