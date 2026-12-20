import type {Appointment,Data,Tenant} from '../types'
import {clock,localClock,minutes,today} from '../utils/format'
import {doctors} from './selectors'
export const timePattern=/^(?:[01]\d|2[0-3]):[0-5]\d$/
export function validDate(date:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false
  const time=new Date(date+'T12:00:00Z')
  return !Number.isNaN(time.valueOf())&&time.toISOString().slice(0,10)===date
}
function hours(data:Data,tenant:Tenant,doctorId:string,date:string){
  const override=data.availability.find(a=>a.tenantId===tenant.id&&a.doctorId===doctorId&&a.date===date)
  return {closed:override?.closed||tenant.holidays.split(/[\s,;]+/).includes(date),start:override?.start||tenant.start,end:override?.end||tenant.end}
}
export function validateAppointment(data:Data,tenant:Tenant,a:Appointment,ignoreId?:string){
  if(!validDate(a.date)||!timePattern.test(a.time)||!Number.isInteger(a.duration)||a.duration<5||a.duration>240)throw Error('Date, heure ou durée invalide.')
  if(!doctors(data,tenant.id).some(d=>d.id===a.doctorId))throw Error('Sélectionnez un médecin actif du cabinet.')
  if(!data.patients.some(p=>p.tenantId===tenant.id&&p.id===a.patientId&&!p.archived))throw Error('Sélectionnez un patient actif du cabinet.')
  if(!a.reason.trim())throw Error('Le motif est obligatoire.')
  if(['Annulé','Absent'].includes(a.status))return
  const bounds=hours(data,tenant,a.doctorId,a.date)
  const start=minutes(a.time),end=start+a.duration
  if(bounds.closed||start<minutes(bounds.start)||end>minutes(bounds.end))throw Error('Ce créneau est hors des disponibilités du médecin.')
  if(data.appointments.some(b=>b.tenantId===tenant.id&&b.id!==ignoreId&&b.date===a.date&&(b.doctorId===a.doctorId||b.patientId===a.patientId)&&!['Annulé','Absent'].includes(b.status)&&start<minutes(b.time)+b.duration&&end>minutes(b.time)))throw Error('Ce créneau chevauche un rendez-vous du médecin ou du patient.')
}
export function availableSlots(data:Data,tenant:Tenant,doctorId:string,date:string,ignoreId?:string){
  if(!validDate(date)||date<today()||tenant.status==='Suspendu'||!doctors(data,tenant.id).some(d=>d.id===doctorId))return []
  const bounds=hours(data,tenant,doctorId,date)
  if(bounds.closed)return []
  const start=minutes(bounds.start),end=minutes(bounds.end),duration=tenant.duration||30
  const minStart=date===today()?minutes(localClock()):0
  return Array.from({length:Math.max(0,Math.floor((end-start)/duration))},(_,i)=>start+i*duration).filter(slot=>slot>=minStart&&!data.appointments.some(a=>a.tenantId===tenant.id&&a.doctorId===doctorId&&a.date===date&&a.id!==ignoreId&&!['Annulé','Absent'].includes(a.status)&&slot<minutes(a.time)+a.duration&&slot+duration>minutes(a.time))).map(clock)
}
