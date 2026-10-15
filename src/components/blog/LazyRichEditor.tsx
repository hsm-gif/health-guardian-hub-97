// The TipTap editor (~130 KB gzipped) is loaded only when an editor is shown.
import { lazy, Suspense, type ComponentProps } from "react";

const Editor = lazy(() => import("./RichEditor").then((m) => ({ default: m.RichEditor })));

export function RichEditor(props: ComponentProps<typeof Editor>) {
  return (
    <Suspense
      fallback={
        <div
          className="min-h-[240px] animate-pulse rounded-md border bg-muted"
          aria-hidden="true"
        />
      }
    >
      <Editor {...props} />
    </Suspense>
  );
}
