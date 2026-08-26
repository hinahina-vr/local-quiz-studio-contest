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

const inspect = async (width, height, mobile) => {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await send("Page.navigate", { url: "http://127.0.0.1:5174/local-quiz-studio/studio.html" });
  await new Promise((resolve) => setTimeout(resolve, 4000));
  const result = await send("Runtime.evaluate", { returnByValue: true, expression: `(() => ({
    title: document.title,
    width: document.documentElement.scrollWidth,
    viewport: innerWidth,
    choiceCards: document.querySelectorAll('.authoring-card').length,
    form: !!document.querySelector('.compact-editor, .question-editor'),
    dataControl: !!document.querySelector('[data-tour-id="data"]'),
    quizLink: !!document.querySelector('a[href="./"]'),
    originalCss: [...document.styleSheets].some((sheet) => sheet.href?.includes('/styles.css')),
    studioCss: [...document.styleSheets].some((sheet) => sheet.href?.includes('/studio.css')),
  }))()` });
  const value = result.result.value;
  if (value.width > value.viewport) throw new Error(`Studio overflows at ${width}px: ${value.width} > ${value.viewport}`);
  if (value.choiceCards !== 2 || value.form || !value.dataControl || !value.quizLink) throw new Error(`Studio choice screen is incomplete at ${width}px`);
  if (!value.originalCss || !value.studioCss) throw new Error("Studio stylesheet isolation is incomplete");
  await send("Runtime.evaluate", { expression: `document.querySelector('[data-tour-id="manual-author"]')?.click()` });
  await new Promise((resolve) => setTimeout(resolve, 120));
  const manualResult = await send("Runtime.evaluate", { returnByValue: true, expression: `(() => ({
    width: document.documentElement.scrollWidth,
    viewport: innerWidth,
    visibleStages: document.querySelectorAll('.manual-stage').length,
    subjectStep: document.querySelector('#subjects-title')?.textContent,
    form: !!document.querySelector('.compact-editor'),
  }))()` });
  const manual = manualResult.result.value;
  if (manual.width > manual.viewport) throw new Error(`Manual studio overflows at ${width}px: ${manual.width} > ${manual.viewport}`);
  if (manual.visibleStages !== 1 || manual.subjectStep !== "科目を選ぶ" || !manual.form) throw new Error(`Manual studio is incomplete at ${width}px`);
  return { choice: value, manual };
};

const desktop = await inspect(1440, 1000, false);
const mobile = await inspect(390, 844, true);
if (exceptions.length) throw new Error(`Browser exceptions: ${exceptions.join(" | ")}`);
console.log(JSON.stringify({ desktop, mobile }, null, 2));
await send("Browser.close");
