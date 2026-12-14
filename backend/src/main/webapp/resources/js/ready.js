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

  // The links only live in this tab. They are kept in sessionStorage so that coming
  // Back from the board shows the same links (same key) instead of an empty page.
  var STORE = "impeccable-board:ready-links";
  var missing = document.querySelector("[data-ready-missing]");
  var roomId = sheet.getAttribute("data-room-id");
  var caps = {};
  var key;
  var kitId = "";
  // The page's colours follow the mode (assets/plasma.js reads <html data-stage>).
  var STAGES = { "hackathon-sprint": "hackathon", "class-presentation": "presentation", "notebook": "notebook" };
  function stage(id) { document.documentElement.setAttribute("data-stage", STAGES[id] || "hackathon"); }
  if (roomId) {
    ["facilitator", "editor", "viewer"].forEach(function (role) { caps[role] = sheet.getAttribute("data-cap-" + role); });
    key = base64url(crypto.getRandomValues(new Uint8Array(32)));
    // Hand the topic and kit to the notebook. The host's browser encrypts them on first open.
    var kitJson = sheet.getAttribute("data-kit");
    try { kitId = kitJson ? (JSON.parse(kitJson).id || "") : ""; } catch (e) { kitId = ""; }
    sessionStorage.setItem("impeccable-board:draft:" + roomId, JSON.stringify({
      question: (sessionStorage.getItem("impeccable-board:topic") || "").trim(),
      theme: (sessionStorage.getItem("impeccable-board:theme") || "").trim(),
      recipe: kitJson ? JSON.parse(kitJson) : null
    }));
    sessionStorage.removeItem("impeccable-board:topic");
    sessionStorage.removeItem("impeccable-board:theme");
    try { sessionStorage.setItem(STORE, JSON.stringify({ roomId: roomId, caps: caps, key: key, kit: kitId })); } catch (e) {}
  } else {
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(STORE) || "null"); } catch (e) {}
    if (!saved || !saved.roomId || !saved.key || !saved.caps) return;
    roomId = saved.roomId;
    caps = saved.caps;
    key = saved.key;
    kitId = saved.kit || "";
    sheet.classList.remove("is-hidden");
    if (missing) missing.classList.add("is-hidden");
  }

  stage(kitId);

  function link(role) {
    return location.origin + "/r/" + roomId + "#key=" + encodeURIComponent(key) + "&cap=" + encodeURIComponent(caps[role]);
  }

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
