import { useEffect, useState, useCallback } from "react";

const KEY = "compare:v1";
const MAX = 4;

function read(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr.filter((x) => typeof x === "string") as string[]) : [];
  } catch {
    return [];
  }
}

function write(ids: string[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(ids));
  window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
}

export function useCompare() {
  const [ids, setIds] = useState<string[]>(() => read());

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY || e.key === null) setIds(read());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = useCallback(
    (id: string) => {
      const current = read();
      if (current.includes(id)) {
        const next = current.filter((x) => x !== id);
        write(next);
        setIds(next);
        return { added: false, full: false };
      }
      if (current.length >= MAX) return { added: false, full: true };
      const next = [...current, id];
      write(next);
      setIds(next);
      return { added: true, full: false };
    },
    [],
  );

  const clear = useCallback(() => {
    write([]);
    setIds([]);
  }, []);

  const remove = useCallback((id: string) => {
    const next = read().filter((x) => x !== id);
    write(next);
    setIds(next);
  }, []);

  return { ids, toggle, clear, remove, max: MAX };
}
