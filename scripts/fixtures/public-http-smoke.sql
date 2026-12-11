-- Use only on a newly migrated PostgreSQL database that will be discarded.
BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT FROM users) OR EXISTS (SELECT FROM posts)
    OR EXISTS (SELECT FROM categories) OR EXISTS (SELECT FROM tags)
    OR EXISTS (SELECT FROM blog_settings)
  THEN
    RAISE EXCEPTION 'Public smoke fixtures require an empty database';
  END IF;
END $$;

INSERT INTO blog_settings (key, value)
VALUES ('analyticsEnabled', 'false'), ('rssEnabled', 'true');

INSERT INTO users (id, email, auth_provider)
VALUES ('00000000-0000-4000-8000-000000000001', 'smoke@example.test', 'credentials');

INSERT INTO categories (id, name, slug)
VALUES ('00000000-0000-4000-8000-000000000002', 'Smoke guides', 'smoke-guides');

INSERT INTO tags (id, name, slug)
VALUES ('00000000-0000-4000-8000-000000000003', 'Smoke topic', 'smoke-topic');

INSERT INTO posts (title, slug, excerpt, content_markdown, status, category_id, published_at, created_by, updated_by)
SELECT title, slug, 'Smoke article excerpt.', 'Smoke article body.',
  'published', '00000000-0000-4000-8000-000000000002', published_at,
  '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001'
FROM (VALUES
  ('Smoke one', 'smoke-one', '2025-01-01T00:00:00Z'::timestamptz),
  ('Smoke two', 'smoke-two', '2025-01-02T00:00:00Z'::timestamptz),
  ('Smoke three', 'smoke-three', '2025-01-03T00:00:00Z'::timestamptz)
) AS fixture(title, slug, published_at);

INSERT INTO posts (title, slug, content_markdown, status, category_id, created_by, updated_by)
VALUES ('Smoke private draft', 'smoke-private-draft', 'Draft body marker.', 'draft',
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001');

INSERT INTO post_tags (post_id, tag_id)
SELECT id, '00000000-0000-4000-8000-000000000003' FROM posts;

INSERT INTO redirects (source_path, target_path, status_code)
VALUES ('/smoke-legacy', '/blog/smoke-three', 308);

COMMIT;
