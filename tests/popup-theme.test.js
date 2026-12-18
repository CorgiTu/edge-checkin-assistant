import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("popup exposes an accessible three-mode theme selector", async () => {
  const html = await readFile(new URL("../popup.html", import.meta.url), "utf8");
  assert.match(html, /<label class="theme-row"[^>]*for="theme-mode"/);
  assert.match(html, /<select id="theme-mode" aria-label="颜色主题">/);
  for (const [mode, label] of [["follow", "跟随系统"], ["light", "浅色"], ["dark", "深色"]]) {
    assert.match(html, new RegExp(`<option value="${mode}">${label}</option>`));
  }
});

test("popup reads, stores, applies and follows shared themeMode", async () => {
  const [js, css] = await Promise.all([
    readFile(new URL("../popup.js", import.meta.url), "utf8"),
    readFile(new URL("../popup.css", import.meta.url), "utf8")
  ]);
  for (const contract of [
    'chrome.storage.local.get("themeMode")',
    'chrome.storage.local?.set?.({ themeMode })',
    'document.documentElement.dataset.theme = themeMode',
    'changes.themeMode.newValue'
  ]) assert.ok(js.includes(contract), `popup contract: ${contract}`);
  assert.doesNotMatch(js, /snapshot?.settings?.themeMode/);
  assert.ok(js.includes('async function loadThemeMode() {'));
  assert.ok(js.includes('  } catch {'));
  for (const contract of [
    ':root[data-theme="light"]',
    ':root[data-theme="dark"]',
    '@media (prefers-color-scheme: dark)',
    ':root:not([data-theme="light"]):not([data-theme="dark"])'
  ]) assert.ok(css.includes(contract), `theme CSS contract: ${contract}`);
});
