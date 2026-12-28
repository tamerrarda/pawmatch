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
// On failure the thrown error carries .notices as well.
export async function withRole(appRole, fn) {
  const dbRole = DB_ROLES[appRole];
  if (!dbRole) throw new Error(`Unknown app role: ${appRole}`);

  const client = await pool.connect();
  const notices = [];
  const onNotice = (msg) => notices.push(msg.message);
  client.on('notice', onNotice);

  let broken = false;
  try {
    await client.query(`SET ROLE ${dbRole}`);
    const result = await fn(client);
    return { result, notices };
  } catch (err) {
    err.notices = notices;
    throw err;
  } finally {
    client.off('notice', onNotice);
    try {
      await client.query('RESET ROLE');
    } catch {
      broken = true;
    }
    client.release(broken);
  }
}

export function closePool() {
  return pool.end();
}
