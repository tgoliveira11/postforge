BEGIN;
CREATE SCHEMA postforge_reader;
REVOKE ALL ON SCHEMA postforge_reader FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO postforge_runtime,postforge_writer;
GRANT USAGE ON SCHEMA postforge_reader TO postforge_writer;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO postforge_runtime;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO postforge_runtime;
REVOKE INSERT,UPDATE,DELETE ON posts,assets,post_tags,tags,categories,blog_settings FROM postforge_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON posts,assets,post_tags,tags,categories,article_mcp_reviews,article_mcp_image_parts,post_revisions,blog_settings TO postforge_writer;
-- PostgreSQL requires an update privilege for row-level share locks.
GRANT SELECT(id,email,role,status),UPDATE(updated_at) ON users TO postforge_writer;
GRANT SELECT(id,created_by,scopes,expires_at,revoked_at),UPDATE(last_used_at) ON api_keys TO postforge_writer;
CREATE TABLE postforge_reader.catalog (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  binding text NOT NULL, generation uuid NOT NULL, writer xid8
);
GRANT SELECT ON postforge_reader.catalog TO postforge_writer;
GRANT UPDATE(generation,writer) ON postforge_reader.catalog TO postforge_writer;

CREATE FUNCTION postforge_reader.require_fence() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF NOT EXISTS (
    SELECT FROM postforge_reader.catalog
    WHERE writer = pg_current_xact_id()
  ) THEN
    RAISE EXCEPTION 'Coordinated publisher required';
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION postforge_reader.require_fence() FROM PUBLIC;
DO $$ DECLARE relation text;
BEGIN
  FOREACH relation IN ARRAY ARRAY['posts','post_tags','tags','categories','assets','blog_settings'] LOOP
    EXECUTE format('CREATE TRIGGER catalog_guard BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE
      ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION postforge_reader.require_fence()',relation);
    EXECUTE format('ALTER TABLE public.%I ENABLE ALWAYS TRIGGER catalog_guard',relation);
  END LOOP;
END $$;
INSERT INTO postforge_reader.catalog(binding,generation) VALUES (:'binding',gen_random_uuid());
COMMIT;
