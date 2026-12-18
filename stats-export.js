const SITE_NAMES = Object.freeze({
  agentrouter: "Agent Router", apikey: "apikey.casa", chatflows: "ChatflowsAI",
  xingchi: "星驰 API", freegg: "FreeGG", omniai: "OmniAI",
  qingxiang: "轻享站", apifuli: "AI福利站", openminds: "OpenMinds"
});
const MONEY_SITES = new Set(["apikey", "xingchi", "freegg", "qingxiang", "apifuli", "openminds"]);
const STATUS_VALUES = new Set(["rewarded", "already_checked_in", "logged_in", "unconfirmed", "page_refreshed", "balance_refreshed", "needs_login", "needs_attention", "unavailable", "error", "interrupted", "cancelled"]);
const validTime = value => Number.isFinite(value) && value > 0 ? new Date(value).toISOString() : null;
const validNumber = value => typeof value === "number" && Number.isFinite(value) ? value : null;
const statusOf = value => STATUS_VALUES.has(value) ? value : null;

export function buildStatsExport({ state = {}, accounts = [], accountStates = {} } = {}, generatedAt = Date.now()) {
  const rows = [];
  const siteCounts = new Map();
  for (const account of Array.isArray(accounts) ? accounts : []) {
    const site = SITE_NAMES[account?.site] ? account.site : null;
    if (!site) continue;
    const index = (siteCounts.get(site) || 0) + 1;
    siteCounts.set(site, index);
    const item = accountStates?.[account.id] || {};
    const result = item.lastResult || {};
    const balance = item.balance || {};
    const balanceUnit = account.site === "chatflows" ? "quota" : MONEY_SITES.has(account.site) ? (account.site === "apifuli" ? "CNY" : "USD") : null;
    const rewardUnit = account.site === "chatflows" || account.site === "xingchi" ? "quota"
      : account.site === "freegg" ? null : MONEY_SITES.has(account.site) ? (account.site === "apifuli" ? "CNY" : "USD") : null;
    rows.push({
      site, siteLabel: SITE_NAMES[site], label: `账号 ${index}`,
      checkinStatus: statusOf(result.status), checkinAt: validTime(item.lastSuccessAt || result.at),
      checkinDay: typeof item.lastSuccessDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.lastSuccessDay) ? item.lastSuccessDay : null,
      recentReward: validNumber(result.amount), rewardUnit,
      recentRewardAt: validTime(result.amount === undefined ? null : result.at),
      balance: validNumber(balance.value), balanceUnit, balanceUpdatedAt: validTime(balance.at),
      groupKey: `${site}|${balanceUnit || "none"}`
    });
  }
  const represented = new Set(siteCounts.keys());
  const siteUnits = {
    apikey: { reward: "USD", balance: "USD" }, chatflows: { reward: "quota", balance: "quota" },
    xingchi: { reward: "quota", balance: "USD" }, freegg: { reward: null, balance: "USD" },
    omniai: { reward: "USD", balance: "USD" }, qingxiang: { reward: "USD", balance: "USD" },
    apifuli: { reward: "CNY", balance: "CNY" }, openminds: { reward: "USD", balance: "USD" }
  };
  for (const site of Object.keys(siteUnits)) {
    if (represented.has(site)) continue;
    const result = state[`${site}LastResult`] || {};
    const balance = site === "xingchi" ? state.xingchiAccountBalance
      : site === "freegg" ? result : state[`${site}Balance`];
    const units = siteUnits[site];
    const checkinAt = state[`${site}LastSuccessAt`] || result.at;
    const day = state[`${site}LastSuccessDay`] || null;
    if (site !== "agentrouter" && !result.status && !checkinAt && !balance?.at) continue;
    rows.push({
      site, siteLabel: SITE_NAMES[site], label: "站点汇总", checkinStatus: statusOf(result.status),
      checkinAt: validTime(checkinAt), checkinDay: typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null,
      recentReward: validNumber(site === "xingchi" ? state.xingchiBalance?.amount : result.amount),
      rewardUnit: units.reward, recentRewardAt: validTime(result.amount === undefined && site !== "xingchi" ? null : result.at || state.xingchiBalance?.at),
      balance: validNumber(balance?.value ?? balance?.balance), balanceUnit: units.balance,
      balanceUpdatedAt: validTime(balance?.at), groupKey: `${site}|${units.balance || "none"}`
    });
  }
  const arBalance = state.agentrouterBalance || {};
  const hasAgentrouterData = Boolean(state.lastLoginAt || state.lastLoginDay || state.lastResult?.status ||
    state.lastRewardAt || arBalance.at || validNumber(arBalance.raw) !== null);
  if (hasAgentrouterData) {
    rows.push({
      site: "agentrouter", siteLabel: SITE_NAMES.agentrouter, label: "主账号",
      checkinStatus: statusOf(state.lastResult?.status), checkinAt: validTime(state.lastLoginAt || state.lastResult?.at),
      checkinDay: typeof state.lastLoginDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(state.lastLoginDay) ? state.lastLoginDay : null,
      recentReward: null, rewardUnit: "quota", recentRewardAt: validTime(state.lastRewardAt),
      balance: validNumber(arBalance.raw), balanceUnit: "quota", balanceUpdatedAt: validTime(arBalance.at),
      groupKey: "agentrouter|quota"
    });
  }
  return { schemaVersion: 1, generatedAt: validTime(generatedAt), groupsBy: ["site", "balanceUnit", "rewardUnit"], accounts: rows };
}

export function statsExportFilename(now = Date.now()) {
  return `daily-checkin-stats-${new Date(now).toISOString().slice(0, 10)}.json`;
}
