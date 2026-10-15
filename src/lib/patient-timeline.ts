// Patient timeline (É8 signature component, "frise"): the events of a record
// in one chronological view, grouped by year. It reads only what the record
// tabs already read, under the same access rules; the confidential note of a
// visit is never part of it.

export type TimelineKind =
  | "visit"
  | "prescription"
  | "vaccination"
  | "history"
  | "file"
  | "lab"
  | "imaging";

export type TimelineEvent = {
  id: string;
  kind: TimelineKind;
  /** ISO date or date-time */
  date: string;
  title: string | null;
  detail: string | null;
  /** Record tab that shows the event in full (none for lab tests). */
  tab: string | null;
  flag?: "revoked" | "pending";
};

export type TimelineSources = {
  visits?: { id: string; visit_date: string; diagnosis: string | null; symptoms: string | null }[];
  prescriptions?: {
    id: string;
    created_at: string;
    medication: string;
    dosage: string | null;
    revoked_at: string | null;
  }[];
  vaccinations?: {
    id: string;
    administered_on: string;
    vaccine: string;
    lot_number: string | null;
  }[];
  history?: {
    id: string;
    occurred_at: string | null;
    created_at: string;
    type: string;
    description: string;
  }[];
  files?: { id: string; created_at: string; file_name: string; category: string | null }[];
  labs?: {
    id: string;
    collected_at: string;
    test_type: string;
    status: string;
    validated_at: string | null;
  }[];
  imaging?: {
    id: string;
    study_date: string | null;
    created_at: string;
    modality: string | null;
    description: string | null;
  }[];
};

export const KIND_TAB: Record<TimelineKind, string | null> = {
  visit: "visits",
  prescription: "prescriptions",
  vaccination: "vaccinations",
  history: "history",
  file: "files",
  lab: null,
  imaging: "imaging",
};

export function timelineEvents(s: TimelineSources): TimelineEvent[] {
  const ev: TimelineEvent[] = [];
  const push = (e: Omit<TimelineEvent, "tab">) => ev.push({ ...e, tab: KIND_TAB[e.kind] });
  for (const v of s.visits ?? [])
    push({ id: v.id, kind: "visit", date: v.visit_date, title: v.diagnosis, detail: v.symptoms });
  for (const p of s.prescriptions ?? [])
    push({
      id: p.id,
      kind: "prescription",
      date: p.created_at,
      title: p.medication,
      detail: p.dosage,
      flag: p.revoked_at ? "revoked" : undefined,
    });
  for (const v of s.vaccinations ?? [])
    push({
      id: v.id,
      kind: "vaccination",
      date: v.administered_on,
      title: v.vaccine,
      detail: v.lot_number,
    });
  for (const h of s.history ?? [])
    push({
      id: h.id,
      kind: "history",
      date: h.occurred_at ?? h.created_at,
      title: h.description,
      detail: null,
    });
  for (const f of s.files ?? [])
    push({ id: f.id, kind: "file", date: f.created_at, title: f.file_name, detail: f.category });
  for (const l of s.labs ?? [])
    push({
      id: l.id,
      kind: "lab",
      date: l.collected_at,
      title: l.test_type,
      detail: null,
      flag: l.validated_at ? undefined : "pending",
    });
  for (const i of s.imaging ?? [])
    push({
      id: i.id,
      kind: "imaging",
      date: i.study_date ?? i.created_at,
      title: i.description,
      detail: i.modality,
    });
  return ev
    .filter((e) => !Number.isNaN(Date.parse(e.date)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || a.kind.localeCompare(b.kind));
}

/** Most recent year first; events of a year most recent first. */
export function groupByYear(events: TimelineEvent[]): { year: number; events: TimelineEvent[] }[] {
  const groups = new Map<number, TimelineEvent[]>();
  for (const e of events) {
    const y = new Date(e.date).getUTCFullYear();
    groups.set(y, [...(groups.get(y) ?? []), e]);
  }
  return [...groups].map(([year, events]) => ({ year, events })).sort((a, b) => b.year - a.year);
}
