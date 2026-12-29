import React, { useLayoutEffect, useState, useRef } from "react";
import { Pencil } from "lucide-react";
import schools from "./schools.json" with { type: "json" };
export const W = 794,
  H = 1123;
export const badge = (name) =>
  schools[name] ? "badges/" + schools[name].id + ".png" : "";
import wordmarks from "./wordmarks.json" with { type: "json" };
import { prepareWordmark } from "./wordmark";
export function Wordmark({ person }) {
  const name = person.school;
  const school = schools[name];
  const path = wordmarks[name]?.file;
  if (person.mode === "hide") return null;
  const original =
    person.mode !== "crest" &&
    (person.wordmark || (path && "wordmarks/" + path));
  if (!original && !school) return null;
  const mark = original && !person.wordmark ? wordmarks[name] : null;
  return (
    <div
      className="school"
      style={{
        order: person.position === "left" ? -1 : 0,
        "--factor": (person.scale || 100) / 100,
      }}
    >
      <img
        key={original || badge(name)}
        className={original ? "wordmark" : "crest"}
        data-reverse={mark?.reverse}
        data-crest-width={mark?.crestWidth}
        onLoad={
          mark?.reverse ? (e) => prepareWordmark(e.currentTarget) : undefined
        }
        src={original || badge(name)}
        alt={name || "校名横标"}
      />
    </div>
  );
}
import { Rich } from "./text";
function Content({ data, edit }) {
  let { person: p, sections } = data;
  function block(index, content) {
    return (
      <section data-block={index} key={index} onClick={() => edit?.(index)}>
        {edit && (
          <button className="edit">
            <Pencil size={14} />
            编辑
          </button>
        )}
        {content}
      </section>
    );
  }
  return (
    <>
      {block(
        -1,
        <div className="profile unit">
          {p.photo && <img className="photo" src={p.photo} />}
          <div className="identity">
            <strong>{p.name}</strong>
            <div>
              <Rich text={p.info} />
            </div>
          </div>
          <Wordmark person={p} />
        </div>,
      )}
      {sections.map(
        (s, i) =>
          !s.hidden &&
          block(
            i,
            <>
              <h3 className="unit keep">{s.title}</h3>
              {s.items.map((r, j) => (
                <React.Fragment key={j}>
                  {(r.title || r.date || r.sub || r.city) && (
                    <div className={"unit entry " + (r.body ? "keep" : "")}>
                      <div className="pair">
                        <div>
                          <b>
                            <Rich text={r.title} />
                          </b>
                          {s.type === "edu" &&
                            (r.tags ?? schools[r.title]?.tags)?.map((t) => (
                              <span key={t} className="tag">
                                {t}
                              </span>
                            ))}
                        </div>
                        <div>{r.date}</div>
                      </div>
                      <div className="pair">
                        <div>
                          <Rich text={r.sub} />
                        </div>
                        <div>{r.city}</div>
                      </div>
                    </div>
                  )}
                  {r.body &&
                    r.body.split("\n").map((l, k) => (
                      <div
                        className={
                          "unit line " + (l.startsWith("- ") ? "bullet" : "")
                        }
                        key={k}
                      >
                        {l.startsWith("- ") && <span>•</span>}
                        <Rich text={l.replace(/^- /, "") || " "} />
                      </div>
                    ))}
                </React.Fragment>
              ))}
            </>,
          ),
      )}
    </>
  );
}
const Body = React.memo(
  Content,
  (a, b) =>
    a.data.person === b.data.person &&
    a.data.sections === b.data.sections &&
    a.edit === b.edit,
);
function paginate(el, max) {
  const top = el.getBoundingClientRect().top,
    starts = [0];
  let start = 0;
  const next = (y) => {
    if (y > start + 0.1) {
      starts.push(y);
      start = y;
    }
  };
  const blocks = [...el.querySelectorAll(".unit")];
  blocks.forEach((b, i) => {
    const rect = b.getBoundingClientRect(),
      y = rect.top - top,
      h = rect.height;
    let end = rect.bottom - top;
    for (
      let k = i;
      blocks[k]?.classList.contains("keep") && blocks[k + 1];
      k++
    ) {
      const following = blocks[k + 1].getBoundingClientRect().bottom - top;
      if (following - y > max) {
        end =
          blocks[k + 1].getBoundingClientRect().top -
          top +
          parseFloat(getComputedStyle(blocks[k + 1]).lineHeight);
        break;
      }
      end = following;
    }
    if (
      end - start > max &&
      (h <= max || !blocks[i - 1]?.classList.contains("keep"))
    )
      next(y);
    const line = parseFloat(getComputedStyle(b).lineHeight);
    while (y + h - start > max + 0.1)
      next(y + Math.floor((start + max - y) / line) * line);
  });
  return starts;
}
export default function Paper({ data, edit, zoom, onCount, onUsage }) {
  const ref = useRef(),
    [starts, set] = useState([0]);
  const { color, size, line, gap, pad } = data.style;
  useLayoutEffect(() => {
    const el = ref.current;
    function layout() {
      let a = paginate(el, H - 2 * pad);
      set((old) =>
        old.length === a.length && old.every((x, i) => x === a[i]) ? old : a,
      );
      onUsage(
        Math.ceil((el.getBoundingClientRect().height / (H - 2 * pad)) * 100),
      );
      onCount(a.length);
    }
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(el);
    return () => observer.disconnect();
  }, [
    data.person,
    data.sections,
    pad,
    gap,
    size,
    line,
    data.style.nameSize,
    data.style.heading,
  ]);
  return (
    <div
      className="pages"
      style={{
        "--name": data.style.nameSize + "px",
        "--heading": data.style.heading + "px",
        "--theme": color,
        "--gap": gap + "px",
        "--pad": pad + "px",
        fontSize: size,
        lineHeight: line,
        width: W * zoom,
      }}
    >
      <div ref={ref} className="measure">
        <Body data={data} />
      </div>
      {starts.map((y, i) => (
        <div key={i} className="sheet" style={{ height: H * zoom }}>
          <article data-y={y} style={{ transform: "scale(" + zoom + ")" }}>
            <div
              className="crop"
              style={{ height: (starts[i + 1] ?? y + H - 2 * pad) - y }}
            >
              <div
                className="content"
                style={{ transform: "translateY(-" + y + "px)" }}
              >
                <Body data={data} edit={edit} />
              </div>
            </div>
          </article>
        </div>
      ))}
    </div>
  );
}
