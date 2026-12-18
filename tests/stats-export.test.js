import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { buildStatsExport, statsExportFilename } from "../stats-export.js";
import { createProtocolAccountWorker } from "./helpers/protocol-account-worker.js";

test("stats export emits allowlisted records, normalizes dates, and omits identifiers and credentials", () => {
  const source = {
    state: { lastResult: { status: "rewarded", username: "ar-private-user", message: "raw response" }, lastLoginAt: 1700000000000, lastLoginDay: "2023-11-14",
      agentrouterBalance: { raw: 1234, userId: "secret-user-id", at: 1700000000001 }, token: "state-token" },
    accounts: [
      { id: "private-id-1", site: "apifuli", name: "福袋", nameSource: "custom", identityLabel: "website-user", token: "secret-token", refreshToken: "secret-refresh", externalId: "ext-secret", email: "private@example.com" },
      { id: "private-id-2", site: "apikey", name: "mail@example.com", nameSource: "custom", username: "private-user" },
      { id: "private-id-3", site: "chatflows", name: "site-user", nameSource: "website" }
      ,{ id: "private-id-4", site: "xingchi", name: "xingchi-user", nameSource: "website" }
    ],
    accountStates: {
      "private-id-1": { lastResult: { status: "rewarded", at: 1700000000000, amount: 0.25, message: "raw response", externalId: "private-external" }, lastSuccessAt: 1700000000000, lastSuccessDay: "2023-11-14", balance: { value: 9.5, at: 1700000000001 }, token: "state-secret" },
      "private-id-2": { lastResult: { status: "invalid-status", at: "not-date" }, balance: { value: 2, at: 0 } },
      "private-id-3": { lastResult: { status: "already_checked_in", at: 1700000000000, amount: 30 }, balance: { value: 480, at: 1700000000001 } },
      "private-id-4": { lastResult: { status: "rewarded", at: 1700000000000, amount: 300 }, balance: { value: 9.5, at: 1700000000001 } }
    }
  };
  const result = buildStatsExport(source, 1700000000002);
  assert.equal(result.schemaVersion, 1);
  assert.equal(result.generatedAt, "2023-11-14T22:13:20.002Z");
  assert.equal(result.accounts.find(row => row.site === "apifuli").balanceUnit, "CNY");
  assert.equal(result.accounts.find(row => row.site === "apikey").balanceUnit, "USD");
  assert.equal(result.accounts.find(row => row.site === "chatflows").balanceUnit, "quota");
  assert.equal(result.accounts.find(row => row.site === "agentrouter").balanceUnit, "quota");
  assert.equal(result.accounts.find(row => row.site === "xingchi")?.rewardUnit, "quota");
  assert.equal(result.accounts.find(row => row.site === "apikey").checkinStatus, null);
  assert.equal(result.accounts.find(row => row.site === "apikey").balanceUpdatedAt, null);
  assert.equal(result.accounts.find(row => row.site === "apikey").label, "账号 1");
  const json = JSON.stringify(result);
  for (const secret of ["secret-token", "secret-refresh", "private-id-1", "secret-user-id", "ext-secret", "private@example.com", "website-user", "raw response", "state-secret", "private-external", "ar-private-user"]) {
    assert.equal(json.includes(secret), false, `must exclude ${secret}`);
  }
  for (const row of result.accounts) assert.deepEqual(Object.keys(row), [
    "site", "siteLabel", "label", "checkinStatus", "checkinAt", "checkinDay",
    "recentReward", "rewardUnit", "recentRewardAt", "balance", "balanceUnit", "balanceUpdatedAt", "groupKey"
  ]);
});

test("stats export leaves a genuinely empty dashboard empty until Agent Router has data", () => {
  assert.deepEqual(buildStatsExport({ state: {}, accounts: [], accountStates: {} }).accounts, []);
  const withBalance = buildStatsExport({ state: { agentrouterBalance: { raw: 120, at: 1700000000000 } } });
  assert.equal(withBalance.accounts.length, 1);
  assert.equal(withBalance.accounts[0].site, "agentrouter");
});

test("export message is popup-only and returns sanitized versioned statistics", async context => {
  const { send, popup } = await createProtocolAccountWorker(context, {
    state: { lastLoginAt: 1700000000000, agentrouterBalance: { raw: 12, userId: "hidden", at: 1700000000000 } },
    accounts: [{ id: "secret-id", site: "openminds", name: "Open account", token: "hidden-token-value-123456789", refreshToken: "hidden-refresh", externalId: "hidden-external" }],
    accountStates: { "secret-id": { lastResult: { status: "rewarded", amount: 1, at: 1700000000000 }, balance: { value: 4, at: 1700000000000 } } }
  });
  const denied = await send({ type: "EXPORT_STATS" }, { id: "test", tab: { id: 3 }, url: "https://openminds.one/" });
  assert.deepEqual(denied, {});
  const allowed = await send({ type: "EXPORT_STATS" }, popup);
  assert.equal(allowed.ok, true);
  assert.equal(allowed.data.schemaVersion, 1);
  const serialized = JSON.stringify(allowed.data);
  for (const secret of ["secret-id", "hidden-token-value", "hidden-refresh", "hidden-external", "userId"]) assert.equal(serialized.includes(secret), false);
});

test("export filename is date-stamped and popup uses a Blob download", async () => {
  assert.equal(statsExportFilename(Date.parse("2026-12-18T18:50:00.000Z")), "daily-checkin-stats-2026-12-18.json");
  const popup = await readFile(new URL("../popup.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../popup.html", import.meta.url), "utf8");
  assert.match(html, /id="export-stats"[^>]*>导出统计 JSON/);
  assert.match(html, /id="open-dashboard"[^>]*>打开完整统计/);
  assert.match(popup, /type: "EXPORT_STATS"/);
  assert.ok(popup.includes("new Blob([JSON.stringify(response.data, null, 2)]"));
  assert.match(popup, /link.download = statsExportFilename/);
});

test("popup statistics use the shared site/unit model, leave missing values blank, and only draw within a same-unit group", async () => {
  const file = await readFile(new URL("../popup.js", import.meta.url), "utf8");
  const match = file.match(/function renderStatsSummary\(\) \{[\s\S]*?\n\}/);
  assert.ok(match);
  assert.match(match[0], /buildStatsExport\(snapshot\)/);
  assert.match(match[0], /row\.balance === null \? "余额 —"/);
  assert.match(match[0], /groups\.get\(row\.groupKey\)/);
  assert.match(match[0], /row\.balance === null \|\| max <= 0 \? "0%"/);
  const html = await readFile(new URL("../popup.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../popup.css", import.meta.url), "utf8");
  assert.match(html, /class="stats-summary"[^]*aria-label="签到统计摘要"/);
  assert.match(css, /stats-summary[^{}]*\{[^}]*box-shadow/);
});

test("dashboard is extension-local, uses only allowlisted statistics and opens via runtime URL", async context => {
  const { send, popup, stored } = await createProtocolAccountWorker(context, {
    accounts: [{ id: "sensitive-id", site: "xingchi", name: "private@example.com", username: "site-user", token: "secret-token-value" }],
    accountStates: { "sensitive-id": { lastResult: { status:"rewarded", amount:17, at:1700000000000, message:"raw log" }, balance:{ value:4, at:1700000000000 } } }
  });
  const dashboardSender = { id: "test", url: "chrome-extension://test/dashboard.html" };
  const allowed = await send({ type:"DASHBOARD_STATS" }, dashboardSender);
  assert.equal(allowed.ok, true); assert.equal(allowed.data.accounts[0].label, "账号 1");
  assert.equal(allowed.data.accounts.find(row => row.site === "xingchi").balanceUnit, "USD");
  assert.equal(allowed.data.accounts.find(row => row.site === "xingchi").rewardUnit, "quota");
  const serialized = JSON.stringify(allowed);
  for (const secret of ["sensitive-id","private@example.com","site-user","secret-token-value","raw log"]) assert.equal(serialized.includes(secret), false);
  assert.deepEqual(await send({ type:"DASHBOARD_STATS" }, popup), {});
  const html = await readFile(new URL("../dashboard.html", import.meta.url), "utf8");
  const js = await readFile(new URL("../dashboard.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../dashboard.css", import.meta.url), "utf8");
  const popupJs = await readFile(new URL("../popup.js", import.meta.url), "utf8");
  const manifest = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url), "utf8"));
  assert.match(html, /dashboard.css/); assert.match(html, /dashboard.js/);
  assert.ok(popupJs.includes('chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") })'));
  assert.equal(manifest.permissions.includes("tabs"), false); assert.equal(manifest.web_accessible_resources, undefined);
  assert.match(js, /DASHBOARD_STATS/); assert.doesNotMatch(js, /fetch\(|RUN_NOW|REFRESH_BALANCE/);
  assert.match(css, /prefers-color-scheme\s*:\s*dark/); assert.ok(stored.accounts.length);
});
