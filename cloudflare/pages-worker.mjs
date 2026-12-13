export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/data/')) return new Response(null, { status: 404 });
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    return env.TUTOR_SERVICE.fetch(request);
  },
};
