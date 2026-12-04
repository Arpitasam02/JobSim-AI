export function postgresConnectionOptions(connectionString, variableName = 'DATABASE_URL') {
  if (typeof connectionString !== 'string' || !connectionString.trim()) {
    throw new Error(`${variableName} is required. Set it in backend/.env before connecting.`);
  }

  let sslRequired;
  try {
    sslRequired = new URL(connectionString).searchParams.get('sslmode')?.toLowerCase() === 'require';
  } catch {
    throw new Error(`${variableName} must be a valid PostgreSQL connection URL.`);
  }

  return {
    connectionString,
    ...(sslRequired ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

// Neon (and most hosted poolers) put PgBouncer in front of the database on a
// `-pooler.` hostname. PgBouncer in transaction mode hands a *server*
// connection back at COMMIT, so session-level state does not survive: an
// advisory lock taken by the seed is released the moment its statement ends,
// which silently turns the seed/role-check mutex into a no-op. The seed
// therefore talks to the direct endpoint even when DATABASE_URL is the pooled
// one the API uses.
export function directEndpointUrl(connectionString) {
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    return connectionString;
  }
  // Only Neon's documented layout is rewritten:
  //   ep-<id>-pooler.<region>.aws.neon.tech  ->  ep-<id>.<region>.aws.neon.tech
  // Other providers use different pooler naming, so guessing at their endpoint
  // scheme would silently send the seed to a host that does not exist.
  if (!/(^|\.)neon\.tech$/i.test(url.hostname)) return connectionString;
  const [firstLabel, ...rest] = url.hostname.split('.');
  if (!/-pooler$/i.test(firstLabel)) return connectionString;
  url.hostname = [firstLabel.replace(/-pooler$/i, ''), ...rest].join('.');
  return url.toString();
}

export function seedConnectionOptions(connectionString, variableName = 'DATABASE_URL') {
  const options = postgresConnectionOptions(connectionString, variableName);
  const direct = directEndpointUrl(options.connectionString);
  if (direct === options.connectionString) return options;
  console.info('Seed uses the direct endpoint; the pooled URL cannot hold a session advisory lock.');
  return { ...options, connectionString: direct };
}

export function postgresDatabaseTarget(connectionString) {
  const url = new URL(connectionString);
  return {
    host: url.hostname.toLowerCase().replace(/\.$/, ''),
    port: url.port || '5432',
    database: decodeURIComponent(url.pathname.replace(/^\/+/, '')),
  };
}

export function assertLocalTestDatabase(testUrl, allowRemote = false) {
  const target = postgresDatabaseTarget(testUrl);
  if (!allowRemote && target.host !== 'localhost' && target.host !== '127.0.0.1') {
    throw new Error('Test database must use localhost or 127.0.0.1 unless ALLOW_REMOTE_TEST_DB=true.');
  }
  return target;
}

export function testPostgresConnectionOptions(primaryUrl, testUrl) {
  if (typeof testUrl !== 'string' || !testUrl.trim()) {
    throw new Error('DATABASE_URL_TEST is required. Set it in backend/.env before running integration tests.');
  }
  if (primaryUrl) {
    const primary = postgresDatabaseTarget(primaryUrl);
    const test = postgresDatabaseTarget(testUrl);
    if (primary.host === test.host && primary.port === test.port && primary.database === test.database) {
      throw new Error('DATABASE_URL_TEST must point to a separate database from DATABASE_URL.');
    }
  }
  return postgresConnectionOptions(testUrl, 'DATABASE_URL_TEST');
}