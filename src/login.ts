#!/usr/bin/env node
// 首次登录辅助脚本：打开独立 Chrome 窗口并进入 Google Flow Music
import { getMusicPage, PROFILE_DIR } from "./chrome.js";

const page = await getMusicPage();
await page.bringToFront();
console.log(`Chrome is open on ${page.url()}`);
console.log(`Profile: ${PROFILE_DIR}`);
console.log("Sign in to Google in that window if needed. The session is kept for next time.");
process.exit(0);
