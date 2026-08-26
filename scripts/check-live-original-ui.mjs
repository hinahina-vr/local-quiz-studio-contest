const targets = await (await fetch("http://127.0.0.1:9223/json/list")).json();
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
await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: "http://127.0.0.1:5174/local-quiz-studio/" });
await new Promise((resolve) => setTimeout(resolve, 8000));
const result = await send("Runtime.evaluate", { returnByValue: true, expression: `(() => {
  const visible = (selector) => {
    const element = document.querySelector(selector);
    if (!element) return false;
    const style = getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden';
  };
  return {
    title: document.title,
    courseTabs: [...document.querySelectorAll('.course-tab:not([hidden])')].map((item) => item.textContent.trim()),
    chapterCount: document.querySelectorAll('#chapterList button').length,
    question: document.querySelector('#questionText')?.textContent.trim(),
    originalToolbarButtons: document.querySelectorAll('.toolbar .icon-button').length,
    rightRail: visible('.right-rail'),
    llmButtonExists: !!document.querySelector('#llmTeachButton'),
    llmButtonVisible: visible('#llmTeachButton'),
    llmButtonDisabled: document.querySelector('#llmTeachButton')?.disabled,
    llmBridgeProviders: window.__quizZenLlmBridge?.providers?.map((item) => item.label) || [],
    completedPanelVisible: visible('.completed-course-panel'),
    completedCount: document.querySelector('.completed-course-toggle small')?.textContent.trim(),
    completedTabs: document.querySelectorAll('[data-completed-course]').length,
    hasOriginalCourseLabels: ['人新世', 'ビッグデータ', '着ぐるみ', '逆さ科学史', '技術士一次'].some((label) => document.body.textContent.includes(label)),
    cssHref: document.querySelector('link[href*="styles.css"]')?.href,
    bodyWidth: document.body.scrollWidth,
    viewportWidth: innerWidth,
  };
})()` });
const metrics = result.result.value;
if (exceptions.length) throw new Error(`Browser exceptions: ${exceptions.join(" | ")}`);
if (metrics.courseTabs.length !== 6) throw new Error(`Expected 6 sample course tabs, got ${metrics.courseTabs.length}`);
if (!metrics.chapterCount || !metrics.question) throw new Error("Quiz course/question did not load");
if (!metrics.llmButtonExists || !metrics.llmButtonVisible) throw new Error("Original LLM button is missing or hidden");
if (metrics.llmBridgeProviders.length !== 5) throw new Error(`Expected 5 LLM providers, got ${metrics.llmBridgeProviders.length}`);
if (!metrics.rightRail || metrics.originalToolbarButtons < 8) throw new Error("Original toolbar/right rail is incomplete");
if (!metrics.completedPanelVisible || metrics.completedCount !== "0" || metrics.completedTabs !== 0) throw new Error("Completed-course UI was removed or still contains private course data");
if (metrics.hasOriginalCourseLabels) throw new Error("Original private course labels remain in the live UI");
if (metrics.bodyWidth > metrics.viewportWidth) throw new Error("Desktop layout overflows horizontally");

const clickResult = await send("Runtime.evaluate", { returnByValue: true, expression: `(() => {
  const button = document.querySelector('#llmTeachButton');
  const panel = document.querySelector('#llmExplanationPanel');
  window.__llmQaClickMarker = 'clicked';
  button?.click();
  return { panelHiddenImmediately: panel?.hidden, panelClassImmediately: panel?.className, ariaExpandedImmediately: button?.getAttribute('aria-expanded') };
})()` });
await new Promise((resolve) => setTimeout(resolve, 1200));
const llmPanelResult = await send("Runtime.evaluate", { returnByValue: true, expression: `(() => {
  const panel = document.querySelector('#llmExplanationPanel');
  if (!panel) return { exists: false, visible: false };
  const style = getComputedStyle(panel);
  return {
    exists: true,
    visible: !panel.hidden && style.display !== 'none' && style.visibility !== 'hidden',
    hidden: panel.hidden,
    className: panel.className,
    ariaExpanded: document.querySelector('#llmTeachButton')?.getAttribute('aria-expanded'),
    buttonDisabled: document.querySelector('#llmTeachButton')?.disabled,
    settingsVisible: (() => {
      const settings = document.querySelector('#llmSettings');
      return settings && !settings.hidden && !settings.classList.contains('hidden');
    })(),
    providerLabel: document.querySelector('label[for="llmModelSelect"]')?.textContent.trim(),
    providerOptions: [...document.querySelectorAll('#llmModelSelect option')].map((option) => option.textContent.trim()),
    modelInput: !!document.querySelector('#llmProviderModelInput'),
    baseUrlInput: !!document.querySelector('#llmProviderBaseUrlInput'),
    settingsStatus: document.querySelector('#llmSettingsStatus')?.textContent.trim(),
    clickMarker: window.__llmQaClickMarker || null,
  };
})()` });
if (!llmPanelResult.result.value.exists || !llmPanelResult.result.value.visible) {
  await send("Browser.close");
  throw new Error(`Original LLM explanation panel did not open: ${JSON.stringify({ metrics, click: clickResult.result.value, panel: llmPanelResult.result.value, exceptions })}`);
}
if (!llmPanelResult.result.value.settingsVisible) throw new Error("Missing-key flow did not open provider settings");
if (llmPanelResult.result.value.providerLabel !== "接続先" || llmPanelResult.result.value.providerOptions.length !== 5) throw new Error("Multi-provider selector is incomplete");
if (!llmPanelResult.result.value.modelInput || !llmPanelResult.result.value.baseUrlInput) throw new Error("Provider model/base URL settings are missing");

await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await send("Page.navigate", { url: "http://127.0.0.1:5174/local-quiz-studio/" });
await new Promise((resolve) => setTimeout(resolve, 8000));
const mobileResult = await send("Runtime.evaluate", { returnByValue: true, expression: `(() => ({
  width: document.documentElement.scrollWidth,
  viewport: innerWidth,
  llmButtonExists: !!document.querySelector('#llmTeachButton'),
  courseTabs: document.querySelectorAll('.course-tab:not([hidden])').length,
  question: document.querySelector('#questionText')?.textContent.trim(),
}))()` });
const mobile = mobileResult.result.value;
if (mobile.width > mobile.viewport) throw new Error(`Mobile layout overflows horizontally: ${mobile.width} > ${mobile.viewport}`);
if (!mobile.llmButtonExists || mobile.courseTabs !== 6 || !mobile.question) throw new Error("Mobile quiz UI is incomplete");
if (exceptions.length) throw new Error(`Browser exceptions after interaction: ${exceptions.join(" | ")}`);

console.log(JSON.stringify({ desktop: metrics, llmPanel: llmPanelResult.result.value, mobile }, null, 2));
await send("Browser.close");
