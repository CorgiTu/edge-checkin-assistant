(() => {
  if (window.top !== window || location.origin !== "https://jarvisai.to" || !/^\/custom\/perks\/?$/.test(location.pathname)) return;

  let runId = null;
  let finished = false;
  let authorizedTabId = null;
  let deadline = 0;
  const send = message => chrome.runtime.sendMessage(message);
  const finish = (status, data = {}) => {
    if (!runId || finished) return;
    finished = true;
    void send({ type: "JARVIS_TASK_RESULT", runId, result: { status, ...data } }).catch(() => {});
  };
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (window.top !== window || location.origin !== "https://jarvisai.to" || !/^\/custom\/perks\/?$/.test(location.pathname)) return;
    if (message?.type === "JARVIS_EXECUTE" && typeof message.runId === "string") {
      let callerUrl;
      try { callerUrl = new URL(sender.url); } catch { return; }
      if (sender.id !== chrome.runtime.id || sender.tab || callerUrl.protocol !== "chrome-extension:" || callerUrl.hostname !== chrome.runtime.id ||
          callerUrl.pathname !== "/background.js" || typeof message.tabId !== "number") return;
      void send({ type: "JARVIS_TASK_CONTEXT", runId: message.runId, tabId: message.tabId }).then(context => {
        if (!context?.runId || context.runId !== message.runId || context.tabId !== message.tabId || !Number.isFinite(context.deadline) || Date.now() >= context.deadline) {
          sendResponse({ ok: false });
          return;
        }
        runId = context.runId;
        authorizedTabId = context.tabId;
        deadline = context.deadline;
        finished = false;
        return checkIn().then(() => sendResponse({ ok: true }));
      }).catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (message?.type !== "JARVIS_TASK_CONTEXT") return;
    if (sender.id !== chrome.runtime.id || sender.tab?.id !== authorizedTabId ||
        message.runId !== runId || message.tabId !== authorizedTabId || Date.now() >= deadline) return;
    sendResponse({ runId, tabId: authorizedTabId, deadline });
    return true;
  });

  const readJson = async (path, method = "GET", token) => {
    const context = await send({ type: "JARVIS_TASK_CONTEXT", runId, tabId: authorizedTabId });
    if (!context || context.runId !== runId || context.tabId !== authorizedTabId || context.deadline !== deadline || Date.now() >= context.deadline) throw new Error("cancelled");
    const response = await fetch(path, {
      method, credentials: "same-origin", cache: "no-store",
      headers: { Accept: "application/json", Authorization: `Bearer ${token}`, ...(method === "POST" ? { "Content-Type": "application/json" } : {}) },
      ...(method === "POST" ? { body: "{}" } : {}),
      signal: AbortSignal.timeout(25000)
    });
    let body;
    try { body = await response.json(); } catch { throw new Error("invalid_response"); }
    if (response.status === 401) throw new Error("needs_login");
    if (response.status === 403) throw new Error("needs_attention");
    if (!response.ok || !body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid_response");
    return body;
  };
  const beijingDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const statusView = body => {
    const data = body?.data;
    if (!data || typeof data !== "object" || Array.isArray(data) || !data.checkin || typeof data.checkin !== "object" || Array.isArray(data.checkin) || !data.user || typeof data.user !== "object") return "unknown";
    const checkin = data.checkin;
    const today = beijingDay();
    const dateValue = checkin.today;
    const date = typeof dateValue === "string" && /^\d{8}$/.test(dateValue)
      ? `${dateValue.slice(0, 4)}-${dateValue.slice(4, 6)}-${dateValue.slice(6, 8)}`
      : dateValue && /^\d{4}-\d{2}-\d{2}/.test(dateValue) ? dateValue.slice(0, 10) : null;
    if (data.user.banned !== false) return "unknown";
    if (checkin.done === true) return date === today ? "done" : "unknown";
    if (checkin.done === false && date === today) return "ready";
    return "unknown";
  };
  async function checkIn() {
    try {
      let token;
      try { token = localStorage.getItem("auth_token") || sessionStorage.getItem("jv_tok"); } catch {}
      if (typeof token !== "string" || token.length < 20 || token.length > 8192) throw new Error("needs_login");
      const before = await readJson("/perks/api/status", "GET", token);
      const status = statusView(before);
      if (status === "done") return finish("already_checked_in");
      if (status !== "ready") throw new Error("invalid_response");
      await readJson("/perks/api/checkin", "POST", token);
      const after = await readJson("/perks/api/status", "GET", token);
      if (statusView(after) !== "done") throw new Error("invalid_response");
      finish("rewarded");
    } catch (error) {
      finish(error?.message === "needs_login" ? "needs_login" : error?.message === "needs_attention" ? "needs_attention" : "error");
    }
  }
})();
