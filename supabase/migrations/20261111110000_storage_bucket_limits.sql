-- Hardening of 11 Nov. 2026 (docs/PLAN-RENFORCEMENT.md, R6).
-- The file buckets had neither a maximum size nor allowed types (except
-- medical-files and desktop-releases): any signed-in account could upload a
-- file of any size and type, including an HTML page or an SVG with a script
-- into a PUBLIC bucket (booby-trapped content hosted under the project's
-- address).
--
-- Public buckets: images only (no SVG), 10 MB; social-media also takes the
-- videos of advertisements (50 MB). Private buckets: a maximum size, types
-- left open (attachments, proofs). dicom-files and desktop-releases keep
-- their settings.

UPDATE storage.buckets
SET file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif']
WHERE id IN ('blog-covers', 'blog-media', 'clinic-media', 'social-groups', 'storefront-media');

UPDATE storage.buckets
SET file_size_limit = 52428800,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif',
                               'video/mp4', 'video/webm', 'video/quicktime']
WHERE id = 'social-media';

UPDATE storage.buckets SET file_size_limit = 52428800
WHERE id = 'chat-attachments' AND file_size_limit IS NULL;

UPDATE storage.buckets SET file_size_limit = 15728640
WHERE id IN ('ads-payment-proofs', 'storefront-proofs', 'subscription-proofs', 'verification-docs',
             'invoices', 'teleconsultation-snapshots')
  AND file_size_limit IS NULL;
