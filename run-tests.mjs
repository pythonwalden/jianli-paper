import { preview } from "vite";
import { spawn } from "node:child_process";
const server = await preview({
  preview: { host: "127.0.0.1", port: 0, open: false },
});
const base = "http://127.0.0.1:" + server.httpServer.address().port + "/";
try {
  for (const file of [
    "workspace-test.mjs",
    "roles-test.mjs",
    "original-test.mjs",
    "catalog-test.mjs",
    "studio-test.mjs",
    "cli-test.mjs",
    "mcp-test.mjs",
    "typography-test.mjs",
    "sync-test.mjs",
    "smoke.mjs",
    "theme-test.mjs",
    "logos-test.mjs",
    "folder-test.mjs",
    "save-test.mjs",
    "workflow-test.mjs",
    "edge-test.mjs",
  ]) {
    console.log("Testing", file);
    await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [file, base], {
        stdio: "inherit",
        windowsHide: true,
      });
      child.on("error", reject);
      child.on("exit", (code) =>
        code === 0 ? resolve() : reject(Error(file + " failed")),
      );
    });
  }
} finally {
  server.httpServer.close();
}
