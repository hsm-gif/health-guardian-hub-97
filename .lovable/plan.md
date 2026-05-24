## MediLink Pitch Deck — Plan

**Deliverable:** `/mnt/documents/MediLink_Pitch_Deck.pptx` (10 slides, 16:9, English, client-focused with investor-ready slides).

### Phase 1 — Feature Triage (from codebase analysis)

**Client Pain → Relief (top 3):**
1. **Patient no-shows & empty slots** → Online booking 24/7 + SMS reminders + waitlist auto-fill (`book.$doctorId`, `waitlist`, `sms-reminders`)
2. **Lost time on prescriptions & lab coordination** → AI-assisted prescriptions, e-prescription with QR verification, direct lab orders (HL7/ASTM) and result return (`PrescriptionsTab`, `verify-prescription`, `lab.*`)
3. **Billing leakage & manual accounting** → Auto-invoicing, multi-gateway payments (Stripe/Satim/Edahabia), accounting export (`billing`, `accounting-export`, `payments`)

**Investor Moat (top 3):**
1. **All-in-one vertical stack** (EMR + Lab + Pharmacy + Marketplace + Telemed + FHIR) — switching cost + cross-sell
2. **Network effects** — doctor↔lab↔pharmacy↔supplier↔patient on one graph (RFQ, storefronts, referrals)
3. **Regulatory & AI defensibility** — FHIR/HL7/DICOM, CPS card, medical audit log, AI scribe/CDS quota system

### Phase 2 — 10-Slide Narrative

| # | Slide | Headline | Key points |
|---|---|---|---|
| 1 | Hook | "Healthcare runs on fax, phone tag, and paper." | 30% no-shows · 4hrs/day on admin · fragmented records |
| 2 | Solution | "MediLink — one platform for the entire care journey." | Patients · Doctors · Clinics · Labs · Suppliers |
| 3 | How It Works | 3 steps: Book → Treat → Get paid | Patient books → Doctor treats with AI tools → Auto-billing & accounting |
| 4 | Client Value | "Reclaim 10+ hours per week per practitioner" | 24/7 booking · AI prescriptions · Auto-invoicing |
| 5 | Aha Moment | Clinic command center mockup | Live queue · KPIs · Inventory · Telemed in one screen |
| 6 | Market | $50B+ global e-health · MENA underserved | TAM/SAM/SOM stacked bars |
| 7 | Business Model | Freemium patient · Tiered SaaS pro · Transaction fees | Patient Free / Clinic 9,900 DZD / Lab on quote / +1.5% payments |
| 8 | Competitive Edge | "Mediflow has notes. We have the network." | Comparison table vs single-purpose competitors |
| 9 | Roadmap | Q1–Q4 2026 | Today: 9 roles live · Next: insurance API, mobile app, AI radiology |
| 10 | CTA | "Pilot your clinic in 7 days. Free trial." | Demo link + commercial contact |

### Phase 3 — Visual Identity

- **Palette:** Teal Trust — `#028090` primary, `#00A896` secondary, `#02C39A` accent, off-white `#F5F5F5`, charcoal `#1A2233` text. Matches medical/clean tone.
- **Typography:** Cambria headers (40-54pt) + Calibri body (20-24pt), large stat callouts 90-120pt.
- **Motif:** Thin teal left-border on every content slide; circular icon badges; 60% visual / 40% text rule.
- **Per-slide visuals:**
  - S1: Dark hero, giant stat "73%" with caption
  - S4: 3 icon-cards in a row (clock, pill, dollar)
  - S5: Mocked-up dashboard rectangle taking 60% width
  - S6: Horizontal stacked bars TAM/SAM/SOM
  - S7: 3 pricing cards, middle highlighted
  - S8: 2-column comparison table (MediLink vs Others)
  - S9: Horizontal 4-step timeline
  - S10: Dark closing, single big CTA

### Technical Approach

1. Generate with `pptxgenjs` (Node) into `/mnt/documents/MediLink_Pitch_Deck.pptx`
2. QA: convert to PDF via LibreOffice → render each slide to JPG → inspect for overflow/overlap/contrast → fix and re-render
3. Deliver via `<presentation-artifact>` tag

No app code changes — pure artifact generation.