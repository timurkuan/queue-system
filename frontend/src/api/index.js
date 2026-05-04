const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    credentials: 'include',
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

const api = {
  // Auth
  login: (credentials) => request('/auth/login', { method: 'POST', body: credentials }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),

  // Departments
  getDepartments: () => request('/departments'),
  getAllDepartments: () => request('/departments/all'),
  createDepartment: (data) => request('/departments', { method: 'POST', body: data }),
  updateDepartment: (id, data) => request(`/departments/${id}`, { method: 'PUT', body: data }),
  deleteDepartment: (id) => request(`/departments/${id}`, { method: 'DELETE' }),

  // Tickets
  takeTicket: (data) => request('/tickets', { method: 'POST', body: data }),
  myTicket: () => request('/tickets/my'),
  ticketStatus: (id) => request(`/tickets/${id}/status`),
  cancelTicket: () => request('/tickets/cancel', { method: 'POST' }),

  // Staff
  getQueue: (deptId) => request(`/staff/queue/${deptId}`),
  callNext: (deptId) => request('/staff/call-next', { method: 'POST', body: { department_id: deptId } }),
  skip: (deptId) => request('/staff/skip', { method: 'POST', body: { department_id: deptId } }),
  repeat: (deptId) => request('/staff/repeat', { method: 'POST', body: { department_id: deptId } }),
  done: (deptId) => request('/staff/done', { method: 'POST', body: { department_id: deptId } }),

  // Board
  getBoard: () => request('/board'),

  // Admin
  getAdminQueues: () => request('/admin/queues'),
  clearQueue: (deptId) => request(`/admin/queues/${deptId}`, { method: 'DELETE' }),
  removeTicket: (id) => request(`/admin/tickets/${id}`, { method: 'DELETE' }),
  getStaff: () => request('/admin/staff'),
  createStaff: (data) => request('/admin/staff', { method: 'POST', body: data }),
  updateStaff: (id, data) => request(`/admin/staff/${id}`, { method: 'PUT', body: data }),
  deleteStaff: (id) => request(`/admin/staff/${id}`, { method: 'DELETE' }),
  getSettings: () => request('/admin/settings'),
  saveSettings: (data) => request('/admin/settings', { method: 'PUT', body: data }),
  getAnalytics: (date) => request(`/admin/analytics${date ? `?date=${date}` : ''}`),
};

export default api;
