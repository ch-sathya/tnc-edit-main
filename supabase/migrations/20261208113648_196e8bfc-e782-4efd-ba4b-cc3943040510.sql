-- Keep AI credit balances server-managed; account owners may only read their own balance.
DROP POLICY IF EXISTS "Users can insert their own credits" ON public.user_credits;
DROP POLICY IF EXISTS "Users can update their own credits" ON public.user_credits;
REVOKE INSERT, UPDATE ON TABLE public.user_credits FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.user_credits TO authenticated;
GRANT ALL ON TABLE public.user_credits TO service_role;

-- Comment owners may edit text, but cannot forge score or ownership fields.
DROP POLICY IF EXISTS "Authors can update their comments" ON public.post_comments;
CREATE POLICY "Authors can update their comment text"
ON public.post_comments FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);
REVOKE UPDATE ON TABLE public.post_comments FROM PUBLIC, anon, authenticated;
GRANT UPDATE (content) ON TABLE public.post_comments TO authenticated;
GRANT ALL ON TABLE public.post_comments TO service_role;

-- Connection requests must begin pending; only recipients can accept them.
DROP POLICY IF EXISTS "Users can create connection requests" ON public.user_connections;
CREATE POLICY "Users can create pending connection requests"
ON public.user_connections FOR INSERT TO authenticated
WITH CHECK (requester_id = auth.uid() AND addressee_id <> auth.uid() AND status = 'pending');
DROP POLICY IF EXISTS "Users can update their received connection requests" ON public.user_connections;
CREATE POLICY "Recipients can accept pending requests"
ON public.user_connections FOR UPDATE TO authenticated
USING (addressee_id = auth.uid() AND status = 'pending')
WITH CHECK (addressee_id = auth.uid() AND status = 'accepted');
DROP POLICY IF EXISTS "Users can delete their connections" ON public.user_connections;
CREATE POLICY "Participants can remove their connections"
ON public.user_connections FOR DELETE TO authenticated
USING (requester_id = auth.uid() OR addressee_id = auth.uid());
REVOKE INSERT, UPDATE ON TABLE public.user_connections FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.user_connections TO authenticated;
GRANT UPDATE (status) ON TABLE public.user_connections TO authenticated;
GRANT DELETE ON TABLE public.user_connections TO authenticated;
GRANT ALL ON TABLE public.user_connections TO service_role;

-- Enforce the private-repository allowance from the active plan in database policies.
CREATE OR REPLACE FUNCTION app_private.has_private_repository_slot(_user_id uuid, _repository_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_subscriptions AS subscription
    JOIN public.plan_tiers AS plan ON plan.id = subscription.plan_id
    WHERE subscription.user_id = _user_id
      AND subscription.status IN ('active', 'trialing')
      AND plan.is_active IS TRUE
      AND (
        plan.max_private_repos < 0
        OR (
          SELECT count(*)
          FROM public.repositories AS repository
          WHERE repository.user_id = _user_id
            AND repository.visibility = 'private'
            AND (_repository_id IS NULL OR repository.id <> _repository_id)
        ) < plan.max_private_repos
      )
  );
$$;
REVOKE ALL ON FUNCTION app_private.has_private_repository_slot(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA app_private TO authenticated;
GRANT EXECUTE ON FUNCTION app_private.has_private_repository_slot(uuid, uuid) TO authenticated;
DROP POLICY IF EXISTS "Users can create their own repositories" ON public.repositories;
CREATE POLICY "Users can create repositories within plan limits"
ON public.repositories FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND (visibility <> 'private' OR app_private.has_private_repository_slot(auth.uid(), NULL))
);
DROP POLICY IF EXISTS "Users can update their own repositories" ON public.repositories;
CREATE POLICY "Users can update repositories within plan limits"
ON public.repositories FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (
  user_id = auth.uid()
  AND (visibility <> 'private' OR app_private.has_private_repository_slot(auth.uid(), id))
);

-- Keep public code links, but expose a single unexpired snippet by its hard-to-guess code.
DROP POLICY IF EXISTS "Anyone can view shared snippets" ON public.shared_snippets;
DROP POLICY IF EXISTS "Creators can update their snippets" ON public.shared_snippets;
DROP POLICY IF EXISTS "Creators can delete their snippets" ON public.shared_snippets;
DROP POLICY IF EXISTS "Signed-in users create own snippets" ON public.shared_snippets;
CREATE POLICY "Signed-in users create own snippets"
ON public.shared_snippets FOR INSERT TO authenticated
WITH CHECK (
  created_by = auth.uid()
  AND length(code) <= 100000
  AND COALESCE(length(input), 0) <= 20000
);
REVOKE SELECT, UPDATE, DELETE ON TABLE public.shared_snippets FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.shared_snippets TO authenticated;
GRANT ALL ON TABLE public.shared_snippets TO service_role;

CREATE OR REPLACE FUNCTION public.get_shared_snippet(p_short_code text)
RETURNS TABLE (
  id uuid,
  short_code character varying,
  code text,
  language character varying,
  title character varying,
  input text,
  created_at timestamp with time zone,
  view_count integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT snippet.id,
         snippet.short_code,
         snippet.code,
         snippet.language,
         snippet.title,
         snippet.input,
         snippet.created_at,
         COALESCE(snippet.view_count, 0)::integer
  FROM public.shared_snippets AS snippet
  WHERE p_short_code ~ '^[A-Za-z0-9]{1,64}$'
    AND snippet.short_code = p_short_code
    AND (snippet.expires_at IS NULL OR snippet.expires_at > now())
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_shared_snippet(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_shared_snippet(text) TO anon, authenticated, service_role;