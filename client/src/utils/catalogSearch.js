export function catalogSearchParams(filters) {
  const term = filters.q?.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd')
    .trim().replace(/\s+/g, ' ')
  if (term !== 'vot cau long' || (filters.category && filters.category !== 'vot-cau-long')) return filters
  const { q, ...params } = filters
  return { ...params, category: 'vot-cau-long' }
}
