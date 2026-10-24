"use client";

import { useEffect, useState } from "react";

import { CodeVideos } from "./code-videos";
import { MotionClient } from "./motion-client";

/* /motion has two tabs: animated text videos made here (✍️), and the code-video prompts
   the chat turns into recordable animations (🎞️, #code). */

type Tab = "text" | "code";

export function MotionTabs() {
  const [tab, setTab] = useState<Tab>("text");
  useEffect(() => {
    if (window.location.hash === "#code") setTab("code");
  }, []);

  const pick = (next: Tab) => {
    setTab(next);
    window.history.replaceState(null, "", next === "code" ? "#code" : window.location.pathname + window.location.search);
  };

  return (
    <>
      <div className="mo-tabs-wrap">
        <div className="mo-tabs" role="tablist" aria-label="Motion">
          <button type="button" role="tab" aria-selected={tab === "text"} onClick={() => pick("text")}>
            ✍️ Text videos
          </button>
          <button type="button" role="tab" aria-selected={tab === "code"} onClick={() => pick("code")}>
            🎞️ Code videos <span className="mo-tab-new">new</span>
          </button>
        </div>
      </div>
      {tab === "text" ? <MotionClient /> : <CodeVideos />}
    </>
  );
}
