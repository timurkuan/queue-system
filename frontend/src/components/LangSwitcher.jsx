import { useLang } from '../i18n/LangContext';

export default function LangSwitcher({ style = {} }) {
  const { lang, switchLang, langs } = useLang();
  return (
    <div style={{
      display: 'flex', gap: 2, background: 'var(--c-gray-100)',
      borderRadius: 20, padding: 2, ...style
    }}>
      {langs.map(l => (
        <button
          key={l.code}
          onClick={() => switchLang(l.code)}
          style={{
            padding: '3px 10px', borderRadius: 16, border: 'none',
            background: lang === l.code ? '#fff' : 'transparent',
            color: lang === l.code ? 'var(--c-gray-900)' : 'var(--c-gray-400)',
            fontWeight: lang === l.code ? 600 : 400,
            fontSize: 12, cursor: 'pointer', transition: 'all .15s',
            boxShadow: lang === l.code ? '0 1px 2px rgba(0,0,0,.08)' : 'none',
          }}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
