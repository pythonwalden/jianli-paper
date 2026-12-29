import React, { useEffect } from "react";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function sparkle(e) {
  const el = e.currentTarget;
  if (reduced() || el.querySelector("em")) return;
  for (let i = 0; i < 10; i++) {
    const star = document.createElement("em"),
      angle = (i * Math.PI) / 5;
    star.textContent = i % 2 ? "✦" : "★";
    const x = Math.cos(angle),
      y = Math.sin(angle);
    star.style.left = 50 + x * 43 + "%";
    star.style.top = 50 + y * 43 + "%";
    star.setAttribute("aria-hidden", "true");
    el.append(star);
    star.animate(
      [
        { opacity: 1, transform: "translate(-50%,-50%) scale(.4)" },
        { opacity: 1, offset: 0.45 },
        {
          opacity: 0,
          transform:
            "translate(-50%,-50%) translate(" +
            x * 28 +
            "px," +
            y * 24 +
            "px) rotate(65deg)",
        },
      ],
      { duration: 550 + i * 33, easing: "ease-out" },
    ).onfinish = () => star.remove();
  }
}
export function Portrait() {
  function tilt(e) {
    if (reduced() || e.pointerType !== "mouse") return;
    const el = e.currentTarget,
      box = el.getBoundingClientRect();
    el.style.setProperty(
      "--rx",
      22 * (0.5 - (e.clientY - box.top) / box.height) + "deg",
    );
    el.style.setProperty(
      "--ry",
      22 * ((e.clientX - box.left) / box.width - 0.5) + "deg",
    );
  }
  return (
    <button
      className="portrait"
      aria-label="点亮星星"
      title="点亮星星"
      onClick={sparkle}
      onPointerMove={tilt}
      onPointerLeave={(e) => {
        e.currentTarget.style.removeProperty("--rx");
        e.currentTarget.style.removeProperty("--ry");
      }}
    >
      <img src="walden.jpg" alt="" />
    </button>
  );
}

export function Flight() {
  return (
    <svg className="flight" viewBox="0 0 102 74" aria-hidden="true">
      <path
        d="M0 65C48 69 46 24 24 38S44 84 70 28"
        fill="none"
        stroke="#b6d7fa"
        strokeWidth="1.2"
        strokeDasharray="3 4"
      />
      <g
        className="plane"
        strokeLinejoin="round"
        stroke="#172f57"
        strokeWidth="1.3"
      >
        <path fill="#e2ecff" d="M32 27 87 10 66 56 54 41 43 46 44 34Z" />
        <path fill="#89a6ed" d="m44 34 43-24-35 28-9 8Z" />
        <path fill="#fff" d="M32 27 87 10 44 34Z" />
        <path fill="#f6faff" d="m52 38 35-28-21 46Z" />
        <path fill="#9ab7e3" d="m52 38 2 3-11 5Z" />
      </g>
      <path
        fill="#ffd57b"
        d="m23 10 2.5 5.3 6 .7-4.4 4.2 1.1 5.6-5.2-2.9-5.3 2.9 1.2-5.6-4.4-4.2 6-.7Z M87 41l1.7 5.3L94 48l-5.3 1.7L87 55l-1.7-5.3L80 48l5.3-1.7Z"
      />
      <path
        fill="#fff"
        d="m53 4 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z M47 57l1.5 4.5L53 63l-4.5 1.5L47 69l-1.5-4.5L41 63l4.5-1.5Z"
      />
    </svg>
  );
}

// Paper repeats its content behind each page crop. Only visible copies count.
export function useOutline(canvas, data, count, zoom, preview, drawer) {
  useEffect(() => {
    const area = canvas.current,
      main = area.closest("main"),
      left = main.querySelector(".left");
    if (preview) return;
    const rows = [...left.querySelectorAll("[data-row]")];
    let frame, active, hovered;
    function mark() {
      const id = hovered ?? active;
      for (const row of rows)
        row.classList.toggle("current", row.dataset.row === id);
      for (const s of area.querySelectorAll("article [data-block]"))
        s.classList.toggle("linked", s.dataset.block === hovered);
    }
    function track() {
      frame = 0;
      const edge = area.getBoundingClientRect().top + 74;
      let id;
      for (const page of area.querySelectorAll("article .crop")) {
        const crop = page.getBoundingClientRect();
        if (crop.top > edge && id !== undefined) break;
        for (const s of page.querySelectorAll("[data-block]")) {
          const rect = s.getBoundingClientRect();
          if (rect.bottom <= crop.top || rect.top >= crop.bottom) continue;
          if (id === undefined || rect.top <= edge) id = s.dataset.block;
        }
      }
      active = id;
      mark();
    }
    function queue() {
      if (!frame) frame = requestAnimationFrame(track);
    }
    function over(e) {
      const row = e.target.closest("[data-row]"),
        block = e.target.closest("article [data-block]");
      const next = row?.dataset.row ?? block?.dataset.block;
      if (next === hovered) return;
      hovered = next;
      mark();
    }
    function leave() {
      hovered = undefined;
      mark();
    }
    const resize = new ResizeObserver(queue);
    resize.observe(area.querySelector(".measure"));
    area.addEventListener("scroll", queue, { passive: true });
    main.addEventListener("pointerover", over);
    main.addEventListener("pointerleave", leave);
    main.addEventListener("focusin", over);
    main.addEventListener("focusout", leave);
    track();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      area.removeEventListener("scroll", queue);
      main.removeEventListener("pointerover", over);
      main.removeEventListener("pointerleave", leave);
      main.removeEventListener("focusin", over);
      main.removeEventListener("focusout", leave);
      active = undefined;
      leave();
    };
  }, [canvas, data, count, zoom, preview, drawer]);
}
