-- All publishing paths, including the ordinary editor, share this boundary.
-- The MCP approval transaction locks the post and records approval first.
CREATE FUNCTION public.guard_article_mcp_publication() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.article_mcp_reviews
    WHERE post_id = OLD.id AND state <> 'approved'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'PF001', MESSAGE = 'Article requires review';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER guard_article_mcp_publication
BEFORE UPDATE OF status ON public.posts
FOR EACH ROW WHEN (NEW.status IN ('published', 'scheduled'))
EXECUTE FUNCTION public.guard_article_mcp_publication();
