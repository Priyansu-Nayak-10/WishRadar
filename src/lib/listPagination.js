export const COLLECTION_PAGE_SIZE = 10

export function paginateList(items = [], page = 1, pageSize = COLLECTION_PAGE_SIZE) {
  const list = Array.isArray(items) ? items : []
  const size = Math.max(1, Number(pageSize) || COLLECTION_PAGE_SIZE)
  const totalItems = list.length
  const totalPages = Math.max(1, Math.ceil(totalItems / size))
  const parsed = Number.parseInt(String(page), 10)
  const safePage = Number.isFinite(parsed)
    ? Math.min(Math.max(1, parsed), totalPages)
    : 1
  const start = (safePage - 1) * size
  return {
    items: list.slice(start, start + size),
    safePage,
    totalPages,
    totalItems,
  }
}
