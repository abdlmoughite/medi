import type {Message,Proposal,Report} from '../types'
import {consumeAI,requireUser,saveAppointment,savePatient,saveRow} from './mockApi'
import {followUps,forecast,activity} from './owner'
import {averageConsultationTime,formatDuration} from './consultationTime'
import {can} from './permissions'
import {due,insights,rows,stats} from './selectors'
import {availableSlots,validateAppointment,validDate} from './scheduling'
import {day,formatDate,money,month,normalize,today,uid,week} from '../utils/format'
import {exportExcel,exportPDF} from '../lib/export'
const response=(text:string,extra:Partial<Message>={}):Message=>({id:uid(),role:'assistant',text,...extra})
function dateFrom(input:string){
  const iso=input.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]
  const local=input.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/)
  const value=iso||(local?local.slice(1).reverse().join('-'):'')
  if(value){if(!validDate(value))throw Error('Cette date est invalide.');return value}
  return /apres-demain/.test(input)?day(today(),2):/demain|tomorrow|ghdda|ghda/.test(input)?day(today(),1):/aujourd|today|lyoum|lyom/.test(input)?today():''
}
const timeFrom=(text:string)=>{const result=text.match(/\b([01]?\d|2[0-3])\s*[:h]\s*([0-5]\d)?\b/);return result?result[1].padStart(2,'0')+':'+(result[2]||'00'):''}
const period=(text:string):[string,string,string]=>/annuel|year|annee/.test(text)?[today().slice(0,4)+'-01-01',today(),'annuel']:/semaine|weekly|week|hebdo|simana/.test(text)?[week(today()),today(),'hebdomadaire']:/mensuel|mois|monthly|month|chher/.test(text)?[month(today(),0),today(),'mensuel']:[today(),today(),'journalier']
const actionRules:Record<string,{resource:Parameters<typeof can>[1];right:Parameters<typeof can>[2]}>={
  createAppointment:{resource:'appointments',right:'create'},rescheduleAppointment:{resource:'appointments',right:'update'},cancelAppointment:{resource:'appointments',right:'update'},
  createPatient:{resource:'patients',right:'create'},updatePatient:{resource:'patients',right:'update'},createInvoiceDraft:{resource:'invoices',right:'create'},createTask:{resource:'tasks',right:'create'},prepareNotification:{resource:'notices',right:'create'},createDocument:{resource:'documents',right:'create'}
}
export const functions={
  getDailyStatistics:()=>{const {data,user}=requireUser('ai');return stats(data,user,today(),today())},
  getMonthlyStatistics:()=>{const {data,user}=requireUser('ai');return stats(data,user,month(today(),0),today())},
  getRevenue:(start:string,end:string)=>{const {data,user}=requireUser('owner');return stats(data,user,start,end).revenue},
  getAppointments:(date:string)=>{const {data,user}=requireUser('appointments');return rows(data,user,'appointments').filter(a=>a.date===date).sort((a,b)=>a.time.localeCompare(b.time))},
  getAvailableSlots:(doctorId:string,date:string)=>{const {data,tenant}=requireUser('appointments');return availableSlots(data,tenant,doctorId,date)},
  searchPatients:(value:string)=>{const {data,user}=requireUser('patients');return rows(data,user,'patients').filter(p=>!p.archived&&normalize(p.name).includes(normalize(value)))},
  getPatientSummary:(id:string)=>{const {data,user}=requireUser('patients');return rows(data,user,'patients').find(p=>p.id===id)},
  getUnpaidInvoices:()=>{const {data,user}=requireUser('owner');return rows(data,user,'invoices').filter(i=>!i.draft&&due(data,i)>0)},
  getFollowUpPatients:()=>{const {data,user}=requireUser('consultations');return rows(data,user,'consultations').filter(v=>v.status==='Finalisée'&&v.followUp>=today())},
  getStockAlerts:()=>{const {data,user}=requireUser('stock');return insights(data,user).stock},
  generateReport:(prompt:string)=>{const {data,user,tenant}=requireUser('ai');const [start,end,label]=period(prompt),v=stats(data,user,start,end);const name=(id:string)=>rows(data,user,'patients').find(p=>p.id===id)?.name||'Patient';
    const report=(title:string,headers:string[],records:(string|number)[][]):Report=>({title,headers,rows:records})
    if(/impaye|unpaid/.test(prompt)){requireUser('owner');return report('Rapport des impayés',['Facture','Patient','Solde MAD'],functions.getUnpaidInvoices().map(i=>[i.number,name(i.patientId),due(data,i)]))}
    if(/stock|inventaire/.test(prompt)){requireUser('stock');return report('Rapport de stock',['Article','Quantité','Seuil','Péremption'],rows(data,user,'stock').map(i=>[i.title,i.quantity,i.minimum,formatDate(i.expiry)]))}
    if(/personnel|staff/.test(prompt)){requireUser('users');return report('Rapport du personnel',['Nom','Rôle','Statut'],rows(data,user,'users').filter(u=>u.role!=='PATIENT').map(u=>[u.name,u.role,u.active?'Actif':'Inactif']))}
    if(/consultation/.test(prompt)){requireUser('consultations');return report('Rapport des consultations',['Date','Patient','Motif'],v.visits.map(c=>[formatDate(c.date),name(c.patientId),c.reason]))}
    if(/rendez-vous|appointment/.test(prompt)){requireUser('appointments');return report('Rapport des rendez-vous',['Date','Heure','Patient','Statut'],v.appts.map(a=>[formatDate(a.date),a.time,name(a.patientId),a.status]))}
    const financial=can(user,'owner','read',tenant)
    if(/financier|financial/.test(prompt)&&!financial)throw Error('Accès refusé aux données financières.')
    const details:[string,string|number][]=[['Rendez-vous',v.appts.length],['Patients reçus',v.seen],['File d’attente',v.waiting],['Nouveaux patients',v.patients.length],['Consultations finalisées',v.visits.length||v.appts.filter(a=>a.status==='Terminé').length],['Annulations',v.cancelled]]
    if(financial)details.push(['Encaissements',money(v.revenue)],['Dépenses',money(v.costs)],['Impayés',money(v.outstanding)],['Résultat estimé',money(v.net)])
    return {...report('Rapport '+label+' · '+formatDate(start)+' au '+formatDate(end),['Indicateur','Valeur'],details),chart:details.filter(([,n])=>typeof n==='number').map(([name,value])=>({name,value:Number(value)}))}
  },
  exportReportPDF:exportPDF,exportReportExcel:exportExcel,
  createAppointment:(fields:Proposal['fields'])=>saveAppointment({doctorId:fields.doctorId,patientId:fields.patientId,date:fields.date,time:fields.time,duration:Number(fields.duration),reason:fields.reason}),
  rescheduleAppointment:(id:string,fields:Proposal['fields'])=>saveAppointment({date:fields.date,time:fields.time},id),
  cancelAppointment:(id:string)=>saveAppointment({status:'Annulé'},id),
  createPatient:(fields:Proposal['fields'])=>savePatient(fields),
  updatePatient:(id:string,fields:Proposal['fields'])=>savePatient(Object.fromEntries(Object.entries(fields).filter(([key,value])=>key!=='patientId'&&value!=='')),id),
  createInvoiceDraft:(fields:Proposal['fields'])=>saveRow('invoices',{number:'',patientId:fields.patientId,date:today(),label:fields.label,quantity:1,price:Number(fields.price),discount:0,draft:true}),
  prepareNotification:(fields:Proposal['fields'])=>saveRow('notices',{title:fields.title,body:fields.body,patientId:fields.patientId||undefined,category:'Suivi',channel:fields.channel||'Interne',date:today(),read:false}),
  createTask:(fields:Proposal['fields'])=>saveRow('tasks',{title:fields.title,status:'À faire',priority:'Normale',due:fields.due||today(),assignee:requireUser('ai').user.id,comments:fields.comments||'',reminder:''}),
  createDocument:(fields:Proposal['fields'])=>saveRow('documents',{title:fields.title,patientId:fields.patientId,doctorId:requireUser('ai').user.id,date:today(),type:'Attestation de consultation',body:fields.body,shared:false,archived:false})
}
export function executeProposal(action:Proposal){
  const rule=actionRules[action.operation]
  if(!rule)throw Error('Action non prise en charge.')
  requireUser(rule.resource,rule.right)
  const fields=action.fields
  switch(action.operation){
    case 'createAppointment':return functions.createAppointment(fields)
    case 'rescheduleAppointment':return functions.rescheduleAppointment(action.target||'',fields)
    case 'cancelAppointment':return functions.cancelAppointment(action.target||'')
    case 'createPatient':return functions.createPatient(fields)
    case 'updatePatient':return functions.updatePatient(action.target||'',fields)
    case 'createInvoiceDraft':return functions.createInvoiceDraft(fields)
    case 'prepareNotification':return functions.prepareNotification(fields)
    case 'createTask':return functions.createTask(fields)
    case 'createDocument':return functions.createDocument(fields)
    default:throw Error('Action non prise en charge.')
  }
}
export async function answer(prompt:string,history:string[]=[],patientContext?:string){
  const request=normalize(prompt)
  const scope=requireUser('ai')
  await consumeAI()
  const {data,tenant,user}=requireUser('ai')
  if(scope.user.id!==user.id)throw Error('La session a changé.')
  const command=/ربحت|خلص|كندوز|غنسالي|controle|rendez-vous|\brdv\b|appointment|patient|facture|invoice|stock|cre[ée]|rapport|report|consultation|tache|task|notification|message|summary|ch7al|revenue|revenu|encaisse|disponib|slots|diagnost|clinical/
  const lastCommand=history.map(value=>command.test(normalize(value))).lastIndexOf(true)
  const combined=command.test(request)||lastCommand<0?prompt:[...history.slice(lastCommand),prompt].join(' ')
  const text=normalize(combined)
  if(/diagnosti|prescri|medicament|posologie|clinical note|notes? (?:medical|clini|confident)|dossier clinique/.test(text))return response('Accès refusé à cette demande. MEDI AI peut préparer des actions administratives et des synthèses d’activité. Les informations cliniques sont à saisir par le médecin dans la consultation.')
  const patients=rows(data,user,'patients').filter(p=>!p.archived)
  const patient=patients.find(p=>normalize(combined).includes(normalize(p.name)))||patients.find(p=>p.id===patientContext)
  const name=(id:string)=>patients.find(p=>p.id===id)?.name||'Patient'
  const date=dateFrom(text)||today(), time=timeFrom(text)
  const editing=/creer|cree |ajout|ajoute|planifi|reserve|book|create|schedule|annul|cancel|deplac|modifi|reschedule|update|prepar|remind|brouillon|\bndir\b|\bbdel\b|\b7yed\b/.test(text)
  const cancelling=/annul|cancel|\b7yed\b/.test(text)
  const rescheduling=/deplac|modifi|reschedule|\bbdel\b/.test(text)
  function propose(operation:string,title:string,fields:Proposal['fields'],link:string,target?:string,before?:string){
    const rule=actionRules[operation];requireUser(rule.resource,rule.right)
    return response('Vérifiez les informations avant de confirmer.',{action:{operation,title,fields,target,before},link})
  }
  try{
    if(/ربحت|ربح|rbe7|rb7|benefice|profit|resultat net/.test(request)){
      requireUser('owner')
      const daily=/اليوم|lyoum|aujourd/.test(request)
      const result=stats(data,user,daily?today():month(today(),0),today())
      return response('Résultat net estimé '+(daily?'du jour':'du mois')+' · '+money(result.net)+' ('+money(result.revenue)+' encaissés après remboursements, moins '+money(result.costs)+' de dépenses).',{link:'/owner?tab=2'})
    }
    if(/ما\s*خلص|مخلص|ma\s*khl+e?s|impaye|unpaid/.test(request)&&!/rapport|report/.test(request)){
      requireUser('owner')
      const items=functions.getUnpaidInvoices()
      return response(items.length+' facture(s) · '+money(items.reduce((s,i)=>s+due(data,i),0))+' à encaisser.',{report:{title:'Factures impayées',headers:['Facture','Patient','Solde'],rows:items.map(i=>[i.number,name(i.patientId),money(due(data,i))])},link:'/billing'})
    }
    if(/غنسالي|غادي نسالي|نسالي اليوم|gh?nsali|fin (?:de |du |de ma )?journee|heure.*(?:finis|termin)|quand.*(?:finis|termin)/.test(request)){
      requireUser('appointments')
      const plan=forecast(rows(data,user,'appointments'),user.id)
      return response(plan.schedule.length?'Fin estimée à '+plan.finish+' · '+plan.schedule.length+' passage(s) en cours ou prévus.':'Aucun passage restant à votre nom aujourd’hui.',{link:user.role==='CABINET_OWNER'?'/owner':'/waiting-room'})
    }
    if(/كندوز|مع كل مريض|kandouz|kndoz|duree moyenne|temps moyen|temps.*par patient/.test(request)){
      requireUser('consultations')
      const appts=rows(data,user,'appointments').filter(a=>a.doctorId===user.id)
      const avg=activity(appts).duration
      const details=patients.flatMap(p=>{const ms=averageConsultationTime(appts,p.id);return ms==null?[]:[[p.name,formatDuration(ms)]]})
      return response(avg==null?'Aucune consultation chronométrée terminée à votre nom.':'Votre moyenne par visite · '+formatDuration(avg),{report:{title:'Durée moyenne par patient',headers:['Patient','Durée'],rows:details},link:'/consultations'})
    }
    if(!editing&&/controle|كونطرول|كنترول|kontrol|controler|follow.?up/.test(request)){
      requireUser('consultations')
      const due=followUps(data,user).filter(p=>p.control)
      return response(due.length+' contrôle(s) en retard ou dans les 7 jours.',{report:{title:'Contrôles à suivre',headers:['Patient','Date'],rows:due.map(p=>[p.name,formatDate(p.control!)])},link:user.role==='CABINET_OWNER'?'/owner?tab=1':'/consultations'})
    }
    if(/rapport|report/.test(text))return response('Voici le rapport calculé à partir des données du cabinet.',{report:functions.generateReport(text),link:'/reports'})
    if(editing&&/rendez-vous|\brdv\b|appointment|book/.test(text)){
      requireUser('appointments',cancelling||rescheduling?'update':'create')
      if(!patient)return response('Pour quel patient ? Indiquez le nom complet figurant dans le dossier.')
      const doctors=rows(data,user,'users').filter(u=>u.active&&['CABINET_OWNER','DOCTOR'].includes(u.role))
      const doctor=doctors.find(u=>text.includes(normalize(u.name.replace(/^Dr\s+/,''))))||doctors.find(u=>u.id===user.id)||doctors[0]
      if(!doctor)return response('Ajoutez un médecin actif au cabinet pour vérifier le planning.')
      if(cancelling||rescheduling){
        const appointments=rows(data,user,'appointments').filter(a=>a.patientId===patient.id&&a.date>=today()&&!['Annulé','Terminé','Absent'].includes(a.status)).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
        const target=appointments.length===1?appointments[0]:appointments.find(a=>a.date===date&&combined.includes(a.time))
        if(!target)return response(appointments.length?'Quel rendez-vous faut-il modifier ? Indiquez sa date et son heure actuelle.':'Aucun rendez-vous à venir pour '+patient.name+'.')
        const before=formatDate(target.date)+' à '+target.time+' · '+target.status
        if(cancelling)return propose('cancelAppointment','Annuler le rendez-vous',{patientId:patient.id,status:'Annulé'},'/appointments',target.id,before)
        if(!time)return response('Quelle heure souhaitez-vous pour le nouveau créneau ?')
        const newDate=dateFrom(text)||target.date
        validateAppointment(data,tenant,{...target,date:newDate,time},target.id)
        return propose('rescheduleAppointment','Déplacer le rendez-vous',{date:newDate,time},'/appointments',target.id,before)
      }
      if(!dateFrom(text))return response('À quelle date souhaitez-vous ce rendez-vous ?')
      const slots=functions.getAvailableSlots(doctor.id,date)
      if(!slots.length)return response('Aucun créneau disponible à cette date. Choisissez une autre journée.')
      const selected=time||slots[0]
      const reason=/controle/.test(text)?'Rendez-vous de contrôle':'Consultation générale'
      validateAppointment(data,tenant,{id:'',tenantId:tenant.id,patientId:patient.id,doctorId:doctor.id,date,time:selected,reason,duration:tenant.duration,status:'En attente',notes:''})
      return propose('createAppointment','Créer un rendez-vous',{patientId:patient.id,doctorId:doctor.id,date,time:selected,reason,duration:String(tenant.duration)},'/appointments')
    }
    if(editing&&/tache|task/.test(text)){
      const title=combined.split(/(?:tâche|tache|task)\s*[:\-]?\s*/i).at(-1)?.trim()
      return title?propose('createTask','Créer une tâche',{title,due:date},'/tasks'):response('Quel titre souhaitez-vous donner à cette tâche ?')
    }
    if(editing&&/patient|dossier|note administrative/.test(text)&&!/facture|invoice|notification|message|rappel|document/.test(text)){
      if(/modifi|update|note administrative/.test(text)){
        if(!patient)return response('Quel dossier patient souhaitez-vous modifier ?')
        if(/note administrative/.test(text))return propose('prepareNotification','Ajouter une note administrative',{title:'Note administrative · '+patient.name,patientId:patient.id,body:combined.split(':').slice(1).join(':').trim(),channel:'Interne'},'/notifications')
        const phone=combined.match(/\+?\d[\d .-]{7,}\d/)?.[0]||'', email=combined.match(/[^\s]+@[^\s]+\.[^\s]+/)?.[0]||''
        if(!phone&&!email)return response('Indiquez le nouveau téléphone ou la nouvelle adresse email.')
        return propose('updatePatient','Modifier les coordonnées',{patientId:patient.id,phone,email},'/patients/'+patient.id,patient.phone+' · '+patient.email)
      }
      const title=combined.match(/(?:patient|dossier)(?: administratif)?\s*[:\-]?\s+(?:pour\s+)?([^,\n]+)(?:,|$)/i)?.[1]?.trim()
      return title?propose('createPatient','Créer un dossier patient',{name:title},'/patients'):response('Quel est le nom complet du nouveau patient ?')
    }
    if(editing&&/facture|invoice/.test(text)){
      if(!patient)return response('Pour quel patient faut-il préparer la facture ?')
      const amount=text.match(/(\d+(?:[.,]\d+)?)\s*(?:mad|dh)/)?.[1]
      return propose('createInvoiceDraft','Préparer une facture brouillon',{patientId:patient.id,label:'Consultation générale',price:amount?amount.replace(',','.'):String(tenant.price)},'/billing')
    }
    if(editing&&/rappel|notification|message|whatsapp|sms/.test(text)){
      if(!patient)return response('Quel est le patient destinataire ?')
      return propose('prepareNotification','Préparer une communication simulée',{patientId:patient.id,title:'Rappel · '+patient.name,body:combined.split(':').slice(1).join(':').trim()||('Bonjour '+patient.name+', le cabinet vous invite à vérifier votre prochain rendez-vous.'),channel:/whatsapp/.test(text)?'WhatsApp':/sms/.test(text)?'SMS':'Interne'},'/notifications')
    }
    if(editing&&/document|attestation/.test(text)){
      if(!patient)return response('Pour quel patient souhaitez-vous préparer le document ?')
      return propose('createDocument','Préparer un brouillon d’attestation',{patientId:patient.id,title:'Attestation · '+patient.name,body:'Brouillon administratif de démonstration à compléter par le médecin.'},'/documents')
    }
    if(/impaye|unpaid/.test(text)){
      requireUser('owner')
      const items=functions.getUnpaidInvoices()
      return response(items.length+' facture(s) avec un solde à encaisser.',{report:{title:'Factures impayées',headers:['Facture','Patient','Solde'],rows:items.map(i=>[i.number,name(i.patientId),money(due(data,i))])},link:'/billing'})
    }
    if(/disponib|creneau|available|slots/.test(text)){
      const doctor=rows(data,user,'users').find(u=>u.id===user.id&&['CABINET_OWNER','DOCTOR'].includes(u.role))||rows(data,user,'users').find(u=>u.active&&['CABINET_OWNER','DOCTOR'].includes(u.role))
      const slots=doctor?functions.getAvailableSlots(doctor.id,date):[]
      return response(slots.length?slots.length+' créneau(x) disponible(s) le '+formatDate(date)+'.':'Aucun créneau disponible.',{report:{title:'Disponibilités · '+formatDate(date),headers:['Médecin','Créneau'],rows:slots.map(s=>[doctor?.name||'Médecin',s])},link:'/appointments'})
    }
    if(/revenu|revenue|encaisse|mda[kx]hil|gagn/.test(text)){
      const [start,end,label]=period(text), current=functions.getRevenue(start,end)
      if(/compar|precedent|previous/.test(text)){
        const prior=functions.getRevenue(month(today(),-1),day(month(today(),0),-1)), now=functions.getRevenue(month(today(),0),today())
        return response('Comparaison des encaissements mensuels.',{report:{title:'Comparaison des revenus',headers:['Période','MAD'],rows:[['Mois précédent',prior],['Mois en cours',now]],chart:[{name:'Précédent',value:prior},{name:'En cours',value:now}]},link:'/analytics'})
      }
      return response('Le total '+label+' encaissé est de '+money(current)+'.',{link:'/billing'})
    }
    if(/controle|follow.?up|suivi/.test(text)){
      const checked=functions.getFollowUpPatients()
      return response(checked.length+' contrôle(s) à venir.',{report:{title:'Contrôles à venir',headers:['Patient','Date'],rows:checked.map(c=>[name(c.patientId),formatDate(c.followUp)])},link:'/consultations'})
    }
    if(/stock|rupture|peremption/.test(text)){
      const articles=functions.getStockAlerts()
      return response(articles.length+' article(s) nécessitent une vérification.',{report:{title:'Alertes stock',headers:['Article','Stock','Seuil','Péremption'],rows:articles.map(i=>[i.title,i.quantity,i.minimum,formatDate(i.expiry)])},link:'/inventory'})
    }
    if(/charge|busiest/.test(text)){
      const start=week(today()), values=Array.from({length:7},(_,i)=>{const d=day(start,i);return {name:formatDate(d),value:functions.getAppointments(d).filter(a=>a.status!=='Annulé').length}})
      const peak=values.reduce((max,value)=>value.value>max.value?value:max)
      return response(peak.value?'Le '+peak.name+' est la journée la plus chargée, avec '+peak.value+' rendez-vous.':'Le planning de la semaine est vide.',{report:{title:'Fréquentation hebdomadaire',headers:['Date','Rendez-vous'],rows:values.map(v=>[v.name,v.value]),chart:values},link:'/appointments'})
    }
    if(/rdv|rendez-vous|appointment|planning/.test(text)){
      const appointments=functions.getAppointments(date)
      return response(appointments.length+' rendez-vous le '+formatDate(date)+'.',{report:{title:'Planning · '+formatDate(date),headers:['Heure','Patient','Motif','Statut'],rows:appointments.map(a=>[a.time,name(a.patientId),a.reason,a.status])},link:'/appointments'})
    }
    if(/recherch|trouv|search|find|resume patient/.test(text)&&/patient|dossier/.test(text)){
      if(!patient){
        const fragment=combined.split(/patient|dossier/i).at(-1)?.trim().replace(/^[:\s]+|[?\s]+$/g,'')||''
        const matches=fragment?functions.searchPatients(fragment):[]
        return matches.length?response(matches.length+' dossier(s) trouvé(s).',{report:{title:'Résultats de recherche',headers:['Nom','Téléphone'],rows:matches.map(p=>[p.name,p.phone])},link:'/patients'}):response('Indiquez le nom ou une partie du nom du patient à rechercher.')
      }
      const card=functions.getPatientSummary(patient.id)!
      return response('Dossier administratif trouvé.',{report:{title:card.name,headers:['Champ','Valeur'],rows:[['Téléphone',card.phone],['Email',card.email],['Assurance',card.insurance]]},link:'/patients/'+card.id})
    }
    if(/stat|activite|resume|summary|consultation|patients?|ch7al|lyoum/.test(text)){
      const [start,end]=period(text), values=stats(data,user,start,end)
      if(/combien|ch7al|how many/.test(text)&&/patients?/.test(text))return response(values.seen+' patient(s) reçu(s) sur la période.',{link:'/appointments'})
      return response('Voici l’activité enregistrée sur la période.',{report:functions.generateReport(text.replace(/consultations?/g,'activité')),link:'/dashboard'})
    }
    return response('Je peux consulter le planning et les indicateurs du cabinet, préparer un rapport ou proposer une action administrative. Essayez « Rapport mensuel » ou « Rendez-vous de demain ».')
  }catch(err){return response(err instanceof Error?err.message:'Cette action ne peut pas être préparée.')}
}
