import React from "react";
import layout from "./logo-layout.json" with { type: "json" };
import wordmarks from "./wordmarks.json" with { type: "json" };
import schools from "./schools.json" with { type: "json" };
import { prepareWordmark } from "./wordmark";

// Source rectangles in natural pixels. Use the same frame for HTML and PDF.
function Part({ src, mark, box, width, height, alt }) {
  const [w, h] = layout[src];
  const [x, y, cw, ch] = box;
  const fit = Math.min(width / cw, height / ch);
  const size = (n) => "calc(" + n * fit + "px * var(--factor, 1))";
  return (
    <span
      style={{
        display: "block",
        position: "relative",
        overflow: "hidden",
        flex: "none",
        width: size(cw),
        height: size(ch),
      }}
    >
      <img
        className={mark ? "wordmark" : "crest"}
        alt={alt}
        src={src}
        data-crop={box.join(",")}
        data-reverse={mark?.reverse}
        data-crest-width={mark?.crestWidth}
        onLoad={
          mark?.reverse ? (e) => prepareWordmark(e.currentTarget) : undefined
        }
        style={{
          position: "absolute",
          width: (w / cw) * 100 + "%",
          height: (h / ch) * 100 + "%",
          maxWidth: "none",
          maxHeight: "none",
          left: (-x / cw) * 100 + "%",
          top: (-y / ch) * 100 + "%",
          borderRadius: 0,
          margin: 0,
        }}
      />
    </span>
  );
}

export function SchoolLogo({ name, combined = false, icon = 0 }) {
  const badge = "badges/" + schools[name]?.id + ".png";
  // Some badge files contain a whole lockup. Prefer its higher-resolution original.
  const mark = (combined || layout[badge]) && wordmarks[name];
  const src = mark ? "wordmarks/" + mark.file : badge;
  const [, , crest, lettering] = layout[src] || [];
  if (!layout[src])
    return (
      <img
        className={icon ? undefined : "crest"}
        src={src}
        alt={icon ? "" : name}
      />
    );
  return (
    <React.Fragment key={src}>
      {mark && !crest && <img className="crest" src={badge} alt={name} />}
      {crest && (
        <Part
          src={src}
          mark={mark}
          box={crest}
          width={icon || 70}
          height={icon || 60}
          alt={icon ? "" : name}
        />
      )}
      {lettering && (combined || !crest) && (
        <Part
          src={src}
          mark={mark}
          box={lettering}
          width={icon || (crest || mark ? 157 : 220)}
          height={icon || 52}
          alt={crest || mark || icon ? "" : name}
        />
      )}
    </React.Fragment>
  );
}
