import { experienceDate } from "./experience-date.js";
import React, { useLayoutEffect, useState, useRef } from "react";
import { Pencil } from "lucide-react";
import schools from "./schools.json" with { type: "json" };
export const W = 794,
  H = 1123;
import wordmarks from "./wordmarks.json" with { type: "json" };
import { SchoolLogo } from "./SchoolLogo";
export function Wordmark({ person }) {
  const name = person.school;
  const school = schools[name];
  const path = wordmarks[name]?.file;
  if (person.mode === "hide") return null;
  const original =
    person.mode !== "crest" &&
    (person.wordmark || (path && "wordmarks/" + path));
  if (!original && !school) return null;

  return (
    <div
      className="school"
      style={{
        order: person.position === "left" ? -1 : 0,
        "--factor": (person.scale || 100) / 100,
      }}
    >
      {original && person.wordmark ? (
        <img className="wordmark" src={original} alt={name || "校名横标"} />
      ) : (
        <SchoolLogo name={name} combined={!!original} />
      )}
    </div>
  );
}
import { Rich, ResumeLine } from "./text";
function Contacts({ info }) {
  return info.split("\n").map((line, i) => (
    <div className="contacts" key={i}>
      {line
        .split(/\s*[|｜]\s*/)
        .filter(Boolean)
        .map((item, j) => (
          <span key={j}>
            <Rich text={item.trim()} />
          </span>
        ))}
    </div>
  ));
}
function Content({ data, edit }) {
  let { person: p, sections } = data;
  const clickTimer = useRef();
  React.useEffect(() => () => clearTimeout(clickTimer.current), [edit, data]);
  function activate(e, index) {
    if (!edit) return;
    clearTimeout(clickTimer.current);
    const item = e.target.closest("[data-item]")?.dataset.item;
    const line = e.target.closest("[data-paragraph]");
    if (!line || !e.detail || e.nativeEvent.pointerType === "touch")
      return edit(index, item);
    if (e.detail === 1) {
      clickTimer.current = setTimeout(() => edit(index, item), 225);
      return;
    }
    const pos = document.caretPositionFromPoint?.(e.clientX, e.clientY);
    const caret = pos
      ? null
      : document.caretRangeFromPoint?.(e.clientX, e.clientY);
    const node = pos?.offsetNode || caret?.startContainer;
    let offset = 0;
    if (node && line.contains(node)) {
      const range = document.createRange();
      range.selectNodeContents(line);
      range.setEnd(node, pos?.offset ?? caret.startOffset);
      offset = range.toString().length;
    }
    edit(index, item, { paragraph: Number(line.dataset.paragraph), offset });
  }
  function block(index, content) {
    return (
      <section
        data-block={index}
        key={index}
        onClick={(e) => activate(e, index)}
      >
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
            {data.style.preset ? (
              <Contacts info={p.info} />
            ) : (
              <div>
                <Rich text={p.info} />
              </div>
            )}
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
                    <div
                      data-item={j}
                      className={"unit entry " + (r.body ? "keep" : "")}
                    >
                      <div className="pair">
                        <div>
                          <b>
                            <Rich
                              text={r.title}
                              projectLabel={s.type === "project"}
                            />
                          </b>
                          {s.type === "edu" &&
                            (r.tags ?? schools[r.title]?.tags)?.map((t) => (
                              <span key={t} className="tag">
                                {t}
                              </span>
                            ))}
                        </div>
                        <div>{experienceDate(s.type, r.date)}</div>
                      </div>
                      <div className="pair">
                        <div>
                          <Rich
                            text={r.sub}
                            projectLabel={s.type === "project"}
                          />
                        </div>
                        <div>{r.city}</div>
                      </div>
                    </div>
                  )}
                  {r.body &&
                    r.body
                      .split("\n")
                      .map((l, k) => (
                        <ResumeLine
                          item={j}
                          paragraph={k}
                          className={
                            j && !k && !(r.title || r.date || r.sub || r.city)
                              ? "unit line new-item"
                              : "unit line"
                          }
                          key={k}
                          line={l}
                        />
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
    a.data.style.preset === b.data.style.preset &&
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
// Break long paragraphs only between full lines. A heading follows its
// entry and at least two body lines when the paragraph needs splitting.
function paginateText(el, max) {
  const top = el.getBoundingClientRect().top;
  const units = Array.from(el.querySelectorAll(".unit"), (node) => {
    const box = node.getBoundingClientRect();
    const line = parseFloat(getComputedStyle(node).lineHeight);
    const split = node.classList.contains("line");
    return {
      y: box.top - top,
      end: box.bottom - top,
      line,
      split,
      keep:
        node.classList.contains("keep") || (split && !node.textContent.trim()),
      rows: Math.round(box.height / line),
    };
  });
  const starts = [0];
  const page = () => starts.at(-1);
  function cut(y) {
    if (y > page() + 0.1) starts.push(y);
  }
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    let j = i;
    while (units[j].keep && j + 1 < units.length) j++;
    const last = units[j];
    const minimum =
      last.split && last.rows >= 4 ? last.y + 2 * last.line : last.end;
    if (minimum > page() + max + 0.1 && minimum - u.y <= max) cut(u.y);
    if (u.end <= page() + max + 0.1) continue;
    if (!u.split) {
      if (u.end - u.y <= max) cut(u.y);
      else {
        cut(u.y);
        while (u.end > page() + max + 0.1)
          cut(page() + Math.max(1, Math.floor(max / u.line)) * u.line);
      }
      continue;
    }
    // Use the rendered advance to avoid accumulating fractional CSS rounding.
    const advance = (u.end - u.y) / u.rows;
    let row = 0;
    while (u.end > page() + max + 0.1) {
      let n = Math.floor((page() + max - u.y + 0.1) / advance);
      if (u.rows - n === 1) n--;
      if (n - row < 2 && u.y > page() + 0.1) {
        cut(u.y);
        continue;
      }
      if (n <= row || n >= u.rows) break;
      cut(u.y + n * advance);
      row = n;
    }
  }
  return starts;
}
export default function Paper({ data, edit, zoom, onCount, onUsage }) {
  const ref = useRef(),
    [starts, set] = useState([0]);
  const { color, size, line, gap, pad } = data.style;
  useLayoutEffect(() => {
    const el = ref.current;
    function layout() {
      let a = (data.style.preset ? paginateText : paginate)(el, H - 2 * pad);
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
    document.fonts.addEventListener("loadingdone", layout);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", layout);
    };
  }, [data.person, data.sections, data.style]);
  return (
    <div
      className="pages"
      data-font={data.style.preset ? data.style.font : undefined}
      style={{
        ...(data.style.preset && {
          "--title-size": data.style.titleSize + "px",
          "--date-size": data.style.dateSize + "px",
          "--header-gap": data.style.headerGap + "px",
          "--photo": data.style.photoWidth + "px",
          "--photo-order": data.style.photoPosition === "right" ? 1 : -1,
          "--entry-gap": data.style.entryGap + "px",
          "--item-gap": data.style.itemGap + "px",
        }),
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
