// Runs in <head>, before first paint: the opening scene plays once per tab, never with reduced motion.
(function () {
  "use strict";
  try {
    if (sessionStorage.getItem("impeccable-board:splash")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    sessionStorage.setItem("impeccable-board:splash", "1");
    document.documentElement.classList.add("splash-on");
  } catch (ignored) {
    // Storage blocked: skip the scene rather than replay it on every page.
  }
})();
