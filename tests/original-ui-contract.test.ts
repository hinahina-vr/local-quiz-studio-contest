import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const read = (file: string) => readFile(resolve(root, file), "utf8");
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

describe("Quiz ZEN Academy UI contract", () => {
  it("keeps the approved CSS byte-for-byte except for self-hosted font declarations", async () => {
    const styles = await read("public/styles.css");
    const baseline = styles.replace(/@font-face \{\s*font-family: "Kaisei Opti";[\s\S]*?\}\s*/g, "");
    expect(hash(baseline)).toBe("8a4d25bad424c0c261ad1685769e3449aa63a1dc1c75468f893bcf571f657aec");
    expect(styles.match(/@font-face \{/g)).toHaveLength(3);
    expect(styles).toContain('url("./assets/fonts/KaiseiOpti-Regular.ttf")');
  });

  it("changes the approved quiz HTML only at the external-runtime loading points", async () => {
    const html = await read("index.html");
    const normalized = html
      .replace('    <link rel="stylesheet" href="./native-math.css?v=1" />\n    <script src="./native-runtime.js?v=1"></script>', '    <script src="./vendor/lucide/lucide.min.js?v=1.34.0"></script>')
      .replace('    <script src="./data.js?v=20260709-math-ii-training"></script>', '    <script src="./vendor/markdown/marked.umd.js?v=18.0.9"></script>\n    <script src="./vendor/markdown/purify.min.js?v=3.4.13"></script>\n    <script src="./data.js?v=20260709-math-ii-training"></script>');
    expect(hash(normalized)).toBe("3c1e5443a9f1bdd46f9c24e48dc86e9531cfe969ed9c6cc26eefeed5ac03c942");
  });

  it("changes the approved quiz runtime only at math-runtime asset paths", async () => {
    const app = await read("public/app.js");
    const normalized = app
      .replace('./native-math.css?v=1', './vendor/katex/katex.min.css?v=0.17.0')
      .replace('./native-runtime.js?v=1', './vendor/katex/katex.min.js?v=0.17.0')
      .replace('./native-runtime.js?v=1', './vendor/katex/contrib/auto-render.min.js?v=0.17.0')
      .replace('    const raw = String(value || "").trim();\n    if (!raw) return "";\n    const url = new URL(raw, location.href);', '    const url = new URL(String(value || ""), location.href);');
    expect(hash(normalized)).toBe("ae0e83c42f0f1afedc31e4fcafd1c4b7e91de8c4b02f16b1501c47b8d585a819");
  });

  it("fixes the quiz UI to five choices without a format selector", async () => {
    const [html, app] = await Promise.all([read("index.html"), read("public/app.js")]);
    expect(html).not.toContain("format-switch");
    expect(html).not.toContain("format-tab");
    expect(html).not.toContain("出題形式");
    expect(html.match(/<strong id="(?:formatLabel|sideFormatLabel)">5択<\/strong>/g)).toHaveLength(2);
    expect(app).toContain('formatLabel: "5択"');
    expect(app).toContain("completeChoiceOptions([correct, ...selectedWrongs.slice(0, count - 1)], question, count)");
    expect(app).not.toContain("state.formatMode");
  });

  it("uses the same browser-native stage entry in development and builds", async () => {
    expect(await read("stage3d.js")).toBe(await read("public/stage3d.js"));
    const stage = await read("public/native-stage.js");
    expect(stage).toContain('dataset.theme === "fantasy"');
    expect(stage).toContain("function spawnBurst(clientX, clientY)");
    expect(stage).toContain('getContext("2d"');
    expect(stage).not.toMatch(/three(?:\.module)?|\bTHREE\b/i);
  });

  it("retains the original LLM, source, right-rail, and maintenance controls", async () => {
    const html = await read("index.html");
    [
      'id="llmTeachButton"', 'id="llmExplanationPanel"', 'id="questionSourceButton"',
      'id="questionSourceDialog"', 'class="right-rail"', 'class="toolbar"',
      'class="maintenance-entry"', 'href="./studio.html"', "出典はこちら", "問題をつくる・なおす",
    ].forEach((contract) => expect(html).toContain(contract));
  });

  it("keeps the first-page guide and its API-key notice", async () => {
    const [html, tourScript, tourStyles] = await Promise.all([
      read("index.html"), read("public/quiz-tour.js"), read("public/quiz-tour.css"),
    ]);
    expect(html).toContain('id="quizGuideButton"');
    ["courses", "chapters", "quiz", "llm"].forEach((id) => expect(html).toContain(`data-quiz-tour-id="${id}"`));
    expect(tourScript).toContain('const STORAGE_KEY = "quiz-zen-main-tour-version"');
    expect(tourScript).toContain('title: "困ったらガイドをもう一度"');
    expect(tourScript.match(/APIキーの登録が必要です/g)).toHaveLength(2);
    expect(tourStyles).toContain(".quiz-tour-spotlight");
    expect(tourStyles).toContain("overflow-y: auto");
  });

  it("removes personal sync while retaining local backup and restore", async () => {
    const [html, app] = await Promise.all([read("index.html"), read("public/app.js")]);
    expect(html).not.toContain('id="studySyncButton"');
    expect(html).not.toContain('id="studySyncStatus"');
    expect(app).not.toContain("/api/sync/study");
    expect(app).not.toContain("bootstrapStudySync");
    expect(html).toContain('id="studyBackupExport"');
    expect(html).toContain('id="studyBackupImport"');
  });

  it("does not render or start the removed weather widget", async () => {
    const [html, app] = await Promise.all([read("index.html"), read("public/app.js")]);
    expect(html).not.toContain('class="weather-card"');
    expect(html).not.toContain('id="weatherRefreshButton"');
    expect(html).not.toContain("町田市の今日の天気");
    expect(app).not.toContain("startWeatherTicker();");
  });

  it("puts complete save and load controls directly above question maintenance", async () => {
    const [html, app] = await Promise.all([read("index.html"), read("public/app.js")]);
    const saveIndex = html.indexOf('id="fullDataSaveButton"');
    const loadIndex = html.indexOf('id="fullDataLoadButton"');
    const maintenanceIndex = html.indexOf('class="maintenance-entry"');
    expect(saveIndex).toBeGreaterThan(-1);
    expect(loadIndex).toBeGreaterThan(saveIndex);
    expect(maintenanceIndex).toBeGreaterThan(loadIndex);
    expect(html).toContain("APIキー除外");
    expect(app).toContain('const FULL_DATA_BACKUP_APP = "quiz-zen-complete-backup"');
    expect(app).toContain("チェックサムが一致しません");
  });

  it("ships only self-authored browser runtime and enforces security headers", async () => {
    const [html, studio, headers, packageJson, bridge] = await Promise.all([
      read("index.html"), read("studio.html"), read("public/_headers"), read("package.json"), read("public/llm-provider-bridge.js"),
    ]);
    expect(html).toContain('./native-runtime.js?v=1');
    expect(studio).toContain('./native-runtime.js?v=1');
    expect(`${html}\n${studio}`).not.toMatch(/vendor\/(?:lucide|markdown|katex|three)|fonts\.googleapis|fonts\.gstatic/i);
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    expect(headers).toContain("script-src 'self'");
    expect(headers).toContain("frame-ancestors 'none'");
    expect(headers).toContain("X-Frame-Options: DENY");
    expect(JSON.parse(packageJson).dependencies).toEqual({});
    expect(bridge).toContain('const SESSION_KEYS_STORAGE_KEY = "local-quiz-studio-llm-session-keys-v1"');
    expect(bridge).not.toContain("localStorage.setItem(STORAGE_KEY, JSON.stringify(store))");
  });

  it("does not ship VRM UI, runtime code, loaders, or animation assets", async () => {
    const files = await Promise.all([
      "index.html", "public/styles.css", "public/app.js", "public/native-stage.js",
    ].map(read));
    expect(files.join("\n")).not.toMatch(/vrm|vrma/i);
    const assets = await readdir(resolve(root, "public/assets"));
    expect(assets.some((file) => /^vrma_/i.test(file))).toBe(false);
  });

  it("keeps IPA attribution out of the question body and exposes it to the popup", async () => {
    const course = await read("public/data/courses/sample-it-passport.js");
    expect(course).not.toContain("【出典・利用条件】");
    expect(course).toContain('"sourceTitle": "©2026 IPA / 出典：');
    expect(course).toContain('"sourceUrl": "https://www.ipa.go.jp/shiken/mondai-kaiotu/index.html"');
    expect(course).toContain('"sourceUrl": "https://www3.jitec.ipa.go.jp/JitesCbt/html/openinfo/pdf/questions/2026r08_ip_qs.pdf"');
  });
});
