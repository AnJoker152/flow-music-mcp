# flow-music-mcp

在 **Antigravity / Claude / Cursor / Codex** 等任意支持 MCP 的 AI 助手中，直接用自然语言驱动 **Google Flow Music**（`flowmusic.app`，底层 **Lyria 3.5** 模型）生成高质量纯音乐、短视频 BGM 或带人声歌词的完整歌曲，并自动免费下载 `MP3` / `WAV` / `M4A` 到本地。

- **无需 API 账单**：直接复用本机独立 Chrome 窗口中你的 Google 账号会话，支持免费无限下载。
- **与 `flow-mcp` 生图共用同一 Chrome 配置**：默认复用 `~/.flow-mcp/chrome-profile` 和 CDP 端口 `9333`，生图与做音乐可无缝协作、互不干扰。
- **附带开箱即用的 Agent Skill**：仓库内自带 [`skill/flow-music/SKILL.md`](./skill/flow-music/SKILL.md)，让 AI 自动掌握 Lyria 3.5 提示词写法与完整调用流程。

```text
AI Assistant (Antigravity / Claude / Cursor)
   ── stdio (MCP) ──> flow-music-mcp
   ── Chrome DevTools Protocol (9333) ──> Chrome (Dedicated Profile)
   ──> Google Flow Music (https://www.flowmusic.app)
```

---

## 环境要求

- **操作系统**：Windows 10/11、macOS 或 Linux（需有桌面环境，运行期间不要休眠）
- **Node.js**：v20+（推荐 v22 LTS）
- **Google Chrome**：任意近期版本
- **Google 账号**：可正常访问 `https://www.flowmusic.app`

---

## 快速安装

### 1. 克隆并编译

```bash
git clone https://github.com/junshang128-svg/flow-music-mcp.git
cd flow-music-mcp
npm install
npm run build
```

### 2. 首次登录 Google Flow Music

```bash
npm run login
```

会弹出一个独立的 Chrome 窗口并打开 `https://www.flowmusic.app/?hl=en`：
1. 点击右上角 **Log in** 手动登录你的 Google 账号；
2. 登录完成后保持窗口打开即可（登录态保存在 `~/.flow-mcp/chrome-profile`，下次免登录）。

### 3. 接入 AI 助手（MCP 配置）

#### Antigravity
打开全局配置文件 `~/.gemini/config/mcp_config.json`（或在菜单 **Manage MCP Servers → View raw config** 中打开），在 `mcpServers` 中添加：

```json
{
  "mcpServers": {
    "flow-music": {
      "command": "node",
      "args": [
        "/absolute/path/to/flow-music-mcp/dist/index.js"
      ]
    }
  }
}
```

> **Windows 路径示例**：`"C:\\path\\to\\flow-music-mcp\\dist\\index.js"`（反斜杠需双写；如找不到 `node`，可将 `command` 写成 `"C:\\Program Files\\nodejs\\node.exe"`）。

#### Claude Code
```bash
claude mcp add --scope user flow-music -- node /absolute/path/to/flow-music-mcp/dist/index.js
```

#### Claude Desktop / Cursor
在对应客户端的 MCP 配置文件中添加与上方相同的 `flow-music` 条目，完全重启客户端生效。

---

### 4. 安装内置 Skill（推荐）

将仓库中的 `skill/flow-music` 文件夹复制到你的 AI 助手技能目录：
- **Antigravity 全局技能目录**：`~/.gemini/config/skills/flow-music/`
- **项目级技能目录**：`<你的项目>/.agents/skills/flow-music/`

安装后，AI 会自动学会用专业英文音乐术语写 Lyria 3.5 提示词，并按标准流程检查登录态、生成与导出音频。

---

## 怎么用（对话示例）

重启 AI 助手后，在任意对话窗口直接用自然语言说：

- **检查会话状态**
  > 用 Flow Music MCP 检查一下我的登录状态。
- **生成短视频纯音乐 BGM（导出无损 WAV）**
  > 用 Flow Music MCP 帮我做一首温暖治愈的 Lo-fi 钢琴纯音乐，85 BPM，适合学习视频背景，导出 WAV。
- **带歌词生成完整人声歌曲**
  > 用 Flow Music MCP 帮我写一首现代都市民谣，带女声演唱，导出 MP3，歌词如下：……
- **查看/重新下载曲库里的歌**
  > 用 Flow Music MCP 列出我曲库里的歌曲，并把最新一首下载为 WAV。

生成好的音频默认保存在：`~/flow-mcp-out/music/`（可通过环境变量 `FLOW_MUSIC_OUTPUT` 自定义）。

---

## 提供的 MCP 工具

| 工具 | 说明 |
|---|---|
| `music_status` | 检查 Flow Music 登录状态、当前页面与输出目录 |
| `music_generate` | 通过 Compose 面板填写风格/歌词/纯音乐开关，一键生成并自动下载 `mp3` / `wav` / `m4a` |
| `music_chat` | 向 Flow Music 内置 AI Producer 发送对话消息（头脑风暴、写词、改编） |
| `music_songs` | 列出个人曲库 `/library/my-songs` 中的历史歌曲 |
| `music_download` | 将当前页面或指定链接的歌曲重新下载到本地 |

---

## 环境变量（可选）

| 变量名 | 默认值 | 说明 |
|---|---|---|
| `FLOW_MCP_HOME` | `~/.flow-mcp` | 独立 Chrome Profile 目录（默认与 `flow-mcp` 共用） |
| `FLOW_MCP_CDP_PORT` | `9333` | Chrome 远程调试端口 |
| `FLOW_MCP_CHROME` | 自动检测 | 手动指定 Chrome 可执行文件路径 |
| `FLOW_MUSIC_OUTPUT` | `~/flow-mcp-out/music` | 音频下载输出目录 |

---

## 常见问题

- **提示未登录**：在弹出的专用 Chrome 窗口中手动点击右上角 `Log in` 登录 Google 账号，登录态会自动持久保存。
- **下载超时或窗口无响应**：请确认专用 Chrome 窗口未被关闭、网络可正常访问 `flowmusic.app`，且电脑未进入休眠。
- **免责声明**：本项目通过本地 Chrome DevTools Protocol 自动化操作网页界面，仅限个人学习与创作使用；若 Google 调整网页界面，可能需要同步更新选择器。

---

## License

[MIT](./LICENSE)
