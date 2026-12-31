"use client";

import { useCallback, useState } from "react";
import { writeDrafts } from "@/actions/app";
import type { Kind } from "@/lib/types";
import { useToast } from "./toast";

/** Writes messages five at a time and reports progress. Safe to stop and resume: finished ones are kept. */
export function useDraftWriter() {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const toast = useToast();

  const run = useCallback(async (ids: string[], kind: Kind = "first") => {
    let written = 0, standIns = 0;
    setProgress({ done: 0, total: ids.length });
    try {
      for (let i = 0; i < ids.length; i += 5) {
        const res = await writeDrafts(ids.slice(i, i + 5), kind);
        if (!res.ok) return toast(res.error, true);
        written += res.data!.written;
        standIns += res.data!.standIns;
        setProgress({ done: Math.min(i + 5, ids.length), total: ids.length });
      }
      const what = written === 1 ? "1 message is" : `${written} messages are`;
      toast(standIns ? `${what} ready to check. ${standIns} used a stand-in because the AI was unavailable.` : `${what} ready for you to check.`);
    } catch {
      toast("The connection dropped. Finished messages are saved, so you can carry on.", true);
    } finally {
      setProgress(null);
    }
  }, [toast]);

  return { run, progress, busy: progress !== null };
}
