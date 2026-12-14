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

  // The three modes: the hackathon asks for a theme too.
  var labels = { "hackathon-sprint": "Name your session", "class-presentation": "What's the talk about?", notebook: "Name your notebook" };
  function mode() {
    var checked = form.querySelector(".modes input:checked");
    return checked ? checked.value : "hackathon-sprint";
  }
  function applyMode() {
    var current = mode();
    form.setAttribute("data-mode", current);
    if (nameLabel) nameLabel.textContent = labels[current] || "Name your session";
    if (themeRow) themeRow.hidden = current !== "hackathon-sprint";
  }
  if (!form.querySelector(".modes input:checked")) {
    var first = form.querySelector(".modes input");
    if (first) first.checked = true;
  }
  form.querySelectorAll(".modes input").forEach(function (input) { input.addEventListener("change", applyMode); });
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
