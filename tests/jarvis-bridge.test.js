import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import test from "node:test";

const source = await readFile(new URL("../jarvis-bridge.js", import.meta.url), "utf8");

async function runBridge({ statusBodies, token = "mock-page-token-12345678901234567890", origin = "https://jarvisai.to", top = true } = {}) {
  const state = { requests: [], results: [], token, statusBodies: [...(statusBodies || [])], contextCalls: [], deadline: Date.now() + 60000 };
  const listeners = [];
  const window = {};
  window.top = top ? window : {};
  const response = body => ({ ok: true, status: 200, async json() { return structuredClone(body); } });
  runInNewContext(source, {
    window, location: new URL(`${origin}/custom/perks`),
    localStorage: { getItem(key) { return key === "auth_token" ? state.token : null; } },
    sessionStorage: { getItem(key) { return key === "jv_tok" ? state.token : null; } },
    chrome: { runtime: { id: "test-extension", onMessage: { addListener(listener) { listeners.push(listener); } }, async sendMessage(message) { if (message.type === "JARVIS_TASK_CONTEXT") { state.contextCalls.push(message); return { runId: message.runId, tabId: 8, deadline: state.deadline }; } state.results.push(structuredClone(message)); return { ok: true }; } } },
    fetch: async (path, options = {}) => {
      state.requests.push({ path, method: options.method || "GET", body: options.body, authorization: options.headers.Authorization });
      const body = path.endsWith("/status") ? state.statusBodies.shift() : { success: true };
      return response(body);
    },
    AbortSignal: { timeout() {} },
    Intl, Date, URL
  });
  state.listenerCount = listeners.length;
  if (state.token) {
    const listener = listeners[0];
    listener?.({ type: "JARVIS_EXECUTE", runId: "run-1", tabId: 8 }, { id: "test-extension", url: "chrome-extension://test-extension/background.js" }, response => { state.executeResponse = response; });
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
  }
  return state;
}

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

test("Jarvis bridge checks today's explicit status, submits empty JSON, then confirms status", async () => {
  const state = await runBridge({ statusBodies: [{ data: { user: { banned: false }, checkin: { today, done: false, amount: 8 } } }, { data: { user: { banned: false }, checkin: { today, done: true, amount: 8 } } }] });
  assert.ok(state.contextCalls.length > 0, `listenerCount=${state.listenerCount}; bridge context calls: ${JSON.stringify(state.contextCalls)}`);
  assert.ok(state.results.length > 0, `bridge results: ${JSON.stringify(state.results)}`);
  assert.deepEqual(state.requests.map(request => [request.path, request.method]), [
    ["/perks/api/status", "GET"], ["/perks/api/checkin", "POST"], ["/perks/api/status", "GET"]
  ]);
  assert.equal(state.requests[1].body, "{}");
  assert.ok(state.requests.every(request => request.authorization === `Bearer ${state.token}`));
  assert.equal(state.contextCalls.length, 4);
  assert.ok(state.contextCalls.every(context => context.runId === "run-1" && context.tabId === 8));
  assert.equal(state.results.at(-1).result.status, "rewarded");
});

test("Jarvis bridge never POSTs when today's status says already claimed or schema is unknown", async () => {
  const already = await runBridge({ statusBodies: [{ data: { user: { banned: false }, checkin: { today, done: true, amount: 8 } } }] });
  assert.deepEqual(already.requests.map(request => request.method), ["GET"]);
  assert.equal(already.results.at(-1).result.status, "already_checked_in");
  const unknown = await runBridge({ statusBodies: [{ data: { user: { banned: false }, checkin: { today, amount: 8 } } }] });
  assert.deepEqual(unknown.requests.map(request => request.method), ["GET"]);
  assert.equal(unknown.results.at(-1).result.status, "error");
});

test("Jarvis bridge never retries POST when post-claim status is not confirmed", async () => {
  const state = await runBridge({ statusBodies: [{ data: { user: { banned: false }, checkin: { today, done: false, amount: 8 } } }, { data: { user: { banned: false }, checkin: { today, done: false, amount: 8 } } }] });
  assert.deepEqual(state.requests.map(request => request.method), ["GET", "POST", "GET"]);
  assert.equal(state.results.at(-1).result.status, "error");
});

test("Jarvis bridge only loads on the top-level canonical Jarvis origin", async () => {
  assert.equal((await runBridge({ origin: "https://example.com", statusBodies: [{}] })).requests.length, 0);
  assert.equal((await runBridge({ top: false, statusBodies: [{}] })).requests.length, 0);
});

test("Jarvis bridge ignores invalid senders and never requests without page token", async () => {
  const state = await runBridge({ token: null, statusBodies: [{ data: { user: { banned: false }, checkin: { today, done: false, amount: 8 } } }] });
  assert.equal(state.requests.length, 0);
  assert.equal(state.results.at(-1)?.result?.status, undefined);
});
