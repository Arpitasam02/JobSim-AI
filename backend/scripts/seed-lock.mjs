// Postgres advisory lock shared by the seed and the role harness.
//
// The seed inserts and upserts candidate activity (attempts, interviews,
// applications, role-fit rows) while holding one open transaction, and the
// role checks read that same workspace. An exclusive advisory lock keeps the
// two from overlapping: the checks wait for a running seed to commit, and a
// seed started mid-check waits for the checks to finish.
const SEED_LOCK_KEY = 0x504c5052; // "PLPR"

export async function lockSeedWorkspace(client) {
  await client.query('SELECT pg_advisory_lock($1)', [SEED_LOCK_KEY]);
}

export async function unlockSeedWorkspace(client) {
  await client.query('SELECT pg_advisory_unlock($1)', [SEED_LOCK_KEY]).catch(() => { });
}
