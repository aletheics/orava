import type { OravaApi } from '../shared/contracts'
declare global {
  interface Window {
    orava: OravaApi
  }
}
