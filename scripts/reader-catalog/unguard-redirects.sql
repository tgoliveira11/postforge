-- Drain workers, turn off redirect reads and fence the catalog first.
BEGIN;
SET LOCAL lock_timeout = '3s';
SELECT pg_advisory_xact_lock(13744683);
DROP TRIGGER catalog_guard ON public.redirects;
REVOKE SELECT,INSERT,DELETE ON public.redirects FROM postforge_writer;
GRANT INSERT,UPDATE,DELETE ON public.redirects TO postforge_runtime;
COMMIT;
