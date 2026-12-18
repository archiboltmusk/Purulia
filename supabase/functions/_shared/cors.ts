// Shared CORS allowlist helper for Supabase Edge Functions.
// Configure ALLOWED_ORIGINS as a comma-separated list in Supabase Secrets.
// When unset, defaults to '*' so local/preview clients keep working until locked down.

const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export function corsHeaders(req?: Request, methods = 'POST, OPTIONS'): Record<string, string> {
  const origin = req?.headers.get('Origin') ?? '';
  const allow = !ALLOWED_ORIGINS.length
    ? '*'
    : (ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]);
  return {
    'Access-Control-Allow-Origin': allow,
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': methods,
  };
}
