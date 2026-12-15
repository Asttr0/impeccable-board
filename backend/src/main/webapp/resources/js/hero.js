// Landing motion. Everything still reads and works without it: this only feeds the
// pointer into CSS variables, tilts the mode cards, lets the name field write examples
// and reveals the steps as they scroll in.
(function () {
  "use strict";
  var root = document.documentElement;
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // Opening scene: a click skips it.
  var splash = document.querySelector(".splash");
  if (splash) splash.addEventListener("click", function () { root.classList.add("splash-skip"); });

  parallax(document.querySelector("[data-hero]"));
  fadeOnScroll(document.querySelector("[data-hero]"));
  document.querySelectorAll("[data-tilt]").forEach(tilt);
  choose(document.querySelectorAll("[data-mode-choice]"));
  examples(document.querySelector("[data-topic]"));
  reveal(document.querySelectorAll("[data-reveal]"));
  startHere(document.querySelectorAll("a[href='#create']"));

  /* The title and the lights drift a little with the pointer. */
  function parallax(el) {
    if (!el || still || !fine) return;
    var target = { x: 0, y: 0 }, now = { x: 0, y: 0 }, frame = 0;
    el.addEventListener("pointermove", function (event) {
      var box = el.getBoundingClientRect();
      target.x = ((event.clientX - box.left) / box.width) * 2 - 1;
      target.y = ((event.clientY - box.top) / box.height) * 2 - 1;
      if (!frame) frame = requestAnimationFrame(tick);
    });
    el.addEventListener("pointerleave", function () {
      target.x = 0; target.y = 0;
      if (!frame) frame = requestAnimationFrame(tick);
    });
    function tick() {
      now.x += (target.x - now.x) * 0.06;
      now.y += (target.y - now.y) * 0.06;
      el.style.setProperty("--mx", now.x.toFixed(4));
      el.style.setProperty("--my", now.y.toFixed(4));
      frame = Math.abs(target.x - now.x) + Math.abs(target.y - now.y) > 0.002 ? requestAnimationFrame(tick) : 0;
    }
  }

  /* The background runs behind the whole page and fades softly as it scrolls past the hero,
     so How it works sits on a calmer, still textured, page. */
  function fadeOnScroll(el) {
    if (!el) return;
    var frame = 0;
    function update() {
      frame = 0;
      var progress = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.85)));
      el.style.setProperty("--fade", (1 - 0.68 * progress).toFixed(3));
    }
    window.addEventListener("scroll", function () { if (!frame) frame = requestAnimationFrame(update); }, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  /* Mode cards lean toward the pointer, and a light follows it across the card. */
  function tilt(card) {
    if (still || !fine) return;
    card.addEventListener("pointermove", function (event) {
      var box = card.getBoundingClientRect();
      var x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
      card.style.setProperty("--rx", ((0.5 - y) * 9).toFixed(2) + "deg");
      card.style.setProperty("--ry", ((x - 0.5) * 11).toFixed(2) + "deg");
      card.style.setProperty("--px", (x * 100).toFixed(1) + "%");
      card.style.setProperty("--py", (y * 100).toFixed(1) + "%");
    });
    card.addEventListener("pointerleave", function () {
      card.style.setProperty("--rx", "0deg");
      card.style.setProperty("--ry", "0deg");
    });
  }

  /* Choosing a card: a short flash on the panel and the background, then the name field. */
  function choose(inputs) {
    var form = inputs.length ? inputs[0].form : null;
    if (!form) return;
    var topic = form.querySelector("[data-topic]");
    var pointer = false;
    inputs.forEach(function (input) {
      var label = form.querySelector("label[for='" + input.id + "']");
      if (label) label.addEventListener("pointerdown", function () { pointer = true; });
      input.addEventListener("change", function () {
        if (!input.checked) return;
        if (!still) {
          root.classList.remove("is-switching");
          void root.offsetWidth;
          root.classList.add("is-switching");
          setTimeout(function () { root.classList.remove("is-switching"); }, 900);
        }
        // Clicked with a pointer: go straight on to naming it. Arrow keys stay in the cards.
        if (pointer && topic && !topic.value) setTimeout(function () { topic.focus({ preventScroll: true }); }, 260);
        pointer = false;
      });
    });
  }

  /* While the name is empty, example names write themselves in the placeholder. */
  function examples(topic) {
    if (!topic || still) return;
    var list = (topic.getAttribute("data-examples") || "").split("|").filter(Boolean);
    if (!list.length) return;
    var index = 0, chars = 0, timer = 0, phase = "type";

    function idle() { return !topic.value && document.activeElement !== topic; }
    function step() {
      if (!idle()) { timer = 0; return; }
      var text = list[index];
      var delay = 55;
      if (phase === "type") {
        chars++;
        topic.placeholder = text.slice(0, chars);
        if (chars >= text.length) { phase = "hold"; delay = 2200; }
      } else {
        chars = Math.max(0, chars - 2);
        topic.placeholder = text.slice(0, chars);
        delay = 22;
        if (!chars) { index = (index + 1) % list.length; phase = "type"; delay = 420; }
      }
      timer = setTimeout(step, delay);
    }
    function resume() { if (!timer && idle()) timer = setTimeout(step, 700); }

    topic.addEventListener("focus", function () {
      clearTimeout(timer); timer = 0;
      topic.placeholder = list[index];
    });
    topic.addEventListener("blur", resume);
    topic.addEventListener("input", function () { if (!topic.value) resume(); });
    topic.placeholder = "";
    timer = setTimeout(step, root.classList.contains("splash-on") ? 4600 : 2400);
  }

  /* "Start a notebook" goes back up to the form and puts the cursor in the name. */
  function startHere(links) {
    var topic = document.querySelector("[data-topic]");
    var hero = document.querySelector("[data-hero]");
    if (!topic || !hero) return;
    links.forEach(function (link) {
      link.addEventListener("click", function (event) {
        event.preventDefault();
        hero.scrollIntoView({ behavior: still ? "auto" : "smooth" });
        setTimeout(function () { topic.focus({ preventScroll: true }); }, still ? 0 : 650);
      });
    });
  }

  /* How it works plays its entrance when it scrolls into view. Picking another mode while
     it is off screen resets it, so the new steps come in when you scroll down to them. */
  function reveal(items) {
    if (!items.length) return;
    if (still || !("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }
    root.classList.add("can-reveal");
    var visible = new Map();
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        visible.set(entry.target, entry.isIntersecting);
        if (entry.isIntersecting) entry.target.classList.add("is-in");
      });
    }, { threshold: 0.2 });
    items.forEach(function (el) { seen.observe(el); });
    document.querySelectorAll("[data-mode-choice]").forEach(function (input) {
      input.addEventListener("change", function () {
        items.forEach(function (el) { if (!visible.get(el)) el.classList.remove("is-in"); });
      });
    });
  }
})();
