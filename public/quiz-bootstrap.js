(() => {
  const liteMode = window.matchMedia("(max-width: 980px), (pointer: coarse), (prefers-reduced-motion: reduce)").matches;
  window.__quizZenLiteMode = liteMode;
  document.documentElement.dataset.motion = liteMode ? "lite" : "full";
  document.documentElement.dataset.performance = liteMode ? "mobile" : "desktop";
  try {
    const savedTheme = localStorage.getItem("quiz-zen-visual-theme-v1");
    document.documentElement.dataset.theme = ["fantasy", "mediterranean", "okinawa", "hokkaido", "halloween", "new-year", "christmas", "hanami", "event-horizon"].includes(savedTheme)
      ? savedTheme
      : "mediterranean";
    const savedMotion = localStorage.getItem("quiz-zen-theme-motion-v1");
    document.documentElement.dataset.themeMotion = liteMode
      ? "off"
      : savedMotion
        ? savedMotion === "off" ? "off" : "on"
        : window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "off" : "on";
  } catch {
    document.documentElement.dataset.theme = "mediterranean";
    document.documentElement.dataset.themeMotion = liteMode ? "off" : "on";
  }
  if (liteMode) {
    window.__stage3dStatus = { ready: false, frame: 0, lite: true, error: null };
  }
})();
