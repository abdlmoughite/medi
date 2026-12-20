import type {Appointment,Consultation,Data,User} from '../types'
import {clock,day,localClock,minutes,month,today} from '../utils/format'
import {averageConsultationTime} from './consultationTime'
import {rows,stats} from './selectors'
import {transact} from './transaction'

export const mean=(numbers:number[])=>numbers.length?numbers.reduce((s,n)=>s+n,0)/numbers.length:undefined
export function activity(items:Appointment[]){
  const done=items.filter(a=>a.status==='Terminé')
  const measured=done.flatMap(a=>a.consultationMs==null?[]:[a.consultationMs])
  const waits=items.flatMap(a=>{
    const start=a.firstSeenAt??a.consultationStartedAt
    const arrival=Date.parse(a.arrival||'')
    return start!=null&&start>=arrival?[start-arrival]:[]
  })
  const hours=measured.reduce((s,n)=>s+n,0)/3600000
  return {count:done.length,duration:mean(measured),wait:mean(waits),hours,rate:hours?measured.length/hours:undefined}
}
export const queueOrder=(a:Appointment,b:Appointment)=>Number(!!b.priority)-Number(!!a.priority)||(a.arrival||'').localeCompare(b.arrival||'')||a.time.localeCompare(b.time)
export const displayTime=(value:number)=>clock(value%1440)+(value>=1440?' J+'+Math.floor(value/1440):'')
export function forecast(all:Appointment[],doctorId:string,now=new Date()){
  const date=today(now),current=minutes(localClock(now))
  const active=all.filter(a=>a.doctorId===doctorId&&a.date===date)
  const running=active.filter(a=>a.status==='En consultation')
  const waiting=active.filter(a=>a.status==='Patient arrivé').sort(queueOrder)
  const booked=active.filter(a=>['En attente','Confirmé'].includes(a.status)).sort((a,b)=>a.time.localeCompare(b.time))
  let cursor=current
  const schedule=[...running,...waiting,...booked].map(a=>{
    const duration=Math.max(1,Math.round((averageConsultationTime(all,a.patientId)??a.duration*60000)/60000))
    const live=a.status==='En consultation'
    const spent=((a.consultationMs??0)+(live?Math.max(0,now.getTime()-(a.consultationStartedAt??now.getTime())):0))/60000
    const slot=minutes(a.time)
    const start=live?minutes(localClock(new Date(a.firstSeenAt??a.consultationStartedAt??now.getTime()))):a.status==='Patient arrivé'?cursor:Math.max(cursor,slot)
    cursor=Math.max(cursor,(live?current:start)+Math.max(1,Math.ceil(duration-spent)))
    return {...a,start,end:cursor,delay:Math.max(0,start-slot),duration}
  })
  return {schedule,next:waiting[0],running,finish:schedule.length?displayTime(cursor):'—',delay:schedule.find(a=>a.status!=='En consultation')?.delay??schedule[0]?.delay??0}
}
export function latestControl(visits:Consultation[],date=today()){
  const horizon=day(date,7)
  const latest=visits.filter(v=>v.status==='Finalisée'&&v.date<=date).sort((a,b)=>b.date.localeCompare(a.date))[0]
  return latest?.followUp&&latest.followUp<=horizon?latest.followUp:undefined
}
export function followUps(data:Data,user:User,date=today()){
  const visits=rows(data,user,'consultations'),appointments=rows(data,user,'appointments')
  const cutoff=day(date,-90)
  return rows(data,user,'patients').filter(p=>!p.archived).map(p=>{
    const history=visits.filter(v=>v.patientId===p.id&&v.status==='Finalisée'&&v.date<=date)
    const last=[...history,...appointments.filter(a=>a.patientId===p.id&&a.status==='Terminé'&&a.date<=date)].map(v=>v.date).sort().pop()
    return {...p,last,control:latestControl(history,date),inactive:!!last&&last<=cutoff}
  }).filter(p=>p.control||p.inactive).sort((a,b)=>(a.control||'9999').localeCompare(b.control||'9999'))
}
export function comparisons(data:Data,user:User,date=today()){
  const yesterday=day(date,-1),first=month(date,0)
  return [['Aujourd’hui',date,date],['Hier',yesterday,yesterday],['Ce mois',first,date],['Mois précédent',month(date,-1),day(first,-1)]].map(([id,start,end])=>{
    const result=stats(data,user,start,end)
    return {id,...result,...activity(result.appts)}
  })
}
export function saveGoal(value:number){
  return transact('owner','manage','Modifier l’objectif mensuel',(_data,_user,tenant)=>{
    if(!Number.isFinite(value)||value<0)throw Error('Objectif invalide.')
    tenant.monthlyGoal=value
    return tenant
  })
}
