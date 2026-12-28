const documents = 'projects/elshafey-medbank/databases/(default)/documents';
const api = 'https://firestore.googleapis.com/v1/' + documents;
const privateHeaders = { 'Cache-Control': 'private, no-store' };
const fail = status => new Response(null, { status, headers: privateHeaders });
const str = stringValue => ({ stringValue });
const int = value => ({ integerValue: String(value) });
const packages = ['CVS', 'RENAL', 'BUNDLE', 'GIT', 'ENDOCRINE', 'METABOLISM', 'REPRODUCTIVE'];

export function currentAccess(fields) {
  if (fields?.status?.stringValue !== 'active') return false;
  const end = Number(fields.subscriptionEndsAt?.integerValue);
  if (end && end <= Date.now()) return false;
  if (!fields.isTrial?.booleanValue) return true;
  const trialEnd = Number(fields.trialEndsAtTimestamp?.integerValue ?? fields.trialEndsAtTimestamp?.doubleValue)
    || Date.parse(fields.trialEndsAt?.stringValue);
  return trialEnd > Date.now();
}

export function allowedModule(fields, id) {
  if (!['cvs', 'renal'].includes(id)) return false;
  if (fields.visibleModules) {
    return !!fields.visibleModules.arrayValue?.values?.some(item => item.stringValue === id);
  }
  const pkg = fields.package?.stringValue?.toLowerCase() || 'bundle';
  return pkg === 'bundle' || pkg.split('+').includes(id);
}

export async function access(request, env, uid, token) {
  if (request.method !== 'POST') return fail(405);
  const route = new URL(request.url).pathname;
  const device = request.headers.get('X-Device-Id');
  if (!/^DEV-[A-F0-9]{4}-[A-F0-9]{4}$/.test(device)) return fail(400);
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  // A transient profile lookup failure must not look like a revoked subscription.
  let user;
  try {
    const profile = await fetch(api + '/users/' + encodeURIComponent(uid), { headers });
    if (!profile.ok) {
      if (profile.status === 408 || profile.status >= 500) return fail(503);
      return fail([401,429].includes(profile.status) ? profile.status : 403);
    }
    user = await profile.json();
    if (!user?.fields) return fail(503);
  } catch {
    return fail(503);
  }
  const fields = user.fields;
  const devices = (fields.devices?.arrayValue?.values || []).map(item => item.stringValue);
  const bound = devices.includes(device);
  const active = currentAccess(fields);
  const success = () => Response.json({ ok: true }, { headers: privateHeaders });
  const update = (doc, changes, mask = Object.keys(changes)) => ({
    update: { name: doc.name, fields: changes },
    updateMask: { fieldPaths: mask },
    currentDocument: { updateTime: doc.updateTime },
  });
  async function commit(writes) {
    const result = await fetch(api + ':commit', {
      method: 'POST', headers, body: JSON.stringify({ writes }),
    });
    if (result.ok) return success();
    return fail([409, 400].includes(result.status) ? 409 : result.status);
  }
  if (route === '/api/bind-device') {
    if (env.BIND_DEVICE_LIMIT && !(await env.BIND_DEVICE_LIMIT.limit({ key: uid })).success) return fail(429);
    if (!active) return fail(403);
    if (bound) return success();
    if (devices.length >= Number(fields.maxDevices?.integerValue || 1)) return fail(409);
    return commit([update(user, { devices: { arrayValue: { values: [...devices, device].map(str) } } })]);
  }
  if (route.startsWith('/api/book/')) {
    const match = /^\/api\/book\/([a-z0-9_]+)\/(0|[1-9][0-9]{0,3})$/.exec(route);
    if (!match) return fail(404);
    const [, book, index] = match;
    const moduleId = book.split('_')[1];
    if (!active || !bound || !allowedModule(fields, moduleId)) return fail(403);
    const target = new URL('/books_chunks/' + book + '/c_' + index + '.chk', request.url);
    const asset = await env.ASSETS.fetch(new Request(target, { method: 'GET' }));
    if (asset.status !== 200 || asset.headers.get('Content-Type')?.includes('text/html')) return fail(404);
    return new Response(asset.body, { headers: { ...privateHeaders,
      'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' } });
  }
  if (route.startsWith('/api/bank/')) {
    const id = route.slice('/api/bank/'.length);
    if (!active || !bound || !allowedModule(fields, id)) return fail(403);
    const stream = await env.MEDBANK_BANKS.get('bank-' + id, 'stream');
    if (!stream) return fail(503);
    return new Response(stream, { headers: { ...privateHeaders, 'Content-Type': 'application/json' } });
  }
  if (route !== '/api/activate') return fail(404);
  if (!(await env.ACTIVATION_LIMIT.limit({ key: uid })).success) return fail(429);
  const code = request.headers.get('X-Activation-Code') || '';
  if (!/^[A-Z0-9-]{6,80}$/.test(code)) return fail(400);
  if (fields.redeemedCode?.stringValue === code && active && bound) return success();
  if (fields.status?.stringValue !== 'pending' && !(fields.status?.stringValue === 'active' &&
      (fields.isTrial?.booleanValue || !active))) return fail(403);
  const response = await fetch(api + '/activation_codes/' + code, { headers });
  if (!response.ok) return fail(404);
  const coupon = await response.json();
  const data = coupon.fields;
  const pkg = data.package?.stringValue;
  const expiry = data.expiry?.stringValue;
  const trial = expiry === 'TRIAL_5DAYS';
  if (!packages.includes(pkg) || data.isUsed?.booleanValue !== false ||
      (trial && fields.isTrial?.booleanValue)) return fail(409);
  const max = trial ? 1 : Number(data.maxDevices?.integerValue || 1);
  if (!bound && devices.length >= max) return fail(409);
  const changes = {
    status: str('active'), package: str(pkg), redeemedCode: str(code), maxDevices: int(max),
    isTrial: { booleanValue: trial },
    devices: { arrayValue: { values: (bound ? devices : [...devices, device]).map(str) } },
  };
  const mask = [...Object.keys(changes), 'visibleModules', 'trialEndsAtTimestamp', 'trialEndsAt', 'subscriptionEndsAt'];
  if (trial) {
    const end = Date.now() + 5 * 86400000;
    changes.trialEndsAtTimestamp = int(end);
    changes.trialEndsAt = str(new Date(end).toISOString());
  } else if (expiry === '20270930') {
    changes.subscriptionEndsAt = int(Date.UTC(2027, 9, 1));
  } else if (expiry !== '20991231') return fail(410);
  const consume = update(coupon, { isUsed: { booleanValue: true }, usedBy: str(uid) });
  consume.updateTransforms = [{ fieldPath: 'usedAt', setToServerValue: 'REQUEST_TIME' }];
  return commit([update(user, changes, mask), consume]);
}
