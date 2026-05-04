import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getSocket } from '../api/socket';
import { useLang } from '../i18n/LangContext';
import { deptName, deptDesc } from '../i18n/LangContext';
import LangSwitcher from '../components/LangSwitcher';
import api from '../api';

export default function AdminPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const [tab, setTab] = useState('queues');
  const [toast, setToast] = useState('');

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(''), 2500); };

  const TABS = [
    { id: 'queues', label: t('queues') },
    { id: 'departments', label: t('departments') },
    { id: 'staff', label: t('staff') },
    { id: 'settings', label: t('settings') },
    { id: 'analytics', label: t('analytics') },
  ];

  if (user?.role !== 'admin') return <div className="page-center"><p>No access</p></div>;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--c-gray-50)' }}>
      <div style={{
        background: '#fff', borderBottom: '1px solid var(--c-gray-200)',
        padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ fontWeight: 700, fontSize: 16 }}>{t('administrator')}</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <LangSwitcher />
          <button className="btn" style={{ fontSize: 12 }} onClick={() => navigate('/board')}>{t('board')}</button>
          <button className="btn" style={{ fontSize: 12 }} onClick={logout}>{t('logout')}</button>
        </div>
      </div>

      <div style={{
        background: '#fff', borderBottom: '1px solid var(--c-gray-200)',
        padding: '0 16px', display: 'flex', overflowX: 'auto',
      }}>
        {TABS.map(tb => (
          <button key={tb.id} onClick={() => setTab(tb.id)} style={{
            padding: '12px 16px', fontSize: 14,
            fontWeight: tab === tb.id ? 600 : 400,
            color: tab === tb.id ? 'var(--c-blue)' : 'var(--c-gray-600)',
            whiteSpace: 'nowrap', background: 'none', border: 'none',
            borderBottom: `2px solid ${tab === tb.id ? 'var(--c-blue)' : 'transparent'}`,
            cursor: 'pointer', transition: 'all .15s',
          }}>{tb.label}</button>
        ))}
      </div>

      <div style={{ maxWidth: 900, margin: '0 auto', padding: '20px 16px' }}>
        {tab === 'queues'      && <QueuesTab showToast={showToast} t={t} lang={lang} />}
        {tab === 'departments' && <DepartmentsTab showToast={showToast} t={t} lang={lang} />}
        {tab === 'staff'       && <StaffTab showToast={showToast} t={t} lang={lang} />}
        {tab === 'settings'    && <SettingsTab showToast={showToast} t={t} />}
        {tab === 'analytics'   && <AnalyticsTab t={t} lang={lang} />}
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

// ---- Queues Tab ----
function QueuesTab({ showToast, t, lang }) {
  const [queues, setQueues] = useState([]);
  const load = useCallback(async () => { try { setQueues(await api.getAdminQueues()); } catch {} }, []);

  useEffect(() => {
    load();
    const socket = getSocket();
    socket.on('queue_updated', load);
    return () => socket.off('queue_updated', load);
  }, []);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <h2 style={{ fontSize: 18, fontWeight: 600 }}>{t('manageQueues')}</h2>
        <button className="btn btn-danger" onClick={async () => {
          if (!confirm(t('clearAllConfirm'))) return;
          for (const q of queues) await api.clearQueue(q.id).catch(() => {});
          showToast(t('clearAll')); load();
        }}>{t('clearAll')}</button>
      </div>
      {queues.map(dept => {
        const tickets = dept.tickets || [];
        return (
          <div key={dept.id} className="card" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <span style={{ fontWeight: 600 }}>{deptName(dept, lang)}</span>
                <span style={{ fontSize: 12, color: 'var(--c-gray-400)', marginLeft: 8 }}>
                  {t('windowNum')}{dept.window_number} · {dept.is_active ? t('active') : t('disabled')}
                </span>
                {dept.current_serving && (
                  <span className="badge badge-blue" style={{ marginLeft: 8 }}>{t('nowServingBadge')} {dept.current_serving}</span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="badge badge-gray">{dept.waiting_count || 0} {t('people')}</span>
                <button className="btn btn-danger" style={{ fontSize: 12, padding: '5px 10px' }}
                  onClick={() => { api.clearQueue(dept.id).then(() => { showToast(t('clearQueue')); load(); }); }}>
                  {t('clearQueue')}
                </button>
              </div>
            </div>
            {tickets.length === 0
              ? <p style={{ color: 'var(--c-gray-400)', fontSize: 13 }}>{t('emptyQueue')}</p>
              : tickets.map(ticket => (
                <div key={ticket.id} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '7px 10px', background: 'var(--c-gray-50)', borderRadius: 'var(--radius)', marginBottom: 4,
                }}>
                  <span style={{ fontWeight: 600 }}>{ticket.ticket_code}</span>
                  <span className={`badge badge-${ticket.status === 'waiting' ? 'amber' : ticket.status === 'called' ? 'blue' : 'green'}`}>
                    {ticket.status === 'waiting' ? t('waiting') : ticket.status === 'called' ? t('called') : t('served')}
                  </span>
                  <button className="btn btn-danger" style={{ fontSize: 12, padding: '4px 8px' }}
                    onClick={() => api.removeTicket(ticket.id).then(load)}>✕</button>
                </div>
              ))
            }
          </div>
        );
      })}
    </div>
  );
}

// ---- Departments Tab ----
function DepartmentsTab({ showToast, t, lang }) {
  const [depts, setDepts] = useState([]);
  const [form, setForm] = useState(null);
  const load = useCallback(async () => { try { setDepts(await api.getAllDepartments()); } catch {} }, []);
  useEffect(() => { load(); }, []);

  const emptyForm = {
    name_kz: '', name_ru: '', name_en: '',
    description_kz: '', description_ru: '', description_en: '',
    prefix: '', window_number: 1, avg_service_time: 10, is_active: true,
  };

  const editForm = (d) => setForm({
    id: d.id,
    name_kz: d.name_kz || d.name || '',
    name_ru: d.name_ru || d.name || '',
    name_en: d.name_en || d.name || '',
    description_kz: d.description_kz || d.description || '',
    description_ru: d.description_ru || d.description || '',
    description_en: d.description_en || d.description || '',
    prefix: d.prefix || '',
    window_number: d.window_number || 1,
    avg_service_time: d.avg_service_time || 10,
    is_active: d.is_active,
  });

  async function save() {
    if (!form.prefix || (!form.name_kz && !form.name_ru && !form.name_en)) {
      showToast(t('fillRequired')); return;
    }
    // name = primary fallback for legacy fields
    const payload = { ...form, name: form.name_ru || form.name_kz || form.name_en };
    try {
      if (form.id) await api.updateDepartment(form.id, payload);
      else await api.createDepartment(payload);
      showToast(t('save')); setForm(null); load();
    } catch (e) { showToast(e.message); }
  }

  async function del(id) {
    if (!confirm(t('deleteConfirm'))) return;
    try { await api.deleteDepartment(id); load(); } catch (e) { showToast(e.message); }
  }

  const LANGS = [
    { code: 'kz', label: 'Қазақша' },
    { code: 'ru', label: 'Русский' },
    { code: 'en', label: 'English' },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
        <h2 style={{ fontSize: 18, fontWeight: 600 }}>{t('manageDepts')}</h2>
        <button className="btn btn-primary" onClick={() => setForm(emptyForm)}>{t('addDept')}</button>
      </div>

      {form && (
        <div className="card" style={{ marginBottom: 14, borderColor: 'var(--c-blue)', border: '1.5px solid var(--c-blue)' }}>
          <h3 style={{ fontWeight: 600, marginBottom: 16 }}>{form.id ? t('editDept') : t('newDept')}</h3>

          {/* Multilingual name fields */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--c-gray-600)', marginBottom: 8 }}>
              {t('deptName')}
            </div>
            {LANGS.map(l => (
              <div key={l.code} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <span style={{
                  minWidth: 76, fontSize: 12, fontWeight: 600,
                  color: 'var(--c-gray-400)', background: 'var(--c-gray-100)',
                  padding: '4px 10px', borderRadius: 20, textAlign: 'center',
                }}>{l.label}</span>
                <input
                  className="input"
                  value={form[`name_${l.code}`] || ''}
                  placeholder={l.code === 'kz' ? 'Ақпараттық технологиялар' : l.code === 'ru' ? 'Информационные технологии' : 'Information Technology'}
                  onChange={e => setForm({ ...form, [`name_${l.code}`]: e.target.value })}
                />
              </div>
            ))}
          </div>

          {/* Multilingual description fields */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--c-gray-600)', marginBottom: 8 }}>
              {t('deptDesc')}
            </div>
            {LANGS.map(l => (
              <div key={l.code} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <span style={{
                  minWidth: 76, fontSize: 12, fontWeight: 600,
                  color: 'var(--c-gray-400)', background: 'var(--c-gray-100)',
                  padding: '4px 10px', borderRadius: 20, textAlign: 'center',
                }}>{l.label}</span>
                <input
                  className="input"
                  value={form[`description_${l.code}`] || ''}
                  placeholder={l.code === 'kz' ? 'Бағыттың қысқаша сипаттамасы' : l.code === 'ru' ? 'Краткое описание' : 'Short description'}
                  onChange={e => setForm({ ...form, [`description_${l.code}`]: e.target.value })}
                />
              </div>
            ))}
          </div>

          <div className="grid-2" style={{ marginBottom: 14 }}>
            <div className="form-group">
              <label className="label">{t('prefix')}</label>
              <input className="input" value={form.prefix} maxLength={3}
                onChange={e => setForm({ ...form, prefix: e.target.value.toUpperCase() })} />
            </div>
            <div className="form-group">
              <label className="label">{t('windowNumber')}</label>
              <input className="input" type="number" value={form.window_number}
                onChange={e => setForm({ ...form, window_number: parseInt(e.target.value) })} />
            </div>
          </div>
          <div className="form-group">
            <label className="label">{t('avgTime')}</label>
            <input className="input" type="number" value={form.avg_service_time}
              onChange={e => setForm({ ...form, avg_service_time: parseInt(e.target.value) })} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" onClick={save}>{t('save')}</button>
            <button className="btn" onClick={() => setForm(null)}>{t('cancel')}</button>
          </div>
        </div>
      )}

      {depts.map(d => (
        <div key={d.id} style={{
          padding: '12px 16px', background: '#fff', border: '1px solid var(--c-gray-200)',
          borderRadius: 'var(--radius-lg)', marginBottom: 8,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {/* Show name in all 3 languages */}
            <div style={{ fontWeight: 600 }}>
              {d.name_kz || d.name} <span style={{ color: 'var(--c-gray-300)', fontWeight: 400 }}>·</span>{' '}
              <span style={{ color: 'var(--c-gray-500)', fontWeight: 500 }}>{d.name_ru || d.name}</span>{' '}
              <span style={{ color: 'var(--c-gray-300)', fontWeight: 400 }}>·</span>{' '}
              <span style={{ color: 'var(--c-gray-400)', fontWeight: 400, fontSize: 13 }}>{d.name_en || d.name}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--c-gray-400)', marginTop: 3, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span>{d.prefix}-xxx</span>
              <span>{t('windowNum')}{d.window_number}</span>
              <span className={`badge ${d.is_active ? 'badge-green' : 'badge-gray'}`} style={{ fontSize: 11 }}>
                {d.is_active ? t('active') : t('disabled')}
              </span>
              {parseInt(d.queue_count) > 0 && (
                <span className="badge badge-amber" style={{ fontSize: 11 }}>{d.queue_count} {t('inQueueBadge')}</span>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button className="btn" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => editForm(d)}>{t('edit')}</button>
            <button className="btn" style={{ fontSize: 12, padding: '5px 10px' }}
              onClick={() => api.updateDepartment(d.id, { is_active: !d.is_active }).then(load)}>
              {d.is_active ? t('turnOff') : t('turnOn')}
            </button>
            <button className="btn btn-danger" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => del(d.id)}>{t('delete')}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

// ---- Staff Tab ----
function StaffTab({ showToast, t, lang }) {
  const [staffList, setStaffList] = useState([]);
  const [depts, setDepts] = useState([]);
  const [form, setForm] = useState(null);
  const load = useCallback(async () => {
    try {
      const [s, d] = await Promise.all([api.getStaff(), api.getAllDepartments()]);
      setStaffList(s); setDepts(d);
    } catch {}
  }, []);
  useEffect(() => { load(); }, []);

  async function save() {
    try {
      if (form.id) await api.updateStaff(form.id, form);
      else await api.createStaff(form);
      showToast(t('save')); setForm(null); load();
    } catch (e) { showToast(e.message); }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
        <h2 style={{ fontSize: 18, fontWeight: 600 }}>{t('manageStaff')}</h2>
        <button className="btn btn-primary"
          onClick={() => setForm({ name: '', login: '', password: '', role: 'staff', dept_ids: [] })}>
          {t('addStaff')}
        </button>
      </div>

      {form && (
        <div className="card" style={{ marginBottom: 14, border: '1.5px solid var(--c-blue)' }}>
          <h3 style={{ fontWeight: 600, marginBottom: 14 }}>{form.id ? t('editStaff') : t('newStaff')}</h3>
          <div className="grid-2">
            <div className="form-group">
              <label className="label">{t('fullName')}</label>
              <input className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="label">{t('login')}</label>
              <input className="input" value={form.login} onChange={e => setForm({ ...form, login: e.target.value })} disabled={!!form.id} />
            </div>
          </div>
          <div className="grid-2">
            <div className="form-group">
              <label className="label">{form.id ? t('newPassword') : t('password')}</label>
              <input className="input" type="password" value={form.password || ''}
                onChange={e => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="label">{t('role')}</label>
              <select className="input" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
                <option value="staff">{t('roleStaff')}</option>
                <option value="admin">{t('roleAdmin')}</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="label">{t('directionAssign')}</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {depts.map(d => {
                const checked = (form.dept_ids || []).includes(d.id);
                return (
                  <label key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={checked} onChange={() => {
                      const ids = checked
                        ? (form.dept_ids || []).filter(x => x !== d.id)
                        : [...(form.dept_ids || []), d.id];
                      setForm({ ...form, dept_ids: ids });
                    }} />
                    <span style={{ fontSize: 13 }}>{deptName(d, lang)}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" onClick={save}>{t('save')}</button>
            <button className="btn" onClick={() => setForm(null)}>{t('cancel')}</button>
          </div>
        </div>
      )}

      {staffList.map(s => (
        <div key={s.id} style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '12px 16px', background: '#fff', border: '1px solid var(--c-gray-200)',
          borderRadius: 'var(--radius-lg)', marginBottom: 8,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 38, height: 38, borderRadius: '50%',
              background: 'var(--c-blue-light)', color: 'var(--c-blue)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13,
            }}>
              {s.name.split(' ').map(x => x[0]).join('').slice(0, 2)}
            </div>
            <div>
              <div style={{ fontWeight: 500 }}>{s.name}</div>
              <div style={{ fontSize: 12, color: 'var(--c-gray-400)' }}>
                @{s.login} · {s.role === 'admin' ? t('roleAdmin') : t('roleStaff')}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span className={`badge ${s.is_active ? 'badge-green' : 'badge-gray'}`}>
              {s.is_active ? t('staffActive') : t('staffDisabled')}
            </span>
            <button className="btn" style={{ fontSize: 12, padding: '5px 10px' }}
              onClick={() => setForm({ ...s, password: '', dept_ids: s.dept_ids || [] })}>{t('edit')}</button>
            <button className="btn btn-danger" style={{ fontSize: 12, padding: '5px 10px' }}
              onClick={() => api.deleteStaff(s.id).then(load)}>{t('deactivate')}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

// ---- Settings Tab ----
function SettingsTab({ showToast, t }) {
  const [settings, setSettings] = useState({});
  useEffect(() => { api.getSettings().then(setSettings).catch(() => {}); }, []);

  async function save() {
    try { await api.saveSettings(settings); showToast(t('saved')); } catch (e) { showToast(e.message); }
  }

  const toggle = (key) => setSettings(s => ({ ...s, [key]: s[key] === 'true' ? 'false' : 'true' }));

  return (
    <div>
      <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 14 }}>{t('settingsTitle')}</h2>
      <div className="card">
        {[
          { key: 'qr_enabled', label: t('qrEnabled'), desc: t('qrDesc') },
          { key: 'one_ticket_per_person', label: t('oneTicket'), desc: t('oneTicketDesc') },
        ].map(({ key, label, desc }) => (
          <div key={key} style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '14px 0', borderBottom: '1px solid var(--c-gray-100)',
          }}>
            <div>
              <div style={{ fontWeight: 500 }}>{label}</div>
              <div style={{ fontSize: 13, color: 'var(--c-gray-400)' }}>{desc}</div>
            </div>
            <ToggleSwitch on={settings[key] === 'true'} onChange={() => toggle(key)} />
          </div>
        ))}
        <div style={{ padding: '14px 0', borderBottom: '1px solid var(--c-gray-100)' }}>
          <label className="label">{t('systemName')}</label>
          <input className="input" value={settings.system_name || ''}
            onChange={e => setSettings(s => ({ ...s, system_name: e.target.value }))} />
        </div>
        <div style={{ padding: '14px 0' }}>
          <label className="label">{t('instruction')}</label>
          <textarea value={settings.instruction_text || ''}
            onChange={e => setSettings(s => ({ ...s, instruction_text: e.target.value }))}
            style={{
              width: '100%', padding: '9px 12px', border: '1px solid var(--c-gray-200)',
              borderRadius: 'var(--radius)', fontSize: 14, resize: 'vertical', minHeight: 80,
              background: '#fff', color: 'var(--c-gray-900)',
            }} />
        </div>
        <button className="btn btn-primary" onClick={save}>{t('saveSettings')}</button>
      </div>
    </div>
  );
}

function ToggleSwitch({ on, onChange }) {
  return (
    <div onClick={onChange} style={{
      width: 44, height: 24, borderRadius: 12,
      background: on ? 'var(--c-blue)' : 'var(--c-gray-200)',
      position: 'relative', cursor: 'pointer', transition: 'background .2s', flexShrink: 0,
    }}>
      <div style={{
        position: 'absolute', width: 18, height: 18, borderRadius: '50%', background: '#fff',
        top: 3, left: on ? 23 : 3, transition: 'left .2s', boxShadow: '0 1px 3px rgba(0,0,0,.2)',
      }} />
    </div>
  );
}

// ---- Analytics Tab ----
function AnalyticsTab({ t, lang }) {
  const [data, setData] = useState(null);
  useEffect(() => { api.getAnalytics().then(setData).catch(() => {}); }, []);

  if (!data) return <div style={{ textAlign: 'center', padding: 40 }}><div className="spinner" /></div>;

  const { summary, by_department, hourly } = data;
  const maxHourly = Math.max(...hourly.map(h => parseInt(h.count)), 1);

  return (
    <div>
      <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 14 }}>{t('analyticsTitle')}</h2>
      <div className="grid-3" style={{ marginBottom: 16 }}>
        {[
          { label: t('servedTotal'), value: summary.served || 0, color: 'var(--c-green)' },
          { label: t('waitingTotal'), value: summary.waiting || 0, color: 'var(--c-amber)' },
          { label: t('avgWait'), value: summary.avg_wait_minutes ? `${Math.round(summary.avg_wait_minutes)} ${t('mins')}` : '—', color: 'var(--c-blue)' },
        ].map(({ label, value, color }) => (
          <div key={label} style={{ background: '#fff', border: '1px solid var(--c-gray-200)', borderRadius: 'var(--radius-lg)', padding: 16 }}>
            <div style={{ fontSize: 13, color: 'var(--c-gray-400)' }}>{label}</div>
            <div style={{ fontSize: 28, fontWeight: 700, color, marginTop: 4 }}>{value}</div>
          </div>
        ))}
      </div>

      {hourly.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ fontWeight: 600, marginBottom: 14 }}>{t('hourlyLoad')}</h3>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 80 }}>
            {hourly.map(h => (
              <div key={h.hour} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                <div style={{
                  width: '100%', background: 'var(--c-blue)',
                  height: `${(parseInt(h.count) / maxHourly) * 64}px`,
                  borderRadius: '3px 3px 0 0', minHeight: 3,
                }} />
                <div style={{ fontSize: 10, color: 'var(--c-gray-400)' }}>{h.hour}:00</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <h3 style={{ fontWeight: 600, marginBottom: 12 }}>{t('byDepartment')}</h3>
        {by_department.map(d => {
          const total = parseInt(d.served) + parseInt(d.waiting);
          return (
            <div key={d.id} style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 4 }}>
                <span style={{ fontWeight: 500 }}>{deptName(d, lang)}</span>
                <span style={{ color: 'var(--c-gray-400)' }}>
                  {d.served} {t('servedTotal').toLowerCase()} · {d.waiting} {t('waitingTotal').toLowerCase()}
                  {d.avg_minutes && ` · ~${Math.round(d.avg_minutes)} ${t('mins')}`}
                </span>
              </div>
              <div style={{ background: 'var(--c-gray-100)', borderRadius: 4, height: 6, overflow: 'hidden' }}>
                <div style={{
                  width: total > 0 ? `${(parseInt(d.served) / total) * 100}%` : '0%',
                  height: '100%', background: 'var(--c-green)', borderRadius: 4,
                }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
