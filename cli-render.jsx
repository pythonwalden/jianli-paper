import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import Paper from "./Paper";
import { audit } from "./Audit";
import { resolveTheme, palette } from "./themes";
import { download } from "./pdf";
import { missing } from "./text";

window.renderResume = async ({ data, pdf }) => {
  const theme = resolveTheme(data.style);
  const colors = theme ? palette(theme) : null;
  const root = createRoot(document.querySelector("#root"));
  function draw() {
    flushSync(() =>
      root.render(
        <div
          className={theme ? "themed" : "standard"}
          style={
            colors
              ? {
                  "--accent": colors.ink,
                  "--band": colors.band,
                  "--tag": colors.tag,
                  "--stripe": colors.accent,
                }
              : {}
          }
        >
          <Paper data={data} zoom={1} onCount={() => {}} onUsage={() => {}} />
        </div>,
      ),
    );
  }
  draw();
  await Promise.all(
    [...document.querySelectorAll(".measure img")].map((img) =>
      img.decode().catch(() => {}),
    ),
  );
  await document.fonts.ready;
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  const pages = document.querySelectorAll("article[data-y]").length;
  const result = { pages, issues: audit(data, pages) };
  if (pdf) {
    const blob = await download("resume.pdf", null, null, { returnBlob: true });
    const url = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
    result.base64 = url.split(",")[1];
    result.missing = missing(
      document.querySelector(".measure").textContent,
      data.style.font,
    );
  }
  return result;
};
