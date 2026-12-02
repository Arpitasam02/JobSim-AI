export default async function run(page, ui) {
  const result = { role: 'placement_officer' };
  const response = await page.request.post('http://localhost:4000/api/v1/auth/login', {
    data: { email: 'placement_officer.1@example.test', password: 'PlacePrep-Dev-2026!' },
  });
  result.loginStatus = response.status();
  const body = await response.json().catch(() => ({}));
  if (!response.ok()) return { ...result, error: body };
  const token = body.accessToken;
  const headers = { Authorization: `Bearer ${token}` };

  for (const path of [
    '/api/v1/officer/institutions',
    '/api/v1/officer/dashboard',
    '/api/v1/officer/batches',
    '/api/v1/officer/students',
    '/api/v1/officer/drives',
    '/api/v1/officer/assignments',
    '/api/v1/officer/outcomes',
  ]) {
    const res = await page.request.get(`http://localhost:4000${path}`, { headers });
    const payload = await res.json().catch(() => ({}));
    result[path] = { status: res.status(), keys: Object.keys(payload), sample: JSON.stringify(payload).slice(0, 220) };
  }
  return result;
}
