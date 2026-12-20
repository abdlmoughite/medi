export const roles = ['SUPER_ADMIN','CABINET_OWNER','DOCTOR','SECRETARY','MEDICAL_ASSISTANT','ACCOUNTANT','PATIENT'] as const
export type Role = typeof roles[number]
export const rolesFR = ['Super administrateur','Médecin propriétaire','Médecin','Secrétaire','Assistant médical','Comptable','Patient']
export const statuses = ['En attente','Confirmé','Patient arrivé','En consultation','Terminé','Annulé','Absent'] as const
export type Status = typeof statuses[number]
export const documentTypes = ['Ordonnance','Certificat médical','Compte rendu de consultation','Demande d’analyses','Demande d’examens','Lettre d’orientation','Rapport médical','Attestation de consultation']
export const methods = ['Espèces','Carte bancaire','Virement','Chèque','Autre']
export type Right = 'read'|'create'|'update'|'archive'|'export'|'manage'
export interface RecordBase {id:string; tenantId:string}
export interface User extends RecordBase {portalPassword?:{salt:string;iterations:number;hash:string}; name:string; email:string; role:Role; active:boolean; patientId?:string; rights?:Record<string,Right[]>}
export interface Tenant {monthlyGoal?:number; id:string; name:string; slug:string; city:string; address:string; specialty:string; status:string; planId:string; created:string; renew:boolean; renewal:string; aiEnabled:boolean; aiUses:number; start:string; end:string; duration:number; price:number; holidays:string; logo?:string; promo?:string}
export interface Plan {id:string; name:string; price:number; users:number; patients:number; quota:number; storage:number; trial:number; features:string; billingMonths?:number; promoCode?:string; promoPercent?:number}
export interface Patient extends RecordBase {name:string; birth:string; sex:string; phone:string; email:string; address:string; blood:string; profession:string; insurance:string; emergency:string; created:string; archived:boolean; history:string; chronic?:string; allergies:string; treatment:string; notes:string; assignedTo?:string}
export interface Appointment extends RecordBase {patientId:string; doctorId:string; date:string; time:string; duration:number; reason:string; notes:string; status:Status; arrival?:string; firstSeenAt?:number; consultationStartedAt?:number; consultationMs?:number; priority?:boolean; request?:string}
export interface Consultation extends RecordBase {patientId:string; doctorId:string; appointmentId?:string; date:string; reason:string; symptoms:string; history:string; observations:string; glucose?:string; weight:string; height:string; temperature:string; pressure:string; pulse:string; saturation:string; diagnosis:string; treatment:string; recommendations:string; followUp:string; notes:string; status:string}
export interface Document extends RecordBase {title:string; type:string; patientId:string; doctorId:string; body:string; date:string; shared:boolean; archived:boolean}
export interface Invoice extends RecordBase {number:string; patientId:string; date:string; label:string; quantity:number; price:number; discount:number; draft:boolean}
export interface Payment extends RecordBase {invoiceId:string; amount:number; method:string; date:string; refund:boolean}
export interface Expense extends RecordBase {title:string; amount:number; category:string; proof:string; recurring:boolean; date:string}
export interface Item extends RecordBase {title:string; category:string; supplierId:string; quantity:number; minimum:number; price:number; expiry:string}
export interface Supplier extends RecordBase {title:string; contact:string; email:string; phone:string}
export interface Task extends RecordBase {title:string; assignee:string; status:string; priority:string; due:string; comments:string; reminder:string}
export interface Notice extends RecordBase {title:string; body:string; channel:string; category:string; date:string; read:boolean; patientId?:string}
export interface Ticket extends RecordBase {title:string; body:string; status:string; priority:string; category:string; reply:string; date:string}
export interface Audit extends RecordBase {detail?:string; actor:string; action:string; target:string; date:string}
export interface Movement extends RecordBase {itemId:string; quantity:number; date:string; note:string}
export interface Availability extends RecordBase {doctorId:string; date:string; start:string; end:string; closed:boolean}
export interface Catalog extends RecordBase {title:string; price:number}
export interface Closing extends RecordBase {counted?:number; explanation?:string; date:string; amount:number}
export interface SaaSPayment extends Closing {planId:string}
export interface Template extends RecordBase {title:string; body:string}
export interface Waitlist extends RecordBase {patientId:string; doctorId:string; date:string; reason:string}
export interface Report {title:string; headers:string[]; rows:(string|number)[][]; chart?:{name:string; value:number}[]}
export interface Proposal {operation:string; title:string; target?:string; before?:string; fields:Record<string,string>}
export interface Message {id:string; role:'user'|'assistant'; text:string; report?:Report; action?:Proposal; status?:string; link?:string}
export interface Chat extends RecordBase {userId:string; title:string; messages:Message[]}
export interface Data {tenants:Tenant[]; plans:Plan[]; users:User[]; patients:Patient[]; appointments:Appointment[]; consultations:Consultation[]; documents:Document[]; invoices:Invoice[]; payments:Payment[]; expenses:Expense[]; stock:Item[]; suppliers:Supplier[]; tasks:Task[]; notices:Notice[]; tickets:Ticket[]; audit:Audit[]; movements:Movement[]; availability:Availability[]; catalog:Catalog[]; closings:Closing[]; saasPayments:SaaSPayment[]; templates:Template[]; waitlist:Waitlist[]; chats:Chat[]}
export type Collection = Exclude<keyof Data,'tenants'|'plans'>
export type Entity<K extends Collection> = Data[K][number]
export type Resource = Collection|'owner'|'clinical'|'dashboard'|'settings'|'subscription'|'analytics'|'platform'|'ai'
