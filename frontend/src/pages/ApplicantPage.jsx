import { useState, useEffect, useRef } from 'react';
import api from '../api';
import { getSocket } from '../api/socket';
import { useLang } from '../i18n/LangContext';
import { deptName, deptDesc } from '../i18n/LangContext';
import LangSwitcher from '../components/LangSwitcher';

export default function ApplicantPage() {
  const { t, lang } = useLang();
  const [step, setStep] = useState('choose'); // 'choose' | 'ticket'
  const [departments, setDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState(null);
  const [ticketData, setTicketData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const initDone = useRef(false);

  useEffect(() => {
    if (initDone.current) return;
    initDone.current = true;
    api.getDepartments().then(setDepartments).catch(() => {});
    // Always check for existing active ticket on load
    api.myTicket().then(data => {
      if (data.ticket) { setTicketData(data); setStep('ticket'); }
    }).catch(() => {});
  }, []);

  // Real-time queue updates
  useEffect(() => {
    if (step !== 'ticket' || !ticketData) return;
    const socket = getSocket();
    socket.on('queue_updated', ({ department_id, current_serving }) => {
      if (department_id === ticketData.ticket?.department_id) {
        setTicketData(prev => prev ? { ...prev, currentServing: current_serving ?? prev.currentServing } : prev);
        api.myTicket().then(d => { if (d.ticket) setTicketData(d); }).catch(() => {});
      }
    });
    return () => socket.off('queue_updated');
  }, [step, ticketData]);

  async function takeTicket() {
    if (!selectedDept) return;
    setLoading(true); setError('');
    try {
      const data = await api.takeTicket({ department_id: selectedDept });
      // If server returns existing ticket — just show it
      setTicketData(data);
      setStep('ticket');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function cancelTicket() {
    if (!confirm(t('cancelConfirm'))) return;
    setCancelling(true);
    try {
      await api.cancelTicket();
      setTicketData(null);
      setStep('choose');
      setSelectedDept(null);
    } catch (e) {
      // ignore
    } finally {
      setCancelling(false);
    }
  }

  const dept = departments.find(d => d.id === ticketData?.ticket?.department_id);
  const isDone = ticketData?.ticket?.status === 'done' || ticketData?.ticket?.status === 'skipped';

  return (
    <div style={{ minHeight: '100vh', background: 'var(--c-gray-50)', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{
        background: '#fff', borderBottom: '1px solid var(--c-gray-200)',
        padding: '13px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>🎓 {t('appName')}</div>
          <div style={{ color: 'var(--c-gray-400)', fontSize: 11, marginTop: 1 }}>{t('appSub')}</div>
        </div>
        <LangSwitcher />
      </div>

      <div style={{ flex: 1, padding: '20px 16px', maxWidth: 480, width: '100%', margin: '0 auto' }}>

        {/* STEP: CHOOSE — but warn if already has active ticket */}
        {step === 'choose' && (
          <>
            <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>{t('chooseDirection')}</h2>
            <p style={{ color: 'var(--c-gray-400)', fontSize: 14, marginBottom: 20 }}>{t('chooseDirectionSub')}</p>

            {departments.length === 0 && (
              <div style={{ textAlign: 'center', padding: 40, color: 'var(--c-gray-400)' }}>
                <div className="spinner" />
                <p style={{ marginTop: 12 }}>{t('loading')}</p>
              </div>
            )}

            {departments.map(d => {
              const q = parseInt(d.queue_count) || 0;
              const wait = q * (d.avg_service_time || 10);
              const isSelected = selectedDept === d.id;
              return (
                <div key={d.id} onClick={() => setSelectedDept(d.id)} style={{
                  background: '#fff',
                  border: `2px solid ${isSelected ? 'var(--c-blue)' : 'var(--c-gray-200)'}`,
                  borderRadius: 'var(--radius-lg)', padding: '16px 18px', marginBottom: 10,
                  cursor: 'pointer', transition: 'border-color .15s',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12,
                }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, marginBottom: 3 }}>{deptName(d, lang)}</div>
                    <div style={{ fontSize: 13, color: 'var(--c-gray-400)' }}>{deptDesc(d, lang)}</div>
                    <div style={{ fontSize: 12, color: 'var(--c-gray-400)', marginTop: 4 }}>
                      {t('window')} №{d.window_number}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span className={`badge ${q > 5 ? 'badge-amber' : 'badge-green'}`}>
                      {q} {t('people')}
                    </span>
                    {q > 0 && <div style={{ fontSize: 11, color: 'var(--c-gray-400)', marginTop: 4 }}>~{wait} {t('min')}</div>}
                    {q === 0 && <div style={{ fontSize: 11, color: 'var(--c-green)', marginTop: 4 }}>{t('free')}</div>}
                  </div>
                </div>
              );
            })}

            {error && <p style={{ color: 'var(--c-red)', fontSize: 14, marginBottom: 12, textAlign: 'center' }}>{error}</p>}

            <button
              className="btn btn-primary btn-lg btn-full"
              disabled={!selectedDept || loading}
              onClick={takeTicket}
              style={{ marginTop: 8 }}
            >
              {loading
                ? <><div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> {t('takingNumber')}</>
                : t('takeNumber')}
            </button>
          </>
        )}

        {/* STEP: TICKET — show ticket, NO back button if active */}
        {step === 'ticket' && ticketData && (
          <TicketView
            data={ticketData}
            dept={dept}
            t={t}
            lang={lang}
            isDone={isDone}
            cancelling={cancelling}
            onCancel={cancelTicket}
            onBack={() => {
              // Only allow going back if ticket is done/skipped
              setStep('choose');
              setSelectedDept(null);
              setTicketData(null);
            }}
          />
        )}
      </div>
    </div>
  );
}

function TicketView({ data, dept, t, lang, isDone, cancelling, onCancel, onBack }) {
  const { ticket, position, waitMinutes, currentServing } = data;
  const isCalled = ticket.status === 'called';

  return (
    <div>
      {/* Called banner */}
      {isCalled && (
        <div style={{
          background: 'var(--c-green)', color: '#fff',
          padding: '14px 18px', borderRadius: 'var(--radius-lg)', marginBottom: 16, textAlign: 'center',
        }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{t('youAreCalled')}</div>
          <div style={{ fontSize: 14, marginTop: 4 }}>{t('goToWindowNum')}{dept?.window_number}</div>
        </div>
      )}

      {/* Ticket number card */}
      <div style={{
        background: '#fff', border: '1px solid var(--c-gray-200)',
        borderRadius: 'var(--radius-lg)', padding: '32px 24px', textAlign: 'center', marginBottom: 14,
      }}>
        <div style={{ fontSize: 13, color: 'var(--c-gray-400)', marginBottom: 6 }}>{t('yourNumber')}</div>
        <div style={{
          fontSize: 60, fontWeight: 800, letterSpacing: 3,
          color: isCalled ? 'var(--c-green)' : isDone ? 'var(--c-gray-400)' : 'var(--c-blue)',
          lineHeight: 1,
        }}>{ticket.ticket_code}</div>
        <div style={{ marginTop: 8, fontSize: 13, color: 'var(--c-gray-400)' }}>
          {deptName(dept, lang)} · {t('window')} №{dept?.window_number}
        </div>
      </div>

      {/* Queue position — only if still waiting/called */}
      {!isDone && (
        <div className="grid-3" style={{ marginBottom: 14 }}>
          {[
            { label: t('beingServed'), value: currentServing || '—' },
            { label: t('aheadOfYou'), value: Math.max(0, (position || 1) - 1) || '—' },
            { label: t('waitTime'), value: waitMinutes > 0 ? `~${waitMinutes}${t('min')}` : '✓' },
          ].map(({ label, value }) => (
            <div key={label} style={{ background: 'var(--c-gray-50)', borderRadius: 'var(--radius)', padding: 12, textAlign: 'center' }}>
              <div style={{ fontSize: 12, color: 'var(--c-gray-400)', marginBottom: 4 }}>{label}</div>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Done banner */}
      {isDone && (
        <div style={{
          background: 'var(--c-green-light)', border: '1px solid #bbf7d0',
          borderRadius: 'var(--radius-lg)', padding: 16, textAlign: 'center', marginBottom: 14, color: 'var(--c-green)',
        }}>
          <div style={{ fontWeight: 600 }}>{t('youAreServed')}</div>
          <div style={{ fontSize: 13, marginTop: 4 }}>{t('thankYou')}</div>
        </div>
      )}

      {/* Instruction */}
      {!isDone && (
        <div style={{
          background: 'var(--c-gray-50)', borderRadius: 'var(--radius)',
          padding: '12px 16px', fontSize: 13, color: 'var(--c-gray-400)', marginBottom: 14, lineHeight: 1.6,
        }}>
          {t('boardInstruction', { w: dept?.window_number })}
        </div>
      )}

      {/* Buttons */}
      {isDone ? (
        // Ticket is done — allow choosing again
        <button className="btn btn-primary btn-full" onClick={onBack}>
          {t('takeNumber')}
        </button>
      ) : (
        // Ticket is active — only show cancel, NO back button
        <button
          className="btn btn-full"
          onClick={onCancel}
          disabled={cancelling}
          style={{ color: 'var(--c-red)', borderColor: 'var(--c-gray-200)', marginTop: 4 }}
        >
          {cancelling
            ? <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
            : t('cancelTicket')}
        </button>
      )}
    </div>
  );
}
