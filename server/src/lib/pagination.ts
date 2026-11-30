export const DEFAULT_LIMIT = 20
export const MAX_LIMIT = 100

export interface PageRequest {
  page: number
  limit: number
}

export interface PageMeta {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface Paginated<T> {
  data: T[]
  meta: PageMeta
}

export function offsetOf({ page, limit }: PageRequest): number {
  return (page - 1) * limit
}

export function paginate<T>(data: T[], total: number, request: PageRequest): Paginated<T> {
  return {
    data,
    meta: {
      page: request.page,
      limit: request.limit,
      total,
      // A page count of 0 for an empty list reads better than 1 empty page.
      totalPages: total === 0 ? 0 : Math.ceil(total / request.limit),
    },
  }
}
