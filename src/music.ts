import { existsSync, mkdirSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright-core";
import { getMusicPage, MUSIC_LIBRARY_URL, MUSIC_SESSION_URL, OUTPUT_DIR } from "./chrome.js";

export type AudioFormat = "mp3" | "wav" | "m4a";

export interface SongInfo {
  title: string;
  href: string;
  url: string;
}

export interface MusicStatus {
  signedIn: boolean;
  username: string;
  url: string;
  outputDir: string;
  songsOnPage: SongInfo[];
  hint?: string;
}

export interface GenerateOptions {
  sound: string;
  lyrics?: string;
  instrumental?: boolean;
  title?: string;
  format?: AudioFormat;
  newSession?: boolean;
  timeoutSeconds?: number;
}

export interface GenerateResult {
  success: boolean;
  title: string;
  songUrl: string;
  sessionUrl: string;
  format: AudioFormat;
  filePath: string;
  fileSizeBytes: number;
  elapsedSeconds: number;
}

function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 80);
  return cleaned || "flow-music";
}

function timestampTag(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function dismissCookieBanner(page: Page): Promise<void> {
  const okBtn = page.locator('button:has-text("OK, got it")');
  if (await okBtn.isVisible().catch(() => false)) {
    await okBtn.click().catch(() => {});
    await page.waitForTimeout(300);
  }
}

async function detectLogin(page: Page): Promise<{ signedIn: boolean; username: string }> {
  return page.evaluate(() => {
    const settingsBtn = document.querySelector('button[aria-label="Settings menu"]');
    const songsLink = document.querySelector('a[href="/library/my-songs"]');
    const loginBtn = Array.from(document.querySelectorAll("button")).find(
      (b) => (b.innerText || "").trim() === "Log in",
    );
    const signedIn = Boolean((settingsBtn || songsLink) && !loginBtn);
    const username = settingsBtn ? (settingsBtn.textContent || "").replace(/MEMBER/i, "").trim() : "";
    return { signedIn, username };
  });
}

async function collectSongsOnPage(page: Page): Promise<SongInfo[]> {
  return page.evaluate(() => {
    const seen = new Set<string>();
    const out: { title: string; href: string; url: string }[] = [];
    for (const a of Array.from(document.querySelectorAll('a[href^="/song/"]'))) {
      const href = a.getAttribute("href") || "";
      if (!href || seen.has(href)) continue;
      seen.add(href);
      const title = (a.textContent || "").trim() || "Untitled";
      out.push({ title, href, url: new URL(href, location.origin).href });
    }
    return out;
  });
}

async function ensureComposeOpen(page: Page): Promise<void> {
  const isOpen = async () =>
    page.evaluate(() => {
      const el = document.querySelector('textarea[aria-label="Sound description"]');
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 100 && r.height > 20;
    });

  if (await isOpen()) return;
  const toggleBtn = page
    .locator('button[aria-label="Toggle compose panel"], button[aria-label="Open compose panel"]')
    .first();
  await toggleBtn.waitFor({ state: "visible", timeout: 15_000 });
  await toggleBtn.click();
  for (let i = 0; i < 15; i++) {
    await page.waitForTimeout(250);
    if (await isOpen()) return;
  }
  throw new Error("无法展开右侧 Compose 创作面板，请确认页面正常加载。");
}

async function downloadLatestCard(
  page: Page,
  format: AudioFormat,
  preferredName?: string,
  targetIndex?: number,
): Promise<{ filePath: string; fileSizeBytes: number; suggestedFilename: string }> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Browser.setDownloadBehavior", {
    behavior: "allowAndName",
    downloadPath: OUTPUT_DIR,
    eventsEnabled: true,
  });

  const formatLabel = format.toUpperCase(); // MP3 | WAV | M4A
  let guid = "";
  let suggestedFilename = `song.${format}`;

  const downloadPromise = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`等待 ${formatLabel} 下载超时（60s）`)), 60_000);
    cdp.on("Browser.downloadWillBegin", (ev: { guid: string; suggestedFilename?: string }) => {
      guid = ev.guid;
      if (ev.suggestedFilename) suggestedFilename = ev.suggestedFilename;
    });
    cdp.on("Browser.downloadProgress", (ev: { state: string }) => {
      if (ev.state === "completed") {
        clearTimeout(timer);
        resolve();
      } else if (ev.state === "canceled") {
        clearTimeout(timer);
        reject(new Error("浏览器取消了音频下载。"));
      }
    });
  });

  try {
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(250);

    const moreBtns = page.locator('button[aria-label^="More options for "]');
    const count = await moreBtns.count();
    if (count === 0) {
      throw new Error("当前页面未找到可下载的歌曲卡片（More options 按钮）。");
    }
    const idx = targetIndex !== undefined && targetIndex >= 0 && targetIndex < count ? targetIndex : count - 1;
    await moreBtns.nth(idx).scrollIntoViewIfNeeded().catch(() => {});
    await moreBtns.nth(idx).click();
    await page.waitForTimeout(500);

    const dlItem = page.locator('[role="menuitem"]:has-text("Download")').first();
    await dlItem.waitFor({ state: "visible", timeout: 8_000 });
    await dlItem.hover();
    await page.waitForTimeout(500);

    const fmtRegex = new RegExp(`^${formatLabel}$`, "i");
    const fmtItem = page.locator('[role="menuitem"]').filter({ hasText: fmtRegex }).first();
    await fmtItem.waitFor({ state: "visible", timeout: 8_000 });
    await fmtItem.click();

    await downloadPromise;
  } finally {
    await cdp.detach().catch(() => {});
  }

  const rawPath = join(OUTPUT_DIR, guid);
  if (!guid || !existsSync(rawPath)) {
    throw new Error(`下载事件完成，但未在目录 ${OUTPUT_DIR} 找到临时文件 ${guid}。`);
  }

  const baseName = sanitizeFilename(preferredName || suggestedFilename.replace(/\.[^.]+$/, ""));
  const finalName = `${baseName}-${timestampTag()}.${format}`;
  const finalPath = join(OUTPUT_DIR, finalName);
  renameSync(rawPath, finalPath);
  const size = statSync(finalPath).size;
  return { filePath: finalPath, fileSizeBytes: size, suggestedFilename };
}

export async function checkStatus(): Promise<MusicStatus> {
  const page = await getMusicPage();
  await dismissCookieBanner(page);
  const { signedIn, username } = await detectLogin(page);
  const songsOnPage = await collectSongsOnPage(page);
  return {
    signedIn,
    username,
    url: page.url(),
    outputDir: OUTPUT_DIR,
    songsOnPage,
    hint: signedIn
      ? undefined
      : "当前未登录 Google Flow Music，请在弹出的 Chrome 窗口右上角点击 Log in 登录 Google 账号。",
  };
}

export async function generateSong(opts: GenerateOptions): Promise<GenerateResult> {
  const startedAt = Date.now();
  const format: AudioFormat = opts.format ?? "mp3";
  const timeoutMs = (opts.timeoutSeconds ?? 180) * 1000;

  const page = await getMusicPage();
  await dismissCookieBanner(page);
  const { signedIn } = await detectLogin(page);
  if (!signedIn) {
    throw new Error("尚未登录 Google Flow Music。请在弹出的 Chrome 窗口中点击 Log in 登录后重试。");
  }

  const onSession = /\/session(\/|$|\?)/i.test(page.url());
  if (opts.newSession !== false || !onSession) {
    await page.goto(MUSIC_SESSION_URL, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForTimeout(2000);
  }

  await ensureComposeOpen(page);

  // 设置纯音乐开关（未提供 lyrics 时默认开启纯音乐，避免模型瞎唱）
  const wantInstrumental = opts.instrumental ?? !opts.lyrics?.trim();
  const instSwitch = page.locator('button[role="switch"][aria-label="Toggle instrumental mode"]');
  await instSwitch.waitFor({ state: "visible", timeout: 10_000 });
  const isChecked = (await instSwitch.getAttribute("aria-checked")) === "true";
  if (isChecked !== wantInstrumental) {
    await instSwitch.click();
    await page.waitForTimeout(400);
  }

  // 非纯音乐且提供了歌词时填入歌词
  if (!wantInstrumental && opts.lyrics?.trim()) {
    const lyricsBox = page.locator('textarea[aria-label="Lyrics"]');
    await lyricsBox.waitFor({ state: "visible", timeout: 10_000 });
    await lyricsBox.fill(opts.lyrics.trim());
    await page.waitForTimeout(300);
  }

  // 填入风格/声音描述
  const soundBox = page.locator('textarea[aria-label="Sound description"]');
  await soundBox.waitFor({ state: "visible", timeout: 10_000 });
  await soundBox.fill(opts.sound.trim());
  await page.waitForTimeout(400);

  // 记录生成前的歌曲 href 集合，用于准确识别新生成的曲目
  const beforeHrefs = new Set((await collectSongsOnPage(page)).map((s) => s.href));

  // 点击 Generate
  const genBtn = page.locator('button:has-text("Generate")').last();
  await genBtn.waitFor({ state: "visible", timeout: 10_000 });
  if (await genBtn.isDisabled()) {
    throw new Error("Generate 按钮当前不可点击，请检查 sound 描述是否为空。");
  }
  await genBtn.click();

  // 轮询等待新歌生成完成（不再出现 Generating... 且出现新的 /song/ 链接与 More options 按钮）
  let newSong: SongInfo | null = null;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await page.waitForTimeout(3000);
    const stillGenerating = await page.evaluate(() =>
      /\b(Generating|Creating)\b/i.test((document.querySelector("main")?.innerText || "")),
    );
    const nowSongs = await collectSongsOnPage(page);
    const fresh = nowSongs.find((s) => !beforeHrefs.has(s.href));
    if (fresh && !stillGenerating) {
      newSong = fresh;
      break;
    }
  }

  if (!newSong) {
    throw new Error(`等待歌曲生成超时（${opts.timeoutSeconds ?? 180}s），请查看 Chrome 窗口确认是否仍在生成中。`);
  }

  // 稍微缓冲 1 秒待播放器就绪，再触发下载
  await page.waitForTimeout(1000);
  const preferredName = opts.title?.trim() || (newSong.title !== "Untitled" ? newSong.title : opts.sound.slice(0, 40));
  const dl = await downloadLatestCard(page, format, preferredName);

  return {
    success: true,
    title: opts.title?.trim() || newSong.title,
    songUrl: newSong.url,
    sessionUrl: page.url(),
    format,
    filePath: dl.filePath,
    fileSizeBytes: dl.fileSizeBytes,
    elapsedSeconds: Math.round((Date.now() - startedAt) / 1000),
  };
}

export async function chatProduce(message: string, newSession = false): Promise<{ sessionUrl: string; replySnippet: string }> {
  const page = await getMusicPage();
  await dismissCookieBanner(page);
  const { signedIn } = await detectLogin(page);
  if (!signedIn) {
    throw new Error("尚未登录 Google Flow Music。");
  }

  if (newSession || !/\/session/i.test(page.url())) {
    await page.goto(MUSIC_SESSION_URL, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForTimeout(2000);
  }

  const chatBox = page.locator('textarea[aria-label="Chat message"]').first();
  await chatBox.waitFor({ state: "visible", timeout: 10_000 });
  await chatBox.fill(message);
  await page.waitForTimeout(300);

  const sendBtn = page.locator('button[aria-label="Send message"]').first();
  await sendBtn.click();
  await page.waitForTimeout(6000);

  const replySnippet = await page.evaluate(() => (document.querySelector("main")?.innerText || "").slice(-1500));
  return { sessionUrl: page.url(), replySnippet };
}

export async function listLibrarySongs(): Promise<SongInfo[]> {
  const page = await getMusicPage();
  await dismissCookieBanner(page);
  await page.goto(MUSIC_LIBRARY_URL, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.waitForTimeout(2000);
  return collectSongsOnPage(page);
}

export async function downloadExistingSong(opts: {
  songUrl?: string;
  format?: AudioFormat;
  filename?: string;
}): Promise<{ filePath: string; fileSizeBytes: number; format: AudioFormat; url: string }> {
  const format: AudioFormat = opts.format ?? "mp3";
  const page = await getMusicPage();
  await dismissCookieBanner(page);

  if (opts.songUrl) {
    await page.goto(opts.songUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForTimeout(2000);
  }

  const dl = await downloadLatestCard(page, format, opts.filename);
  return {
    filePath: dl.filePath,
    fileSizeBytes: dl.fileSizeBytes,
    format,
    url: page.url(),
  };
}
