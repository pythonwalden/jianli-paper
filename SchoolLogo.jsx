import React from "react";
import crests from "./crests.json" with { type: "json" };
import layout from "./logo-layout.json" with { type: "json" };
import wordmarks from "./wordmarks.json" with { type: "json" };
import schools from "./schools.json" with { type: "json" };
import { prepareWordmark } from "./wordmark";

// Source rectangles in natural pixels. Use the same frame for HTML and PDF.
function Part({ src, mark, box, width, height, alt }) {
  const [w, h] = layout[src] || [480, 480];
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
  const id = schools[name].id;
  const [badge, index] = crests[id];
  if (icon)
    return (
      <span
        aria-hidden="true"
        style={{
          display: "block",
          flex: "none",
          width: icon,
          height: icon,
          backgroundImage: "url(" + crests.sheet + ")",
          backgroundSize: icon * 12 + "px",
          backgroundPosition:
            -(index % 12) * icon +
            "px " +
            -Math.floor(index / 12) * icon +
            "px",
        }}
      />
    );
  const mark = combined && wordmarks[name];
  const src = mark && "wordmarks/" + mark.file;
  // The two art schools supply lettering only.
  const textOnly = layout["badges/" + id + ".png"]?.[3];
  if (textOnly)
    return (
      <Part
        src={badge}
        box={textOnly.map((n) => 2 * n)}
        width={220}
        height={52}
        alt={name}
      />
    );
  return (
    <>
      <img className="crest" alt={name} src={badge} fetchPriority="high" />
      {mark && (
        <Part
          key={src}
          src={src}
          mark={mark}
          box={layout[src][3]}
          width={157}
          height={52}
          alt=""
        />
      )}
    </>
  );
}
