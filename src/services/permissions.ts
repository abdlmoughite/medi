import type {Resource, Right, Role, Tenant, User} from '../types'
export const rights:Right[]=['read','create','update','archive','export','manage']
const desk:Resource[]=['dashboard','patients','appointments','waitlist','availability','notices','tasks','ai','tickets']
const billing:Resource[]=['invoices','payments','closings','catalog','expenses']
const clinical:Resource[]=['consultations','clinical','documents']
const readWrite:Right[]=['read','create','update','export']
const byRole:Partial<Record<Role,Partial<Record<Resource,Right[]>>>>={
  DOCTOR:{...Object.fromEntries([...desk,...clinical,'analytics','templates'].map(r=>[r,readWrite])),users:['read'],stock:['read'],invoices:['read','create'],payments:['read'],settings:['read']},
  SECRETARY:{...Object.fromEntries(desk.map(r=>[r,readWrite])),users:['read'],invoices:['read','create','update'],payments:['read','create'],catalog:['read'],closings:['read','create']},
  MEDICAL_ASSISTANT:{dashboard:['read'],patients:['read'],appointments:['read'],tasks:readWrite,notices:readWrite,users:['read'],stock:['read'],tickets:readWrite},
  ACCOUNTANT:{...Object.fromEntries(billing.map(r=>[r,readWrite])),dashboard:['read'],analytics:['read','export'],patients:['read'],notices:['read','update'],tickets:readWrite},
  PATIENT:{dashboard:['read'],patients:['read','update'],appointments:['read','create','update'],documents:['read','export'],invoices:['read'],notices:['read','update','create'],users:['read']},
}
export function can(user:User|undefined,resource:Resource,right:Right='read',tenant?:Tenant){
  if(!user?.active)return false
  if(user.role==='SUPER_ADMIN')return resource==='platform'
  if(tenant?.status==='Suspendu'||(tenant&&tenant.id!==user.tenantId))return false
  if(resource==='platform')return false
  if(user.role==='CABINET_OWNER')return true
  if(resource==='owner'||resource==='audit'||resource==='closings'||(resource==='users'&&right!=='read')||((resource==='settings'||resource==='payments')&&right==='manage'))return false
  if((resource==='clinical'||resource==='consultations'||resource==='documents')&&user.role!=='DOCTOR')return user.role==='PATIENT'&&resource==='documents'&&['read','export'].includes(right)
  return (user.rights?.[resource]??byRole[user.role]?.[resource]??[]).includes(right)
}
