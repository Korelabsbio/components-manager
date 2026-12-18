import { createContext, useContext, useState, useCallback, useMemo } from 'react'
import { translations } from './translations'

// Lingue disponibili. Aggiungerne una = aggiungere qui + un blocco in translations.js
export const LANGS = [
  { code: 'it', label: 'Italiano', short: 'IT', flag: '🇮🇹' },
  { code: 'en', label: 'English',  short: 'EN', flag: '🇬🇧' },
  { code: 'de', label: 'Deutsch',  short: 'DE', flag: '🇩🇪' },
  { code: 'fr', label: 'Français', short: 'FR', flag: '🇫🇷' },
  { code: 'es', label: 'Español',  short: 'ES', flag: '🇪🇸' },
]

const DEFAULT_LANG = 'it'
const STORAGE_KEY = 'cm_lang'

function initialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && translations[saved]) return saved
  } catch { /* localStorage non disponibile */ }
  return DEFAULT_LANG
}

const LanguageContext = createContext(null)

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(initialLang)

  const setLang = useCallback((code) => {
    if (!translations[code]) return
    setLangState(code)
    try { localStorage.setItem(STORAGE_KEY, code) } catch { /* ignore */ }
  }, [])

  // t(key, vars?) — ritorna la stringa tradotta con interpolazione {var}.
  // Fallback: lingua corrente → IT → la chiave stessa (così un buco è visibile ma non rompe).
  const t = useCallback((key, vars) => {
    const dict = translations[lang] || translations[DEFAULT_LANG]
    let str = dict[key]
    if (str === undefined) str = translations[DEFAULT_LANG][key]
    if (str === undefined) return key
    if (vars) {
      for (const k in vars) str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), vars[k])
    }
    return str
  }, [lang])

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

function useLanguageContext() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useT/useLang deve stare dentro <LanguageProvider>')
  return ctx
}

// Hook principale: const t = useT()
export function useT() {
  return useLanguageContext().t
}

// Hook per il selettore: const { lang, setLang } = useLang()
export function useLang() {
  const { lang, setLang } = useLanguageContext()
  return { lang, setLang }
}
