// Finishes the share links made by the server. The secret AES key is created here,
// in the browser, and only ever placed after the # of each link (never sent to a server).
(function () {
  "use strict";
  var sheet = document.querySelector("[data-ready]");
  if (!sheet) return;

  function base64url(bytes) {
    var binary = "";
    bytes.forEach(function (byte) { binary += String.fromCharCode(byte); });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  var roomId = sheet.getAttribute("data-room-id");
  var key = base64url(crypto.getRandomValues(new Uint8Array(32)));
  function link(role) {
    var cap = sheet.getAttribute("data-cap-" + role);
    return location.origin + "/r/" + roomId + "#key=" + encodeURIComponent(key) + "&cap=" + encodeURIComponent(cap);
  }

  // Hand the topic and kit to the notebook. The host's browser encrypts them on first open.
  var kitJson = sheet.getAttribute("data-kit");
  sessionStorage.setItem("impeccable-board:draft:" + roomId, JSON.stringify({
    question: (sessionStorage.getItem("impeccable-board:topic") || "").trim(),
    theme: (sessionStorage.getItem("impeccable-board:theme") || "").trim(),
    recipe: kitJson ? JSON.parse(kitJson) : null
  }));
  sessionStorage.removeItem("impeccable-board:topic");
  sessionStorage.removeItem("impeccable-board:theme");

  sheet.querySelector("[data-open]").href = link("facilitator");
  // The QR buttons (drawn by assets/plasma.js) read their link from here.
  sheet.querySelectorAll("[data-qr]").forEach(function (button) {
    button.setAttribute("data-url", link(button.getAttribute("data-qr")));
  });
  sheet.querySelectorAll("[data-copy]").forEach(function (button) {
    var label = button.querySelector("span");
    button.addEventListener("click", function () {
      navigator.clipboard.writeText(link(button.getAttribute("data-copy"))).then(function () {
        label.textContent = "Copied";
        setTimeout(function () { label.textContent = "Copy"; }, 1400);
      });
    });
  });
})();
