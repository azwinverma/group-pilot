import { useEffect, useRef, useState } from "react";
import { db } from "../data";
import { action } from "../ui";
import type { BrowserDraft } from "./model";

export function useBrowserDraft(ws: string) {
  const initial: BrowserDraft = {
    id: ws,
    ws,
    name: "",
    text: "",
    tags: "",
    schedule: "",
    images: [],
  };
  const [draft, setDraft] = useState(initial);
  const [ready, setReady] = useState(false);
  const current = useRef(initial);
  useEffect(() => {
    let active = true;
    void action(async () => {
      const saved = await db.browserDrafts.get(ws);
      if (!active) return;
      current.current = saved ?? {
        id: ws,
        ws,
        name: "",
        text: "",
        tags: "",
        schedule: "",
        images: [],
      };
      setDraft(current.current);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, [ws]);
  const change = (
    patch:
      | Partial<
          Pick<BrowserDraft, "name" | "text" | "tags" | "schedule" | "images">
        >
      | ((draft: BrowserDraft) => Partial<BrowserDraft>),
  ) => {
    if (!ready || current.current.ws !== ws) return;
    const next = {
      ...current.current,
      ...(typeof patch === "function" ? patch(current.current) : patch),
    };
    current.current = next;
    setDraft(next);
    void action(() => db.browserDrafts.put(next));
  };
  return { draft, change, ready };
}
