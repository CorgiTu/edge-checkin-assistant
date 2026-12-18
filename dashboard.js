const $ = id => document.getElementById(id);
const schedules = [["agentrouter","Agent Router","time"],["apikey","apikey.casa","apikeyTime"],["chatflows","ChatflowsAI","chatflowsTime"],["xingchi","星驰 API","xingchiTime"],["freegg","FreeGG","freeggTime"],["omniai","OmniAI","omniaiTime"],["qingxiang","轻享站","qingxiangTime"],["apifuli","AI福利站","apifuliTime"],["openminds","OpenMinds","openmindsTime"]];
const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch]));
const number = value => value === null || !Number.isFinite(value) ? "—" : new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 }).format(value);
const date = value => value ? new Date(value).toLocaleString() : "尚无记录";
let allRows = [];
let currentSettings = {};
let currentGeneratedAt = null;
const themeModes = new Set(["follow", "light", "dark"]);
function setTheme(mode) {
  const validMode = themeModes.has(mode) ? mode : "follow";
  document.documentElement.dataset.theme = validMode;
  $("theme-mode").value = validMode;
}
function renderRows() {
  const query = $("search").value.trim().toLocaleLowerCase(); const unit = $("unit-filter").value;
  const rows = allRows.filter(row => (!unit || (row.balanceUnit || "") === unit) && (!query || `${row.siteLabel} ${row.label}`.toLocaleLowerCase().includes(query)));
  const groups = new Map();
  for (const row of rows) { const key = `${row.siteLabel}|${row.balanceUnit || "无余额单位"}|${row.rewardUnit || "无奖励单位"}`; if (!groups.has(key)) groups.set(key, { label:row.siteLabel, balanceUnit:row.balanceUnit, rewardUnit:row.rewardUnit, rows:[] }); groups.get(key).rows.push(row); }
  $("groups").innerHTML = groups.size ? [...groups.values()].map(group => `<article class="group"><div class="group-head"><strong>${escapeHtml(group.label)}</strong><span>余额 ${escapeHtml(group.balanceUnit || "—")} · 奖励 ${escapeHtml(group.rewardUnit || "—")}</span></div><div class="records">${group.rows.map(row => `<div class="record"><div class="record-name">${escapeHtml(row.label)}</div><div class="metric"><small>余额 · ${escapeHtml(row.balanceUnit || "—")}</small><strong>${number(row.balance)}</strong><span class="sub">更新 ${escapeHtml(date(row.balanceUpdatedAt))}</span></div><div class="metric"><small>最近奖励 · ${escapeHtml(row.rewardUnit || "—")}</small><strong>${number(row.recentReward)}</strong><span class="sub">${escapeHtml(row.checkinStatus || "尚无签到记录")} · ${escapeHtml(date(row.checkinAt))}</span></div></div>`).join("")}</div></article>`).join("") : `<div class="empty">${allRows.length ? "没有符合筛选条件的账号。" : "尚无统计记录。完成首次签到或余额更新后，摘要会显示在这里。"}<br>当前页面只呈现已有的本机数据。</div>`;
}
function render(data, settings, generatedAt, themeMode) {
  setTheme(themeMode);
  const rows = Array.isArray(data?.accounts) ? data.accounts : [];
  $("account-count").textContent = rows.length; $("updated").textContent = `本机数据 · ${date(generatedAt)}`;
  allRows = rows; currentSettings = settings; currentGeneratedAt = generatedAt;
  const units = [...new Set(rows.map(row => row.balanceUnit).filter(Boolean))]; $("unit-filter").innerHTML = `<option value="">全部单位</option>${units.map(unit => `<option value="${escapeHtml(unit)}">${escapeHtml(unit)}</option>`).join("")}`;
  renderRows();
  $("schedules").innerHTML = schedules.map(([key,name,timeKey]) => { const enabled = Boolean(settings?.[key === "agentrouter" ? "enabled" : `${key}Enabled`]); const configuredTime = settings?.[timeKey] || "—"; const effectiveTime = key === "chatflows" && configuredTime < "12:00" ? "12:00" : configuredTime; const timeNote = key === "chatflows" && effectiveTime !== configuredTime ? `（设置 ${escapeHtml(configuredTime)}，最早 12:00）` : ""; return `<div class="schedule"><strong>${name}</strong><span class="${enabled ? "enabled" : "disabled"}">${enabled ? `启用 · ${escapeHtml(effectiveTime)}${timeNote}` : "已停用"}</span></div>`; }).join("");
}
async function readThemeMode() { try { const stored = await chrome.storage.local.get("themeMode"); return themeModes.has(stored?.themeMode) ? stored.themeMode : "follow"; } catch { return "follow"; } }
async function load() { try { const response = await chrome.runtime.sendMessage({ type:"DASHBOARD_STATS" }); if (!response?.ok || !response.data) throw new Error(); const themeMode = await readThemeMode(); render(response.data,response.settings || {},response.generatedAt,themeMode); } catch { $("feedback").textContent="暂时无法读取本机统计。请从扩展弹窗重新打开此页面。"; $("updated").textContent="读取失败"; } }
$("reload").addEventListener("click", () => { $("reload").disabled = true; $("feedback").textContent = "正在读取本机数据…"; void load().finally(() => { $("reload").disabled = false; $("feedback").textContent = ""; }); });
void load();
$("search").addEventListener("input", renderRows); $("unit-filter").addEventListener("change", renderRows);
$("theme-mode").addEventListener("change", async event => {
  const mode = event.currentTarget.value;
  if (!themeModes.has(mode)) return;
  setTheme(mode);
  try {
    await chrome.storage.local.set({ themeMode: mode });
  } catch { $("feedback").textContent = "主题保存失败，请重试。"; }
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.themeMode) setTheme(changes.themeMode.newValue);
});
