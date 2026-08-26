const port = process.env.CHROME_DEBUG_PORT || "9224";
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = targets.find((item) => item.type === "page");
if (!target) throw new Error("Chrome page target not found");

const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let nextId = 0;
const pending = new Map();
const exceptions = [];
socket.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params.exceptionDetails.text);
  if (!message.id) return;
  const request = pending.get(message.id);
  if (!request) return;
  pending.delete(message.id);
  message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result);
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  pending.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: "http://127.0.0.1:5174/local-quiz-studio/studio.html" });
await wait(5000);
await evaluate(`document.querySelector('.tour-card .text-button')?.click()`);
await wait(700);
await evaluate(`document.querySelector('[data-tour-id="ai-author"]')?.click()`);
await wait(500);

const desktop = await evaluate(`(() => {
  const dialog = document.querySelector('.ai-author-dialog');
  const tabs = [...document.querySelectorAll('.ai-author-scope-tabs button')];
  const providers = [...document.querySelectorAll('.ai-settings-grid select option')];
  return {
    title: document.title,
    aiButtons: [...document.querySelectorAll('.ai-author-button,.ai-author-mini-button')].map((item) => ({ text: item.textContent.trim(), disabled: item.disabled })),
    dialogOpen: Boolean(dialog?.open),
    dialogModal: Boolean(dialog?.matches(':modal')),
    scopeTabs: tabs.map((item) => ({ text: item.textContent.trim(), disabled: item.disabled, selected: item.getAttribute('aria-selected') })),
    providerLabels: providers.map((item) => item.textContent.trim()),
    bridgeVersion: window.__quizZenLlmBridge?.version,
    defaultPrompt: document.querySelector('#ai-author-input')?.value,
    targetHeading: document.querySelector('#ai-author-target-title')?.textContent.trim(),
    subjectNameRequired: Boolean(document.querySelector('#ai-new-subject-name')),
    sendDisabled: document.querySelector('.ai-chat-form button[type="submit"]')?.disabled,
    dialogWidth: dialog?.getBoundingClientRect().width,
    viewportWidth: innerWidth,
    pageWidth: document.documentElement.scrollWidth,
  };
})()`);

if (desktop.aiButtons.length !== 3) throw new Error(`Expected three AI entry buttons, got ${desktop.aiButtons.length}`);
if (!desktop.dialogOpen || !desktop.dialogModal) throw new Error("AI author dialog is not modal");
if (desktop.scopeTabs.map((item) => item.text).join("|") !== "新規科目科目名を入力|セクション追加既存科目を選択|問題追加既存セクションを選択") throw new Error(`Scope tabs are incomplete: ${JSON.stringify(desktop.scopeTabs)}`);
if (desktop.scopeTabs.some((item) => item.disabled)) throw new Error("A scope tab is unexpectedly disabled with seeded data");
if (desktop.providerLabels.length !== 5 || desktop.bridgeVersion !== 2) throw new Error("The shared five-provider LLM bridge is not available");
if (!desktop.defaultPrompt || desktop.targetHeading !== "作成先を決める" || !desktop.subjectNameRequired || !desktop.sendDisabled || desktop.pageWidth > desktop.viewportWidth) throw new Error("Desktop AI author layout is incomplete or overflowing");

await evaluate(`document.querySelector('.ai-author-dialog .close-button')?.click()`);
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await send("Page.navigate", { url: "http://127.0.0.1:5174/local-quiz-studio/studio.html" });
await wait(3500);
await evaluate(`document.querySelector('.tour-card .text-button')?.click(); document.querySelector('[data-tour-id="ai-author"]')?.click()`);
await wait(500);
const mobile = await evaluate(`(() => {
  const dialog = document.querySelector('.ai-author-dialog');
  return {
    dialogOpen: Boolean(dialog?.open),
    dialogWidth: dialog?.getBoundingClientRect().width,
    viewportWidth: innerWidth,
    pageWidth: document.documentElement.scrollWidth,
    contentWidth: dialog?.scrollWidth,
    scopeTabs: document.querySelectorAll('.ai-author-scope-tabs button').length,
    targetFields: document.querySelectorAll('.ai-target-grid input,.ai-target-grid select').length,
    mobileNavVisible: getComputedStyle(document.querySelector('.studio-mobile-nav')).display !== 'none',
  };
})()`);
if (!mobile.dialogOpen || mobile.scopeTabs !== 3 || mobile.targetFields !== 1 || !mobile.mobileNavVisible) throw new Error("Mobile AI author UI is incomplete");
if (mobile.pageWidth > mobile.viewportWidth || mobile.dialogWidth > mobile.viewportWidth || mobile.contentWidth > Math.ceil(mobile.dialogWidth)) throw new Error(`Mobile layout overflows: ${JSON.stringify(mobile)}`);

await evaluate(`document.querySelector('.ai-author-dialog .close-button')?.click()`);
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: "http://127.0.0.1:5174/local-quiz-studio/" });
await wait(4500);
const originalQuiz = await evaluate(`(() => ({
  llmButton: Boolean(document.querySelector('#llmTeachButton')),
  rightRail: Boolean(document.querySelector('.right-rail')),
  toolbarButtons: document.querySelectorAll('.toolbar .icon-button').length,
  providers: window.__quizZenLlmBridge?.providers?.length || 0,
  mainStylesheet: document.querySelector('link[href*="styles.css"]')?.getAttribute('href'),
  studioStylesheet: Boolean(document.querySelector('link[href*="studio.css"]')),
  maintenanceEntry: (() => {
    const entry = document.querySelector('.maintenance-entry');
    const rect = entry?.getBoundingClientRect();
    return { exists: Boolean(entry), text: entry?.textContent.replace(/\\s+/g, ' ').trim(), href: entry?.getAttribute('href'), width: rect?.width, height: rect?.height };
  })(),
}))()`);
if (!originalQuiz.llmButton || !originalQuiz.rightRail || originalQuiz.toolbarButtons < 8 || originalQuiz.providers !== 5) throw new Error(`Original quiz controls changed: ${JSON.stringify(originalQuiz)}`);
if (originalQuiz.studioStylesheet) throw new Error("Management-only CSS leaked into the original quiz UI");
if (!originalQuiz.maintenanceEntry.exists || originalQuiz.maintenanceEntry.href !== "./studio.html" || !originalQuiz.maintenanceEntry.text.includes("問題メンテナンス") || originalQuiz.maintenanceEntry.height < 70) throw new Error(`Maintenance entry is not prominent: ${JSON.stringify(originalQuiz.maintenanceEntry)}`);

await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await send("Page.navigate", { url: "http://127.0.0.1:5174/local-quiz-studio/" });
await wait(3500);
const mobileQuizEntry = await evaluate(`(() => {
  const entry = document.querySelector('.maintenance-entry');
  const rect = entry?.getBoundingClientRect();
  return { exists: Boolean(entry), visible: Boolean(rect?.width && rect?.height), width: rect?.width, height: rect?.height, viewportWidth: innerWidth, pageWidth: document.documentElement.scrollWidth };
})()`);
if (!mobileQuizEntry.exists || !mobileQuizEntry.visible || mobileQuizEntry.height < 70 || mobileQuizEntry.pageWidth > mobileQuizEntry.viewportWidth) throw new Error(`Mobile maintenance entry is incomplete or overflowing: ${JSON.stringify(mobileQuizEntry)}`);
await evaluate(`document.querySelector('.maintenance-entry')?.click()`);
await wait(2500);
const maintenanceDestination = await evaluate(`({ path: location.pathname, heading: document.querySelector('#main-content h1')?.textContent.trim() })`);
if (!maintenanceDestination.path.endsWith("/studio.html") || maintenanceDestination.heading !== "教材をつくる") throw new Error(`Maintenance entry opened the wrong destination: ${JSON.stringify(maintenanceDestination)}`);
if (exceptions.length) throw new Error(`Browser exceptions: ${exceptions.join(" | ")}`);

console.log(JSON.stringify({ desktop, mobile, originalQuiz, mobileQuizEntry, maintenanceDestination }, null, 2));
await send("Browser.close");
