import {updateConsultationTime} from './consultationTime'
import {z} from 'zod'
import {documentTypes,methods,roles,type Collection,type Entity} from '../types'
import {day,normalize,today,uid} from '../utils/format'
import {can} from './permissions'
import {validDate,timePattern} from './scheduling'
import {due,paid,rows} from './selectors'
import {forecast} from './owner'
import {audit,replace,transact} from './transaction'
const required=z.string().trim().min(1,'Champ obligatoire.')
const text=z.string(), date=text.refine(validDate,'Date invalide.'), time=text.regex(timePattern,'Heure invalide.'), number=z.number().finite().min(0), whole=number.int(), bool=z.boolean()
const schemas={
  consultations:z.object({patientId:required,doctorId:required,appointmentId:text.optional(),date,reason:required,symptoms:text,history:text,observations:text,glucose:text.optional(),weight:text,height:text,temperature:text,pressure:text,pulse:text,saturation:text,diagnosis:text,treatment:text,recommendations:text,followUp:text.refine(value=>!value||validDate(value)),notes:text,status:z.enum(['Brouillon','Finalisée'])}),
  documents:z.object({title:required,type:text.refine(value=>documentTypes.includes(value)),patientId:required,doctorId:required,body:required,date,shared:bool,archived:bool}),
  invoices:z.object({number:text,patientId:required,date,label:required,quantity:whole.min(1),price:number,discount:number.max(100),draft:bool}),
  expenses:z.object({title:required,category:required,amount:number.positive(),proof:text,recurring:bool,date}),
  stock:z.object({title:required,category:required,supplierId:text,quantity:whole,minimum:whole,price:number,expiry:text.refine(value=>!value||validDate(value))}),
  suppliers:z.object({title:required,contact:text,email:z.string().email().or(z.literal('')),phone:text}),
  tasks:z.object({title:required,assignee:text,status:z.enum(['À faire','En cours','Terminé']),priority:z.enum(['Basse','Normale','Haute']),due:date,comments:text,reminder:text}),
  notices:z.object({title:required,body:required,channel:required,category:required,date,read:bool,patientId:text.optional()}),
  tickets:z.object({title:required,body:required,category:required,priority:required,status:required,date,reply:text}),
  users:z.object({name:required,email:z.string().email(),role:z.enum(roles),active:bool,rights:z.record(z.array(z.enum(['read','create','update','archive','export','manage']))).optional()}),
  availability:z.object({doctorId:required,date,start:time,end:time,closed:bool}).refine(value=>value.closed||value.start<value.end,'Horaires invalides.'),
  catalog:z.object({title:required,price:number}),
  templates:z.object({title:required,body:required}),
  waitlist:z.object({patientId:required,doctorId:required,date,reason:required})
}
export type Editable=keyof typeof schemas
export type Input<K extends Collection>=Omit<Entity<K>,'id'|'tenantId'>
export function saveRow<K extends Editable>(key:K,input:Input<K>,id?:string,quick?:{nextId?:string;prescription?:string;analyses?:string}):Promise<Entity<K>>{
  return transact(key,id?'update':'create',(id?'Modifier ':'Créer ')+key,(data,user,tenant)=>{
    const list=data[key] as Entity<K>[]
    const old=id?list.find(item=>item.id===id&&item.tenantId===tenant.id):undefined
    if(id&&(!old||!rows(data,user,key).some(item=>item.id===id)))throw Error('Élément introuvable.')
    const clean=schemas[key].parse(input)
    const item={...old,...clean,id:old?.id??uid(),tenantId:tenant.id} as Entity<K>
    const bindings=[['patientId','patients'],['doctorId','users'],['assignee','users'],['supplierId','suppliers'],['appointmentId','appointments']] as const
    for(const [field,collection] of bindings){
      const value=(item as unknown as Record<string,unknown>)[field]
      if(value&&!data[collection].some(record=>record.tenantId===tenant.id&&record.id===value))throw Error('Référence inconnue dans ce cabinet.')
    }
    if(key==='users'){
      const staff=item as Entity<'users'>
      if((old as Entity<'users'>|undefined)?.role==='PATIENT'||staff.role==='SUPER_ADMIN'||staff.role==='PATIENT')throw Error('Ce rôle ne peut être affecté au personnel.')
      if(staff.id===user.id&&(!staff.active||staff.role!==user.role))throw Error('Votre session doit rester active.')
      if(data.users.some(u=>u.id!==staff.id&&normalize(u.email)===normalize(staff.email)))throw Error('Cet email est déjà utilisé.')
      if((!old||!(old as Entity<'users'>).active)&&staff.active&&data.users.filter(u=>u.tenantId===tenant.id&&u.active&&u.role!=='PATIENT').length>=data.plans.find(p=>p.id===tenant.planId)!.users)throw Error('Limite de comptes de votre abonnement atteinte.')
    }
    if(key==='invoices'){
      const invoice=item as Entity<'invoices'>
      if(old&&!(old as Entity<'invoices'>).draft)throw Error('Seuls les brouillons sont modifiables.')
      invoice.number=(old as Entity<'invoices'>|undefined)?.number||'FAC-'+String(data.invoices.filter(x=>x.tenantId===tenant.id).length+1).padStart(4,'0')
    }
    if(key==='consultations'){
      const visit=item as Entity<'consultations'>
      if((old as Entity<'consultations'>|undefined)?.status==='Finalisée')throw Error('Cette consultation est déjà finalisée.')
      if(visit.appointmentId){
        const a=data.appointments.find(a=>a.id===visit.appointmentId&&a.tenantId===tenant.id)!
        if(a.patientId!==visit.patientId||a.doctorId!==visit.doctorId)throw Error('Le dossier doit correspondre au rendez-vous.')
        if(data.consultations.some(v=>v.id!==visit.id&&v.tenantId===tenant.id&&v.appointmentId===a.id))throw Error('Une consultation est déjà associée.')
        if(quick?.nextId){
          const next=forecast(rows(data,user,'appointments'),a.doctorId).next
          if(visit.status!=='Finalisée'||a.status!=='En consultation'||!next||next.id!==quick.nextId||!can(user,'appointments','update',tenant))throw Error('La file a changé. Vérifiez le patient suivant.')
          next.status='En consultation'
          updateConsultationTime(next)
          audit(data,user,'Appeler le patient suivant',next.id)
        }
        if(visit.status==='Finalisée'){
          const previous={...a}
          a.status='Terminé'
          updateConsultationTime(a,previous)
          audit(data,user,'Terminer le rendez-vous',a.id)
        }
      }
    }
    if(key==='consultations'&&quick){
      const v=item as Entity<'consultations'>
      for(const [type,body] of [['Ordonnance',quick.prescription],['Demande d’analyses',quick.analyses]] as const){
        if(!body?.trim())continue
        if(!can(user,'documents','create',tenant))throw Error('Accès refusé aux documents.')
        const doc={id:uid(),tenantId:tenant.id,type,title:type+' · '+v.reason,patientId:v.patientId,doctorId:v.doctorId,date:v.date,body:body.trim(),shared:false,archived:false}
        replace(data,'documents',doc)
        audit(data,user,'Créer · '+type,doc.id)
      }
      if((quick.prescription||quick.analyses)&&data.documents.filter(d=>d.tenantId===tenant.id&&!d.archived).reduce((s,d)=>s+d.body.length*2,0)>(data.plans.find(p=>p.id===tenant.planId)?.storage??0)*1024**3)throw Error('Quota documentaire atteint.')
    }
    if(key==='documents'&&!old&&data.documents.filter(d=>d.tenantId===tenant.id&&!d.archived).reduce((sum,d)=>sum+d.body.length*2,JSON.stringify(item).length*2)>(data.plans.find(p=>p.id===tenant.planId)?.storage??0)*1024**3)throw Error('Quota documentaire atteint.')
    if(key==='notices'&&user.role==='PATIENT'&&(item as Entity<'notices'>).patientId!==user.patientId)throw Error('Notification inaccessible.')
    return replace(data,key,item)
  })
}
export function archiveDocument(id:string){
  return transact('documents','archive','Archiver le document',(data,user)=>{
    const item=rows(data,user,'documents').find(d=>d.id===id)
    if(!item)throw Error('Document introuvable.')
    item.archived=true
    return item
  })
}
export function saveChat(input:Input<'chats'>,id?:string){
  return transact('ai',id?'update':'create',id?'Mettre à jour la conversation':'Créer la conversation',(data,user)=>{
    if(input.userId!==user.id||(id&&!rows(data,user,'chats').some(c=>c.id===id)))throw Error('Conversation inaccessible.')
    return replace(data,'chats',{...input,id:id||uid(),tenantId:user.tenantId})
  })
}
export function removeChat(id:string){
  return transact('ai','update','Supprimer la conversation',(data,user)=>{
    data.chats=data.chats.filter(c=>c.id!==id||c.tenantId!==user.tenantId||c.userId!==user.id)
  })
}
export function consumeAI(){
  return transact('ai','read','Utiliser MEDI AI',(data,_user,tenant)=>{
    const plan=data.plans.find(p=>p.id===tenant.planId)!
    if(!tenant.aiEnabled||tenant.aiUses>=plan.quota)throw Error('Assistant désactivé ou quota atteint.')
    tenant.aiUses++
  })
}
export function registerPayment(invoiceId:string,amount:number,method:string,refund=false){
  return transact('payments','create',refund?'Rembourser':'Enregistrer le paiement',(data,user,tenant)=>{
    const invoice=rows(data,user,'invoices').find(i=>i.id===invoiceId)
    if(method==='Espèces'&&data.closings.some(c=>c.tenantId===tenant.id&&c.date===today()))throw Error('La caisse est déjà clôturée.')
    const cents=Math.round(amount*100)
    if(!invoice||invoice.draft||!Number.isFinite(amount)||cents<=0||!methods.includes(method))throw Error('Paiement invalide.')
    if(refund&&!can(user,'payments','manage',tenant))throw Error('Remboursement réservé au propriétaire.')
    if(cents>Math.round((refund?paid(data,invoice):due(data,invoice))*100))throw Error('Le montant dépasse le solde disponible.')
    return replace(data,'payments',{id:uid(),tenantId:tenant.id,invoiceId,amount:cents/100,method,date:today(),refund})
  })
}
export function moveStock(itemId:string,quantity:number,note:string){
  return transact('stock','update','Mouvement de stock',(data,user,tenant)=>{
    const item=rows(data,user,'stock').find(i=>i.id===itemId)
    if(!item||!Number.isInteger(quantity)||!quantity||item.quantity+quantity<0)throw Error('Quantité invalide ou stock insuffisant.')
    replace(data,'stock',{...item,quantity:item.quantity+quantity})
    return replace(data,'movements',{id:uid(),tenantId:tenant.id,itemId,quantity,note,date:today()})
  })
}
export function closeCash(counted:number,explanation:string){
  if(!Number.isFinite(counted)||counted<0)throw Error('Montant invalide.')
  return transact('closings','create','Clôturer la caisse',(data,user,tenant)=>{
    const date=today()
    if(data.closings.some(c=>c.tenantId===tenant.id&&c.date===date))throw Error('La caisse est déjà clôturée aujourd’hui.')
    const amount=rows(data,user,'payments').filter(p=>p.date===date&&p.method==='Espèces').reduce((sum,p)=>sum+(p.refund?-p.amount:p.amount),0)
    const actual=Math.round(counted*100)/100
    if(actual!==Math.round(amount*100)/100&&!explanation.trim())throw Error('Précisez la raison de l’écart.')
    return replace(data,'closings',{id:uid(),tenantId:tenant.id,date,amount:Math.round(amount*100)/100,counted:actual,explanation:explanation.trim()})
  })
}
export function readNotices(){
  return transact('notices','update','Marquer les notifications comme lues',(data,user)=>{
    const ids=new Set(rows(data,user,'notices').map(n=>n.id))
    for(const notice of data.notices)if(ids.has(notice.id)&&notice.tenantId===user.tenantId)notice.read=true
  })
}
export function advanceTask(id:string,status:Entity<'tasks'>['status']){
  return transact('tasks','update','Déplacer la tâche',(data,user)=>{
    const task=rows(data,user,'tasks').find(t=>t.id===id)
    if(!task||!['À faire','En cours','Terminé'].includes(status))throw Error('Tâche ou statut invalide.')
    task.status=status
    return task
  })
}
export const expiryLimit=()=>day(today(),30)
