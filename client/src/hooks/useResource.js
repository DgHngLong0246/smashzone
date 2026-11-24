import { useEffect, useState } from 'react'
import { api } from '../services/api.js'

async function load(path, params, signal, allPages) {
  const result = await api.get(path, { params, signal })
  if (!allPages || (result.meta?.pages ?? 1) <= 1) return result
  const data = [...result.data]
  for (let page = 2; page <= result.meta.pages; page++) {
    const next = await api.get(path, { params: { ...params, page }, signal })
    data.push(...next.data)
  }
  return { ...result, data }
}

export function useResource(path, params, allPages = false) {
  const [revision, setRevision] = useState(0)
  const query = JSON.stringify(params ?? {})
  const key = JSON.stringify([path, query, revision])
  const [state, setState] = useState(null)

  useEffect(() => {
    if (!path) return
    const request = new AbortController()
    load(path, JSON.parse(query), request.signal, allPages).then(
      result => { if (!request.signal.aborted) setState({ key, ...result }) },
      error => { if (!request.signal.aborted) setState({ key, error }) },
    )
    return () => request.abort()
  }, [key, path, query, allPages])

  return {
    ...(state?.key === key ? state : { loading: Boolean(path) }),
    reload: () => setRevision(value => value + 1),
  }
}

export function useTaxonomy(admin = false) {
  const categories = useResource(admin ? '/admin/categories' : '/categories', { limit: 100 }, true)
  const brands = useResource('/brands', { limit: 100 }, true)
  return {
    categories: categories.data ?? [], brands: brands.data ?? [],
    loading: categories.loading || brands.loading, error: categories.error || brands.error,
    reload: () => { categories.reload(); brands.reload() },
  }
}
