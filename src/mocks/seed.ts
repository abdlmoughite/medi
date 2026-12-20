import {documentTypes, methods, roles, type Data, type Role, type Status} from '../types'
import {day,today} from '../utils/format'
const first = ['Salma','Youssef','Nadia','Amine','Imane','Karim','Hajar','Omar','Lina','Mehdi','Sara','Nabil','Aya','Rayan','Dina','Yassine','Nour','Malak','Adam','Meryem','Anas','Sofia','Ilyas','Inès','Hamza']
const last = ['Benali','El Mansouri','Alaoui','Bennani','Idrissi','Amrani','Tazi','Chraibi','Belkacem','El Fassi','Berrada','Mernissi']
export const demoPassword = 'medi-demo'
export const demoRoles = roles.map((role,index)=>({role,id:'demo-'+index,email:['admin','cabinet','medecin','secretariat','assistant','compta','patient'][index]+'@medi.test'}))
export function seed():Data {
  const base=today()
  const past=(days:number)=>day(base,-days)
  const data:Data={tenants:[],plans:[
    {id:'essential',name:'Essential',price:199,patients:300,users:6,quota:100,storage:2,trial:14,features:'Agenda, Patients, Facturation'},
    {id:'professional',name:'Professional',price:399,patients:1200,users:20,quota:500,storage:10,trial:14,features:'Rapports avancés, MEDI AI, Notifications'},
    {id:'premium',name:'Premium',price:699,patients:5000,users:80,quota:2000,storage:50,trial:30,features:'Quotas étendus, Gestion d’équipe, Support prioritaire'}
  ],users:[],patients:[],appointments:[],consultations:[],documents:[],invoices:[],payments:[],expenses:[],stock:[],movements:[],suppliers:[],tasks:[],notices:[],audit:[],tickets:[],saasPayments:[],closings:[],chats:[],availability:[],waitlist:[],catalog:[],templates:[]}
  data.users.push({id:'demo-0',tenantId:'platform',name:'Maya El Fassi',email:demoRoles[0].email,role:'SUPER_ADMIN',active:true})
  const staff = ['Dr Amine El Mansouri','Dr Leïla Bennani','Nadia Idrissi','Yasmine Tazi','Karim Amrani','Rania Benali','Salma Benali']
  const staffRoles:Role[]=['CABINET_OWNER','DOCTOR','SECRETARY','SECRETARY','MEDICAL_ASSISTANT','ACCOUNTANT','PATIENT']
  for(let t=0;t<3;t++){
    const tenantId='cabinet-'+(t+1)
    const ref=(key:string,i:number)=>tenantId+'-'+key+'-'+i
    const user=(i:number)=>t===0&&i!==3?'demo-'+(i<3?i+1:i):ref('user',i)
    const patient=(i:number)=>ref('patient',i%50)
    const scope=(key:string,i:number)=>({id:ref(key,i),tenantId})
    data.tenants.push({id:tenantId,slug:['al-wifaq','atlas-sante','oasis-medicale'][t],name:['Cabinet Al Wifaq','Atlas Santé','Oasis Médicale'][t],city:['Casablanca','Rabat','Marrakech'][t],address:['18, boulevard Al Massira','24, avenue Annakhil','12, avenue Mohammed VI'][t],specialty:['Médecine générale','Médecine familiale','Médecine générale'][t],planId:['professional','essential','premium'][t],status:t===2?'Essai':'Actif',created:past(165-t*30),renewal:day(base,20+t),renew:true,aiEnabled:true,aiUses:64-t*13,start:'08:00',end:'18:00',duration:30,price:350,holidays:''})
    staff.forEach((name,i)=>data.users.push({id:user(i),tenantId,name:t===0?name:name.replace(/\S+$/,last[(i+t+6)%last.length]),email:t===0&&i!==3?demoRoles[i<3?i+1:i].email:'equipe'+i+'@'+tenantId+'.test',role:staffRoles[i],active:true,patientId:i===6?patient(0):undefined}))
    if(t===0) data.users.push({...scope('user',8),name:'Meryem El Fassi',email:'meryem@medi.test',role:'MEDICAL_ASSISTANT',active:true})
    for(let i=0;i<50;i++) data.patients.push({...scope('patient',i),name:first[(i+t*4)%first.length]+' '+last[(i*5+Math.floor(i/25)+t*3)%last.length],birth:(1960+(i*7%47))+'-'+String(1+i%12).padStart(2,'0')+'-15',sex:i%2?'Masculin':'Féminin',phone:'060000'+String(t*100+i).padStart(4,'0'),email:'patient'+i+'@'+tenantId+'.test',address:'Adresse fictive · '+data.tenants[t].city,profession:['Enseignant','Étudiant','Salarié','Indépendant'][i%4],insurance:['CNSS','CNOPS','AMO','Privée'][i%4],emergency:'060009'+String(t*100+i).padStart(4,'0'),blood:['A+','O+','B+','AB+'][i%4],created:past(i===0?0:(i*13)%175),archived:false,history:'',allergies:'',treatment:'',notes:'',assignedTo:user(4)})
    const reasons=['Consultation générale','Consultation de suivi','Bilan de santé','Rendez-vous de contrôle','Consultation générale']
    const recent=[1,1,2,2,2,2,2,2,3,3,3,4,4,4,4,4,5,5,5,5,6,6,6,6,6,7,7,8,8,9,10,11]
    const visits=[]
    for(let i=0;i<100;i++){
      const times=['08:30','09:00','09:30','10:00','10:30','11:00','11:30','13:30','14:00','14:30','15:00','15:30']
      const status:Status=i<12?(['Terminé','Patient arrivé','En consultation','Confirmé','En attente','Confirmé','Terminé','Patient arrivé','Confirmé','Annulé','Confirmé','En attente'] as Status[])[i]:i<80?'Terminé':'Confirmé'
      const date=i<12?base:i>=80?day(base,1+(i-80)%12):past(recent[i-12]??(12+(i-44)*5%161))
      const time=i>=92?clockForExtra(i):times[i%12]
      const appointment={...scope('rdv',i),patientId:patient(i),doctorId:user(i%2),date,time,duration:30,reason:reasons[i%5],status,notes:'',consultationStartedAt:status==='En consultation'?Date.now()-5*60000:undefined,arrival:['Patient arrivé','En consultation'].includes(status)?new Date(Date.now()-(12+i)*60000).toISOString():undefined}
      data.appointments.push(appointment)
      if(status==='Terminé'){
        const consultation={...scope('consult',i),patientId:appointment.patientId,doctorId:appointment.doctorId,appointmentId:appointment.id,date,reason:appointment.reason,symptoms:'',history:'',observations:'Visite fictive pour démonstration.',weight:'',height:'',temperature:'',pressure:'',pulse:'',saturation:'',diagnosis:'',treatment:'',recommendations:'',followUp:i%8===0?day(base,i%12+1):'',notes:'Note clinique fictive',status:'Finalisée'}
        data.consultations.push(consultation); visits.push(consultation)
      }
    }
    for(let i=0;i<60;i++){
      const visit=visits[i], price=[350,450,300,550,250][i%5]
      data.invoices.push({...scope('fac',i),number:'FAC-'+String(i+1).padStart(4,'0'),patientId:visit.patientId,date:visit.date,label:visit.reason,quantity:1,price,discount:0,draft:false})
      if(i<50) data.payments.push({...scope('pay',i),invoiceId:ref('fac',i),date:visit.date,amount:i%9===3?price/2:price,method:methods[i%4],refund:false})
    }
    for(let i=0;i<17;i++){
      const visit=visits[i]
      data.documents.push({...scope('doc',i),title:documentTypes[i%8]+' · '+data.patients.find(p=>p.id===visit.patientId)?.name,type:documentTypes[i%8],patientId:visit.patientId,doctorId:visit.doctorId,date:visit.date,body:'Contenu fictif destiné à la démonstration de MEDI.',shared:i%3===0,archived:false})
    }
    const categories=['Loyer','Salaires','Électricité','Internet','Matériel médical','Consommables','Maintenance','Autres']
    for(let i=0;i<14;i++) data.expenses.push({...scope('dep',i),title:categories[i%8]+' du cabinet',category:categories[i%8],amount:[3500,3200,320,249,520,310,650,100][i%8],date:past(i*12),proof:'',recurring:i%8<4})
    for(let i=0;i<4;i++) data.suppliers.push({...scope('sup',i),title:['Atlas Distribution Démo','Medica Pro Démo','Maroc Santé Démo','Oasis Fournitures Démo'][i],contact:'Service commercial',email:'contact'+i+'@exemple.test',phone:'050000000'+i})
    for(let i=0;i<10;i++) data.stock.push({...scope('stock',i),title:['Gants nitrile','Masques chirurgicaux','Compresses stériles','Gel hydroalcoolique','Bandages','Cotons','Thermomètres','Collecteurs','Draps d’examen','Pansements'][i],category:i<6?'Consommables':'Matériel médical',supplierId:ref('sup',i%4),quantity:i===0?4:28+i*4,minimum:10,price:10+i*4,expiry:day(base,i===2?8:60+i*10)})
    for(let i=0;i<10;i++) data.tasks.push({...scope('tache',i),title:['Vérifier les rappels de suivi','Mettre à jour les horaires','Contrôler le stock','Préparer le bilan mensuel','Classer les justificatifs'][i%5],status:['À faire','En cours','Terminé'][i%3],priority:i%3===0?'Haute':'Normale',due:day(base,i),assignee:user(i%2),comments:'',reminder:''})
    for(let i=0;i<14;i++) data.notices.push({...scope('notice',i),title:['Rendez-vous confirmé','Rappel de suivi','Facture à vérifier','Nouveau dossier patient'][i%4],body:i===0?'Le rendez-vous de '+data.patients.find(p=>p.id===patient(0))?.name+' est confirmé.':'Événement fictif associé à l’activité du cabinet.',category:['Agenda','Suivi','Facturation','Patients'][i%4],date:past(Math.floor(i/3)),read:i>2,patientId:i===0?patient(0):undefined,channel:'Interne'})
    const initialAnswers=[
      data.appointments.filter(a=>a.tenantId===tenantId&&a.date===base).length+' rendez-vous sont inscrits à l’agenda du jour.',
      data.appointments.filter(a=>a.tenantId===tenantId&&a.status==='Terminé').length+' rendez-vous terminés figurent dans l’historique.',
      'Vous pouvez consulter les encaissements et leur répartition dans le rapport financier du cabinet.',
      'Les créneaux dépendent de la date et du médecin. Indiquez une date pour vérifier les disponibilités.',
      data.stock.filter(i=>i.tenantId===tenantId&&i.quantity<=i.minimum).length+' article(s) au seuil d’alerte lors de cet échange.'
    ]
    for(let i=0;i<5;i++){
      const title=['Résumé du jour','Bilan des rendez-vous','Revenus du mois','Créneaux disponibles','Suivi du stock'][i]
      data.chats.push({...scope('chat',i),userId:user(i%2),title,messages:[{id:ref('question',i),role:'user',text:title},{id:ref('answer',i),role:'assistant',text:initialAnswers[i]}]})
    }
    for(let i=0;i<4;i++){
      data.tickets.push({...scope('ticket',i),title:['Question sur l’agenda','Modification de l’abonnement','Export de rapport','Accès de l’équipe'][i],category:['Technique','Abonnement'][i%2],priority:i===0?'Haute':'Normale',status:i>1?'Résolu':'Ouvert',body:'Demande fictive du cabinet.',reply:'',date:past(i*2)})
      data.catalog.push({...scope('acte',i),title:reasons[i],price:350+i*50})
    }
    data.saasPayments.push({...scope('saas',0),date:past(11),amount:data.plans.find(p=>p.id===data.tenants[t].planId)!.price,planId:data.tenants[t].planId})
  }
  return data
}
const clockForExtra=(i:number)=>i%2?'16:30':'16:00'
