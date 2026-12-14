-- The profile trigger function is only for the auth trigger, never callable through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
