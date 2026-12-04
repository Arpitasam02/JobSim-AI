-- Rename the placement officer role to the placement team.
--
-- The role is stored by slug in two ways:
--   * roles.slug            -- the source of truth; user_roles / role_permissions
--                              reference roles.id, so they follow automatically;
--   * staff_invites.role_slug -- a text column, so outstanding invites must be
--                              rewritten explicitly.
-- The demo accounts (placement_team.N@example.test) are created by the seed,
-- which already uses the new slug.
UPDATE roles
SET    slug       = 'placement_team',
       name       = 'Placement Team'
WHERE  slug = 'placement_team'
       AND NOT EXISTS (SELECT 1
                       FROM   roles
                       WHERE  slug = 'placement_team');

UPDATE staff_invites
SET    role_slug = 'placement_team'
WHERE  role_slug = 'placement_team';