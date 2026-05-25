ALTER TYPE account_status_t ADD VALUE IF NOT EXISTS 'pending_deletion';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS deletion_requested_at timestamptz;