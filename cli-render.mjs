import { build } from "esbuild";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url));
export async function render(data, pdf, preview) {
  const bundle = await build({
    absWorkingDir: root,
    entryPoints: ["cli-render.jsx"],
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const browser = await chromium
    .launch({ channel: "chrome" })
    .catch(() => chromium.launch());
  try {
    const page = await browser.newPage();
    // All requests are fulfilled in memory or from packaged assets. No HTTP listener.
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== "https://jianli.invalid") return route.abort();
      const path = url.pathname.slice(1);
      if (!path)
        return route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><meta charset="utf-8"><div id="root"></div>',
        });
      if (
        !/^(?:(?:crests|wordmarks)\/)?[\w-]+\.(?:ttf|woff2|jpg|jpeg|png|webp|svg)$/i.test(
          path,
        )
      )
        return route.abort();
      return route.fulfill({ path: join(root, "public", path) });
    });
    await page.goto("https://jianli.invalid/");
    for (const name of [
      "sans.css",
      "style.css",
      "workspace.css",
      "studio.css",
      "typography.css",
    ])
      await page.addStyleTag({ path: join(root, name) });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const { base64, ...result } = await page.evaluate(
      (input) => window.renderResume(input),
      { data, pdf },
    );
    if (preview) {
      if (preview.start > result.pages) throw Error("预览页超出范围");
      result.start = preview.start;
      result.images = [];
      const sheets = page.locator(".sheet");
      for (
        let i = preview.start - 1;
        i < Math.min(result.pages, preview.start - 1 + preview.count);
        i++
      ) {
        result.images.push(
          (
            await sheets
              .nth(i)
              .screenshot({ type: "png", animations: "disabled" })
          ).toString("base64"),
        );
      }
    }
    return { ...result, bytes: base64 ? Buffer.from(base64, "base64") : null };
  } finally {
    await browser.close();
  }
}
