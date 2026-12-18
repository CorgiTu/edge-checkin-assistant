import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createProtocolAccountWorker } from "./helpers/protocol-account-worker.js";

test("dashboard sender receives only allowlisted local records and settings", async context => {
  const { send } = await createProtocolAccountWorker(context, {
    settings: { enabled: true, time: "08:00", timeZone: "Asia/Shanghai", apikeyEnabled: false, secretSetting: "must-not-leak" },
    state: { token: "state-secret" },
    accounts: [{ id: "private-id", site: "xingchi", name: "private@example.com", username: "private-user", token: "private-token" }],
    accountStates: { "private-id": { lastResult: { status: "rewarded", amount: 8, at: 1700000000000, message: "private-log" }, balance: { value: 2, at: 1700000000001 } } }
  });
  const sender = { id: "test", url: "chrome-extension://test/dashboard.html" };
  const response = await send({ type: "DASHBOARD_STATS" }, sender);
  assert.equal(response.ok, true); assert.equal(response.data.accounts.find(row => row.site === "xingchi").label, "账号 1");
  assert.deepEqual(Object.keys(response.settings).sort(), ["apikeyEnabled","apikeyTime","apifuliEnabled","apifuliTime","chatflowsEnabled","chatflowsTime","enabled","freeggEnabled","freeggTime","jarvisEnabled","jarvisTime","omniaiEnabled","omniaiTime","openmindsEnabled","openmindsTime","qingxiangEnabled","qingxiangTime","time","timeZone","xingchiEnabled","xingchiTime"].sort());
  const text = JSON.stringify(response);
  for (const secret of ["private-id","private@example.com","private-user","private-token","state-secret","private-log","must-not-leak"]) assert.equal(text.includes(secret), false);
  assert.deepEqual(await send({ type: "DASHBOARD_STATS" }, { ...sender, url: "chrome-extension://test/popup.html", tab: { id: 2 } }), {});
  assert.deepEqual(await send({ type: "DASHBOARD_STATS" }, { ...sender, id: "other-extension", tab: { id: 2 } }), {});
  assert.deepEqual(await send({ type: "DASHBOARD_STATS" }, { ...sender, url: "https://example.com/dashboard.html", tab: { id: 2 } }), {});
});

test("popup opens dashboard internally without extra API permissions and package includes its assets", async () => {
  const [manifestText, popup, html, js, css, packageScript] = await Promise.all([
    readFile(new URL("../manifest.json", import.meta.url), "utf8"), readFile(new URL("../popup.js", import.meta.url), "utf8"),
    readFile(new URL("../dashboard.html", import.meta.url), "utf8"), readFile(new URL("../dashboard.js", import.meta.url), "utf8"),
    readFile(new URL("../dashboard.css", import.meta.url), "utf8"), readFile(new URL("../scripts/package.ps1", import.meta.url), "utf8")]);
  const manifest = JSON.parse(manifestText);
  assert.equal(manifest.permissions.includes("tabs"), false); assert.equal(manifest.web_accessible_resources, undefined);
  assert.ok(manifest.permissions.every(permission => ["alarms","storage","notifications","declarativeNetRequestWithHostAccess","scripting"].includes(permission)));
  assert.match(popup, /chrome\.tabs\.create\(\{ url: chrome\.runtime\.getURL\("dashboard\.html"\) \}\)/);
  assert.match(html, /dashboard\.css/); assert.match(html, /dashboard\.js/);
  assert.match(html, /统计详情/); assert.match(html, /重新读取本机数据/); assert.doesNotMatch(html, /统计与管理/);
  assert.match(html, /id="theme-mode"[^>]*aria-label="外观主题"/);
  assert.match(html, /value="follow"/); assert.match(html, /value="light"/); assert.match(html, /value="dark"/);
  for (const file of ["dashboard.html","dashboard.css","dashboard.js"]) assert.ok(packageScript.includes(file), `package closure includes ${file}`);
  assert.match(js, /DASHBOARD_STATS/); assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|RUN_NOW|RUN_ACCOUNT_NOW|REFRESH_ACCOUNT_BALANCES|REFRESH_BALANCE/);
  assert.match(js, /chrome\.storage\.local\.get\("themeMode"\)/);
  assert.match(js, /chrome\.storage\.local\.set\(\{ themeMode: mode \}\)/);
  assert.match(js, /new Set\(\["follow", "light", "dark"\]\)/);
  assert.match(js, /chrome\.storage\.onChanged/); assert.doesNotMatch(js, /SAVE_THEME_MODE|DASHBOARD_SET_THEME/);
  assert.match(js, /async function readThemeMode\(\)[\s\S]*?catch \{ return "follow"; \}/);
  assert.match(popup, /chrome\.storage\.local\.get\("themeMode"\)/);
  assert.ok(popup.includes('await chrome.storage.local?.set?.({ themeMode });'));
  assert.match(popup, /THEME_MODES = new Set\(\["follow", "light", "dark"\]\)/);
  assert.match(js, /balanceUnit/); assert.match(js, /rewardUnit/); assert.match(js, /unit-filter/); assert.match(js, /search/);
  assert.ok(js.includes('configuredTime < "12:00" ? "12:00"'));
  assert.match(css, /\.filters \{[^{]*flex-wrap: wrap/);
  assert.match(css, /\.filters input, \.filters select \{[^{]*width: 100%; min-width: 0/);
});
