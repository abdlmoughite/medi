import type {Collection,Data,Entity,Invoice,User} from '../types'
import {can} from './permissions'
import {day,month,today,week} from '../utils/format'
export const tenantOf=(data:Data,user:User|undefined)=>data.tenants.find(t=>t.id===user?.tenantId)
export const doctorRoles=['CABINET_OWNER','DOCTOR']
export const doctors=(data:Data,tenantId:string)=>data.users.filter(u=>u.tenantId===tenantId&&u.active&&doctorRoles.includes(u.role))
export function rows<K extends Collection>(data:Data,user:User|undefined,key:K):Entity<K>[] {
  if(!user||!can(user,key==='chats'?'ai':key,'read',tenantOf(data,user)))return []
  const list=(data[key] as Entity<K>[]).filter(row=>row.tenantId===user.tenantId)
  if(key==='chats')return list.filter(row=>'userId' in row&&row.userId===user.id)
  if(key==='patients'){
    const filtered=(list as Data['patients']).filter(p=>user.role==='PATIENT'?p.id===user.patientId:user.role==='MEDICAL_ASSISTANT'?p.assignedTo===user.id:true)
    return (can(user,'clinical','read',tenantOf(data,user))?filtered:filtered.map(p=>({...p,blood:'',chronic:'',history:'',allergies:'',treatment:'',notes:''}))) as Entity<K>[]
  }
  if(key==='users'){
    return (list as User[]).filter(u=>user.role!=='PATIENT'||doctorRoles.includes(u.role))
      .map(({portalPassword,...u})=>u) as Entity<K>[]
  }
  if(user.role==='PATIENT')return list.filter(row=>'patientId' in row&&row.patientId===user.patientId&&(key!=='documents'||('shared' in row&&row.shared&&!row.archived))&&(key!=='invoices'||('draft' in row&&!row.draft)))
  return list
}
export const total=(i:Invoice)=>Math.round(i.quantity*i.price*(100-i.discount))/100
export const paid=(data:Data,i:Invoice)=>data.payments.filter(p=>p.tenantId===i.tenantId&&p.invoiceId===i.id).reduce((sum,p)=>sum+(p.refund?-1:1)*p.amount,0)
export const due=(data:Data,i:Invoice)=>Math.max(0,Math.round((total(i)-paid(data,i))*100)/100)
export const invoiceStatus=(data:Data,i:Invoice)=>i.draft?'Brouillon':due(data,i)===0?'Payée':paid(data,i)>0?'Partielle':'Impayée'
export const periods=['Aujourd’hui','7 derniers jours','30 derniers jours','Ce mois','Ce trimestre','Cette année','Tout'] as const
export type Period=typeof periods[number]
export function periodRange(period:Period,end=today()):[string,string] {
  const ranges:Record<Period,string>={'Aujourd’hui':end,'7 derniers jours':day(end,-6),'30 derniers jours':day(end,-29),'Ce mois':end.slice(0,7)+'-01','Ce trimestre':month(end,-((Number(end.slice(5,7))-1)%3)),'Cette année':end.slice(0,4)+'-01-01',Tout:'0000-01-01'}
  return [ranges[period],end]
}
export function stats(data:Data,user:User|undefined,start:string,end:string){
  const scoped=<K extends Collection>(key:K)=>rows(data,user,key)
  const inRange=(value:string)=>value>=start&&value<=end
  const appts=scoped('appointments').filter(a=>inRange(a.date))
  const seen=new Set(appts.filter(a=>['Patient arrivé','En consultation','Terminé'].includes(a.status)).map(a=>a.patientId))
  const patients=scoped('patients').filter(p=>!p.archived&&inRange(p.created))
  const visits=scoped('consultations').filter(v=>v.status==='Finalisée'&&inRange(v.date))
  const privateAccess=can(user,'owner','read',tenantOf(data,user))
  const payments=privateAccess?scoped('payments').filter(p=>inRange(p.date)):[]
  const expenses=scoped('expenses').filter(p=>inRange(p.date))
  const invoices=scoped('invoices').filter(i=>!i.draft&&inRange(i.date))
  const revenue=payments.reduce((sum,p)=>sum+(p.refund?-p.amount:p.amount),0)
  const costs=expenses.reduce((sum,e)=>sum+e.amount,0)
  const unpaid=invoices.filter(i=>due(data,i)>0)
  return {appts,patients,visits,payments,expenses,invoices,revenue,costs,unpaid,net:privateAccess?revenue-costs:0,seen:seen.size,waiting:appts.filter(a=>a.status==='Patient arrivé').length,cancelled:appts.filter(a=>a.status==='Annulé').length,outstanding:privateAccess?unpaid.reduce((sum,i)=>sum+due(data,i),0):0}
}
export function series(data:Data,user:User|undefined,period:Period){
  const end=today()
  const count=period==='Aujourd’hui'?1:period==='7 derniers jours'?7:period==='30 derniers jours'?6:period==='Ce mois'?Math.ceil(Number(end.slice(8))/5):period==='Ce trimestre'?((Number(end.slice(5,7))-1)%3+1):period==='Cette année'?Number(end.slice(5,7)):6
  return Array.from({length:count},(_,i)=>{
    const offset=count-1-i
    let start=end,stop=end
    if(period==='7 derniers jours'){start=day(end,-offset);stop=start}
    else if(period==='30 derniers jours'){start=day(end,-offset*5-4);stop=day(start,4)}
    else if(period==='Ce mois'){start=end.slice(0,7)+'-'+String(i*5+1).padStart(2,'0');stop=day(start,4)>end?end:day(start,4)}
    else if(period!=='Aujourd’hui'){start=month(end,-offset);stop=offset===0?end:day(month(start,1),-1)}
    const result=stats(data,user,start,stop)
    const label=new Intl.DateTimeFormat('fr-FR',{timeZone:'UTC',...(period==='7 derniers jours'?{weekday:'short' as const}:['Ce trimestre','Cette année','Tout'].includes(period)?{month:'short' as const}:{day:'numeric' as const,month:'short' as const})}).format(new Date(start+'T12:00:00Z')).replace('.','')
    return {name:label[0].toUpperCase()+label.slice(1),Consultations:result.visits.length,'Rendez-vous':result.appts.length,Revenus:result.revenue,Patients:result.patients.length}
  })
}
export function insights(data:Data,user:User|undefined){
  const current=today(), daily=stats(data,user,current,current), weekly=stats(data,user,week(current),day(week(current),6))
  const pending=rows(data,user,'appointments').filter(a=>a.date>=current&&a.status==='En attente').length
  const stock=rows(data,user,'stock').filter(i=>i.quantity<=i.minimum||(i.expiry&&i.expiry<=day(current,30)))
  const followups=rows(data,user,'consultations').filter(v=>v.followUp>=current&&v.followUp<=day(current,30))
  const monthly=stats(data,user,month(current,0),current)
  const previous=stats(data,user,month(current,-1),day(month(current,0),-1))
  return {daily,weekly,pending,stock,followups,monthly,previous}
}
