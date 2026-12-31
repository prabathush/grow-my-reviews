"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";

type Toast = { text: string; bad?: boolean; id: number };
const Ctx = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((text: string, bad = false) => {
    clearTimeout(timer.current);
    setToast({ text, bad, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), bad ? 7000 : 4000);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center lg:bottom-8">
        {toast && (
          <p key={toast.id} className={`animate-rise max-w-md rounded-xl px-4 py-3 font-medium text-white shadow-lg ${toast.bad ? "bg-danger" : "bg-ink"}`}>
            {toast.text}
          </p>
        )}
      </div>
    </Ctx.Provider>
  );
}
