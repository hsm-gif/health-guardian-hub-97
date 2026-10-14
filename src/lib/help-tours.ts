// Guided tours (docs/PLAN-FINALISATION.md, step É2). Steps point at elements
// marked with data-tour="…" in the pages, so tours live in code next to them;
// their texts are i18n keys (src/i18n/help.ts). Raise `version` after changing a
// tour so users who already saw it are shown the new one.
import type { AppRole } from "@/lib/auth";

export type TourStep = {
  /** CSS selector of the element to highlight; none = centred card. */
  target?: string;
  title: string;
  body: string;
};

export type Tour = {
  id: string;
  version: number;
  /** Pages where the tour runs. */
  match: (pathname: string) => boolean;
  /** Roles the tour is meant for; none = everyone. */
  roles?: AppRole[];
  steps: TourStep[];
};

const at = (path: string) => (pathname: string) => pathname.replace(/\/+$/, "") === path;
const tour = (key: string) => `[data-tour="${key}"]`;
const PROS: AppRole[] = ["doctor", "clinic_admin", "assistant"];

export const TOURS: Tour[] = [
  {
    id: "appointments",
    version: 1,
    match: at("/appointments"),
    roles: PROS,
    steps: [
      { title: "tour_appts_intro_title", body: "tour_appts_intro_body" },
      {
        target: tour("appointments-calendar"),
        title: "tour_appts_calendar_title",
        body: "tour_appts_calendar_body",
      },
      {
        target: tour("appointments-tabs"),
        title: "tour_appts_tabs_title",
        body: "tour_appts_tabs_body",
      },
      {
        target: tour("appointments-booking-link"),
        title: "tour_appts_link_title",
        body: "tour_appts_link_body",
      },
    ],
  },
  {
    id: "patient-record",
    version: 1,
    match: (p) => /^\/patients\/[^/]+\/?$/.test(p),
    roles: ["doctor", "clinic_admin"],
    steps: [
      {
        target: tour("patient-header"),
        title: "tour_record_header_title",
        body: "tour_record_header_body",
      },
      {
        target: tour("patient-actions"),
        title: "tour_record_actions_title",
        body: "tour_record_actions_body",
      },
      {
        target: tour("patient-tabs"),
        title: "tour_record_tabs_title",
        body: "tour_record_tabs_body",
      },
    ],
  },
  {
    id: "teleconsultations",
    version: 1,
    match: at("/teleconsultations"),
    steps: [
      { title: "tour_tc_intro_title", body: "tour_tc_intro_body" },
      { target: tour("tc-new"), title: "tour_tc_new_title", body: "tour_tc_new_body" },
      { target: tour("tc-tabs"), title: "tour_tc_tabs_title", body: "tour_tc_tabs_body" },
    ],
  },
  {
    id: "billing",
    version: 1,
    match: at("/billing"),
    steps: [
      {
        target: tour("billing-current"),
        title: "tour_billing_current_title",
        body: "tour_billing_current_body",
      },
      {
        target: tour("billing-plans"),
        title: "tour_billing_plans_title",
        body: "tour_billing_plans_body",
      },
      {
        target: tour("billing-history"),
        title: "tour_billing_history_title",
        body: "tour_billing_history_body",
      },
    ],
  },
  {
    id: "messages",
    version: 1,
    match: at("/messages"),
    steps: [
      {
        target: tour("messages-list"),
        title: "tour_messages_list_title",
        body: "tour_messages_list_body",
      },
      {
        target: tour("messages-new"),
        title: "tour_messages_new_title",
        body: "tour_messages_new_body",
      },
      {
        target: tour("messages-composer"),
        title: "tour_messages_composer_title",
        body: "tour_messages_composer_body",
      },
    ],
  },
];

/** Tour available on this page for these roles, if any. */
export function findTour(pathname: string, roles: readonly AppRole[]): Tour | null {
  return (
    TOURS.find((t) => t.match(pathname) && (!t.roles || t.roles.some((r) => roles.includes(r)))) ??
    null
  );
}

/** Steps that can be shown now: centred steps, and steps whose element is on the page. */
export function availableSteps(t: Tour, exists: (selector: string) => boolean): TourStep[] {
  return t.steps.filter((s) => !s.target || exists(s.target));
}
