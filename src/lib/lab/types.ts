// Rows of the laboratory tables as the pages use them.

export type LabTest = {
  id: string;
  clinic_id: string;
  code: string;
  name_fr: string;
  name_ar: string | null;
  name_en: string | null;
  loinc_code: string | null;
  section: string;
  tube_type: string;
  unit: string | null;
  decimals: number;
  ref_low: number | null;
  ref_high: number | null;
  ref_text: string | null;
  critical_low: number | null;
  critical_high: number | null;
  price: number;
  turnaround_hours: number | null;
  delta_percent: number | null;
  delta_days: number | null;
  autoverify: boolean;
  active: boolean;
  result_type: "numeric" | "choice" | "text";
  choices: string[];
  normal_choices: string[];
  position: number;
};

export type LabPanel = {
  id: string;
  clinic_id: string;
  code: string;
  name_fr: string;
  name_ar: string | null;
  name_en: string | null;
  section: string;
  price: number;
  active: boolean;
};
