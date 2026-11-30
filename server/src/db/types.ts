/**
 * The whole application talks to Postgres through this one interface.
 *
 * Production supplies a node-postgres implementation (src/db/pool.ts). The
 * test suite supplies a PGlite one - real Postgres compiled to WebAssembly,
 * running in process (tests/helpers/pglite.ts). Both are genuine Postgres, so
 * tests exercise real CHECK constraints, foreign keys and rollback behaviour
 * rather than a mock's idea of them.
 *
 * Keeping the surface this small is what makes that substitution possible:
 * two methods, no connection pooling or driver detail leaking upwards.
 */
export interface QueryResult<T> {
  rows: T[]
  rowCount: number
}

export interface Db {
  query<T = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>>

  /**
   * Runs `fn` inside a transaction, committing if it resolves and rolling back
   * if it throws. The `tx` handle passed to `fn` is bound to the transaction's
   * connection - every query the domain layer makes must go through it, or it
   * will land outside the transaction.
   *
   * Nested calls are mapped to savepoints, so a service that opens a
   * transaction can safely call another one that does the same.
   */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>

  close(): Promise<void>
}

/** Postgres error codes this codebase reacts to by name rather than by number. */
export const PG_ERROR = {
  uniqueViolation: '23505',
  foreignKeyViolation: '23503',
  checkViolation: '23514',
  notNullViolation: '23502',
} as const

export function isPgError(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === code
}

/** The constraint name Postgres reports, when it reports one. */
export function pgConstraint(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  return (error as { constraint?: string }).constraint
}
