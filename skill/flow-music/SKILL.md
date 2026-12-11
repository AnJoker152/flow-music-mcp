---
name: flow-music
description: >-
  通过本地 flow-music-mcp（基于 Chrome DevTools Protocol 驱动 Google Flow Music / flowmusic.app，底层 Lyria 3.5 模型）
  一键生成高质量纯音乐、短视频 BGM 或带人声歌词的完整歌曲，并自动免费无损下载为 MP3 / WAV / M4A 到本地。
  当用户提到“用 Flow Music 做歌”、“生成 BGM/配乐/歌曲”、“Google Flow Music”、“Lyria 写歌”或需要把歌词生成音频时激活此技能。
---

# Flow Music MCP 音乐制作技能

本技能用于指导 AI 助手规范、稳定地调用 `flow-music-mcp` 工具集，通过 Google Flow Music（`https://www.flowmusic.app`，搭载 **Lyria 3.5** 模型）生成并自动下载音频。

---

## 1. 触发与前置检查

在开始生成音乐前，遵循以下固定流程：

1. **先查状态**：优先调用 `music_status` 检查 Chrome 会话与登录状态。
   - 若 `signedIn` 为 `false`：明确告知用户在弹出的专用 Chrome 窗口右上角点击 **Log in** 登录 Google 账号，登录后再继续，切勿盲目重试。
   - 若无法连接 MCP 工具：提示用户检查 `mcp_config.json` 中是否已配置 `flow-music` 并重启客户端。
2. **明确创作类型**：
   - **纯音乐 / BGM / 音效氛围**（未提供歌词）：设置 `instrumental: true`，重点打磨 `sound` 描述。
   - **带人声歌曲**（用户提供了歌词，或要求写词演唱）：设置 `instrumental: false`，同时提供结构化 `lyrics`（含 `[Verse]`、`[Chorus]`、`[Bridge]`、`[Outro]` 分段）和 `sound` 曲风描述。

---

## 2. 高质量 `sound` 提示词编写规范（Lyria 3.5 最佳实践）

Google Flow Music 对**英文音乐制作术语**响应最精准。即使用户用中文提需求，也建议把 `sound` 写成结构化的英文描述（歌词 `lyrics` 保持用户要求的语言，如中文或英文）：

推荐结构：**流派/风格 + 情绪氛围 + 核心乐器/音色 + BPM 节奏 + 混音/人声质感**

- **短视频 BGM（纯音乐）示例**：
  - `Warm lo-fi chill piano beat, soft vinyl crackle, mellow Rhodes chords, gentle boom-bap drums, 85 BPM, cozy relaxing study BGM, clean warm mix`
  - `Cinematic emotional orchestral score, solo cello and delicate piano building into sweeping strings and subtle taiko percussion, 92 BPM, inspiring epic mood`
  - `Upbeat modern Chinese urban comedy BGM, playful pizzicato strings, bouncy funk bassline, crisp snare groove, 118 BPM, witty lighthearted vibe`
- **人声流行歌示例**：
  - `Modern Mandarin indie pop ballad, atmospheric electric guitar arpeggios, warm analog synth pad, deep tight bass, 96 BPM, intimate emotional female vocal, studio polished mix`

---

## 3. 工具调用指南

| 工具名 | 用途 | 关键参数 |
|---|---|---|
| `music_status` | 检查登录态、当前页与输出目录 | 无 |
| `music_generate` | 通过 Compose 面板一键生成并自动下载音频 | `sound`（必填）、`lyrics`、`instrumental`、`title`、`format`（`mp3`/`wav`/`m4a`）、`new_session` |
| `music_chat` | 与 AI Producer 对话共创（头脑风暴、改词、改编） | `message`、`new_session` |
| `music_songs` | 列出个人曲库 `/library/my-songs` 所有历史歌曲 | 无 |
| `music_download` | 重新下载当前页或指定 `song_url` 的音频 | `song_url`、`format`、`filename` |

### 格式选择建议
- 日常试听 / 剪辑草稿：`format: "mp3"`（下载最快，约 3–5 MB）
- 后期母带 / 高品质视频配乐：`format: "wav"`（无损音频）

---

## 4. 交付规范

生成完成后，向用户清晰汇报：
1. 生成的音频本地完整路径（点击可定位）；
2. 文件格式、大小与耗时；
3. 如用户对情绪、节奏或乐器不满意，可直接在当前方向微调 `sound` 提示词再次生成（Flow Music 支持免费无限下载）。
