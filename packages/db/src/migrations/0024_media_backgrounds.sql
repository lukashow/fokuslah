-- Make the new stock backgrounds available to existing installations.
-- Idempotent: administrator edits and already-seeded rows are preserved.
INSERT INTO "media_assets" ("id", "kind", "source", "title", "url", "license", "attribution", "is_active", "sort_order")
VALUES
  ('71753569-7b66-4bc1-ba90-f75a58df9ce8', 'BACKGROUND_IMAGE', 'STATIC', 'Frosted rose leaf', '/media/backgrounds/camera-man-rose-leaf-6831355_1920.webp', 'Pixabay Content License', 'camera-man', true, 2),
  ('6ba0d469-2969-4590-9ed1-6643f84f3660', 'BACKGROUND_IMAGE', 'STATIC', 'George Peabody Library', '/media/backgrounds/falkenpost-george-peabody-library-1629308_1920.webp', 'Pixabay Content License', 'falkenpost', true, 3),
  ('72fa793c-ecdb-42be-96b6-856e1504655f', 'BACKGROUND_IMAGE', 'STATIC', 'Mühlviertel morning', '/media/backgrounds/leonhard_niederwimmer-muhlviertel-7544316_1920.webp', 'Pixabay Content License', 'leonhard_niederwimmer', true, 4),
  ('c4a2c4d5-a903-45a6-81b4-c2f6da5f717f', 'BACKGROUND_IMAGE', 'STATIC', 'Sunrise pier', '/media/backgrounds/pok_rie-sunrise-1634197_1920.webp', 'Pixabay Content License', 'pok_rie', true, 5),
  ('6cdc2d1b-f817-4cfa-8f45-2ac96e4c9af8', 'BACKGROUND_IMAGE', 'STATIC', 'Desk and notebook', '/media/backgrounds/startupstockphotos-desk-593327_1920.webp', 'Pixabay Content License', 'startupstockphotos', true, 6),
  ('e57da335-9274-402c-b76a-746461948f31', 'BACKGROUND_IMAGE', 'STATIC', 'Blue ice cave', '/media/backgrounds/steve_a_johnson-wallpaper-8857295_1920.webp', 'Pixabay Content License', 'steve_a_johnson', true, 7),
  ('23b18b6f-1283-4a6c-9513-0c91fad82252', 'BACKGROUND_IMAGE', 'STATIC', 'Library shelves', '/media/backgrounds/stocksnap-books-2596809_1920.webp', 'Pixabay Content License', 'stocksnap', true, 8),
  ('ef248d32-7a0e-46bd-a999-767fad9eb6ef', 'BACKGROUND_IMAGE', 'STATIC', 'Hilltop castle', '/media/backgrounds/tama66-castle-10573188_1920.webp', 'Pixabay Content License', 'tama66', true, 9)
ON CONFLICT ("id") DO NOTHING;
