import { copyFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
await copyFile(path.join(root, "index.html"), path.join(root, "dist/index.html"));
