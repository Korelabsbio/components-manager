const BASE = '/api'

// ── Token management ──
function getToken() {
  return localStorage.getItem('cm_token')
}

function setToken(token) {
  localStorage.setItem('cm_token', token)
}

function clearToken() {
  localStorage.removeItem('cm_token')
  localStorage.removeItem('cm_user')
}

function getUser() {
  try { return JSON.parse(localStorage.getItem('cm_user')) } catch { return null }
}

function setUser(user) {
  localStorage.setItem('cm_user', JSON.stringify(user))
}

// ── Base fetch with auth ──
async function fetchApi(path, options = {}) {
  const token = getToken()
  const headers = { 'Content-Type': 'application/json', ...options.headers }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`${BASE}${path}`, { ...options, headers })

  if (res.status === 401) {
    clearToken()
    window.location.href = '/'
    throw new Error('Sessione scaduta')
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || 'Errore API')
  }
  return res.json()
}

async function fetchApiWithAuth(url, options = {}) {
  const token = getToken()
  const headers = { ...options.headers }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  const res = await fetch(url, { ...options, headers })
  if (res.status === 401) {
    clearToken()
    window.location.href = '/'
    throw new Error('Sessione scaduta')
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || 'Errore')
  }
  return res
}

function downloadFile(url, filename) {
  const token = getToken()
  const headers = {}
  if (token) headers['Authorization'] = `Bearer ${token}`

  return fetch(url, { headers }).then(res => {
    if (res.status === 401) { clearToken(); window.location.href = '/'; throw new Error('Sessione scaduta') }
    if (!res.ok) throw new Error('Errore download')
    return res.blob()
  }).then(blob => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(a.href)
  })
}

export const api = {
  // Auth
  login: (username, password) => fetchApi('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  getMe: () => fetchApi('/auth/me'),
  setup: (username, password) => fetchApi('/auth/setup', { method: 'POST', body: JSON.stringify({ username, password }) }),
  register: (data) => fetchApi('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  listUsers: () => fetchApi('/auth/users'),
  updateUser: (id, data) => fetchApi(`/auth/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  changePassword: (oldPw, newPw) => fetchApi('/auth/change-password', { method: 'POST', body: JSON.stringify({ old_password: oldPw, new_password: newPw }) }),

  // Token helpers
  getToken, setToken, clearToken, getUser, setUser,
  isLoggedIn: () => !!getToken(),

  // Health
  health: () => fetchApi('/health'),

  // Components
  getComponents: (params = {}) => {
    const qs = new URLSearchParams()
    if (params.q) qs.set('q', params.q)
    if (params.category_id) qs.set('category_id', params.category_id)
    const s = qs.toString()
    return fetchApi(`/components${s ? '?' + s : ''}`)
  },
  getFilteredComponents: (filters) => fetchApi('/components/filtered', {
    method: 'POST', body: JSON.stringify(filters),
  }),
  getComponent: (id) => fetchApi(`/components/${id}`),
  createComponent: (data) => fetchApi('/components', { method: 'POST', body: JSON.stringify(data) }),
  updateComponent: (id, data) => fetchApi(`/components/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteComponent: (id) => fetchApi(`/components/${id}`, { method: 'DELETE' }),
  getFields: (compId) => fetchApi(`/components/${compId}/fields`),
  saveFields: (compId, fields) => fetchApi(`/components/${compId}/fields`, { method: 'PUT', body: JSON.stringify({ fields }) }),
  getFieldSuggestions: (compId) => fetchApi(`/components/${compId}/field-suggestions`),
  getDescriptionSuggestions: (catId) => fetchApi(`/categories/${catId}/description-suggestions`),
  getCategorySuggestions: (catId) => fetchApi(`/categories/${catId}/suggestions`),
  getMpns: (compId) => fetchApi(`/components/${compId}/mpns`),
  addMpn: (compId, data) => fetchApi(`/components/${compId}/mpns`, { method: 'POST', body: JSON.stringify(data) }),
  updateMpn: (mpnId, data) => fetchApi(`/mpns/${mpnId}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteMpn: (mpnId) => fetchApi(`/mpns/${mpnId}`, { method: 'DELETE' }),
  setPreferred: (compId, mpnId) => fetchApi(`/components/${compId}/mpns/${mpnId}/preferred`, { method: 'POST' }),
  getSuppliers: (compId) => fetchApi(`/components/${compId}/suppliers`),
  addSupplierPart: (data) => fetchApi('/supplier-parts', { method: 'POST', body: JSON.stringify(data) }),
  updateSupplierPart: (id, data) => fetchApi(`/supplier-parts/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteSupplierPart: (id) => fetchApi(`/supplier-parts/${id}`, { method: 'DELETE' }),
  // Componenti senza symbol e/o footprint (missing: any | symbol | footprint)
  getPendingComponents: (missing = 'any') => fetchApi(`/components/pending?missing=${missing}`),
  getPendingCount: () => fetchApi('/components/pending/count'),
  setKicadRefs: (id, data) => fetchApi(`/components/${id}/kicad-refs`, { method: 'PUT', body: JSON.stringify(data) }),
  getCategories: () => fetchApi('/categories'),
  createCategory: (path) => fetchApi('/categories', { method: 'POST', body: JSON.stringify({ path }) }),
  getCategoryFilters: (categoryId) => fetchApi(`/categories/${categoryId}/filters`),
  previewDeleteCategory: (id) => fetchApi(`/categories/${id}/delete-preview`),
  deleteCategory: (id, confirmPath) => fetchApi(
    `/categories/${id}?confirm_path=${encodeURIComponent(confirmPath)}`, { method: 'DELETE' }
  ),
  getManufacturers: () => fetchApi('/manufacturers'),
  getCurrencies: () => fetchApi('/currencies'),
  regenerateKicad: () => fetchApi('/kicad/regenerate', { method: 'POST' }),
  getKicadViews: () => fetchApi('/kicad/views'),
  getDblSettings: () => fetchApi('/kicad/dbl-settings'),
  saveDblSettings: (payload) => fetchApi('/kicad/dbl-settings', {
    method: 'PUT', body: JSON.stringify(payload),
  }),
  downloadKicadDbl: () => downloadFile(`${BASE}/kicad/generate-dbl`, 'components_manager.kicad_dbl'),
  downloadCsvTemplate: () => downloadFile(`${BASE}/csv/template`, 'components_template.csv'),
  exportCsv: (categoryId) => {
    const qs = categoryId ? `?category_id=${categoryId}` : ''
    return downloadFile(`${BASE}/csv/export${qs}`, 'components_export.csv')
  },
  previewCsv: async (file, mode = 'skip') => {
    const token = getToken()
    const formData = new FormData()
    formData.append('file', file)
    const headers = {}
    if (token) headers['Authorization'] = `Bearer ${token}`
    const res = await fetch(`${BASE}/csv/preview?mode=${mode}`, { method: 'POST', body: formData, headers })
    if (res.status === 401) { clearToken(); window.location.href = '/'; throw new Error('Sessione scaduta') }
    if (!res.ok) { const err = await res.json().catch(() => ({ detail: res.statusText })); throw new Error(err.detail || 'Errore preview') }
    return res.json()
  },
  importCsv: async (file, mode = 'skip', selectedLines = null) => {
    const token = getToken()
    const formData = new FormData()
    formData.append('file', file)
    let qs = `?mode=${mode}`
    if (selectedLines && selectedLines.length > 0) qs += `&selected_lines=${selectedLines.join(',')}`
    const headers = {}
    if (token) headers['Authorization'] = `Bearer ${token}`
    const res = await fetch(`${BASE}/csv/import${qs}`, { method: 'POST', body: formData, headers })
    if (res.status === 401) { clearToken(); window.location.href = '/'; throw new Error('Sessione scaduta') }
    if (!res.ok) { const err = await res.json().catch(() => ({ detail: res.statusText })); throw new Error(err.detail || 'Errore import') }
    return res.json()
  },
}
