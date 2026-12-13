// Entry for room.xhtml, loaded as assets/room.js?v=<deploy stamp>. It only holds the styles
// (assets/room.css) and loads the canvas island as a hashed chunk, so no other chunk ever
// imports room.js back and every deploy gets fresh URLs even through a caching proxy.
import "@excalidraw/excalidraw/index.css";
import "./room.css";
import "@fontsource/lobster-two/400.css";
import "@fontsource/lobster-two/700.css";
import "@fontsource/lobster-two/400-italic.css";
import "@fontsource/lobster-two/700-italic.css";
import "./sprint.css";
// stage.css (plasma + glint buttons) ships as assets/plasma.css, linked by room.xhtml.

void import("./canvas");
