export const today = (date=new Date()) => new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Casablanca',year:'numeric',month:'2-digit',day:'2-digit'}).format(date)
export const localClock = (date=new Date()) => new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Casablanca',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date)
export function day(date:string, delta:number) { const value=new Date(date+'T12:00:00Z'); value.setUTCDate(value.getUTCDate()+delta); return today(value) }
export function month(date:string, delta:number) { const value=new Date(date.slice(0,7)+'-01T12:00:00Z'); value.setUTCMonth(value.getUTCMonth()+delta); return today(value) }
export const formatDate = (date:string) => date ? date.slice(0,10).split('-').reverse().join('/') : '—'
export const longDate = (date:string) => new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Casablanca'}).format(new Date(date+'T12:00:00Z'))
export const money = (value:number) => new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(value)+' MAD'
export const initials = (name:string) => name.trim().replace(/^Dr\s+/,'').split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()
export const normalize = (text:string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
export const uid = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
export const minutes = (text:string) => { const [h,m]=text.split(':').map(Number); return h*60+m }
export const clock = (n:number) => String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
export const week = (date:string) => day(date,-((new Date(date+'T12:00:00Z').getUTCDay()+6)%7))
