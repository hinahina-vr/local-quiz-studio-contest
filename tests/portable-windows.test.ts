import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const read = (file: string) => readFile(resolve(root, file), "utf8");

describe("Windows portable distribution", () => {
  it("builds a beginner-facing ZIP from the tested production output", async () => {
    const [manifestText, script, readme] = await Promise.all([
      read("package.json"),
      read("scripts/build-portable-windows.ps1"),
      read("portable/windows/README-PORTABLE.txt"),
    ]);
    const manifest = JSON.parse(manifestText);

    expect(manifest.scripts["build:portable:windows"]).toContain("build-portable-windows.ps1");
    expect(script).toContain("npm.cmd run build:cloudflare");
    expect(script).toContain("Compress-Archive");
    expect(script).toContain('"Quiz ZEN Academy.exe"');
    expect(readme).toContain("インストール、Node.js、コマンド入力は不要です");
    expect(readme).toContain("http://127.0.0.1:57421");
  });

  it("binds only to loopback and prevents filesystem traversal", async () => {
    const source = await read("portable/windows/QuizZenLauncher.cs");

    expect(source).toContain("new TcpListener(IPAddress.Loopback, port)");
    expect(source).not.toContain("IPAddress.Any");
    expect(source).toContain('const string AppUrl = "http://127.0.0.1:57421/"');
    expect(source).toContain('HasArgument(args, "--headless")');
    expect(source).toContain("filePath.StartsWith(rootPrefix, StringComparison.OrdinalIgnoreCase)");
    expect(source).toContain('method != "GET" && !headOnly');
    expect(source).toContain('Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app")');
  });

  it("reuses the distribution security headers", async () => {
    const [source, headers] = await Promise.all([
      read("portable/windows/QuizZenLauncher.cs"),
      read("public/_headers"),
    ]);

    expect(source).toContain('LoadSecurityHeaders(Path.Combine(this.rootDirectory, "_headers"))');
    expect(headers).toContain("Content-Security-Policy:");
    expect(headers).toContain("X-Content-Type-Options: nosniff");
  });
});
