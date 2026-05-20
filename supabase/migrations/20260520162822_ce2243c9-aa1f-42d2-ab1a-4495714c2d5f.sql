
CREATE TABLE IF NOT EXISTS public.ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id),
  body text NOT NULL,
  internal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ticket_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ticket_msg_read" ON public.ticket_messages FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.id = ticket_messages.ticket_id AND (t.user_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin')))
  AND (NOT ticket_messages.internal OR public.has_role(auth.uid(), 'platform_admin'))
);
CREATE POLICY "ticket_msg_insert" ON public.ticket_messages FOR INSERT TO authenticated WITH CHECK (auth.uid() = ticket_messages.author_id);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tickets_owner_all" ON public.support_tickets;
CREATE POLICY "tickets_owner_all" ON public.support_tickets FOR ALL TO authenticated
  USING (auth.uid() = support_tickets.user_id OR public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (auth.uid() = support_tickets.user_id OR public.has_role(auth.uid(), 'platform_admin'));

CREATE TABLE IF NOT EXISTS public.kpi_daily (
  day date PRIMARY KEY,
  mrr_cents bigint NOT NULL DEFAULT 0, arr_cents bigint NOT NULL DEFAULT 0,
  dau int NOT NULL DEFAULT 0, wau int NOT NULL DEFAULT 0, mau int NOT NULL DEFAULT 0,
  churn_rate numeric NOT NULL DEFAULT 0, ltv_cents bigint NOT NULL DEFAULT 0,
  new_signups int NOT NULL DEFAULT 0, computed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kpi_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY "kpi_admin_read" ON public.kpi_daily FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'platform_admin'));

CREATE TABLE IF NOT EXISTS public.tenant_sso_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  domain text NOT NULL UNIQUE, metadata_url text NOT NULL,
  provider_name text NOT NULL DEFAULT 'SAML', active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tenant_sso_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sso_admin_all" ON public.tenant_sso_links FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'platform_admin')) WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE TABLE IF NOT EXISTS public.ad_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_id uuid NOT NULL REFERENCES public.platform_ads(id) ON DELETE CASCADE,
  event_type text NOT NULL, user_id uuid,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ad_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ad_events_owner_read" ON public.ad_events FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.platform_ads a WHERE a.id = ad_events.ad_id AND a.created_by = auth.uid())
  OR public.has_role(auth.uid(), 'platform_admin')
);
CREATE POLICY "ad_events_insert_any" ON public.ad_events FOR INSERT TO authenticated WITH CHECK (true);

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.corpus_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, publisher text, url text, license text,
  language text NOT NULL DEFAULT 'fr', active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.corpus_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "corpus_sources_read" ON public.corpus_sources FOR SELECT TO authenticated USING (true);
CREATE POLICY "corpus_sources_admin_write" ON public.corpus_sources FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'platform_admin')) WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE TABLE IF NOT EXISTS public.medical_corpus_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES public.corpus_sources(id) ON DELETE CASCADE,
  content text NOT NULL, embedding vector(1536),
  metadata jsonb DEFAULT '{}'::jsonb, citation text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.medical_corpus_chunks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "corpus_chunks_read" ON public.medical_corpus_chunks FOR SELECT TO authenticated USING (true);
CREATE POLICY "corpus_chunks_admin_write" ON public.medical_corpus_chunks FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'platform_admin')) WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE OR REPLACE FUNCTION public.match_medical_chunks(
  query_embedding vector(1536), match_threshold float DEFAULT 0.7, match_count int DEFAULT 5
)
RETURNS TABLE (id uuid, content text, citation text, source_id uuid, similarity float)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT mc.id, mc.content, mc.citation, mc.source_id,
    1 - (mc.embedding <=> query_embedding) AS similarity
  FROM public.medical_corpus_chunks mc
  WHERE mc.embedding IS NOT NULL
    AND 1 - (mc.embedding <=> query_embedding) > match_threshold
  ORDER BY mc.embedding <=> query_embedding
  LIMIT match_count;
$$;
