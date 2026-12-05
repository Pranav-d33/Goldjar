"use client";
import { useEffect, useState } from "react";
import { api, type GoalView } from "./api";

/** Poll a goal so the feed moves on its own. */
export function useGoal(path: string, pick: (r: any) => GoalView | null = (r) => r) {
  const [goal, setGoal] = useState<GoalView | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    const load = () => api<unknown>(path).then((r) => alive && (setGoal(pick(r)), setError(""))).catch((e) => alive && setError(e.message));
    load();
    const t = setInterval(load, 3000);
    return () => { alive = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
  return { goal, setGoal, error };
}
