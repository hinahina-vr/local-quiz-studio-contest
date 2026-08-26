(() => {
  "use strict";

  const STORAGE_KEY = "quiz-zen-main-tour-version";
  const TOUR_VERSION = 1;
  const steps = [
    {
      target: "courses",
      label: "学ぶものを選ぶ",
      title: "科目を選びます",
      body: "左側の科目名を押すと、学習する教材を切り替えられます。選んだ科目のセクションが下に表示されます。",
    },
    {
      target: "chapters",
      label: "範囲を選ぶ",
      title: "セクションを選びます",
      body: "学びたいセクションを選びます。回答状況や正答率もここで確認できます。",
    },
    {
      target: "quiz",
      label: "問題を解く",
      title: "問題文を読み、5択から回答",
      body: "問題文を読んで選択肢を押してください。結果と解説を確認したら「次へ」で進みます。前後の問題へ戻ることもできます。",
    },
    {
      target: "llm",
      label: "わからないとき",
      title: "LLMに追加で教えてもらえます",
      body: "「教えて LLM」から、解説の生成や追加質問ができます。AI機能の利用にはAPIキーの登録が必要です。利用するAPIとモデルはパネル内で設定できます。",
    },
    {
      target: "tools",
      label: "学習を整える",
      title: "絞込み・実績・テーマを操作",
      body: "間違えた問題や未回答だけに絞ったり、学習実績を確認したり、画面テーマを変更したりできます。",
    },
    {
      target: "studio",
      label: "教材を編集する",
      title: "問題をつくる・なおす",
      body: "科目・セクション・問題の追加や編集、AI作成、CSV取込はこの入口から教材管理画面へ進みます。AI作成を利用するにはAPIキーの登録が必要です。",
    },
    {
      target: "data",
      label: "データを守る",
      title: "全データをセーブ・ロード",
      body: "教材・学習履歴・設定をまとめて書き出し、別の端末や復旧時にロードできます。APIキーは書き出されません。",
    },
    {
      target: "guide",
      label: "いつでも確認",
      title: "困ったらガイドをもう一度",
      body: "この案内は初回だけ自動で表示されます。あとで見直したいときはツールバーの「ガイド」を押してください。",
    },
  ];

  let layer = null;
  let card = null;
  let spotlight = null;
  let index = 0;
  let activeTarget = null;
  let previousFocus = null;
  let previousScrollY = 0;
  let previousContainerScroll = [];
  let updateTimer = 0;

  const findVisibleTarget = (targetId) => {
    const candidates = [...document.querySelectorAll(`[data-quiz-tour-id="${targetId}"]`)];
    return candidates.find((target) => {
      const rect = target.getBoundingClientRect();
      const style = getComputedStyle(target);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    }) || candidates[0] || null;
  };

  const rememberCompletion = () => {
    try {
      localStorage.setItem(STORAGE_KEY, String(TOUR_VERSION));
    } catch {
      // The tour can still be used when storage is unavailable.
    }
  };

  const hasCompleted = () => {
    try {
      return Number(localStorage.getItem(STORAGE_KEY) || 0) >= TOUR_VERSION;
    } catch {
      return false;
    }
  };

  const positionCard = (rect) => {
    if (!card) return;
    card.style.removeProperty("top");
    card.style.removeProperty("right");
    card.style.removeProperty("bottom");
    card.style.removeProperty("left");

    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
    const inset = viewportWidth <= 700 || viewportHeight <= 520 ? 10 : 24;
    const measured = card.getBoundingClientRect();
    const cardWidth = Math.min(measured.width, Math.max(0, viewportWidth - inset * 2));
    const cardHeight = Math.min(measured.height, Math.max(0, viewportHeight - inset * 2));

    if (viewportWidth <= 700) {
      card.style.left = `${inset}px`;
      card.style.right = `${inset}px`;
      card.style.top = `${Math.max(inset, viewportHeight - cardHeight - inset)}px`;
      return;
    }

    // A large highlighted area (such as the whole quiz panel) has no truly
    // empty side. Keep the guide compact in a corner instead of covering a
    // full-height strip of the content.
    const largeTarget = !rect || rect.width >= viewportWidth * 0.55 || rect.height >= viewportHeight * 0.58;
    const targetIsRight = rect && rect.left + rect.width / 2 > viewportWidth / 2;
    const targetIsLow = rect && rect.top + rect.height / 2 > viewportHeight / 2;
    const preferredLeft = !largeTarget && targetIsRight ? inset : viewportWidth - cardWidth - inset;
    const preferredTop = !largeTarget && targetIsLow ? inset : viewportHeight - cardHeight - inset;
    card.style.left = `${Math.max(inset, Math.min(preferredLeft, viewportWidth - cardWidth - inset))}px`;
    card.style.top = `${Math.max(inset, Math.min(preferredTop, viewportHeight - cardHeight - inset))}px`;
  };

  const updateLayout = () => {
    if (!layer || !card || !spotlight) return;
    const rect = activeTarget?.getBoundingClientRect() || null;
    if (!rect) {
      spotlight.hidden = true;
      positionCard(null);
      return;
    }
    const left = Math.max(8, Math.min(window.innerWidth - 8, rect.left - 7));
    const top = Math.max(8, Math.min(window.innerHeight - 8, rect.top - 7));
    spotlight.style.left = `${left}px`;
    spotlight.style.top = `${top}px`;
    spotlight.style.width = `${Math.max(0, Math.min(window.innerWidth - left - 8, rect.width + 14))}px`;
    spotlight.style.height = `${Math.max(0, Math.min(window.innerHeight - top - 8, rect.height + 14))}px`;
    spotlight.hidden = rect.width <= 0 || rect.height <= 0;
    positionCard(rect);
  };

  const renderStep = () => {
    if (!layer || !card) return;
    const step = steps[index];
    activeTarget = findVisibleTarget(step.target);
    activeTarget?.scrollIntoView?.({ block: "center", inline: "nearest", behavior: "auto" });

    card.querySelector(".quiz-tour-progress").innerHTML = `<b>${String(index + 1).padStart(2, "0")}</b> / ${String(steps.length).padStart(2, "0")}`;
    card.querySelector(".quiz-tour-step-number").textContent = String(index + 1);
    card.querySelector(".quiz-tour-label").textContent = step.label;
    card.querySelector(".quiz-tour-title").textContent = step.title;
    card.querySelector(".quiz-tour-body").textContent = step.body;
    card.querySelector(".quiz-tour-back").disabled = index === 0;
    card.querySelector(".quiz-tour-next").textContent = index === steps.length - 1 ? "使ってみる" : "次へ";
    card.querySelectorAll(".quiz-tour-dot").forEach((dot, dotIndex) => {
      dot.classList.toggle("active", dotIndex === index);
      dot.classList.toggle("done", dotIndex < index);
    });

    window.clearTimeout(updateTimer);
    updateTimer = window.setTimeout(updateLayout, 80);
    card.querySelector(".quiz-tour-next")?.focus({ preventScroll: true });
  };

  const closeTour = () => {
    if (!layer) return;
    rememberCompletion();
    window.clearTimeout(updateTimer);
    window.removeEventListener("resize", updateLayout);
    window.removeEventListener("scroll", updateLayout, true);
    document.removeEventListener("keydown", handleKeydown);
    layer.remove();
    layer = null;
    card = null;
    spotlight = null;
    activeTarget = null;
    window.scrollTo({ top: previousScrollY, behavior: "auto" });
    previousContainerScroll.forEach(({ element, left, top }) => element.scrollTo({ left, top, behavior: "auto" }));
    previousContainerScroll = [];
    previousFocus?.focus?.({ preventScroll: true });
  };

  const handleKeydown = (event) => {
    if (!layer || !card) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeTour();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...card.querySelectorAll("button:not(:disabled)")];
    if (!focusable.length) return;
    const current = focusable.indexOf(document.activeElement);
    const next = event.shiftKey
      ? (current <= 0 ? focusable.length - 1 : current - 1)
      : (current >= focusable.length - 1 ? 0 : current + 1);
    event.preventDefault();
    focusable[next].focus();
  };

  const openTour = () => {
    if (layer) return;
    previousFocus = document.activeElement;
    previousScrollY = window.scrollY;
    previousContainerScroll = [...document.querySelectorAll(".sidebar, .main")].map((element) => ({
      element,
      left: element.scrollLeft,
      top: element.scrollTop,
    }));
    index = 0;
    layer = document.createElement("div");
    layer.className = "quiz-tour-layer";
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.setAttribute("aria-labelledby", "quizTourTitle");
    layer.setAttribute("aria-describedby", "quizTourBody");
    layer.innerHTML = `
      <div class="quiz-tour-spotlight" aria-hidden="true"></div>
      <div class="quiz-tour-card" aria-live="polite">
        <div class="quiz-tour-accent" aria-hidden="true"></div>
        <header class="quiz-tour-card-header">
          <span class="quiz-tour-kicker">QUICK GUIDE</span>
          <span class="quiz-tour-progress"></span>
        </header>
        <div class="quiz-tour-title-row">
          <span class="quiz-tour-step-number" aria-hidden="true"></span>
          <div><span class="quiz-tour-label"></span><h2 class="quiz-tour-title" id="quizTourTitle"></h2></div>
        </div>
        <p class="quiz-tour-body" id="quizTourBody"></p>
        <div class="quiz-tour-dots" aria-hidden="true">${steps.map(() => '<span class="quiz-tour-dot"></span>').join("")}</div>
        <footer class="quiz-tour-actions">
          <button class="quiz-tour-skip" type="button">スキップ</button>
          <span></span>
          <button class="quiz-tour-back" type="button">戻る</button>
          <button class="quiz-tour-next" type="button">次へ</button>
        </footer>
      </div>`;
    document.body.appendChild(layer);
    card = layer.querySelector(".quiz-tour-card");
    spotlight = layer.querySelector(".quiz-tour-spotlight");
    card.querySelector(".quiz-tour-skip").addEventListener("click", closeTour);
    card.querySelector(".quiz-tour-back").addEventListener("click", () => {
      if (index > 0) index -= 1;
      renderStep();
    });
    card.querySelector(".quiz-tour-next").addEventListener("click", () => {
      if (index === steps.length - 1) closeTour();
      else {
        index += 1;
        renderStep();
      }
    });
    window.addEventListener("resize", updateLayout);
    window.addEventListener("scroll", updateLayout, true);
    document.addEventListener("keydown", handleKeydown);
    renderStep();
  };

  const guideButton = document.getElementById("quizGuideButton");
  guideButton?.addEventListener("click", openTour);

  const openWhenReady = (attempt = 0) => {
    if (hasCompleted()) return;
    const ready = document.getElementById("questionText")?.textContent?.trim();
    if (ready || attempt >= 20) {
      openTour();
      return;
    }
    window.setTimeout(() => openWhenReady(attempt + 1), 150);
  };

  if (document.readyState === "complete") window.setTimeout(openWhenReady, 350);
  else window.addEventListener("load", () => window.setTimeout(openWhenReady, 350), { once: true });

  window.quizZenGuide = { open: openTour, version: TOUR_VERSION };
})();
