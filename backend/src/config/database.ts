import mysql, {
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from 'mysql2/promise';
import { env, isDatabaseConfigured } from './env.js';
import { AppError } from '../errors/AppError.js';

let pool: Pool | null = null;

export type SqlParam = string | number | boolean | bigint | Date | Buffer | null;

export function getPool(): Pool | null {
  if (!isDatabaseConfigured()) {
    return null;
  }

  if (!pool) {
    pool = mysql.createPool({
      host: env.DB_HOST,
      port: env.DB_PORT,
      database: env.DB_NAME,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      waitForConnections: true,
      connectionLimit: env.DB_POOL_LIMIT,
      queueLimit: 0,
      connectTimeout: env.DB_CONNECT_TIMEOUT_MS,
      charset: 'utf8mb4',
      timezone: 'Z',
      decimalNumbers: false,
      supportBigNumbers: true,
      bigNumberStrings: true,
      multipleStatements: false,
    });
  }

  return pool;
}

export function requirePool(): Pool {
  const activePool = getPool();
  if (!activePool) {
    throw new AppError(
      'Database is not configured. Complete MySQL configuration before executing queries.',
      503,
      'DATABASE_NOT_CONFIGURED',
    );
  }
  return activePool;
}

interface MysqlErrorLike {
  code?: string;
  errno?: number;
  sqlState?: string;
}

export function isDeadlockError(error: unknown): boolean {
  const err = error as MysqlErrorLike | null;
  return err?.code === 'ER_LOCK_DEADLOCK' || err?.errno === 1213;
}

function logSanitizedDbError(err: MysqlErrorLike | null, mappedCode: string): void {
  if (process.env.NODE_ENV === 'test' || !err?.code) {
    return;
  }
  console.error('[DatabaseError]', {
    mysqlCode: err.code,
    errno: err.errno ?? null,
    sqlState: err.sqlState ?? null,
    mappedCode,
  });
}

export function mapDatabaseError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  const err = error as MysqlErrorLike | null;
  switch (err?.code) {
    case 'ER_DUP_ENTRY':
      return new AppError('A record with this unique value already exists.', 409, 'DUPLICATE_ENTRY');
    case 'ER_NO_REFERENCED_ROW_2':
    case 'ER_NO_REFERENCED_ROW':
      return new AppError(
        'Referenced parent record does not exist.',
        400,
        'INVALID_FOREIGN_KEY',
      );
    case 'ER_ROW_IS_REFERENCED_2':
    case 'ER_ROW_IS_REFERENCED':
      return new AppError(
        'Record cannot be deleted or modified because dependent records exist.',
        409,
        'FOREIGN_KEY_CONSTRAINT',
      );
    case 'ER_DATA_TOO_LONG':
    case 'ER_TRUNCATED_WRONG_VALUE':
    case 'ER_WARN_DATA_OUT_OF_RANGE':
    case 'WARN_DATA_TRUNCATED':
      return new AppError(
        'One or more submitted values exceed allowed format or length limits.',
        400,
        'INVALID_DATA_VALUE',
      );
    case 'ER_BAD_FIELD_ERROR':
      logSanitizedDbError(err, 'SCHEMA_COLUMN_MISSING');
      return new AppError(
        'Database schema is out of sync (missing expected column). Please run database diagnostics and pending migrations.',
        500,
        'SCHEMA_COLUMN_MISSING',
      );
    case 'ER_NO_SUCH_TABLE':
      logSanitizedDbError(err, 'SCHEMA_TABLE_MISSING');
      return new AppError(
        'Database schema is incomplete (missing expected table). Please run database diagnostics and pending migrations.',
        500,
        'SCHEMA_TABLE_MISSING',
      );
    case 'ER_PARSE_ERROR':
      logSanitizedDbError(err, 'SQL_SYNTAX_ERROR');
      return new AppError(
        'A database query could not be parsed safely without exposing internal details.',
        500,
        'SQL_SYNTAX_ERROR',
      );
    case 'ER_ACCESS_DENIED_ERROR':
    case 'ER_DBACCESS_DENIED_ERROR':
      logSanitizedDbError(err, 'DATABASE_AUTH_FAILED');
      return new AppError(
        'Database authentication failed. Please verify database user credentials and privileges.',
        503,
        'DATABASE_AUTH_FAILED',
      );
    case 'ER_BAD_DB_ERROR':
      logSanitizedDbError(err, 'DATABASE_NOT_FOUND');
      return new AppError(
        'Configured database was not found on the MySQL server.',
        503,
        'DATABASE_NOT_FOUND',
      );
    case 'ER_CON_COUNT_ERROR':
      logSanitizedDbError(err, 'DATABASE_TOO_MANY_CONNECTIONS');
      return new AppError(
        'Database connection limit reached. Please retry shortly.',
        503,
        'DATABASE_TOO_MANY_CONNECTIONS',
      );
    case 'ECONNREFUSED':
    case 'ECONNRESET':
    case 'ETIMEDOUT':
    case 'ENOTFOUND':
    case 'EHOSTUNREACH':
    case 'PROTOCOL_CONNECTION_LOST':
    case 'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR':
    case 'ER_SERVER_SHUTDOWN':
      logSanitizedDbError(err, 'DATABASE_UNAVAILABLE');
      return new AppError(
        'Database service is currently unavailable. Please verify MySQL connectivity.',
        503,
        'DATABASE_UNAVAILABLE',
      );
    case 'ER_LOCK_DEADLOCK':
    case 'ER_LOCK_WAIT_TIMEOUT':
      return new AppError(
        'Database lock conflict occurred. Please retry the operation.',
        503,
        'DATABASE_LOCK_CONFLICT',
      );
    default:
      logSanitizedDbError(err, 'DATABASE_ERROR');
      return new AppError(
        'A database operation failed safely without exposing internal details.',
        500,
        'DATABASE_ERROR',
      );
  }
}

export async function queryRows<T extends RowDataPacket[]>(
  sql: string,
  params: SqlParam[] = [],
): Promise<T> {
  const activePool = requirePool();
  try {
    const [rows] = await activePool.execute<T>(sql, params);
    return rows;
  } catch (error) {
    throw mapDatabaseError(error);
  }
}

export async function executeStatement(
  sql: string,
  params: SqlParam[] = [],
): Promise<ResultSetHeader> {
  const activePool = requirePool();
  try {
    const [result] = await activePool.execute<ResultSetHeader>(sql, params);
    return result;
  } catch (error) {
    throw mapDatabaseError(error);
  }
}

export async function queryWithConnection<T extends RowDataPacket[]>(
  connection: PoolConnection,
  sql: string,
  params: SqlParam[] = [],
): Promise<T> {
  try {
    const [rows] = await connection.execute<T>(sql, params);
    return rows;
  } catch (error) {
    throw mapDatabaseError(error);
  }
}

export async function executeWithConnection(
  connection: PoolConnection,
  sql: string,
  params: SqlParam[] = [],
): Promise<ResultSetHeader> {
  try {
    const [result] = await connection.execute<ResultSetHeader>(sql, params);
    return result;
  } catch (error) {
    throw mapDatabaseError(error);
  }
}

export async function withTransaction<T>(
  fn: (connection: PoolConnection) => Promise<T>,
): Promise<T> {
  const activePool = requirePool();
  const connection = await activePool.getConnection();

  try {
    await connection.beginTransaction();
    const result = await fn(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // Secondary rollback error ignored; original error takes precedence
    }
    throw mapDatabaseError(error);
  } finally {
    connection.release();
  }
}

export async function withDeadlockRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 3,
): Promise<T> {
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      return await operation();
    } catch (error) {
      if (attempt < maxAttempts && isDeadlockError(error)) {
        await new Promise((resolve) => setTimeout(resolve, 40 * attempt));
        continue;
      }
      throw mapDatabaseError(error);
    }
  }
}

export function assertAllowedIdentifier<T extends string>(
  value: string,
  allowed: readonly T[],
  label = 'identifier',
): T {
  if (!allowed.includes(value as T)) {
    throw new AppError(`Invalid ${label} specified.`, 400, 'INVALID_SQL_IDENTIFIER');
  }
  return value as T;
}

export type DetailedReadinessStatus =
  | 'not_configured'
  | 'unreachable'
  | 'not_installed'
  | 'pending_migrations'
  | 'ready';

export interface DatabaseReadiness {
  connected: boolean;
  status: DetailedReadinessStatus;
  latencyMs?: number;
}

export async function checkDatabaseReadiness(
  expectedMigrationCount = 0,
): Promise<DatabaseReadiness> {
  const activePool = getPool();
  if (!activePool) {
    return {
      connected: false,
      status: 'not_configured',
    };
  }

  const startedAt = Date.now();
  let connection: PoolConnection | null = null;

  try {
    connection = await activePool.getConnection();
    await connection.query('SELECT 1');

    // Check schema_migrations ledger existence without leaking table schemas in response
    const [migrationTableRows] = await connection.query<RowDataPacket[]>(
      "SHOW TABLES LIKE 'schema_migrations'",
    );
    if (migrationTableRows.length === 0) {
      return {
        connected: true,
        status: 'not_installed',
        latencyMs: Date.now() - startedAt,
      };
    }

    const [failedRows] = await connection.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS cnt FROM schema_migrations WHERE status = 'failed'",
    );
    const failedCount = Number(failedRows[0]?.cnt ?? 0);
    if (failedCount > 0) {
      return {
        connected: true,
        status: 'pending_migrations',
        latencyMs: Date.now() - startedAt,
      };
    }

    const [appliedRows] = await connection.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS cnt FROM schema_migrations WHERE status = 'applied'",
    );
    const appliedCount = Number(appliedRows[0]?.cnt ?? 0);
    if (expectedMigrationCount > 0 && appliedCount < expectedMigrationCount) {
      return {
        connected: true,
        status: 'pending_migrations',
        latencyMs: Date.now() - startedAt,
      };
    }

    const [installTableRows] = await connection.query<RowDataPacket[]>(
      "SHOW TABLES LIKE 'installation_metadata'",
    );
    if (installTableRows.length > 0) {
      const [installRows] = await connection.query<RowDataPacket[]>(
        'SELECT is_installed FROM installation_metadata WHERE is_installed = 1 LIMIT 1',
      );
      if (installRows.length === 0) {
        return {
          connected: true,
          status: 'not_installed',
          latencyMs: Date.now() - startedAt,
        };
      }
    }

    return {
      connected: true,
      status: 'ready',
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    return {
      connected: false,
      status: 'unreachable',
    };
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
