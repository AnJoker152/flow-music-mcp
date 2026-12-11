#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { chatProduce, checkStatus, downloadExistingSong, generateSong, listLibrarySongs } from "./music.js";

const server = new McpServer({
  name: "flow-music-mcp",
  version: "0.1.0",
});

server.tool(
  "music_status",
  "检查 Google Flow Music（flowmusic.app）专用 Chrome 会话状态、登录信息与当前页面歌曲列表。",
  {},
  async () => {
    const status = await checkStatus();
    return {
      content: [{ type: "text", text: JSON.stringify(status, null, 2) }],
    };
  },
);

server.tool(
  "music_generate",
  "使用 Google Flow Music（Lyria 3.5）生成音乐并自动下载到本地（默认保存在 ~/flow-mcp-out/music）。支持纯音乐或自定义歌词，支持导出 mp3 / wav / m4a。",
  {
    sound: z
      .string()
      .min(2)
      .describe("英文或中文曲风与声音描述，例如：'Warm lo-fi chill piano beat, soft vinyl crackle, 85 BPM, relaxing study BGM'"),
    lyrics: z.string().optional().describe("歌词内容（可选；若提供歌词且未强制开启纯音乐，将自动生成带人声歌曲）"),
    instrumental: z
      .boolean()
      .optional()
      .describe("是否纯音乐（Instrumental）。不填时：无歌词默认 true，有歌词默认 false"),
    title: z.string().optional().describe("保存到本地时的文件名前缀（可选）"),
    format: z.enum(["mp3", "wav", "m4a"]).default("mp3").describe("导出音频格式：mp3 / wav / m4a，默认 mp3"),
    new_session: z.boolean().default(true).describe("是否新开一个创作会话，默认 true"),
    timeout_seconds: z.number().int().min(30).max(300).default(180).describe("最长等待生成秒数，默认 180"),
  },
  async (args) => {
    const result = await generateSong({
      sound: args.sound,
      lyrics: args.lyrics,
      instrumental: args.instrumental,
      title: args.title,
      format: args.format,
      newSession: args.new_session,
      timeoutSeconds: args.timeout_seconds,
    });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

server.tool(
  "music_chat",
  "在 Google Flow Music 对话框向 AI Producer 发送消息（用于头脑风暴歌词、改编曲或自然语言创作）。",
  {
    message: z.string().min(1).describe("发给 AI Producer 的消息内容"),
    new_session: z.boolean().default(false).describe("是否开启全新对话会话"),
  },
  async (args) => {
    const res = await chatProduce(args.message, args.new_session);
    return {
      content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
    };
  },
);

server.tool(
  "music_songs",
  "列出 Google Flow Music 个人曲库（/library/my-songs）中已生成的所有歌曲及链接。",
  {},
  async () => {
    const songs = await listLibrarySongs();
    return {
      content: [{ type: "text", text: JSON.stringify({ count: songs.length, songs }, null, 2) }],
    };
  },
);

server.tool(
  "music_download",
  "下载当前页面最新歌曲或指定 song_url 的歌曲到本地（支持 mp3 / wav / m4a，免费无限下载）。",
  {
    song_url: z.string().url().optional().describe("歌曲页面链接（可从 music_songs 获取）；不填则下载当前页最新一首"),
    format: z.enum(["mp3", "wav", "m4a"]).default("mp3").describe("下载格式：mp3 / wav / m4a"),
    filename: z.string().optional().describe("自定义本地文件名前缀（可选）"),
  },
  async (args) => {
    const res = await downloadExistingSong({
      songUrl: args.song_url,
      format: args.format,
      filename: args.filename,
    });
    return {
      content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
