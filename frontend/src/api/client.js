const API_BASE = '/api';

// Keep CSRF token only in memory (session JWT lives in HttpOnly cookie, never localStorage)
let csrfToken = null;

export function setCsrfToken(token) {
  csrfToken = token || null;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

async function request(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = {
    'Content-Type': 'application/json',
    ...(MUTATING_METHODS.has(method) && csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
    ...(options.headers || {}),
  };

  const config = {
    ...options,
    method,
    credentials: 'include',
    headers,
  };

  const response = await fetch(`${API_BASE}${endpoint}`, config);

  const responseCsrf = response.headers.get('X-CSRF-Token');
  if (responseCsrf) {
    csrfToken = responseCsrf;
  }

  if (!response.ok) {
    let errorDetail = 'Request failed';
    try {
      const errJson = await response.json();
      if (Array.isArray(errJson?.detail)) {
        errorDetail = errJson.detail
          .map((item) => {
            if (typeof item === 'string') return item;
            const field = Array.isArray(item?.loc)
              ? item.loc.filter((part) => part !== 'body').join('.')
              : '';
            const msg = item?.msg || JSON.stringify(item);
            return field ? `${field}: ${msg}` : msg;
          })
          .join('; ');
      } else if (typeof errJson?.detail === 'string') {
        errorDetail = errJson.detail;
      } else if (errJson?.detail && typeof errJson.detail === 'object') {
        errorDetail = errJson.detail.msg || JSON.stringify(errJson.detail);
      }
    } catch {
      // response wasn't JSON
    }
    const err = new Error(errorDetail);
    err.status = response.status;
    err.retryAfter = Number(response.headers.get("Retry-After"));
    throw err;
  }

  if (response.status === 204) {
    return null;
  }

  const data = await response.json();
  if (data && typeof data === 'object' && data.csrf_token) {
    csrfToken = data.csrf_token;
  }
  return data;
}

function manualCard(entry) {
  return {
    id: `manual/${entry.id}`, status: entry.status, notes: entry.notes,
    created_at: entry.created_at, applied_at: entry.created_at,
    opportunity: { title: entry.title, organization: entry.organization, category: entry.category },
  };
}

async function scraperControl(action, method, sourceName) {
  const controls = await request('/scrapers/controls');
  const path = controls[action].replace('{source}', encodeURIComponent(sourceName || ''));
  return request(path, { method });
}

export const api = {
  requestCode: (email, purpose) => request("/auth/email-code", { method: "POST", body: JSON.stringify({email, purpose}) }),
  resetPassword: (payload) => request("/auth/reset-password", {method: "POST", body: JSON.stringify(payload)}),
  // Auth
  login: (email, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (payload) =>
    request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => request('/auth/logout', { method: 'POST' }),

  getMe: () => request('/auth/me'),
  updateProfile: (payload) =>
    request('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Opportunities
  getOpportunities: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        if (Array.isArray(value)) {
          value.forEach((v) => query.append(key, v));
        } else {
          query.append(key, value);
        }
      }
    });
    const qs = query.toString();
    return request(`/opportunities${qs ? `?${qs}` : ''}`);
  },

  getOpportunity: (id) => request(`/opportunities/${id}`),
  createOpportunity: (payload) =>
    request('/opportunities', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteOpportunity: (id) => request(`/opportunities/${id}`, { method: 'DELETE' }),
  getMetrics: () => request('/opportunities/metrics'),

  // Saved Opportunities
  getSaved: () => request('/saved'),
  saveOpportunity: (opportunityId) =>
    request('/saved', {
      method: 'POST',
      body: JSON.stringify({ opportunity_id: opportunityId }),
    }),
  unsaveOpportunity: (opportunityId) =>
    request(`/saved/${opportunityId}`, { method: 'DELETE' }),

  // Applications Tracker
  getApplications: async () => {
    const [linked, manual] = await Promise.all([request('/applications'), request('/applications/manual')]);
    return [...linked, ...manual.map(manualCard)].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },
  createManualApplication: async (payload) => manualCard(await request('/applications/manual', {
    method: 'POST', body: JSON.stringify(payload),
  })),
  createApplication: (payload) =>
    request('/applications', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateApplication: async (id, payload) => {
    const updated = await request(`/applications/${id}`, {
      method: 'PATCH', body: JSON.stringify(payload),
    });
    return id.startsWith('manual/') ? manualCard(updated) : updated;
  },
  deleteApplication: (id) =>
    request(`/applications/${id}`, { method: 'DELETE' }),

  // 24-hr Scraper & Sync (both names supported)
  getScraperStatus: () => request('/scrapers/status'),
  triggerScrape: () => request('/scrapers/refresh', { method: 'POST' }),
  triggerScraperSync: () => request('/scrapers/refresh', { method: 'POST' }),
  getScraperLogs: () => scraperControl('logs', 'GET'),
  getSources: () => request('/scrapers'),
  toggleScraperSource: (sourceName) =>
    scraperControl('toggle', 'PATCH', sourceName),

  // Email Mailbox Integration (both names supported)
  getEmailAccounts: () => request('/email/accounts'),
  createEmailAccount: (payload) =>
    request('/email/accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteEmailAccount: (id) =>
    request(`/email/accounts/${id}`, { method: 'DELETE' }),
  syncEmailAccount: (id) =>
    request(`/email/accounts/${id}/sync`, { method: 'POST' }),
  syncDemoEmail: () => request('/email/sync-demo', { method: 'POST' }),
  syncDemoEmails: () => request('/email/sync-demo', { method: 'POST' }),
  ingestRawEmail: (payload) =>
    request('/email/ingest-raw', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Notifications
  getNotifications: () => request('/notifications'),
};
