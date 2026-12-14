// Entry for room.xhtml, loaded as assets/room.js?v=<deploy stamp>. It only holds the styles
// (assets/room.css) and loads the canvas island as a hashed chunk, so no other chunk ever
// imports room.js back and every deploy gets fresh URLs even through a caching proxy.
import "@excalidraw/excalidraw/index.css";
import "@fontsource-variable/playfair-display/wght.css";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "./room.css";
import "./sprint.css";
// stage.css (plasma + glint buttons) ships as assets/plasma.css, linked by room.xhtml.

void import("./canvas");
