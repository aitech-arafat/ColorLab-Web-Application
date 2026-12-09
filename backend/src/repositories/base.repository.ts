import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  assertAllowedIdentifier,
  executeStatement,
  executeWithConnection,
  queryRows,
  queryWithConnection,
  type SqlParam,
  withDeadlockRetry,
  withTransaction,
} from '../config/database.js';

export abstract class BaseRepository {
  protected async findRows<T extends RowDataPacket[]>(
    sql: string,
    params: SqlParam[] = [],
  ): Promise<T> {
    return queryRows<T>(sql, params);
  }

  protected async runStatement(sql: string, params: SqlParam[] = []): Promise<ResultSetHeader> {
    return executeStatement(sql, params);
  }

  protected async findRowsWithConnection<T extends RowDataPacket[]>(
    connection: PoolConnection,
    sql: string,
    params: SqlParam[] = [],
  ): Promise<T> {
    return queryWithConnection<T>(connection, sql, params);
  }

  protected async runStatementWithConnection(
    connection: PoolConnection,
    sql: string,
    params: SqlParam[] = [],
  ): Promise<ResultSetHeader> {
    return executeWithConnection(connection, sql, params);
  }

  protected async transaction<T>(fn: (connection: PoolConnection) => Promise<T>): Promise<T> {
    return withDeadlockRetry(() => withTransaction(fn));
  }

  protected allowIdentifier<T extends string>(
    value: string,
    allowed: readonly T[],
    label?: string,
  ): T {
    return assertAllowedIdentifier(value, allowed, label);
  }
}
