import i18next from 'i18next'
import zh from '../shared/locales/zh-CN.json'
import en from '../shared/locales/en.json'
export const initial = localStorage.getItem('lang') === 'en' ? 'en' : 'zh-CN'
void i18next.init({
  resources: { 'zh-CN': { translation: zh }, en: { translation: en } },
  lng: initial,
  fallbackLng: 'zh-CN',
  initImmediate: false,
  interpolation: { escapeValue: false },
})
export const t = (key: string, args?: Record<string, string | number>) =>
  String(i18next.t(key, args || {}))
export const setLang = (lang: string) => {
  void i18next.changeLanguage(lang)
  localStorage.setItem('lang', lang)
  document.documentElement.lang = lang
}
setLang(initial)
