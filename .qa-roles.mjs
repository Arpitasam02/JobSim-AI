const base = 'http://localhost:4000';
const password = 'PlacePrep-Dev-2026!';

async function login(page, email) {
  const response = await page.request.post(`${base}/api/v1/auth/login`, { data: { email, password } });
  const body = await response.json().catch(() => ({}));
  return { status: response.status(), token: body.accessToken, user: body.user };
}

async function probe(page, token, paths) {
  const out = {};
  for (const path of paths) {
    const res = await page.request.get(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } });
    const payload = await res.json().catch(() => ({}));
    out[path] = { status: res.status(), sample: JSON.stringify(payload).slice(0, 260) };
  }
  return out;
}

export default async function run(page) {
  const result = {};

  const mentor = await login(page, 'mentor.1@example.test');
  result.mentorLogin = mentor.status;
  if (mentor.token) {
    result.mentor = await probe(page, mentor.token, ['/api/v1/mentor/dashboard', '/api/v1/mentor/mentees', '/api/v1/mentor/interviews']);
    // Open a mentee detail if one is assigned.
    const mentees = await page.request.get(`${base}/api/v1/mentor/mentees`, { headers: { Authorization: `Bearer ${mentor.token}` } });
    const list = (await mentees.json()).mentees ?? [];
    if (list.length) {
      result.menteeDetail = await probe(page, mentor.token, [`/api/v1/mentor/mentees/${list[0].id}`]);
    } else {
      result.menteeDetail = 'no mentees assigned';
    }
  }

  const admin = await login(page, 'super_admin.1@example.test');
  result.adminLogin = admin.status;
  if (admin.token) {
    result.admin = await probe(page, admin.token, [
      '/api/v1/admin/analytics',
      '/api/v1/admin/users',
      '/api/v1/admin/settings',
      '/api/v1/admin/roles',
      '/api/v1/admin/skills',
      '/api/v1/admin/questions',
      '/api/v1/admin/institutions',
      '/api/v1/admin/audit-logs',
    ]);
  }
  return result;
}
