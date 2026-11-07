// Translation modules merged into the dictionaries of src/lib/i18n.tsx.
// New areas get their own module here instead of growing i18n.tsx.
import { help } from "./help";
import { common } from "./common";
import { teleconsult } from "./teleconsult";
import { status } from "./status";
import { patient } from "./patient";
import { shop } from "./shop";
import { clinic } from "./clinic";
import { pro } from "./pro";
import { lab } from "./lab";
import { social } from "./social";
import { site } from "./site";
import { admin } from "./admin";
import { privacy } from "./privacy";
import { booking } from "./booking";
import { pharmacy } from "./pharmacy";
import { invitations } from "./invitations";
import { clinical } from "./clinical";
import { quality } from "./quality";
import { design } from "./design";
import { landing } from "./landing";
import { ui } from "./ui";
import { notifications } from "./notifications";
import { guide } from "./guide";
import { sms } from "./sms";
import { documents } from "./documents";
import { mail } from "./mail";
import { lis } from "./lis";
import { references } from "./references";
import type { DictModule } from "./types";

export type { DictModule } from "./types";

export const DICT_MODULES: DictModule[] = [
  help,
  common,
  teleconsult,
  status,
  patient,
  shop,
  clinic,
  pro,
  lab,
  social,
  site,
  admin,
  privacy,
  booking,
  pharmacy,
  invitations,
  clinical,
  quality,
  design,
  landing,
  ui,
  notifications,
  guide,
  sms,
  documents,
  mail,
  lis,
  references,
];
