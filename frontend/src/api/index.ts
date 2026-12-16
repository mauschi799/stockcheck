import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

// Attach token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('stockcheck_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('stockcheck_token');
      localStorage.removeItem('stockcheck_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// Auth
export const authApi = {
  login: (username: string, pin: string) =>
    api.post('/auth/login', { username, pin }).then(r => r.data),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me').then(r => r.data),
  changePin: (currentPin: string, newPin: string) =>
    api.post('/auth/change-pin', { currentPin, newPin }),
};

// Users
export const usersApi = {
  list: () => api.get('/users').then(r => r.data),
  create: (data: any) => api.post('/users', data).then(r => r.data),
  update: (id: string, data: any) => api.put(`/users/${id}`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/users/${id}`),
};

// Audit
export const auditApi = {
  list: (params?: Record<string, any>) =>
    api.get('/audit', { params }).then(r => r.data),
};

// Version / Update-Prüfung
export const versionApi = {
  get: (refresh = false) =>
    api.get('/version', { params: refresh ? { refresh: 1 } : undefined }).then(r => r.data),
  startUpdate: () => api.post('/version/update').then(r => r.data),
  updateStatus: () => api.get('/version/update-status').then(r => r.data),
};

export default api;

// Bestand (SelectLine)
export const stockApi = {
  search: (q: string) => api.get('/stock/search', { params: { q }, timeout: 60000 }).then(r => r.data),
  article: (nr: string, fresh = false) =>
    api.get(`/stock/article/${encodeURIComponent(nr)}`, { params: fresh ? { fresh: 1 } : undefined, timeout: 30000 }).then(r => r.data),
  lager: () => api.get('/stock/lager').then(r => r.data),
  test: () => api.get('/stock/test').then(r => r.data),
  index: () => api.get('/stock/index').then(r => r.data),
  sync: () => api.post('/stock/index/sync').then(r => r.data),
  favoriten: (mitBestand = true) =>
    api.get('/stock/favoriten', { params: mitBestand ? undefined : { ohneBestand: 1 }, timeout: 60000 }).then(r => r.data),
  favoritHinzu: (artikelnummer: string, bezeichnung: string) =>
    api.post('/stock/favoriten', { artikelnummer, bezeichnung }).then(r => r.data),
  aktionInfo: () => api.get('/stock/aktion/info').then(r => r.data),
  aktion: (q: string) =>
    api.get('/stock/aktion', { params: { q: q || undefined }, timeout: 90000 }).then(r => r.data),
  favoritEntfernen: (nr: string) => api.delete(`/stock/favoriten/${encodeURIComponent(nr)}`).then(r => r.data),
};

// Brand / Whitelabel
export const brandApi = {
  public: () => api.get('/brand/public').then(r => r.data),
  settings: () => api.get('/brand/settings').then(r => r.data),
  update: (data: any) => api.patch('/brand/settings', data).then(r => r.data),
  reset: () => api.post('/brand/reset').then(r => r.data),
  uploadLogo: (type: string, data: string) =>
    api.post('/brand/upload-logo', { type, data }).then(r => r.data),
  uploadFavicon: (data: string) =>
    api.post('/brand/upload-favicon', { data }).then(r => r.data),
};

// Verkaufsscheine
export const verkaufsscheinApi = {
  liste: (q = '', seite = 1, ansicht = 'alle') =>
    api.get('/verkaufsscheine', { params: { q: q || undefined, seite, ansicht: ansicht !== 'alle' ? ansicht : undefined } }).then(r => r.data),
  get: (id: string) => api.get(`/verkaufsscheine/${id}`).then(r => r.data),
  erstellen: (daten: any) => api.post('/verkaufsscheine', daten).then(r => r.data),
  aendern: (id: string, daten: any) => api.put(`/verkaufsscheine/${id}`, daten).then(r => r.data),
  abgleichen: (id: string) => api.post(`/verkaufsscheine/${id}/abgleich`, {}, { timeout: 60000 }).then(r => r.data),
  storno: (id: string, rueckgaengig = false) => api.post(`/verkaufsscheine/${id}/storno`, { rueckgaengig }).then(r => r.data),
  belegteSerien: (sn: string[], ausser?: string) =>
    api.get('/verkaufsscheine/seriennummern', { params: { sn: sn.join(','), ausser } }).then(r => r.data),
  konfig: () => api.get('/verkaufsscheine/konfig').then(r => r.data),
  adresse: (strasse: string, plzOrt: string) =>
    api.get('/verkaufsscheine/adresse', { params: { strasse, plzOrt }, timeout: 15000 }).then(r => r.data),
  lieferzone: (plzOrt: string) => api.get('/verkaufsscheine/lieferzone', { params: { plzOrt } }).then(r => r.data),
};
