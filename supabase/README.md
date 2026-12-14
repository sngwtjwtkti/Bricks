# Database

Migrations in `migrations/` are already applied to the live Supabase project ("Bricks").

- Row level security is on for every table. Server-only tables (`jobs`, `api_usage`, `audit_log`,
  `moderation_events`) have no policies on purpose: only the app's server, with the secret key, reads them.
- To make someone an admin in the database (in addition to `ADMIN_EMAILS`):
  `update public.profiles set is_admin = true where email = '...';`
