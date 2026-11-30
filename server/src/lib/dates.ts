/**
 * Row values come back as `Date` from one driver and as `string` from another,
 * depending on the type parsers in force. The API contract is ISO strings, so
 * both are normalised here instead of in every mapper.
 */

export function toIso(value: Date | string): string {
  if (value instanceof Date) return value.toISOString()
  return new Date(value).toISOString()
}

export function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null
  return toIso(value)
}

/** A Postgres `date` as a plain calendar date, with no timezone shifting applied. */
export function toDateOnly(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null
  if (value instanceof Date) {
    const year = value.getUTCFullYear()
    const month = String(value.getUTCMonth() + 1).padStart(2, '0')
    const day = String(value.getUTCDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  return value.slice(0, 10)
}

/** Postgres NUMERIC may arrive as a string; the contract says number. */
export function toNumberOrNull(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null
  return typeof value === 'number' ? value : Number(value)
}

export function toNumber(value: number | string | null | undefined, fallback = 0): number {
  const parsed = toNumberOrNull(value)
  return parsed === null || Number.isNaN(parsed) ? fallback : parsed
}
