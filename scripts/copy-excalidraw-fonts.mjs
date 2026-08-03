import { cpSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const source = resolve("node_modules/@excalidraw/excalidraw/dist/prod/fonts");
const destination = resolve("public/fonts");
mkdirSync(destination, { recursive: true });
cpSync(source, destination, { recursive: true, force: true });
