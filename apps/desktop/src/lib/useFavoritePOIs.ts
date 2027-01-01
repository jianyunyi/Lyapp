import { useEffect, useState } from "react";
import type { PoiSummary } from "@travelverse/contracts";
import { listFavoritePOIs, setFavoritePOI } from "../api/client";

export function useFavoritePOIs(serviceGeneration = 0) {
  const [items, setItems] = useState<PoiSummary[]>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setItems(undefined);
    setError("");
    void listFavoritePOIs().then(list => {
      if (active) setItems(list);
    }).catch(() => {
      if (active) setError("暂时无法读取景点收藏。");
    });
    return () => { active = false; };
  }, [attempt, serviceGeneration]);

  function retry() {
    setError("");
    setAttempt(value => value + 1);
  }
  async function toggle(item: PoiSummary, saved: boolean) {
    if (!items || pending) return false;
    setPending(true);
    setError("");
    try {
      await setFavoritePOI(item.id, saved);
      setItems(previous => [...(previous ?? []).filter(entry => entry.id !== item.id), ...(saved ? [item] : [])]);
      return true;
    } catch {
      setError("暂时无法更新景点收藏，请重试。");
      return false;
    } finally {
      setPending(false);
    }
  }
  return { items, error, pending, retry, toggle };
}
