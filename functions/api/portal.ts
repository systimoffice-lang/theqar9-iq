type Env = { GOOGLE_APPS_SCRIPT_URL?: string }

export const onRequest = async (context: {
  request: Request
  env: Env
}): Promise<Response> => {
  const { request, env } = context
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...headers,
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    })
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'METHOD_NOT_ALLOWED' }), {
      status: 405,
      headers,
    })
  }

  const endpoint = env.GOOGLE_APPS_SCRIPT_URL
  if (!endpoint || !/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(endpoint)) {
    return new Response(JSON.stringify({ ok: false, error: 'GOOGLE_APPS_SCRIPT_NOT_CONFIGURED' }), {
      status: 503,
      headers,
    })
  }

  try {
    const payload = await request.json()
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'follow',
    })
    const body = await upstream.text()
    return new Response(body, {
      status: upstream.ok ? 200 : upstream.status,
      headers,
    })
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'UPSTREAM_UNAVAILABLE' }), {
      status: 502,
      headers,
    })
  }
}
