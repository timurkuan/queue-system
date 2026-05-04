import { useState, useEffect } from 'react';
import { getSocket } from '../api/socket';
import { useLang } from '../i18n/LangContext';
import { deptName } from '../i18n/LangContext';
import LangSwitcher from '../components/LangSwitcher';
import api from '../api';

export default function BoardPage() {
  const { t, lang } = useLang();
  const [data, setData] = useState({ departments: [], recent_calls: [] });
  const [time, setTime] = useState(new Date());
  const [flash, setFlash] = useState(null);

  useEffect(() => {
    const load = async () => { try { setData(await api.getBoard()); } catch {} };
    load();
    const tick = setInterval(() => { setTime(new Date()); load(); }, 10000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    const socket = getSocket();
    socket.emit('join_board');
    socket.on('queue_updated', () => { api.getBoard().then(setData).catch(() => {}); });
    socket.on('ticket_called', (event) => {
      setFlash(event);
      api.getBoard().then(setData).catch(() => {});
      setTimeout(() => setFlash(null), 4000);
    });
    return () => { socket.off('queue_updated'); socket.off('ticket_called'); };
  }, []);

  const fmt = (d) => d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const fmtDate = (d) => d.toLocaleDateString('ru', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div style={{
      minHeight: '100vh', background: '#0f172a', color: '#fff',
      display: 'flex', flexDirection: 'column', padding: '20px 24px',
    }}>
      {flash && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(22,163,74,.95)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          zIndex: 100,
        }}>
          <div style={{ fontSize: 20, color: 'rgba(255,255,255,.8)', marginBottom: 8 }}>{t('calling')}</div>
          <div style={{ fontSize: 96, fontWeight: 900, letterSpacing: 6, lineHeight: 1 }}>{flash.ticket_code}</div>
          <div style={{ fontSize: 28, marginTop: 12, color: 'rgba(255,255,255,.85)' }}>
            {t('window')} №{flash.window_number}
          </div>
          <div style={{ fontSize: 18, marginTop: 6, color: 'rgba(255,255,255,.7)' }}>{flash.dept_name}</div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>🎓 {t('admissionBoard')}</h1>
          <div style={{ color: '#64748b', fontSize: 14, marginTop: 2, textTransform: 'capitalize' }}>{fmtDate(time)}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <LangSwitcher style={{ background: '#1e293b' }} />
          <div style={{ fontSize: 36, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: '#94a3b8' }}>
            {fmt(time)}
          </div>
        </div>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${Math.min(data.departments.length, 4)}, 1fr)`,
        gap: 14, marginBottom: 24,
      }}>
        {data.departments.map(dept => {
          const hasActive = !!dept.current_serving;
          return (
            <div key={dept.id} style={{
              background: hasActive ? '#1e3a5f' : '#1e293b',
              border: `2px solid ${hasActive ? '#3b82f6' : '#334155'}`,
              borderRadius: 12, padding: '20px 16px', textAlign: 'center', transition: 'all .3s',
            }}>
              <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>
                {t('window')} №{dept.window_number}
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {deptName(dept, lang)}
              </div>
              <div style={{ fontSize: 48, fontWeight: 900, letterSpacing: 2, lineHeight: 1, color: hasActive ? '#60a5fa' : '#334155' }}>
                {dept.current_serving || '—'}
              </div>
              <div style={{ marginTop: 10, fontSize: 13, color: '#64748b' }}>
                {parseInt(dept.queue_count) || 0} {t('inQueue')}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ flex: 1 }}>
        <div style={{ color: '#64748b', fontSize: 13, marginBottom: 10, fontWeight: 600 }}>
          {t('recentCalls').toUpperCase()}
        </div>
        {data.recent_calls.length === 0 && (
          <div style={{ color: '#334155', fontSize: 14 }}>{t('noCalls')}</div>
        )}
        {data.recent_calls.map((r, i) => (
          <div key={i} style={{
            display: 'flex', alignItems: 'center', gap: 16,
            background: '#1e293b', borderRadius: 8, padding: '10px 14px', marginBottom: 6,
            opacity: Math.max(0.4, 1 - i * 0.1),
          }}>
            <span style={{ fontWeight: 700, fontSize: 18, color: '#60a5fa', minWidth: 70 }}>{r.ticket_code}</span>
            <span style={{ color: '#94a3b8', fontSize: 14, flex: 1 }}>
              {deptName({ name: r.dept_name, name_kz: r.dept_name_kz, name_ru: r.dept_name_ru, name_en: r.dept_name_en }, lang) || r.dept_name}
            </span>
            <span style={{ background: '#1e3a5f', color: '#93c5fd', borderRadius: 6, padding: '3px 10px', fontSize: 13, fontWeight: 600 }}>
              {t('window')} {r.window_number}
            </span>
            <span style={{ color: '#475569', fontSize: 13 }}>
              {new Date(r.called_at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
