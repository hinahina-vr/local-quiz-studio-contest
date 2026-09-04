import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { transformWithOxc } from "vite";

const root = path.resolve(import.meta.dirname, "..");
const officialSource = (await readFile(path.join(root, "src/samples/ipaOfficialQuestions.ts"), "utf8"))
  .replace(/^import type .*?;\r?\n/m, "");
const practiceSource = (await readFile(path.join(root, "src/samples/ipaPracticeSets.ts"), "utf8"))
  .replace(/^import type .*?;\r?\n/m, "");
const sampleSource = (await readFile(path.join(root, "src/samples/sampleData.ts"), "utf8"))
  .replace(/^import type .*?;\r?\n/m, "")
  .replace(/^import \{ ipaOfficialQuestions, ipaOfficialSections \} from .*?;\r?\n/m, "")
  .replace(/^import \{ ipaPracticeQuestions, ipaPracticeSections \} from .*?;\r?\n/m, "");
const officialOutput = (await transformWithOxc(officialSource, "ipaOfficialQuestions.ts", { lang: "ts" })).code;
const officialData = await import(`data:text/javascript;base64,${Buffer.from(officialOutput).toString("base64")}`);
const practiceOutput = (await transformWithOxc(practiceSource, "ipaPracticeSets.ts", { lang: "ts" })).code;
const practiceData = await import(`data:text/javascript;base64,${Buffer.from(practiceOutput).toString("base64")}`);
const injectedData = `const ipaOfficialQuestions = ${JSON.stringify(officialData.ipaOfficialQuestions)};\nconst ipaOfficialSections = ${JSON.stringify(officialData.ipaOfficialSections)};\nconst ipaPracticeQuestions = ${JSON.stringify(practiceData.ipaPracticeQuestions)};\nconst ipaPracticeSections = ${JSON.stringify(practiceData.ipaPracticeSections)};\n`;
const outputText = (await transformWithOxc(`${injectedData}\n${sampleSource}`, "sampleData.ts", { lang: "ts" })).code;
const samples = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
const { sampleSubjects, sampleSections, sampleQuestions } = samples;

const plain = (value) => String(value ?? "").replaceAll("`", "");
const ipaSourceUrl = "https://www.ipa.go.jp/shiken/mondai-kaiotu/index.html";
const sourceUrl = (question) => question.origin === "ipa-official-past-question" ? question.sourceUrl || ipaSourceUrl : undefined;
const legacyQuestion = (question) => {
  if (question.type === "text") {
    const answerText = question.acceptedAnswers[0] || "";
    return {
      id: question.id,
      prompt: plain(question.promptMarkdown),
      options: [answerText],
      answer: 0,
      answerText,
      format: "typing",
      explanation: plain(question.explanationMarkdown),
      sourceTitle: question.license === "CC0-1.0" ? "CC0 書き下ろし例題" : question.license,
      sourceUrl: sourceUrl(question),
    };
  }
  if (question.type === "multiple_choice") {
    const labels = question.options.map((_, index) => String.fromCharCode(65 + index));
    const correct = question.correctOptionIds.map((id) => labels[question.options.findIndex((option) => option.id === id)]).join("・");
    const distractors = labels.filter((label) => !correct.includes(label)).slice(0, 3);
    return {
      id: question.id,
      prompt: `${plain(question.promptMarkdown)}（該当する選択肢の組合せ）`,
      options: [correct, ...distractors.map((label) => `${correct}以外（${label}を含む）`)],
      answer: 0,
      explanation: plain(question.explanationMarkdown),
      sourceTitle: question.license === "CC0-1.0" ? "CC0 書き下ろし例題" : question.license,
      sourceUrl: sourceUrl(question),
    };
  }
  const answerId = question.correctOptionIds[0];
  return {
    id: question.id,
    prompt: plain(question.promptMarkdown),
    options: question.options.map((option) => option.text),
    answer: Math.max(0, question.options.findIndex((option) => option.id === answerId)),
    explanation: plain(question.explanationMarkdown),
    sourceTitle: question.license === "CC0-1.0" ? "CC0 書き下ろし例題" : question.license,
    sourceUrl: sourceUrl(question),
  };
};

const courses = sampleSubjects.map((subject) => {
  const subjectSections = sampleSections.filter((section) => section.subjectId === subject.id).sort((a, b) => a.order - b.order);
  const chapters = subjectSections.map((section, index) => {
    const questions = sampleQuestions.filter((question) => question.sectionId === section.id).sort((a, b) => a.order - b.order).map(legacyQuestion);
    return { id: section.id, number: index + 1, title: section.name, sourceQuestionCount: questions.length, questions };
  });
  return { id: subject.id, name: subject.name, accent: subject.color, chapters };
});

const courseDirectory = path.join(root, "public/data/courses");
await mkdir(courseDirectory, { recursive: true });
for (const course of courses) {
  const body = `window.QUIZ_COURSE_DATA = window.QUIZ_COURSE_DATA || {};\nwindow.QUIZ_COURSE_DATA[${JSON.stringify(course.id)}] = ${JSON.stringify(course, null, 2)};\n`;
  await writeFile(path.join(courseDirectory, `${course.id}.js`), body, "utf8");
}

const manifests = courses.map((course) => ({
  id: course.id,
  name: course.name,
  accent: course.accent,
  chapterCount: course.chapters.length,
  questionCount: course.chapters.reduce((sum, chapter) => sum + chapter.questions.length, 0),
  visibleQuestionCount: course.chapters.reduce((sum, chapter) => sum + chapter.questions.length, 0),
  asset: `./data/courses/${course.id}.js`,
}));
const totalQuestions = manifests.reduce((sum, course) => sum + course.questionCount, 0);
const totalChapters = manifests.reduce((sum, course) => sum + course.chapterCount, 0);
const defaultManifest = {
  generatedFrom: ["CC0-1.0 書き下ろし例題", "IPA公式公開問題（各問に出典・改変表示）"],
  sampleContentVersion: 6,
  chapterCount: totalChapters,
  questionsPerChapter: 20,
  totalQuestions,
  courses: manifests,
};
const manifestBody = `document.write('<script src="./llm-provider-bridge.js?v=3"><\\/script>');
{
  const defaultPayload = ${JSON.stringify({ manifest: defaultManifest, courses }, null, 2)};
  let payload = defaultPayload;
  try {
    const saved = localStorage.getItem("local-quiz-studio-legacy-dataset-v1");
    const parsed = saved ? JSON.parse(saved) : null;
    if (parsed?.manifest?.courses?.length && Array.isArray(parsed.courses)) {
      payload = parsed;
      if (Number(parsed.manifest.sampleContentVersion || 0) < 6) {
        const savedCourses = new Map(parsed.courses.map((course) => [String(course.id), course]));
        for (const defaultCourse of defaultPayload.courses) {
          const savedCourse = savedCourses.get(String(defaultCourse.id));
          if (!savedCourse) {
            parsed.courses.push(defaultCourse);
            continue;
          }
          const savedChapterIds = new Set((savedCourse.chapters || []).map((chapter) => String(chapter.id)));
          for (const chapter of defaultCourse.chapters) {
            if (String(chapter.id).startsWith("ipa-") && !savedChapterIds.has(String(chapter.id))) savedCourse.chapters.push(chapter);
          }
        }
        const migratedCourses = parsed.courses.map((course) => {
          const chapters = Array.isArray(course.chapters) ? course.chapters : [];
          chapters.forEach((chapter) => (chapter.questions || []).forEach((question) => {
            if (!String(question.sourceTitle || "").includes("IPA / 出典：")) return;
            const prompt = String(question.prompt || "");
            const markerIndex = prompt.indexOf("【出典・利用条件】");
            if (markerIndex >= 0) question.prompt = prompt.slice(0, markerIndex).trimEnd();
            question.sourceUrl ||= "https://www.ipa.go.jp/shiken/mondai-kaiotu/index.html";
          }));
          return { ...course, chapters };
        });
        const migratedManifests = migratedCourses.map((course) => {
          const questionCount = course.chapters.reduce((sum, chapter) => sum + (chapter.questions || []).length, 0);
          return { id: course.id, name: course.name, accent: course.accent, chapterCount: course.chapters.length, questionCount, visibleQuestionCount: questionCount, asset: course.asset || "" };
        });
        parsed.manifest = { ...parsed.manifest, sampleContentVersion: 6, chapterCount: migratedManifests.reduce((sum, course) => sum + course.chapterCount, 0), totalQuestions: migratedManifests.reduce((sum, course) => sum + course.questionCount, 0), courses: migratedManifests };
        payload = { manifest: parsed.manifest, courses: migratedCourses };
        localStorage.setItem("local-quiz-studio-legacy-dataset-v1", JSON.stringify(payload));
      }
    }
  } catch {}
  window.QUIZ_DATA = payload.manifest;
  window.QUIZ_COURSE_DATA = Object.fromEntries(payload.courses.map((course) => [course.id, course]));
  const completedCount = document.querySelector(".completed-course-toggle small");
  if (completedCount) completedCount.textContent = "0";
  const completedCourseSwitch = document.querySelector("#completedCourseSwitch");
  if (completedCourseSwitch) {
    completedCourseSwitch.replaceChildren();
    completedCourseSwitch.hidden = true;
  }
  const courseSwitch = document.querySelector(".course-switch");
  if (courseSwitch) {
    courseSwitch.replaceChildren(...payload.manifest.courses.map((course, index) => {
      const button = document.createElement("button");
      button.className = "course-tab" + (index === 0 ? " active" : "");
      button.dataset.course = String(course.id);
      button.type = "button";
      button.textContent = String(course.name);
      return button;
    }));
  }
}\n`;
await writeFile(path.join(root, "public/data.js"), manifestBody, "utf8");

console.log(`Built ${courses.length} courses, ${totalChapters} chapters, ${totalQuestions} questions.`);
