-- Apply only after deploying coordinated writers and draining older processes.
BEGIN;
SET LOCAL lock_timeout = '3s';
SELECT pg_advisory_xact_lock(13744683);
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM postforge_reader.catalog WHERE singleton)
     OR NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.posts'::regclass
       AND tgname='catalog_guard' AND tgenabled='A' AND tgtype=62 AND tgqual IS NULL
       AND tgfoid='postforge_reader.require_fence()'::regprocedure) THEN
    RAISE EXCEPTION 'Active publication fence required';
  END IF;
END
$guard$;
LOCK TABLE public.redirects IN SHARE ROW EXCLUSIVE MODE;
CREATE TRIGGER catalog_guard BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE
  ON public.redirects FOR EACH STATEMENT EXECUTE FUNCTION postforge_reader.require_fence();
ALTER TABLE public.redirects ENABLE ALWAYS TRIGGER catalog_guard;
GRANT SELECT,INSERT,DELETE ON public.redirects TO postforge_writer;
REVOKE INSERT,UPDATE,DELETE ON public.redirects FROM postforge_runtime;
COMMIT;
