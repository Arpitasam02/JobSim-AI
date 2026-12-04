const base = 'http://127.0.0.1:4000';
const login = await fetch(`${base}/api/v1/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'candidate.1@example.test', password: 'PlacePrep-Dev-2026!' }),
});
const auth = await login.json();
console.log('login', login.status);
const token = auth.accessToken;
const probe = async (path) => {
  const response = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await response.text();
  console.log(String(response.status).padEnd(4), path.padEnd(45), body.slice(0, 110).replace(/\s+/g, ' '));
};
await probe('/api/v1/engagement/summary');
await probe('/api/v1/jobs?page=1&pageSize=12&eligibleOnly=true');
await probe('/api/v1/jobs/applications/mine');
await probe('/api/v1/jobs/companies');
await probe('/api/v1/candidate/me');
await probe('/api/v1/placement/overview');
