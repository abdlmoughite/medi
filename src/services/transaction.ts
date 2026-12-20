import {activeUser,useWorkspace} from '../stores/workspace'
import type {Collection,Data,Entity,Resource,Right,Tenant,User} from '../types'
import {uid} from '../utils/format'
import {can} from './permissions'
import {tenantOf} from './selectors'
export const delay=()=>new Promise(resolve=>setTimeout(resolve,135))
export const model=()=>useWorkspace.getState().data
export function requireUser(resource:Resource,right:Right='read'){
  const user=activeUser(),data=model(),tenant=tenantOf(data,user)
  if(!user||!can(user,resource,right,tenant))throw Error('Accès refusé pour ce rôle.')
  return {data,user,tenant:tenant!}
}
export function audit(data:Data,user:User,action:string,target:string,tenantId=user.tenantId,detail?:string){
  data.audit.unshift({id:uid(),tenantId,actor:user.name,action,target,detail,date:new Date().toISOString()})
}
export async function transact<T>(resource:Resource,right:Right,action:string,operation:(data:Data,user:User,tenant:Tenant)=>T){
  const before=requireUser(resource,right)
  await delay()
  const {data,user,tenant}=requireUser(resource,right)
  if(before.user.id!==user.id||before.user.tenantId!==user.tenantId)throw Error('La session a changé.')
  const copy=structuredClone(data)
  const result=operation(copy,user,copy.tenants.find(t=>t.id===tenant?.id)!)
  let detail=''
  if(result&&typeof result==='object'&&'id' in result){
    const a=resource==='appointments'&&copy.appointments.find(a=>a.id===result.id&&a.tenantId===user.tenantId)
    if(a)detail=a.date+' '+a.time+' · '+a.status
    const p=resource==='payments'&&copy.payments.find(p=>p.id===result.id&&p.tenantId===user.tenantId)
    if(p)detail=p.amount+' MAD · '+p.method
  }
  audit(copy,user,action,typeof result==='object'&&result&&'id' in result?String(result.id):resource,user.tenantId,detail)
  useWorkspace.getState().setData(copy)
  return result
}
export function replace<K extends Collection>(data:Data,key:K,record:Entity<K>){
  const list=data[key] as Entity<K>[]
  const index=list.findIndex(r=>r.id===record.id&&r.tenantId===record.tenantId)
  if(index<0)list.unshift(record)
  else list[index]=record
  return record
}
