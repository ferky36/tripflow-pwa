/**
 * Cloudflare Pages Function: GET /s/:id
 * Redirects clean short links (https://<domain>/s/Ab3x9Kp) to the SPA hash route
 * (https://<domain>/#s=Ab3x9Kp) without burning an extra KV read.
 */

const ID_PATTERN = /^[A-Za-z0-9]{4,16}$/;

export async function onRequestGet(context: {
  request: Request;
  params: { id?: string };
}): Promise<Response> {
  const reqUrl = new URL(context.request.url);
  const id = String(context.params?.id ?? '').trim();

  if (!ID_PATTERN.test(id)) {
    return Response.redirect(`${reqUrl.origin}/`, 302);
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: `${reqUrl.origin}/#s=${encodeURIComponent(id)}`,
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
