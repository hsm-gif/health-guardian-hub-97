// Translation modules merged into the dictionaries of src/lib/i18n.tsx.
// New areas get their own module here instead of growing i18n.tsx.
import { help } from "./help";
import type { DictModule } from "./types";

export type { DictModule } from "./types";

export const DICT_MODULES: DictModule[] = [help];
