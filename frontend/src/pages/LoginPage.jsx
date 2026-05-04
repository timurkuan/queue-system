import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../i18n/LangContext';
import LangSwitcher from '../components/LangSwitcher';

export default function LoginPage() {
  const { t } = useLang();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login: doLogin } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const { user } = await doLogin({ login, password });
      navigate(user.role === 'admin' ? '/admin' : '/staff');
    } catch { setError(t('loginError')); }
    finally { setLoading(false); }
  }

  return (
    <div className="page-center" style={{ background: 'var(--c-gray-50)' }}>
      <div style={{ width: '100%', maxWidth: 380, padding: '0 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
          <LangSwitcher />
        </div>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontSize: 36 }}>🎓</div>
          <h1 style={{ fontSize: 22, fontWeight: 700, marginTop: 8 }}>{t('loginTitle')}</h1>
          <p style={{ color: 'var(--c-gray-400)', fontSize: 14, marginTop: 4 }}>{t('loginSub')}</p>
        </div>
        <div className="card">
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="label">{t('login')}</label>
              <input className="input" value={login} onChange={e => setLogin(e.target.value)}
                placeholder={t('loginPlaceholder')} autoFocus autoComplete="username" />
            </div>
            <div className="form-group">
              <label className="label">{t('password')}</label>
              <input className="input" type="password" value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={t('passwordPlaceholder')} autoComplete="current-password" />
            </div>
            {error && <p style={{ color: 'var(--c-red)', fontSize: 13, marginBottom: 12 }}>{error}</p>}
            <button className="btn btn-primary btn-full" disabled={loading} type="submit">
              {loading ? <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> : t('loginBtn')}
            </button>
          </form>
        </div>
        <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--c-gray-400)', marginTop: 14 }}>
          {t('loginDefault')}
        </p>
      </div>
    </div>
  );
}
