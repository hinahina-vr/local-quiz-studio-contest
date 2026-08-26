import { copyFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const sourceRoot = path.join(root, "public");
const destinationRoot = path.join(root, "dist");

async function copyDirectory(source, destination, atRoot = false) {
  await mkdir(destination, { recursive: true });
  const entries = await readdir(source, { withFileTypes: true });
  for (const entry of entries) {
    // The browser runtime is self-authored. Never publish stale vendored code,
    // even if an old local checkout happens to retain an empty vendor folder.
    if (atRoot && entry.name === "vendor") continue;
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) await copyDirectory(from, to);
    else if (entry.isFile()) await copyFile(from, to);
  }
}

await copyDirectory(sourceRoot, destinationRoot, true);
