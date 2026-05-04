import { createContext, useContext, useState, useCallback } from 'react';
import { translations, DEFAULT_LANG, LANGS } from './translations';

const LangCtx = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => {
    return localStorage.getItem('lang') || DEFAULT_LANG;
  });

  const switchLang = useCallback((code) => {
    setLang(code);
    localStorage.setItem('lang', code);
  }, []);

  // t('key') — returns translation, supports {w} placeholders
  const t = useCallback((key, vars = {}) => {
    let str = translations[lang]?.[key] ?? translations[DEFAULT_LANG]?.[key] ?? key;
    Object.entries(vars).forEach(([k, v]) => {
      str = str.replace(`{${k}}`, v);
    });
    return str;
  }, [lang]);

  return (
    <LangCtx.Provider value={{ lang, t, switchLang, langs: LANGS }}>
      {children}
    </LangCtx.Provider>
  );
}

export const useLang = () => useContext(LangCtx);

// Helper: pick localized dept name/description based on current lang
// Usage: deptName(dept, lang) → string
export function deptName(dept, lang) {
  if (!dept) return '';
  return dept[`name_${lang}`] || dept.name_ru || dept.name_kz || dept.name_en || dept.name || '';
}

export function deptDesc(dept, lang) {
  if (!dept) return '';
  return dept[`description_${lang}`] || dept.description_ru || dept.description_kz || dept.description_en || dept.description || '';
}
