// Landing hero motion. Everything still reads and works without it: this only feeds
// the pointer into CSS variables, cycles the kit shelf and lets the pad write examples.
(function () {
  "use strict";
  var root = document.documentElement;
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Opening scene: a click skips it.
  var splash = document.querySelector(".splash");
  if (splash) splash.addEventListener("click", function () { root.classList.add("splash-skip"); });

  stage(document.querySelector("[data-stage]"));
  shelf(document.querySelector("[data-shelf]"));
  pad(document.querySelector("[data-topic]"));

  /* Depth and the lens: layers drift with the cursor; inside the lens the page shows sealed. */
  function stage(el) {
    if (!el || still || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    var target = { x: 0, y: 0 }, now = { x: 0, y: 0 }, frame = 0;
    var start = Date.now() + (root.classList.contains("splash-on") ? 3600 : 1700);
    var quiet = ".pad, .shelf, .intro, .promises, a, button, select, textarea";

    el.addEventListener("pointermove", function (event) {
      var box = el.getBoundingClientRect();
      var x = event.clientX - box.left, y = event.clientY - box.top;
      el.style.setProperty("--lx", x + "px");
      el.style.setProperty("--ly", y + "px");
      target.x = (x / box.width) * 2 - 1;
      target.y = (y / box.height) * 2 - 1;
      var lens = Date.now() > start && !event.target.closest(quiet);
      el.classList.toggle("is-lens", lens);
      if (!frame) frame = requestAnimationFrame(tick);
    });
    el.addEventListener("pointerleave", function () {
      target.x = 0; target.y = 0;
      el.classList.remove("is-lens");
      if (!frame) frame = requestAnimationFrame(tick);
    });

    function tick() {
      now.x += (target.x - now.x) * 0.08;
      now.y += (target.y - now.y) * 0.08;
      el.style.setProperty("--mx", now.x.toFixed(4));
      el.style.setProperty("--my", now.y.toFixed(4));
      frame = Math.abs(target.x - now.x) + Math.abs(target.y - now.y) > 0.002 ? requestAnimationFrame(tick) : 0;
    }
  }

  /* Kit shelf: one notebook at a time, the next slides in every few seconds. */
  function shelf(el) {
    if (!el) return;
    var books = el.querySelectorAll("[data-book]");
    var captions = el.querySelectorAll("[data-caption]");
    var dots = el.querySelectorAll("[data-dot]");
    var holder = el.querySelector(".shelf__books");
    if (books.length < 2) return;
    var current = 0, timer = 0, paused = false;

    function show(next) {
      if (next === current) return;
      var leaving = books[current];
      leaving.classList.remove("is-active");
      leaving.classList.add("is-leaving");
      setTimeout(function () { leaving.classList.remove("is-leaving"); }, 800);
      [captions, dots].forEach(function (list) {
        list[current].classList.remove("is-active");
        list[next].classList.add("is-active");
      });
      books[next].classList.add("is-active");
      current = next;
    }
    function schedule() {
      clearInterval(timer);
      if (still) return;
      timer = setInterval(function () { if (!paused && !document.hidden) show((current + 1) % books.length); }, 5200);
    }
    dots.forEach(function (dot, index) {
      dot.addEventListener("click", function () { show(index); schedule(); });
    });
    el.addEventListener("pointerenter", function () { paused = true; });
    el.addEventListener("pointerleave", function () {
      paused = false;
      holder.style.setProperty("--tx", "0");
      holder.style.setProperty("--ty", "0");
    });
    el.addEventListener("focusin", function () { paused = true; });
    el.addEventListener("focusout", function () { paused = false; });
    if (!still) {
      holder.addEventListener("pointermove", function (event) {
        var box = holder.getBoundingClientRect();
        holder.style.setProperty("--tx", (((event.clientX - box.left) / box.width) * 2 - 1).toFixed(3));
        holder.style.setProperty("--ty", (((event.clientY - box.top) / box.height) * 2 - 1).toFixed(3));
      });
    }
    schedule();
  }

  /* Writing pad: while the topic is empty, example topics write themselves and get sealed. */
  function pad(topic) {
    if (!topic || still) return;
    var form = topic.form;
    var count = form.querySelector("[data-pad-count]");
    var examples = (topic.getAttribute("data-examples") || "").split("|").filter(Boolean);
    if (!examples.length) return;
    var index = 0, chars = 0, timer = 0, phase = "type";

    function idle() { return !topic.value && document.activeElement !== topic; }
    function step() {
      if (!idle()) { timer = 0; return; }
      var text = examples[index];
      var delay = 42;
      if (phase === "type") {
        chars++;
        topic.placeholder = text.slice(0, chars);
        if (chars >= text.length) { phase = "seal"; delay = 900; }
        else if (/[,?.]/.test(text.charAt(chars - 1))) delay = 260;
      } else if (phase === "seal") {
        form.classList.add("is-sealed");
        phase = "erase"; delay = 1500;
      } else {
        form.classList.remove("is-sealed");
        chars = Math.max(0, chars - 3);
        topic.placeholder = text.slice(0, chars);
        delay = 16;
        if (!chars) {
          index = (index + 1) % examples.length;
          phase = "type"; delay = 380;
          label();
        }
      }
      timer = setTimeout(step, delay);
    }
    function label() {
      if (count) count.textContent = "Example " + pad2(index + 1) + " / " + pad2(examples.length);
    }
    function pad2(n) { return (n < 10 ? "0" : "") + n; }
    function resume() { if (!timer && idle()) timer = setTimeout(step, 600); }

    topic.addEventListener("focus", function () {
      clearTimeout(timer); timer = 0;
      form.classList.remove("is-sealed");
      topic.placeholder = examples[index];
    });
    topic.addEventListener("blur", resume);
    topic.addEventListener("input", function () { if (!topic.value) resume(); });

    label();
    topic.placeholder = "";
    var wait = root.classList.contains("splash-on") ? 3400 : 1400;
    timer = setTimeout(step, wait);
  }
})();
