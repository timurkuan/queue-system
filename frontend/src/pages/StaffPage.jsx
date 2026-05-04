import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getSocket } from '../api/socket';
import { useLang } from '../i18n/LangContext';
import { deptName } from '../i18n/LangContext';
import LangSwitcher from '../components/LangSwitcher';
import api from '../api';

export default function StaffPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const [departments, setDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState(null);
  const [queueData, setQueueData] = useState({ current: null, waiting: [] });
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');
  const initDone = useRef(false);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(''), 2500); };

  const loadQueue = useCallback(async (deptId) => {
    if (!deptId) return;
    try { setQueueData(await api.getQueue(deptId)); } catch {}
  }, []);

  useEffect(() => {
    if (initDone.current) return;
    initDone.current = true;
    api.getDepartments().then(all => {
      setDepartments(all);
      setSelectedDept(prev => {
        if (prev) return prev;
        if (user?.deptIds?.length) return user.deptIds[0];
        return all.length ? all[0].id : null;
      });
    }).catch(() => {});
  }, []);
  useEffect(() => { if (selectedDept) loadQueue(selectedDept); }, [selectedDept]);

  useEffect(() => {
    const socket = getSocket();
    socket.on('queue_updated', ({ department_id }) => { if (department_id === selectedDept) loadQueue(selectedDept); });
    socket.on('ticket_called', ({ department_id }) => { if (department_id === selectedDept) loadQueue(selectedDept); });
    return () => { socket.off('queue_updated'); socket.off('ticket_called'); };
  }, [selectedDept]);

  async function handleAction(action) {
    setLoading(true);
    try {
      if (action === 'next') { const { ticket } = await api.callNext(selectedDept); showToast(ticket.ticket_code); }
      else if (action === 'skip') { await api.skip(selectedDept); showToast(t('skip')); }
      else if (action === 'repeat') { await api.repeat(selectedDept); showToast(t('repeatCall')); }
      else if (action === 'done') { await api.done(selectedDept); showToast(t('doneNoCall')); }
      await loadQueue(selectedDept);
    } catch (e) { showToast(e.message); }
    finally { setLoading(false); }
  }

  const { current, waiting } = queueData;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--c-gray-50)' }}>
      <div style={{
        background: '#fff', borderBottom: '1px solid var(--c-gray-200)',
        padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <span style={{ fontWeight: 600 }}>👤 {user?.name}</span>
          <span className="badge badge-green" style={{ marginLeft: 8, fontSize: 11 }}>{t('online')}</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <LangSwitcher />
          <button className="btn" onClick={() => navigate('/board')} style={{ fontSize: 12 }}>{t('board')}</button>
          <button className="btn" onClick={logout} style={{ fontSize: 12 }}>{t('logout')}</button>
        </div>
      </div>

      <div style={{ maxWidth: 640, margin: '0 auto', padding: '20px 16px' }}>
        <div className="card" style={{ marginBottom: 14 }}>
          <label className="label">{t('direction')}</label>
          <select className="input" value={selectedDept || ''} onChange={e => setSelectedDept(parseInt(e.target.value))}>
            {departments.map(d => (
              <option key={d.id} value={d.id}>{deptName(d, lang)} — {t('window')} №{d.window_number}</option>
            ))}
          </select>
        </div>

        <div className="card" style={{ marginBottom: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 13, color: 'var(--c-gray-400)', marginBottom: 8 }}>{t('nowServing')}</div>
          <div style={{
            fontSize: 56, fontWeight: 800, letterSpacing: 3, lineHeight: 1,
            color: current ? 'var(--c-blue)' : 'var(--c-gray-200)',
          }}>
            {current?.ticket_code || '—'}
          </div>
          {current && (
            <div style={{ fontSize: 13, color: 'var(--c-gray-400)', marginTop: 6 }}>
              {t('arrived')} {new Date(current.created_at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
          <button
            className="btn btn-primary"
            style={{ padding: 14, fontSize: 15, gridColumn: '1 / -1' }}
            onClick={() => handleAction('next')}
            disabled={loading || waiting.length === 0}
          >
            {loading ? <div className="spinner" style={{ width: 18, height: 18 }} /> : t('callNext')}
            {waiting.length > 0 && !loading && (
              <span className="badge" style={{ background: 'rgba(255,255,255,.25)', color: '#fff', marginLeft: 8 }}>
                {waiting.length}
              </span>
            )}
          </button>
          <button className="btn" onClick={() => handleAction('repeat')} disabled={!current || loading}>{t('repeatCall')}</button>
          <button className="btn" onClick={() => handleAction('skip')} disabled={!current || loading}>{t('skip')}</button>
          <button className="btn" onClick={() => handleAction('done')} disabled={!current || loading} style={{ gridColumn: '1 / -1' }}>
            {t('doneNoCall')}
          </button>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ fontWeight: 600 }}>{t('waitingQueue')}</h3>
            <span className="badge badge-gray">{waiting.length} {t('people')}</span>
          </div>
          {waiting.length === 0 ? (
            <p style={{ color: 'var(--c-gray-400)', fontSize: 14, textAlign: 'center', padding: '16px 0' }}>{t('queueEmpty')}</p>
          ) : waiting.map((ticket, i) => (
            <div key={ticket.id} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '10px 12px',
              background: i === 0 ? 'var(--c-blue-light)' : 'var(--c-gray-50)',
              borderRadius: 'var(--radius)', marginBottom: 6,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontWeight: 700, fontSize: 15, color: i === 0 ? 'var(--c-blue)' : 'var(--c-gray-900)' }}>
                  {ticket.ticket_code}
                </span>
                <span style={{ fontSize: 12, color: 'var(--c-gray-400)' }}>
                  {new Date(ticket.created_at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              {i === 0 ? <span className="badge badge-blue">{t('next')}</span> : <span className="badge badge-gray">#{i + 1}</span>}
            </div>
          ))}
        </div>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
