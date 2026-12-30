import React, { useLayoutEffect, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  Link2,
  List,
  RemoveFormatting,
} from "lucide-react";
import { Schema, Slice } from "prosemirror-model";
import { TextSelection, EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, undo, redo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { baseKeymap, toggleMark } from "prosemirror-commands";
import "prosemirror-view/style/prosemirror.css";
import { readInline, safeLink } from "./text";

const simple = (tag) => ({ toDOM: () => [tag, 0], parseDOM: [{ tag }] });
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: {
      content: "text*",
      attrs: { bullet: { default: false } },
      toDOM: (n) => ["div", { class: n.attrs.bullet ? "listed" : "" }, 0],
      parseDOM: [
        {
          tag: "div",
          getAttrs: (e) => ({ bullet: e.classList.contains("listed") }),
        },
      ],
    },
    text: { inline: true },
  },
  marks: {
    link: {
      attrs: { value: {} },
      inclusive: false,
      toDOM: (m) => ["a", { href: m.attrs.value }, 0],
      parseDOM: [
        {
          tag: "a[href]",
          getAttrs: (e) => {
            const value = safeLink(e.getAttribute("href"));
            return value ? { value } : false;
          },
        },
      ],
    },
    color: {
      attrs: { value: {} },
      toDOM: (m) => [
        "span",
        { "data-ink": m.attrs.value, style: "color:" + m.attrs.value },
        0,
      ],
      parseDOM: [
        {
          tag: "span[data-ink]",
          getAttrs: (e) =>
            /^#[\da-f]{6}$/i.test(e.dataset.ink)
              ? { value: e.dataset.ink }
              : false,
        },
      ],
    },
    b: simple("strong"),
    i: simple("em"),
    u: simple("u"),
  },
});
const controls = [
  [Bold, "加粗", "b"],
  [Italic, "斜体", "i"],
  [Underline, "下划线", "u"],
  [Link2, "插入链接", "link"],
  [List, "项目符号", "list"],
  [RemoveFormatting, "清除格式", "clear"],
];
function parse(value) {
  return schema.node(
    "doc",
    null,
    value.split(/\r?\n/).map((line) => {
      const bullet = line.startsWith("- "),
        nodes = [];
      readInline(bullet ? line.slice(2) : line, (text, styles) => {
        const marks = Object.keys(styles)
          .filter((k) => styles[k])
          .map((k) => schema.mark(k, { value: styles[k] }));
        nodes.push(schema.text(text, marks));
      });
      return schema.node("paragraph", { bullet }, nodes);
    }),
  );
}
// Close only the marks that changed, keeping links intact across mixed styles.
function serialize(doc) {
  const lines = [];
  doc.forEach((block) => {
    let line = block.attrs.bullet ? "- " : "",
      stack = [];
    function change(next) {
      let keep = 0;
      while (
        keep < stack.length &&
        keep < next.length &&
        stack[keep].eq(next[keep])
      )
        keep++;
      for (const m of stack.slice(keep).reverse())
        line += "[/" + m.type.name + "]";
      for (const m of next.slice(keep))
        line +=
          "[" + m.type.name + (m.attrs.value ? "=" + m.attrs.value : "") + "]";
      stack = next;
    }
    block.forEach((n) => {
      change(n.marks);
      line += n.text;
    });
    change([]);
    lines.push(line);
  });
  return lines.join("\n");
}
function blocks(state) {
  const out = [];
  const { from, to } = state.selection;
  state.doc.nodesBetween(from, to, (n, pos) => {
    if (n.isTextblock) {
      out.push({ n, pos });
      return false;
    }
  });
  return out;
}
function pressed(state) {
  const { empty, from, to, $from } = state.selection;
  let marks = state.storedMarks || $from.marks();
  if (!empty) {
    marks = null;
    state.doc.nodesBetween(from, to, (n) => {
      if (n.isText)
        marks =
          marks === null
            ? n.marks
            : marks.filter((m) => m.type.isInSet(n.marks));
    });
  }
  const keys = (marks || []).map((m) => m.type.name);
  if (blocks(state).every(({ n }) => n.attrs.bullet)) keys.push("list");
  return keys;
}
function listChange(state, tr, bullet) {
  for (const { pos } of blocks(state)) tr.setNodeMarkup(pos, null, { bullet });
  return tr;
}
const toggle = (k) =>
  toggleMark(schema.marks[k], null, {
    removeWhenPresent: false,
    includeWhitespace: true,
  });
function exitList(state, dispatch) {
  const { empty, $from } = state.selection;
  if (!empty || !$from.parent.attrs.bullet || $from.parentOffset) return false;
  dispatch(listChange(state, state.tr, false));
  return true;
}
function stateFor(value) {
  return EditorState.create({
    doc: parse(value),
    plugins: [
      history(),
      keymap({
        "Mod-z": undo,
        "Mod-y": redo,
        "Shift-Mod-z": redo,
        "Mod-b": toggle("b"),
        "Mod-i": toggle("i"),
        "Mod-u": toggle("u"),
        Backspace: exitList,
        Enter: (s, d) =>
          !s.selection.$from.parent.content.size && exitList(s, d),
        "Shift-Enter": baseKeymap.Enter,
      }),
      keymap(baseKeymap),
    ],
  });
}
function apply(view, k, value) {
  view.focus();
  const { state, dispatch } = view,
    { from, to, empty } = state.selection;
  if (["b", "i", "u"].includes(k)) return toggle(k)(state, dispatch);
  const tr = state.tr;
  if (k === "list") listChange(state, tr, !pressed(state).includes("list"));
  else if (k === "clear") {
    if (empty) tr.setStoredMarks([]);
    else tr.removeMark(from, to);
    listChange(state, tr, false);
  } else {
    if (k === "link") {
      if (empty) return alert("请先选中链接文字");
      const url = prompt(
        "请输入网址或邮箱",
        safeLink(state.doc.textBetween(from, to)) || "https://",
      );
      if (url === null) return;
      value = safeLink(url.trim());
      if (!value || value.length > 1500) return alert("请填写完整网址或邮箱");
    }
    const mark = schema.mark(k, { value });
    if (empty) tr.addStoredMark(mark);
    else tr.addMark(from, to, mark);
  }
  dispatch(tr);
}

export function FormatField({ value, onChange, rows, caret }) {
  const host = useRef(null),
    editor = useRef(null),
    last = useRef(value),
    send = useRef(onChange);
  const [active, setActive] = useState([]);
  useLayoutEffect(() => {
    send.current = onChange;
  });
  useLayoutEffect(() => {
    const view = new EditorView(host.current, {
      state: stateFor(last.current),
      attributes: {
        role: "textbox",
        "aria-label": "详细内容",
        "aria-multiline": "true",
      },
      dispatchTransaction(tr) {
        const state = this.state.apply(tr);
        this.updateState(state);
        setActive(pressed(state));
        if (tr.docChanged) {
          last.current = serialize(state.doc);
          send.current(last.current);
        }
      },
      handlePaste(view, event) {
        // Keep our own copied marks. External paste only accepts plain text.
        if (event.clipboardData?.getData("text/html").includes("data-pm-slice"))
          return false;
        const text = event.clipboardData?.getData("text/plain");
        if (!text) return true;
        const { state } = view;
        const doc = parse(text);
        if (
          !text.includes("\n") &&
          !doc.firstChild.attrs.bullet &&
          doc.textContent === text
        )
          view.dispatch(state.tr.insertText(text).scrollIntoView());
        else
          view.dispatch(
            state.tr
              .replaceSelection(
                new Slice(
                  doc.content,
                  state.selection.$from.parent.content.size ? 1 : 0,
                  state.selection.$to.parent.content.size ? 1 : 0,
                ),
              )
              .scrollIntoView(),
          );
        return true;
      },
      handleTextInput(view, from, to, text) {
        const { state } = view;
        if (
          text !== " " ||
          from !== to ||
          state.selection.$from.parent.textContent !== "-" ||
          state.selection.$from.parentOffset !== 1
        )
          return false;
        view.dispatch(listChange(state, state.tr.delete(from - 1, from), true));
        return true;
      },
    });
    editor.current = view;
    if (caret) {
      const doc = view.state.doc;
      let at = 1;
      for (let i = 0; i < caret.paragraph && i < doc.childCount - 1; i++)
        at += doc.child(i).nodeSize;
      at += Math.min(
        caret.offset,
        doc.child(Math.min(caret.paragraph, doc.childCount - 1)).content.size,
      );
      view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, at)));
      view.focus();
      requestAnimationFrame(() => {
        if (!view.isDestroyed) view.dispatch(view.state.tr.scrollIntoView());
      });
    }
    return () => view.destroy();
  }, []);
  // Moving and deleting entries can reuse the React component for a different row.
  useLayoutEffect(() => {
    if (last.current !== value) {
      last.current = value;
      editor.current.updateState(stateFor(value));
      setActive([]);
    }
  }, [value]);
  return (
    <div className="rich-field">
      详细内容
      <div className="format" role="group" aria-label="文字格式">
        {controls.map(([Icon, title, k]) => (
          <button
            type="button"
            key={k}
            title={title}
            aria-label={title}
            aria-pressed={
              k === "clear" || k === "link" ? undefined : active.includes(k)
            }
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => apply(editor.current, k)}
          >
            <Icon />
          </button>
        ))}
        <input
          type="color"
          aria-label="文字颜色"
          title="文字颜色"
          defaultValue="#005375"
          onChange={(e) => apply(editor.current, "color", e.target.value)}
        />
      </div>
      <div ref={host} style={{ "--rows": rows }} />
    </div>
  );
}
