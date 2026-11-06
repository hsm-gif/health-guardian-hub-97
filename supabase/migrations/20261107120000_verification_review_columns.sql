-- P2 / S6 (docs/PLAN-PERFECTIONNEMENT.md): identity verifications and CPS
-- cards are reviewed by the platform admin, who relies on their status, the
-- AI recommendation, the face-match and Ordre scores and the reviewer
-- fields. The RLS policies let the owner insert and update their request
-- without restricting those columns: a user could submit a request already
-- "approved", or with a forged AI recommendation and scores. The owner now
-- only provides the documents; status, analysis and review stay with the
-- server (service role, AI analysis), the admin and the platform's triggers.

CREATE OR REPLACE FUNCTION public.guard_identity_verification_review()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR pg_trigger_depth() > 1
     OR public.has_role(auth.uid(), 'platform_admin') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';
    NEW.reviewer_id := NULL;
    NEW.reviewer_notes := NULL;
    NEW.rejection_reason := NULL;
    NEW.reviewed_at := NULL;
    NEW.ai_recommendation := NULL;
    NEW.ai_reasoning := NULL;
    NEW.face_match_score := NULL;
    NEW.ocr_extracted := NULL;
    NEW.ocr_confidence := NULL;
    NEW.ordre_match_status := NULL;
    NEW.ordre_match_score := NULL;
    NEW.expires_at := NULL;
    NEW.next_review_due := NULL;
    NEW.last_renewal_notified_at := NULL;
    RETURN NEW;
  END IF;
  -- Update by the owner: new documents, and back to 'pending' to resubmit.
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'pending' THEN
    NEW.status := OLD.status;
  END IF;
  NEW.user_id := OLD.user_id;
  NEW.role_at_submission := OLD.role_at_submission;
  NEW.reviewer_id := OLD.reviewer_id;
  NEW.reviewer_notes := OLD.reviewer_notes;
  NEW.rejection_reason := OLD.rejection_reason;
  NEW.reviewed_at := OLD.reviewed_at;
  NEW.ai_recommendation := OLD.ai_recommendation;
  NEW.ai_reasoning := OLD.ai_reasoning;
  NEW.face_match_score := OLD.face_match_score;
  NEW.ocr_extracted := OLD.ocr_extracted;
  NEW.ocr_confidence := OLD.ocr_confidence;
  NEW.ordre_match_status := OLD.ordre_match_status;
  NEW.ordre_match_score := OLD.ordre_match_score;
  NEW.expires_at := OLD.expires_at;
  NEW.next_review_due := OLD.next_review_due;
  NEW.last_renewal_notified_at := OLD.last_renewal_notified_at;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_identity_verification ON public.identity_verifications;
CREATE TRIGGER trg_guard_identity_verification
  BEFORE INSERT OR UPDATE ON public.identity_verifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_identity_verification_review();

CREATE OR REPLACE FUNCTION public.guard_cps_review()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR pg_trigger_depth() > 1
     OR public.has_role(auth.uid(), 'platform_admin') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';
    NEW.verified_at := NULL;
    NEW.verified_by := NULL;
    NEW.verification_notes := NULL;
    NEW.ocr_extracted := NULL;
    NEW.expires_at := NULL;
    NEW.last_renewal_notified_at := NULL;
    RETURN NEW;
  END IF;
  NEW.user_id := OLD.user_id;
  NEW.status := OLD.status;
  NEW.verified_at := OLD.verified_at;
  NEW.verified_by := OLD.verified_by;
  NEW.verification_notes := OLD.verification_notes;
  NEW.ocr_extracted := OLD.ocr_extracted;
  NEW.expires_at := OLD.expires_at;
  NEW.last_renewal_notified_at := OLD.last_renewal_notified_at;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_cps_review ON public.cps_credentials;
CREATE TRIGGER trg_guard_cps_review
  BEFORE INSERT OR UPDATE ON public.cps_credentials
  FOR EACH ROW EXECUTE FUNCTION public.guard_cps_review();
