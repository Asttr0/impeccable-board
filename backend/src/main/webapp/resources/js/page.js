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

  // The topic never goes to the server. It is kept in this tab while the form posts
  // (kit changes reload the page) and handed to the notebook, which encrypts it.
  var TOPIC = "impeccable-board:topic";
  var topic = document.querySelector("[data-topic]");
  if (!topic) return;
  var form = topic.form;
  var saved = sessionStorage.getItem(TOPIC);
  var prompt = form.getAttribute("data-kit-prompt");
  if (saved) topic.value = saved;
  else if (prompt) topic.value = prompt;
  topic.addEventListener("input", function () { sessionStorage.setItem(TOPIC, topic.value); });

  var error = form.querySelector("[data-topic-error]");
  form.addEventListener("submit", function (event) {
    sessionStorage.setItem(TOPIC, topic.value);
    if (!event.submitter || !event.submitter.hasAttribute("data-create")) return;
    if (topic.value.trim().length < 4) {
      event.preventDefault();
      error.textContent = "Write a topic or question for your group first.";
      error.hidden = false;
      topic.focus();
      return;
    }
    event.submitter.value = "Opening notebook…";
  });
})();
