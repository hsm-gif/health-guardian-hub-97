-- The confidential note of a visit is the author's personal note (décision
-- du porteur du projet, 16 oct. 2026). It lived in visits.confidential_note,
-- so every reader of the visit row (the patient, the doctors the record is
-- shared with) could read it through the API, and the "Mes données" export
-- contained it. It moves to its own table, readable and writable only by the
-- doctor who wrote it.
--
-- Writers keep writing visits.confidential_note (web, desktop, scribe): a
-- trigger moves the text to visit_private_notes and empties the column, which
-- a constraint keeps empty.

CREATE TABLE IF NOT EXISTS public.visit_private_notes (
  visit_id uuid PRIMARY KEY
    REFERENCES public.visits(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  doctor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  note text NOT NULL CHECK (char_length(note) <= 10000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.visit_private_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Author reads own private notes" ON public.visit_private_notes;
CREATE POLICY "Author reads own private notes" ON public.visit_private_notes
  FOR SELECT TO authenticated USING (doctor_id = auth.uid());

DROP POLICY IF EXISTS "Author writes own private notes" ON public.visit_private_notes;
CREATE POLICY "Author writes own private notes" ON public.visit_private_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    doctor_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.visits v WHERE v.id = visit_id AND v.doctor_id = auth.uid())
  );

DROP POLICY IF EXISTS "Author updates own private notes" ON public.visit_private_notes;
CREATE POLICY "Author updates own private notes" ON public.visit_private_notes
  FOR UPDATE TO authenticated
  USING (doctor_id = auth.uid()) WITH CHECK (doctor_id = auth.uid());

DROP POLICY IF EXISTS "Author deletes own private notes" ON public.visit_private_notes;
CREATE POLICY "Author deletes own private notes" ON public.visit_private_notes
  FOR DELETE TO authenticated USING (doctor_id = auth.uid());

-- Existing notes move with their author.
INSERT INTO public.visit_private_notes (visit_id, doctor_id, note)
SELECT id, doctor_id, confidential_note
FROM public.visits
WHERE confidential_note IS NOT NULL AND btrim(confidential_note) <> ''
ON CONFLICT (visit_id) DO NOTHING;

-- Writes to visits.confidential_note land in the author's table. Security
-- definer: the visit row itself is already checked by the policies of visits
-- (a doctor writes only their own visits), and the note keeps that author.
CREATE OR REPLACE FUNCTION public.move_visit_confidential_note()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.confidential_note IS NOT DISTINCT FROM OLD.confidential_note THEN
    RETURN NEW;
  END IF;
  IF NEW.confidential_note IS NULL THEN
    RETURN NEW;
  END IF;
  IF btrim(NEW.confidential_note) = '' THEN
    DELETE FROM public.visit_private_notes WHERE visit_id = NEW.id AND doctor_id = NEW.doctor_id;
  ELSE
    INSERT INTO public.visit_private_notes (visit_id, doctor_id, note)
    VALUES (NEW.id, NEW.doctor_id, NEW.confidential_note)
    ON CONFLICT (visit_id) DO UPDATE
      SET note = EXCLUDED.note, updated_at = now()
      WHERE public.visit_private_notes.doctor_id = EXCLUDED.doctor_id;
  END IF;
  NEW.confidential_note := NULL;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.move_visit_confidential_note() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS visits_move_confidential_note ON public.visits;
CREATE TRIGGER visits_move_confidential_note
  BEFORE INSERT OR UPDATE OF confidential_note ON public.visits
  FOR EACH ROW EXECUTE FUNCTION public.move_visit_confidential_note();

UPDATE public.visits SET confidential_note = NULL WHERE confidential_note IS NOT NULL;

ALTER TABLE public.visits DROP CONSTRAINT IF EXISTS visits_confidential_note_moved;
ALTER TABLE public.visits
  ADD CONSTRAINT visits_confidential_note_moved CHECK (confidential_note IS NULL);

COMMENT ON COLUMN public.visits.confidential_note IS
  'Toujours vide : la note confidentielle est dans visit_private_notes (auteur seul).';
