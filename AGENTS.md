# Project architecture rules
- Keep news ingestion in the existing `fetch-news` Supabase Edge Function; normalize public feeds into the `news` table so the client reads one source.
- Validate post-auth return destinations through the shared internal-path helper to prevent external redirects and auth loops.