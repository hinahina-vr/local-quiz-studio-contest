import { lazy, Suspense, useCallback, useEffect, useState } from "native-ui";
import { syncLegacyDataset } from "./bridge/legacyDataset";
import { initializeDatabase, loadSnapshot } from "./db/database";
import type { LibrarySnapshot } from "./domain/types";
import { LibraryView } from "./features/library/LibraryView";
import { Onboarding } from "./features/onboarding/Onboarding";
import { applyStoredVisualTheme, VISUAL_THEME_STORAGE_KEY } from "./theme";

const DataDialog = lazy(() => import("./features/backup/DataDialog").then((module) => ({ default: module.DataDialog })));
const emptySnapshot: LibrarySnapshot = { subjects: [], sections: [], questions: [], attempts: [], questionStates: [], studySessions: [] };

const preferredSubjectNameLines = new Map<string, readonly string[]>([
  ["Web安全の基礎", ["Web安全", "の基礎"]],
  ["基本情報技術者", ["基本情報", "技術者"]],
  ["応用情報技術者", ["応用情報", "技術者"]],
  ["第二種電気工事士", ["第二種", "電気工事士"]],
]);

function SubjectTabLabel({ name }: { name: string }) {
  const lines = preferredSubjectNameLines.get(name);
  if (!lines) return <>{name}</>;
  return <>
    <span className="course-tab-label" aria-hidden="true">
      {lines.map((line) => <span className="course-tab-line" key={line}>{line}</span>)}
    </span>
    <span className="studio-sr-only">{name}</span>
  </>;
}

export default function App() {
  const [snapshot, setSnapshot] = useState<LibrarySnapshot>(emptySnapshot);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [dataOpen, setDataOpen] = useState(false);
  const [tourKey, setTourKey] = useState(0);
  const [forceTour, setForceTour] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const reload = useCallback(async () => {
    const next = await loadSnapshot();
    syncLegacyDataset(next);
    setSnapshot(next);
  }, []);
  const announce = useCallback((message: string) => {
    setAnnouncement("");
    window.setTimeout(() => setAnnouncement(message), 20);
  }, []);

  useEffect(() => {
    const syncVisualTheme = () => applyStoredVisualTheme();
    const handleStorage = (event: StorageEvent) => {
      if (!event.key || event.key === VISUAL_THEME_STORAGE_KEY) syncVisualTheme();
    };
    syncVisualTheme();
    document.documentElement.dataset.motion = "lite";
    document.documentElement.dataset.performance = window.matchMedia("(max-width: 980px), (pointer: coarse)").matches ? "mobile" : "desktop";
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", syncVisualTheme);
    window.addEventListener("pageshow", syncVisualTheme);
    void (async () => {
      try {
        await initializeDatabase();
        await reload();
        setReady(true);
      } catch (error) {
        setLoadError(error instanceof Error ? error.message : "データベースを開けませんでした。");
      }
    })();
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", syncVisualTheme);
      window.removeEventListener("pageshow", syncVisualTheme);
    };
  }, [reload]);

  const answeredIds = new Set(snapshot.attempts.map((item) => item.questionId));
  const correctAttempts = snapshot.attempts.filter((item) => item.correct).length;
  const accuracy = snapshot.attempts.length ? Math.round((correctAttempts / snapshot.attempts.length) * 100) : 0;
  const replayTour = () => { setForceTour(true); setTourKey((value) => value + 1); };

  if (!ready) return <main className="studio-loading"><div className="brand-mark">A</div>{loadError ? <><h1>起動できませんでした</h1><p role="alert">{loadError}</p><button type="button" className="primary-button" onClick={() => window.location.reload()}>再読み込み</button></> : <p>教材を準備しています…</p>}</main>;

  return <div className="app-shell studio-shell">
    <a className="studio-skip-link" href="#main-content">本文へ移動</a>
    <aside className="sidebar" aria-label="教材管理">
      <a className="brand" href="./" aria-label="Quiz ZEN Academy クイズ画面へ戻る"><span className="brand-mark">A</span><span><h1>Quiz ZEN Academy</h1><p>{snapshot.questions.length} QUESTIONS</p></span></a>
      <p className="sidebar-label">教材の科目</p>
      <div className="course-switch" data-tour-id="library">
        {snapshot.subjects.map((subject) => <button type="button" className={`course-tab${selectedSubjectId === subject.id ? " active" : ""}`} key={subject.id} onClick={() => setSelectedSubjectId(subject.id)} style={{ "--active": subject.color } as React.CSSProperties}><SubjectTabLabel name={subject.name} /></button>)}
      </div>
      <div className="chapter-list studio-chapter-list">
        <a className="chapter-button" href="./" data-tour-id="practice"><span className="chapter-no">Q</span><span className="chapter-name">クイズへ戻る</span><span className="chapter-score">PLAY</span></a>
        <button type="button" className="chapter-button active" onClick={() => setDataOpen(true)} data-tour-id="data"><span className="chapter-no">D</span><span className="chapter-name">データ管理</span><span className="chapter-score">CSV</span></button>
      </div>
    </aside>
    <main className="main">
      <header className="topbar">
        <div className="chapter-heading"><p className="eyebrow">LOCAL LIBRARY</p><h2>教材管理</h2></div>
        <div className="header-cards"><div className="rank-card"><span>CLASS</span><strong>編集</strong></div><div className="format-card"><span>STYLE</span><strong>{snapshot.subjects.length} 科目</strong></div></div>
        <div className="toolbar" aria-label="教材操作"><button type="button" className="icon-button" onClick={replayTour} data-tour-id="guide">ガイド</button><button type="button" className="icon-button" onClick={() => setDataOpen(true)} data-tour-id="data">データ</button><a className="icon-button" href="./">クイズ</a></div>
        <section className="status-band" aria-label="教材状況"><div className="status-cell score-cell"><span className="stat-label">TOTAL SCORE</span><strong>{accuracy}%</strong></div><div className="status-cell"><span className="stat-label">SUBJECT</span><strong>{snapshot.subjects.length}</strong></div><div className="status-cell"><span className="stat-label">SECTION</span><strong>{snapshot.sections.length}</strong></div><div className="status-cell"><span className="stat-label">QUESTION</span><strong>{snapshot.questions.length}</strong></div><div className="status-cell"><span className="stat-label">PLAY</span><strong>{snapshot.attempts.length}</strong></div><div className="progress-cell"><span className="progress-label">QUEST PROGRESS</span><div className="progress-track"><span style={{ width: `${snapshot.questions.length ? (answeredIds.size / snapshot.questions.length) * 100 : 0}%` }} /></div></div></section>
      </header>
      <div className="playfield studio-playfield"><LibraryView snapshot={snapshot} reload={reload} announce={announce} preferredSubjectId={selectedSubjectId} /></div>
    </main>
    <nav className="studio-mobile-nav" aria-label="モバイルナビゲーション"><a href="./">クイズ</a><a className="active" href="./studio.html">教材</a><button type="button" onClick={() => setDataOpen(true)} data-tour-id="data">データ</button><button type="button" onClick={replayTour} data-tour-id="guide">ガイド</button></nav>
    {dataOpen && <Suspense fallback={null}><DataDialog open onClose={() => setDataOpen(false)} snapshot={snapshot} reload={reload} announce={announce} /></Suspense>}
    <Onboarding key={tourKey} force={forceTour} onClose={() => setForceTour(false)} />
    <div className="studio-sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
  </div>;
}
