// Small progressive enhancements for the Faces pages. No framework: the pages work
// as plain HTML forms, and this script only adds what must stay in the browser.
(function () {
  "use strict";
  document.documentElement.classList.add("has-js");

  // Kit menu and kit file: submit the Faces form as soon as they change.
  document.querySelectorAll("[data-autosubmit]").forEach(function (field) {
    field.addEventListener("change", function () {
      // Kits are tiny; don't upload a big file only to be told so.
      if (field.files && field.files[0] && field.files[0].size > 64 * 1024) {
        field.value = "";
        alertKit("Kit files must be smaller than 64 KB.");
        return;
      }
      var button = document.getElementById(field.getAttribute("data-autosubmit"));
      if (button && field.form) field.form.requestSubmit(button);
    });
  });

  function alertKit(message) {
    var box = document.querySelector("[data-kit-error]");
    if (!box) return;
    box.textContent = message;
    box.hidden = false;
  }

  // The session name and theme never go to the server. They are kept in this tab while
  // the form posts and handed to the board, which encrypts them.
  var TOPIC = "impeccable-board:topic";
  var THEME = "impeccable-board:theme";
  var topic = document.querySelector("[data-topic]");
  if (!topic) return;
  var form = topic.form;
  var theme = form.querySelector("[data-theme]");
  var themeRow = form.querySelector("[data-theme-row]");
  var nameLabel = form.querySelector("[data-name-label]");
  var saved = sessionStorage.getItem(TOPIC);
  if (saved) topic.value = saved;
  if (theme) theme.value = sessionStorage.getItem(THEME) || "";
  topic.addEventListener("input", function () { sessionStorage.setItem(TOPIC, topic.value); });
  if (theme) theme.addEventListener("input", function () { sessionStorage.setItem(THEME, theme.value); });
  // Enter starts the session instead of adding a line to the name.
  topic.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (theme && !themeRow.hidden) theme.focus();
      else form.querySelector("[data-create]").click();
    }
  });

  // The three modes: radio cards whose choice is copied into the Faces field (#mode).
  // The hackathon asks for a theme too. <html data-stage> lets the background follow the mode.
  var labels = { "hackathon-sprint": "Name your session", "class-presentation": "What's the talk about?", notebook: "Name your notebook" };
  var STAGES = { "hackathon-sprint": "hackathon", "class-presentation": "presentation", notebook: "notebook" };
  var field = form.querySelector("[data-mode-field]");
  var choices = form.querySelectorAll("[data-mode-choice]");
  function mode() {
    return (field && field.value) || "hackathon-sprint";
  }
  function applyMode() {
    var current = mode();
    form.setAttribute("data-mode", current);
    stage(STAGES[current] || "hackathon");
    if (nameLabel) nameLabel.textContent = labels[current] || "Name your session";
    if (themeRow) themeRow.hidden = current !== "hackathon-sprint";
  }
  // The background changes look while it is dimmed (hero.css), not before.
  var staged = false, stageTimer = 0;
  function stage(look) {
    clearTimeout(stageTimer);
    var set = function () { document.documentElement.setAttribute("data-stage", look); };
    if (!staged || window.matchMedia("(prefers-reduced-motion: reduce)").matches) set();
    else stageTimer = setTimeout(set, 220);
    staged = true;
  }
  if (field && !STAGES[field.value]) field.value = "hackathon-sprint";
  choices.forEach(function (input) {
    input.checked = input.value === mode();
    input.addEventListener("change", function () {
      if (!input.checked || !field) return;
      field.value = input.value;
      applyMode();
    });
  });
  applyMode();

  var error = form.querySelector("[data-topic-error]");
  function fail(message, field) {
    error.textContent = message;
    error.hidden = false;
    field.focus();
  }
  form.addEventListener("submit", function (event) {
    sessionStorage.setItem(TOPIC, topic.value);
    if (theme) sessionStorage.setItem(THEME, theme.value);
    if (!event.submitter || !event.submitter.hasAttribute("data-create")) return;
    if (topic.value.trim().length < 2) {
      event.preventDefault();
      return fail("Give it a name first.", topic);
    }
    if (mode() === "hackathon-sprint" && theme && theme.value.trim().length < 2) {
      event.preventDefault();
      return fail("Pick a theme for the sprint.", theme);
    }
    event.submitter.value = "Opening…";
  });
})();
