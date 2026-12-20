import {z} from 'zod'
import {useWorkspace} from '../stores/workspace'
import {attachPortal,preparePortalPassword} from './patientAccess'
import {updateConsultationTime} from './consultationTime'
import {statuses,type Appointment,type Data,type Patient,type Tenant} from '../types'
import {day,normalize,today,uid} from '../utils/format'
import {can} from './permissions'
import {availableSlots,validDate,validateAppointment} from './scheduling'
import {doctors,rows} from './selectors'
import {delay,model,replace,transact} from './transaction'
const patientSchema=z.object({name:z.string().trim().min(3,'Saisissez le nom complet.'),birth:z.string().refine(value=>!value||validDate(value)&&value<=today(),'Date de naissance invalide.'),phone:z.string().refine(value=>!value||/^\+?[\d\s().-]{8,19}$/.test(value),'Téléphone invalide.'),email:z.string().email('Adresse email invalide.').or(z.literal(''))})
const emptyPatient={name:'',birth:'',sex:'',phone:'',email:'',address:'',blood:'',profession:'',insurance:'',emergency:'',history:'',allergies:'',treatment:'',notes:'',archived:false}
function patientRecord(data:Data,tenant:Tenant,input:Partial<Patient>,previous?:Patient,clinical=false){
  const keys=['name','birth','sex','phone','email','address','profession','insurance','emergency'] as (keyof Patient)[]
  if(clinical)keys.push('blood','history','chronic','allergies','treatment','notes','assignedTo')
  const safe=Object.fromEntries(keys.filter(key=>input[key]!==undefined).map(key=>[key,input[key]]))
  const result={...emptyPatient,...previous,...safe,id:previous?.id??uid(),tenantId:tenant.id,created:previous?.created??today()}
  Object.assign(result,patientSchema.parse(result))
  if(!previous&&data.patients.filter(p=>p.tenantId===tenant.id&&!p.archived).length>=(data.plans.find(p=>p.id===tenant.planId)?.patients??0))throw Error('Limite de patients de votre abonnement atteinte.')
  return result
}
export async function savePatient(input:Partial<Patient>,id?:string,portalPassword?:string){
  const verifier=portalPassword===undefined?undefined:await preparePortalPassword(portalPassword)
  return transact('patients',id?'update':'create',id?'Modifier le patient':'Créer le patient',(data,user,tenant)=>{
    const previous=id?data.patients.find(p=>p.id===id&&p.tenantId===tenant.id):undefined
    if(id&&(!previous||!rows(data,user,'patients').some(p=>p.id===id)))throw Error('Dossier introuvable.')
    const patient=patientRecord(data,tenant,input,previous,can(user,'clinical','update',tenant))
    if(verifier)attachPortal(data,user,patient,patient.email,verifier)
    return replace(data,'patients',patient)
  })
}
export function archivePatient(id:string){
  return transact('patients','archive','Archiver le patient',(data,user)=>{
    const patient=data.patients.find(p=>p.id===id&&p.tenantId===user.tenantId)
    if(!patient)throw Error('Dossier introuvable.')
    patient.archived=!patient.archived
    return patient
  })
}
export function importPatients(entries:Partial<Patient>[]){
  return transact('patients','create','Importer les patients',(data,_user,tenant)=>{
    if(!entries.length)throw Error('Le fichier ne contient aucun patient.')
    return entries.map(input=>replace(data,'patients',patientRecord(data,tenant,input)))
  })
}
const apptDefaults={patientId:'',doctorId:'',date:'',time:'',reason:'',notes:'',duration:30,status:'En attente' as const}
const appointmentFields=['patientId','doctorId','date','time','reason','notes','duration','status','priority','request'] as const
export function saveAppointment(input:Partial<Appointment>,id?:string,repeat=1){
  return transact('appointments',id?'update':'create',id?(input.status==='Annulé'?'Annuler le rendez-vous':'Modifier le rendez-vous'):'Créer le rendez-vous',(data,user,tenant)=>{
    if(!Number.isInteger(repeat)||repeat<1||repeat>12||(id&&repeat>1))throw Error('Récurrence invalide.')
    const old=id?rows(data,user,'appointments').find(a=>a.id===id):undefined
    if(id&&!old)throw Error('Rendez-vous introuvable.')
    if(user.role==='PATIENT'&&id){
      if(!['Modification','Annulation'].includes(input.request||''))throw Error('Sélectionnez une demande valide.')
      const changed=replace(data,'appointments',{...old!,request:input.request})
      notifyAppointment(data,changed,'Demande de '+input.request!.toLowerCase())
      return changed
    }
    const fields=Object.fromEntries(appointmentFields.filter(key=>input[key]!==undefined).map(key=>[key,input[key]]))
    const item={...apptDefaults,date:today(),duration:tenant.duration,...old,...fields,id:old?.id||uid(),tenantId:tenant.id} as Appointment
    if(!statuses.includes(item.status))throw Error('Statut invalide.')
    if(!validDate(item.date))throw Error('Date invalide.')
    if(user.role==='PATIENT'){
      item.patientId=user.patientId||'';item.status='En attente';item.duration=tenant.duration;item.notes='';item.request=undefined
      if(repeat!==1||!availableSlots(data,tenant,item.doctorId,item.date).includes(item.time))throw Error('Choisissez un créneau à venir et disponible.')
    }
    if(old&&(old.patientId!==item.patientId||old.date!==item.date||['Annulé','Absent'].includes(old.status)))delete item.arrival
    if(item.status==='Patient arrivé'&&!item.arrival)item.arrival=new Date().toISOString()
    updateConsultationTime(item,old)
    for(let i=0;i<repeat;i++){
      const record={...item,id:i?uid():item.id,date:day(item.date,i*7)}
      const unchanged=old&&(['doctorId','patientId','date','time','duration'] as const).every(k=>old[k]===record[k])&&!['Annulé','Absent'].includes(old.status)
      if(!unchanged)validateAppointment(data,tenant,record,old?.id)
      replace(data,'appointments',record)
    }
    if(!id)notifyAppointment(data,item,'Nouveau rendez-vous')
    return item
  })
}
function notifyAppointment(data:Data,a:Appointment,title:string){
  replace(data,'notices',{id:uid(),tenantId:a.tenantId,title,body:a.reason+' · '+a.date+' à '+a.time,category:'Agenda',date:today(),channel:'Interne',read:false,patientId:a.patientId})
}
export function publicClinic(slug:string){
  const data=model(),tenant=data.tenants.find(t=>t.slug===slug&&t.status!=='Suspendu')
  if(!tenant)return undefined
  return {name:tenant.name,address:tenant.address,city:tenant.city,specialty:tenant.specialty,logo:tenant.logo,start:tenant.start,end:tenant.end,doctors:doctors(data,tenant.id).map(u=>({id:u.id,name:u.name})),services:[...new Set(data.catalog.filter(c=>c.tenantId===tenant.id).map(c=>c.title))]}
}
export function publicSlots(slug:string,doctorId:string,date:string){
  const data=model(),tenant=data.tenants.find(t=>t.slug===slug)
  return tenant?availableSlots(data,tenant,doctorId,date):[]
}
export async function publicBook(slug:string,input:{name:string;phone:string;email:string;doctorId:string;date:string;time:string;reason:string}){
  await delay()
  const data=structuredClone(model()),tenant=data.tenants.find(t=>t.slug===slug&&t.status!=='Suspendu')
  if(!tenant)throw Error('Cabinet introuvable.')
  if(!input.phone.trim()||!input.email.trim())throw Error('Téléphone et email obligatoires.')
  if(!availableSlots(data,tenant,input.doctorId,input.date).includes(input.time))throw Error('Ce créneau n’est plus disponible.')
  const old=data.patients.find(p=>p.tenantId===tenant.id&&!p.archived&&p.phone===input.phone&&normalize(p.email)===normalize(input.email)&&normalize(p.name)===normalize(input.name))
  const patient=old??replace(data,'patients',patientRecord(data,tenant,{name:input.name,phone:input.phone,email:input.email}))
  const appointment={...apptDefaults,id:uid(),tenantId:tenant.id,patientId:patient.id,doctorId:input.doctorId,date:input.date,time:input.time,reason:input.reason,duration:tenant.duration}
  validateAppointment(data,tenant,appointment)
  replace(data,'appointments',appointment);notifyAppointment(data,appointment,'Réservation en ligne')
  data.audit.unshift({id:uid(),tenantId:tenant.id,actor:'Réservation publique',action:'Créer le rendez-vous',target:appointment.id,date:new Date().toISOString()})
  useWorkspace.getState().setData(data)
  return appointment
}
