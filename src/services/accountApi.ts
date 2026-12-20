import {z} from 'zod'
import {verifyPassword} from './patientAccess'
import {demoRoles} from '../mocks/seed'
import {useWorkspace} from '../stores/workspace'
import type {Data,Plan,Tenant,User} from '../types'
import {day,normalize,today,uid,minutes} from '../utils/format'
import {timePattern} from './scheduling'
import {tenantOf} from './selectors'
import {audit,delay,model,replace,transact} from './transaction'
export async function login(email:string,password:string){
  await delay()
  const user=model().users.find(u=>normalize(u.email)===normalize(email)&&u.active)
  if(!user||!await verifyPassword(user,password))throw Error('Email ou mot de passe incorrect.')
  const current=model().users.find(u=>u.id===user.id&&u.active)
  if(!current||current.email!==user.email||current.portalPassword?.hash!==user.portalPassword?.hash)throw Error('Compte indisponible.')
  if(tenantOf(model(),current)?.status==='Suspendu')throw Error('Ce cabinet est suspendu.')
  useWorkspace.getState().setUser(current.id)
  return current
}
export function demoSession(role:User['role'],tenantId='cabinet-1'){
  const data=model()
  const user=role==='SUPER_ADMIN'?data.users.find(u=>u.id===demoRoles[0].id):data.users.find(u=>u.role===role&&u.tenantId===tenantId&&u.active&&!u.portalPassword)
  if(!user||tenantOf(data,user)?.status==='Suspendu')throw Error('Aucun compte actif pour ce rôle dans ce cabinet.')
  useWorkspace.getState().setUser(user.id)
  return user
}
const clinicSchema=z.object({name:z.string().trim().min(3,'Saisissez le nom du cabinet.'),city:z.string().trim().min(2),email:z.string().email(),owner:z.string().trim().min(3),planId:z.string(),promo:z.string().trim().optional()})
type ClinicInput=z.input<typeof clinicSchema>
function newClinic(data:Data,input:ClinicInput){
  const info=clinicSchema.parse(input)
  if(data.users.some(u=>normalize(u.email)===normalize(info.email)))throw Error('Cet email est déjà utilisé.')
  const plan=data.plans.find(p=>p.id===info.planId)
  if(!plan)throw Error('Offre introuvable.')
  if(info.promo&&normalize(info.promo)!==normalize(plan.promoCode||''))throw Error('Code promotionnel invalide pour cette offre.')
  const stem=normalize(info.name).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'cabinet'
  const slug=data.tenants.some(t=>t.slug===stem)?stem+'-'+uid().slice(0,6):stem
  const tenant:Tenant={id:uid(),slug,name:info.name,city:info.city,address:'',specialty:'Médecine générale',status:'Essai',planId:plan.id,created:today(),renewal:day(today(),plan.trial),renew:true,aiEnabled:true,aiUses:0,start:'08:00',end:'18:00',duration:30,price:350,holidays:'',promo:info.promo||undefined}
  const user:User={id:uid(),tenantId:tenant.id,name:info.owner,email:info.email,role:'CABINET_OWNER',active:true}
  data.tenants.push(tenant);data.users.push(user)
  return {tenant,user}
}
export const adminCreateClinic=(input:ClinicInput)=>transact('platform','manage','Créer un cabinet',(data,user)=>{const result=newClinic(data,input);audit(data,user,'Créer le cabinet',result.tenant.id,result.tenant.id);return result.tenant})
export async function signup(input:ClinicInput){
  await delay()
  const data=structuredClone(model()),result=newClinic(data,input)
  audit(data,result.user,'Inscrire le cabinet',result.tenant.id)
  useWorkspace.getState().setData(data);useWorkspace.getState().setUser(result.user.id)
  return result
}
export function adminUpdateClinic(id:string,input:Partial<Pick<Tenant,'status'|'planId'|'aiEnabled'>>){
  return transact('platform','manage','Modifier le cabinet',(data,user)=>{
    const tenant=data.tenants.find(t=>t.id===id)
    if(!tenant)throw Error('Cabinet introuvable.')
    if(input.planId&&!data.plans.some(p=>p.id===input.planId))throw Error('Offre introuvable.')
    if(input.status&&!['Actif','Essai','Suspendu'].includes(input.status))throw Error('Statut inconnu.')
    Object.assign(tenant,input);audit(data,user,'Modifier le cabinet',id,id)
    return tenant
  })
}
export function adminSavePlan(input:Omit<Plan,'id'>,id?:string){
  return transact('platform','manage','Enregistrer une offre',data=>{
    const plan=z.object({name:z.string().trim().min(2),price:z.number().min(0),users:z.number().int().min(1),patients:z.number().int().min(1),quota:z.number().int().min(0),storage:z.number().min(0),trial:z.number().int().min(0),features:z.string(),billingMonths:z.number().int().min(1).max(24).optional(),promoCode:z.string().trim().max(32).optional(),promoPercent:z.number().min(0).max(100).optional()}).parse(input)
    if(id&&!data.plans.some(p=>p.id===id))throw Error('Offre introuvable.')
    const value={...plan,id:id||uid()}
    data.plans=id?data.plans.map(p=>p.id===id?value:p):[...data.plans,value]
    return value
  })
}
export function adminSaveUser(input:Pick<User,'name'|'email'|'active'>,id?:string){
  return transact('platform','manage','Enregistrer un compte SaaS',(data,actor)=>{
    const values=z.object({name:z.string().trim().min(3),email:z.string().email(),active:z.boolean()}).parse(input)
    const existing=id?data.users.find(u=>u.id===id&&u.role!=='PATIENT'):undefined
    if(id&&!existing)throw Error('Compte introuvable.')
    if(existing?.id===actor.id&&!values.active)throw Error('Votre compte administrateur doit rester actif.')
    if(data.users.some(u=>u.id!==id&&normalize(u.email)===normalize(values.email)))throw Error('Cet email est déjà utilisé.')
    return replace(data,'users',{tenantId:'platform',id:id||uid(),role:'SUPER_ADMIN',...existing,...values})
  })
}
export function adminReply(id:string,reply:string,status:string){
  return transact('platform','manage','Répondre au ticket',data=>{
    const ticket=data.tickets.find(t=>t.id===id)
    if(!ticket||!reply.trim())throw Error('Ticket ou réponse invalide.')
    Object.assign(ticket,{reply,status});return ticket
  })
}
export function saveTenant(input:Partial<Tenant>){
  return transact('settings','update','Modifier les paramètres',(_data,_user,tenant)=>{
    const {name,address,city,specialty,start,end,price,duration,holidays,aiEnabled,logo}=input
    if(logo&&(logo.length>275000||!/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(logo)))throw Error('Choisissez une image PNG, JPEG ou WebP de 200 Ko maximum.')
    const next={...tenant,...Object.fromEntries(Object.entries({name,address,city,specialty,start,end,price,duration,holidays,aiEnabled,logo}).filter(([,v])=>v!==undefined))}
    if(!next.name.trim()||!timePattern.test(next.start)||!timePattern.test(next.end)||minutes(next.start)>=minutes(next.end)||!Number.isFinite(next.price)||next.price<0||!Number.isInteger(next.duration)||next.duration<5||next.duration>240)throw Error('Vérifiez le nom, le tarif, les horaires et la durée.')
    Object.assign(tenant,next);return tenant
  })
}
export function planChange(planId:string){
  return transact('subscription','update','Changer d’offre',(data,_user,tenant)=>{
    const plan=data.plans.find(p=>p.id===planId)
    if(!plan)throw Error('Offre introuvable.')
    if(data.users.filter(u=>u.tenantId===tenant.id&&u.active&&u.role!=='PATIENT').length>plan.users||data.patients.filter(p=>p.tenantId===tenant.id&&!p.archived).length>plan.patients)throw Error('Les limites de cette offre sont inférieures à votre utilisation.')
    if(tenant.planId!==plan.id)tenant.promo=undefined
    tenant.planId=plan.id;return tenant
  })
}
export function renewSubscription(pay:boolean){
  return transact('subscription','update',pay?'Paiement de l’abonnement':'Modifier le renouvellement',(data,_user,tenant)=>{
    if(pay){
      const plan=data.plans.find(p=>p.id===tenant.planId)!
      replace(data,'saasPayments',{id:uid(),tenantId:tenant.id,date:today(),amount:subscriptionCharge(plan,tenant),planId:plan.id})
      tenant.renewal=day(tenant.renewal>today()?tenant.renewal:today(),30*(plan.billingMonths||1));tenant.status='Actif'
      tenant.promo=undefined
    }else tenant.renew=!tenant.renew
    return tenant
  })
}
export function subscriptionCharge(plan:Plan,tenant:Tenant){
  const percent=tenant.promo&&normalize(tenant.promo)===normalize(plan.promoCode||'')?plan.promoPercent||0:0
  return Math.round(plan.price*(plan.billingMonths||1)*(100-percent))/100
}
