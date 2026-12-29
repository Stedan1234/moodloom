// API client. Always the page's own origin: in development Vite proxies /api
// and /uploads to the backend, in production the backend serves this app
// itself. There is no setting for another address on purpose, because the
// session cookie would not travel to it and nobody could log in.
const API = '/api'

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message)
    this.status = status
    this.code = code
  }
}

// The session itself is an httpOnly cookie this code can't read. All that is
// kept here is a flag saying "this browser has signed in", so the first paint
// knows whether to show the front door or the projects.
const FLAG_KEY = 'moodloom_session'
const LEGACY_TOKEN_KEY = 'moodloom_token'
let signedIn = false
const store = {
  get: (key) => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set: (key, value) => {
    try {
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
    } catch {
      /* storage is blocked: the flag lasts for this page only */
    }
  },
}
function markSignedIn(yes) {
  signedIn = yes
  store.set(FLAG_KEY, yes ? '1' : null)
}
const hasSession = () => signedIn || Boolean(store.get(FLAG_KEY)) || Boolean(store.get(LEGACY_TOKEN_KEY))

// The header marks a request as coming from this app. Another site can't add
// it without permission, which is what stops it from using the cookie.
const CLIENT = { 'X-Moodloom-Client': 'web' }

let starting = null
// Accounts are anonymous until someone chooses to save theirs, so the first
// call that needs one makes it. Shared promise: ten parallel calls on first
// load must not create ten accounts.
async function ensureSession() {
  const legacy = store.get(LEGACY_TOKEN_KEY)
  if (!legacy && hasSession()) return
  if (!starting) {
    starting = (async () => {
      if (legacy) {
        // Moodloom 3 kept the token itself in local storage. Trade it in.
        const res = await fetch(`${API}/auth/session`, { method: 'POST', headers: { ...CLIENT, Authorization: `Bearer ${legacy}` } })
        if (res.ok || res.status === 401) store.set(LEGACY_TOKEN_KEY, null)
        // An expired one is left to the next call, which reports it properly.
        markSignedIn(true)
        return
      }
      const res = await fetch(`${API}/auth/anonymous`, { method: 'POST', headers: CLIENT })
      if (!res.ok) throw await readError(res)
      markSignedIn(true)
    })().finally(() => {
      starting = null
    })
  }
  return starting
}

// Ask who is signed in straight after signing in. If the browser didn't keep
// the cookie, everything would otherwise just drop back to the front page.
async function confirmSession() {
  await request('/account', { auth: false }).catch((err) => {
    if (err.status !== 401) throw err
    markSignedIn(false)
    throw new ApiError('That worked, but this browser didn’t keep you logged in. Check that cookies are allowed for this site, then try again.', 401, 'NO_COOKIE')
  })
}

async function readError(res) {
  const body = await res.json().catch(() => ({}))
  // Something in front of the API answered, because the API itself isn't there.
  if (!body.error && [502, 503, 504].includes(res.status)) {
    return new ApiError(import.meta.env.DEV ? 'The backend isn’t running. Start it with “npm run dev” in the backend folder, then refresh.' : 'Moodloom can’t be reached right now. Your work is safe. Try again in a minute.', res.status, 'OFFLINE')
  }
  return new ApiError(body.error || `Request failed (${res.status})`, res.status, body.code)
}

async function request(path, { method = 'GET', body, auth = true, form } = {}) {
  const headers = { ...CLIENT }
  if (auth) await ensureSession()
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let res
  try {
    res = await fetch(`${API}${path}`, { method, headers, body: form || (body !== undefined ? JSON.stringify(body) : undefined) })
  } catch {
    throw new ApiError('Can’t reach Moodloom. Check your connection, or that the server is running.', 0, 'NETWORK')
  }
  if (res.status === 401 && auth) {
    // The session no longer verifies (signed out everywhere, password
    // changed elsewhere). Drop it and tell the app, which decides what to show.
    markSignedIn(false)
    window.dispatchEvent(new Event('moodloom:signed-out'))
    throw new ApiError('You’ve been signed out. Log in again to carry on.', 401, 'SIGNED_OUT')
  }
  if (!res.ok) throw await readError(res)
  if (res.status === 204) return null
  return res.json()
}

const get = (path) => request(path)
const post = (path, body) => request(path, { method: 'POST', body: body ?? {} })
const patch = (path, body) => request(path, { method: 'PATCH', body })
const put = (path, body) => request(path, { method: 'PUT', body })

// Notes, sketch and guide: each is one document with a version. Reads and
// saves of the same one wait their turn, so a save always starts from the
// version the last one left. If someone else saved in between, the save fails
// with CHANGED_ELSEWHERE; reading it again moves on to their version.
const versions = new Map()
const turns = new Map()
function inTurn(path, work) {
  const next = (turns.get(path) || Promise.resolve()).catch(() => {}).then(work)
  turns.set(path, next)
  return next
}
const readDoc = (path) => inTurn(path, async () => {
  const doc = await get(path)
  versions.set(path, doc.updated_at)
  return doc
})
const saveDoc = (path, body) => inTurn(path, async () => {
  const saved = await put(path, versions.has(path) ? { ...body, base: versions.get(path) } : body)
  versions.set(path, saved.updated_at)
  return saved
})
// Has someone else saved it since? Null if not. Doesn't move the version on:
// only readDoc does, once the caller has nothing unsaved to lose.
const changedDoc = async (path) => {
  const doc = await get(path)
  return doc.updated_at !== versions.get(path)
}
// Someone answering through a view link has no account. This random id is only
// so their own answers are still marked when they come back.
function visitorId() {
  let id = store.get('moodloom_visitor')
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => b.toString(16).padStart(2, '0')).join('')
    store.set('moodloom_visitor', id)
  }
  return id
}

const del = (path, body) => request(path, { method: 'DELETE', body })

// Downloads go through fetch so a refusal can be shown as a message, then are
// handed to the browser as a file.
async function download(path, fallbackName) {
  await ensureSession()
  const res = await fetch(`${API}${path}`, { headers: CLIENT })
  if (!res.ok) throw await readError(res)
  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') || '')?.[1] || fallbackName
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export const api = {
  hasSession,
  async start() {
    await ensureSession()
    await confirmSession()
  },
  async signup(email, password) {
    await request('/auth/signup', { method: 'POST', body: { email, password }, auth: Boolean(store.get(LEGACY_TOKEN_KEY)) })
    await confirmSession()
    markSignedIn(true)
  },

  // account
  account: () => get('/account'),
  updateAccount: (displayName) => patch('/account', { displayName }),
  claim: (email, password) => post('/auth/claim', { email, password }),
  login: async (email, password) => {
    const session = await request('/auth/login', { method: 'POST', body: { email, password }, auth: false })
    // Before version 4 the server handed the token to the page instead of setting a cookie.
    if (session?.token) throw new ApiError('An older Moodloom server is still running, so logging in can’t finish. Stop every backend window, then start the backend again.', 409, 'OLD_SERVER')
    // A guest token left over from Moodloom 3 would be traded in on the next
    // call and put this browser back on the old guest account.
    store.set(LEGACY_TOKEN_KEY, null)
    await confirmSession()
    markSignedIn(true)
  },
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: { email }, auth: false }),
  resetPassword: async (token, password) => {
    await request('/auth/reset-password', { method: 'POST', body: { token, password }, auth: false })
    markSignedIn(true)
  },
  changePassword: async (currentPassword, newPassword) => {
    await post('/account/password', { currentPassword, newPassword })
    markSignedIn(true)
  },
  logoutEverywhere: async () => {
    await post('/account/logout-all')
    markSignedIn(true)
  },
  logout: async () => {
    // Even if the server can't be reached, this browser stops acting signed in.
    await request('/auth/logout', { method: 'POST', auth: false }).catch(() => {})
    markSignedIn(false)
  },
  verifyEmail: (token) => request('/auth/verify-email', { method: 'POST', body: { token }, auth: false }),
  resendVerification: () => post('/auth/resend-verification'),
  deleteAccount: (password) => del('/account', { password, confirm: 'DELETE' }),
  usePromo: (code) => post('/account/promo', { code }),
  owner: () => get('/owner'),
  ownerGrant: (email, months) => post('/owner/grants', { email, months }),
  ownerEndGrant: (id) => request(`/owner/grants/${id}`, { method: 'DELETE' }),
  ownerAddCode: (body) => post('/owner/codes', body),
  ownerSetCode: (id, active) => patch(`/owner/codes/${id}`, { active }),
  ownerTestEmail: () => post('/owner/test-email'),
  ownerBackup: () => post('/owner/backup'),
  exportAccount: () => download('/account/export', 'moodloom-export.zip'),
  pairingCode: () => post('/auth/pairing-code'),

  // projects
  projects: () => get('/projects'),
  createProject: (name) => post('/projects', { name }),
  importProjects: (file) => {
    const form = new FormData()
    form.append('file', file, file.name)
    return request('/projects/import', { method: 'POST', form })
  },
  project: (id) => get(`/projects/${id}`),
  updateProject: (id, changes) => patch(`/projects/${id}`, changes),
  deleteProject: (id) => del(`/projects/${id}`),
  exportProject: (id) => download(`/projects/${id}/export`, 'moodloom-project.zip'),
  search: (q) => get(`/search?q=${encodeURIComponent(q)}`),

  // board
  items: (pid) => get(`/projects/${pid}/items`),
  capture: (pid, data) => post(`/projects/${pid}/items`, data),
  upload: (pid, file, { categoryId, title, note } = {}) => {
    const form = new FormData()
    form.append('file', file, file.name || 'pasted-image.png')
    if (categoryId) form.append('categoryId', String(categoryId))
    if (title) form.append('title', title)
    if (note) form.append('note', note)
    return request(`/projects/${pid}/items/upload`, { method: 'POST', form })
  },
  addQuote: (pid, data) => post(`/projects/${pid}/items/quote`, data),
  updateItem: (pid, id, changes) => patch(`/projects/${pid}/items/${id}`, changes),
  // Still sent if the page is closing.
  deleteItemNow: (pid, id) => fetch(`${API}/projects/${pid}/items/${id}`, { method: 'DELETE', headers: CLIENT, keepalive: true }).catch(() => {}),
  deleteItem: (pid, id) => del(`/projects/${pid}/items/${id}`),
  reorder: (pid, ids) => post(`/projects/${pid}/items/reorder`, { ids }),
  saveSpots: (pid, spots) => put(`/projects/${pid}/items/spots`, { spots }),
  saveStill: (pid, id, blob) => {
    const form = new FormData()
    form.append('file', blob, 'still.png')
    return request(`/projects/${pid}/items/${id}/still`, { method: 'POST', form })
  },
  similar: (pid, id) => get(`/projects/${pid}/items/${id}/similar`),
  importLinks: (pid, links, { categoryId, tag } = {}) => post(`/projects/${pid}/items/import`, { links, categoryId, tag: tag || undefined }),
  commentCounts: (pid) => get(`/projects/${pid}/items/comment-counts`),
  comments: (pid, id) => get(`/projects/${pid}/items/${id}/comments`),
  addComment: (pid, id, body) => post(`/projects/${pid}/items/${id}/comments`, { body }),
  deleteComment: (pid, id, commentId) => del(`/projects/${pid}/items/${id}/comments/${commentId}`),

  categories: (pid) => get(`/projects/${pid}/categories`),
  createCategory: (pid, name, itemIds) => post(`/projects/${pid}/categories`, { name, itemIds }),
  updateCategory: (pid, id, changes) => patch(`/projects/${pid}/categories/${id}`, changes),
  deleteCategory: (pid, id) => del(`/projects/${pid}/categories/${id}`),

  // notes, sketch, brand kit
  notes: (pid) => readDoc(`/projects/${pid}/workspace`),
  changedElsewhere: (pid, doc) => changedDoc(`/projects/${pid}/${doc}`),
  saveNotes: (pid, content) => saveDoc(`/projects/${pid}/workspace`, { content }),
  sketch: (pid) => readDoc(`/projects/${pid}/canvas`),
  saveSketch: (pid, scene) => saveDoc(`/projects/${pid}/canvas`, { scene }),
  brand: (pid) => readDoc(`/projects/${pid}/brand`),
  draftBrand: (pid, ai) => post(`/projects/${pid}/brand/draft`, { ai: Boolean(ai) }),
  editBrand: (pid, data, request, earlier) => post(`/projects/${pid}/brand/edit`, { data, request, earlier: earlier?.length ? earlier : undefined }),
  saveBrand: (pid, data) => saveDoc(`/projects/${pid}/brand`, { data }),

  // direction
  aiStatus: (pid) => get(`/projects/${pid}/ai/status`),
  digest: (pid, categoryId) => get(`/projects/${pid}/ai/digest${categoryId ? `?categoryId=${categoryId}` : ''}`),
  groupings: (pid) => post(`/projects/${pid}/ai/groupings`),
  suggestCategory: (pid, itemId) => get(`/projects/${pid}/ai/suggest-category?itemId=${itemId}`),
  describeSearch: (pid, q) => get(`/projects/${pid}/ai/search?q=${encodeURIComponent(q)}`),
  directionNotes: (pid) => get(`/projects/${pid}/ai/direction`),
  writeDirection: (pid, data) => post(`/projects/${pid}/ai/direction`, data),
  deleteDirection: (pid, id) => del(`/projects/${pid}/ai/direction/${id}`),

  // sharing
  shareLinks: (pid) => get(`/projects/${pid}/share-links`),
  createShareLink: (pid, options) => post(`/projects/${pid}/share-links`, options),
  updateShareLink: (pid, id, options) => patch(`/projects/${pid}/share-links/${id}`, options),
  deleteShareLink: (pid, id) => del(`/projects/${pid}/share-links/${id}`),
  answers: (pid) => get(`/projects/${pid}/answers`),
  members: (pid) => get(`/projects/${pid}/members`),
  invite: (pid, role) => post(`/projects/${pid}/invites`, { role }),
  deleteInvite: (pid, id) => del(`/projects/${pid}/invites/${id}`),
  setMemberRole: (pid, userId, role) => patch(`/projects/${pid}/members/${userId}`, { role }),
  removeMember: (pid, userId) => del(`/projects/${pid}/members/${userId}`),

  // no account needed
  shared: (token) => request(`/share/${token}?visitor=${visitorId()}`, { auth: false }),
  answer: (token, body) => request(`/share/${token}/answers`, { method: 'PUT', auth: false, body: { ...body, visitor: visitorId() } }),
  invitePreview: (token) => request(`/invites/${token}`, { auth: false }),
  acceptInvite: (token) => post(`/invites/${token}/accept`),
}
