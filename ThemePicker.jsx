import crests from "./crests.json" with { type: "json" };
import { SchoolLogo } from "./SchoolLogo";
import React, { useState } from "react";
import {
  Check,
  Search,
  ChevronRight,
  ArrowLeft,
  GraduationCap,
  Building2,
} from "lucide-react";
import { universities, brands, byName, palette } from "./themes";
const clean = (s) => s.toLowerCase().replace(/[（）()\s·.-]/g, "");
const tones = new Map(
  [...universities, ...brands].map((item) => [item, palette(item)]),
);
const groups = ["全部", ...new Set(brands.map((x) => x.group))];
function Chip({ item, favorite = false }) {
  return (
    <>
      {item.badge ? (
        favorite ? (
          <img alt="" src={crests[item.badge][0]} />
        ) : (
          <SchoolLogo name={item.name} icon={25} />
        )
      ) : (
        <span className="brand-color" style={{ background: item.color }} />
      )}
      <span>{item.name}</span>
    </>
  );
}
export default function ThemePicker({ active, select, school }) {
  const [tab, setTab] = useState(null),
    [q, search] = useState(""),
    [group, filter] = useState("全部");
  const suggested = byName.get(school) ?? byName.get("哈尔滨工业大学");
  function change(t) {
    setTab(t);
    search("");
    filter("全部");
  }
  const company = tab === "企业";
  const needle = clean(q);
  const items = (!tab ? [] : company ? brands : universities).filter(
    (x) =>
      (group === "全部" || group === x.group) &&
      clean(x.name + " " + x.aliases).includes(needle),
  );

  if (!company && items.includes(suggested))
    items.unshift(...items.splice(items.indexOf(suggested), 1));
  return (
    <>
      <div className="theme-entry">
        <button
          className="favorite"
          aria-label={"选择" + (active || suggested).name + "配色"}
          onClick={() =>
            active ? change(active.badge ? "高校" : "企业") : select(suggested)
          }
        >
          <Chip favorite item={active || suggested} />
          <i />
          {active ? <Check /> : <span>用校色</span>}
        </button>
        <div className="theme-tabs">
          {["高校", "企业"].map((t, i) => (
            <button key={t} onClick={() => change(t)}>
              {i ? <Building2 /> : <GraduationCap />}
              {t}
              <ChevronRight />
            </button>
          ))}
        </div>
      </div>
      {tab && (
        <div
          className="theme-browser"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              change(null);
            }
          }}
        >
          <div className="theme-head">
            <button aria-label="返回样式" onClick={() => change(null)}>
              <ArrowLeft />
            </button>
            <b>专属配色</b>
            <i />
            <button onClick={() => change(null)}>完成</button>
          </div>
          <div className="theme-tabs">
            {["高校", "企业"].map((t, i) => (
              <button
                key={t}
                aria-pressed={tab === t}
                onClick={() => change(t)}
              >
                {t} {(i ? brands : universities).length}
              </button>
            ))}
          </div>
          <label className="search">
            <Search />
            <input
              autoFocus
              type="search"
              aria-label="搜索配色"
              value={q}
              placeholder={
                company ? "公司、品牌或英文名" : "校名、简称或英文缩写"
              }
              onChange={(e) => {
                search(e.target.value);
              }}
            />
          </label>
          {company && (
            <select
              aria-label="行业"
              value={group}
              onChange={(e) => {
                filter(e.target.value);
              }}
            >
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g === "全部" ? "全部行业" : g}
                </option>
              ))}
            </select>
          )}
          <small>
            {items.length} 项 · {company ? "品牌参考色" : "校徽参考色"}
            ，点击试色
          </small>
          <div key={q + group + tab} className="theme-list">
            {items.map((item) => {
              const p = tones.get(item);
              return (
                <button
                  key={item.name}
                  aria-pressed={active === item}
                  title={item.name + " " + item.color.toUpperCase()}
                  onClick={() => select(item)}
                >
                  <Chip item={item} />
                  <i />
                  {active === item ? (
                    <Check />
                  ) : (
                    <span className="tones">
                      {[p.ink, item.color, p.tag].map((c, i) => (
                        <em key={i} style={{ background: c }} />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
            {!items.length && <p>没有匹配的配色，试试简称或切换分类。</p>}
          </div>
        </div>
      )}
    </>
  );
}
