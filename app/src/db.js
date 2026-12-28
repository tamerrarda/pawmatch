// Database access. Plain parameterized SQL only (no ORM).
// Req 13: every request runs on its own pooled connection after SET ROLE,
// so privilege differences are enforced by PostgreSQL itself.
// Req 12: trigger RAISE NOTICE messages are collected and shown in the UI.
import pg from 'pg';

// Connection settings come from PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD.
const pool = new pg.Pool({ max: 10 });

// Idle connections break when PostgreSQL stops or restarts. Without a listener
// that error would end the process; the pool replaces the connection by itself.
pool.on('error', (err) => console.warn(`Idle database connection lost: ${err.message}`));

// App role -> database role. SET ROLE cannot take a bind parameter,
// so only these whitelisted names are ever interpolated.
const DB_ROLES = { admin: 'admin_role', candidate: 'candidate_role' };

// Runs before login, as pawmatch_app itself (no SET ROLE).
export function queryAsApp(text, params) {
  return pool.query(text, params);
}

// Runs fn(client) as the given app role. Returns { result, notices }.
// On failure the thrown error carries .notices and .connectionLost as well.
// Nothing is retried after a lost connection: a write may already be saved.
export async function withRole(appRole, fn) {
  const dbRole = DB_ROLES[appRole];
  if (!dbRole) throw new Error(`Unknown app role: ${appRole}`);

  const client = await pool.connect();
  // The pool listens for errors only while a connection is idle. Without this
  // listener, losing the connection here would end the process.
  let connectionLost = false;
  const onError = (err) => {
    connectionLost = true;
    console.warn(`Database connection lost during a request: ${err.message}`);
  };
  client.on('error', onError);

  const notices = [];
  const onNotice = (msg) => notices.push(msg.message);
  client.on('notice', onNotice);

  let failure;
  try {
    await client.query(`SET ROLE ${dbRole}`);
    const result = await fn(client);
    return { result, notices };
  } catch (err) {
    failure = err;
    err.notices = notices;
    throw err;
  } finally {
    client.off('notice', onNotice);
    if (!connectionLost) {
      try {
        await client.query('RESET ROLE');
      } catch {
        connectionLost = true;
      }
    }
    if (failure) failure.connectionLost = connectionLost;
    client.release(connectionLost);   // true: the pool drops this connection
    client.off('error', onError);     // the pool listens again from here on
  }
}

export function closePool() {
  return pool.end();
}
