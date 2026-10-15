// Leaflet (~45 KB gzipped) is loaded only where a map is shown.
import { lazy, Suspense, type ComponentProps } from "react";

const Map = lazy(() => import("./ClinicMap").then((m) => ({ default: m.ClinicMap })));

export function ClinicMap(props: ComponentProps<typeof Map>) {
  return (
    <Suspense
      fallback={
        <div
          className="w-full animate-pulse rounded-lg bg-muted"
          style={{ height: props.height ?? 320 }}
          aria-hidden="true"
        />
      }
    >
      <Map {...props} />
    </Suspense>
  );
}

export { getCurrentPosition } from "@/lib/geolocation";
