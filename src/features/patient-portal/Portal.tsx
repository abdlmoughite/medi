import {latestControl} from '../../services/owner'
import {useState} from 'react'
import {Link} from 'react-router-dom'
import {CalendarDays,Download,FileText,Plus,Receipt} from 'lucide-react'
import {Avatar,Badge,ButtonLink,Confirm,DataForm,DataTable,Title,notify,perform} from '../../components/ui'
import {useCabinet} from '../../hooks/useCabinet'
import {saveAppointment,saveRow} from '../../services/mockApi'
import {invoiceStatus,total} from '../../services/selectors'
import {formatDate,money,today} from '../../utils/format'
import {AppointmentEditor} from '../appointments/Appointments'
import {DocumentPreview} from '../documents/Documents'
import {PatientEditor} from '../patients/Patients'
import {exportPDF} from '../../lib/export'
import type {Appointment,Document} from '../../types'
export default function Portal({page='home'}:{page?:string}){
  const {data,tenant,user,list}=useCabinet(),[book,setBook]=useState(false),[edit,setEdit]=useState(false),[doc,setDoc]=useState<Document>(),[request,setRequest]=useState<{item:Appointment;action:string}>()
  const patient=list('patients')[0],appointments=list('appointments').sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)),documents=list('documents'),invoices=list('invoices'),doctor=(id:string)=>list('users').find(u=>u.id===id)?.name||'Médecin'
  const control=latestControl(data.consultations.filter(v=>v.tenantId===user?.tenantId&&v.patientId===user?.patientId))
  const upcoming=appointments.filter(a=>a.date>=today()&&!['Terminé','Annulé','Absent'].includes(a.status))
  const titles:Record<string,string>={home:'Bonjour, '+(patient?.name||user?.name||'Patient').split(' ')[0]+' !',appointments:'Mes rendez-vous',documents:'Mes documents',invoices:'Mes factures',profile:'Mon profil',contact:'Contacter le cabinet'}
  return <><Title title={titles[page]} description={tenant?.name+' · Espace patient'} actions={['home','appointments'].includes(page)&&<button className="btn primary" onClick={()=>setBook(true)}><Plus size={17}/>Prendre rendez-vous</button>}/>
  {control&&<p className="info-box">Rappel de contrôle · {formatDate(control)} · Pensez à vérifier votre rendez-vous avec le cabinet.</p>}
  {page==='home'&&<><div className="tile-grid">{[{title:'Rendez-vous à venir',value:upcoming.length,to:'/portal/appointments',icon:CalendarDays},{title:'Documents partagés',value:documents.length,to:'/portal/documents',icon:FileText},{title:'Factures',value:invoices.length,to:'/portal/invoices',icon:Receipt}].map(item=><Link className="card kpi" key={item.title} to={item.to}><span className="metric-icon soft-blue"><item.icon size={21}/></span><strong className="kpi-value">{item.value}</strong><span>{item.title}</span></Link>)}</div><section className="card padded section-gap"><h2>Votre prochain rendez-vous</h2>{upcoming[0]?<p className="section-gap">{formatDate(upcoming[0].date)} · {upcoming[0].time} · {doctor(upcoming[0].doctorId)}</p>:<p className="muted section-gap">Aucun rendez-vous à venir.</p>}<ButtonLink to="/portal/appointments">Mes rendez-vous</ButtonLink></section></>}
  {page==='appointments'&&<section className="card"><DataTable rows={appointments} columns={[{label:'Date',read:a=>formatDate(a.date)+' · '+a.time},{label:'Médecin',read:a=>doctor(a.doctorId)},{label:'Motif',read:a=>a.reason},{label:'Statut',read:a=><Badge>{a.status}</Badge>},{label:'Actions',read:a=>a.request?<Badge tone="blue">Demande · {a.request}</Badge>:upcoming.includes(a)&&<div className="actions">{['Modification','Annulation'].map(action=><button className="link-action" key={action} onClick={()=>setRequest({item:a,action})}>Demander {action==='Modification'?'une modification':'une annulation'}</button>)}</div>}]}/></section>}
  {page==='documents'&&<section className="card"><DataTable rows={documents} columns={[{label:'Document',read:d=>d.title},{label:'Date',read:d=>formatDate(d.date)},{label:'Actions',read:d=><button className="link-action" onClick={()=>setDoc(d)}>Aperçu</button>}]}/></section>}
  {page==='invoices'&&<section className="card"><DataTable rows={invoices} columns={[{label:'Facture',read:i=>i.number},{label:'Date',read:i=>formatDate(i.date)},{label:'Montant',read:i=>money(total(i))},{label:'Statut',read:i=><Badge>{invoiceStatus(data,i)}</Badge>},{label:'Actions',read:i=><button className="link-action" onClick={()=>void perform(()=>exportPDF({title:'Facture '+i.number,headers:['Champ','Valeur'],rows:[['Cabinet',tenant?.name||'MEDI'],['Patient',patient?.name||'Patient'],['Acte',i.label],['Total',money(total(i))],['Statut',invoiceStatus(data,i)]]}),'PDF téléchargé')}><Download size={15}/>PDF</button>}]}/></section>}
  {page==='profile'&&patient&&<section className="card padded"><div className="person"><Avatar name={patient.name} size={48}/><div><strong>{patient.name}</strong><small>{patient.email}</small></div></div><dl className="definition-grid section-gap">{[['Téléphone',patient.phone],['Adresse',patient.address],['Date de naissance',formatDate(patient.birth)],['Assurance',patient.insurance]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><button className="btn primary section-gap" onClick={()=>setEdit(true)}>Modifier mes informations</button></section>}
  {page==='contact'&&<section className="card padded"><DataForm fields={[{key:'title',label:'Objet',required:true,wide:true},{key:'body',label:'Message',type:'textarea',required:true}]} label="Envoyer au cabinet (simulation)" onSubmit={async v=>{await saveRow('notices',{...v,patientId:patient?.id,category:'Patient',channel:'Interne',read:false,date:today()} as never);notify('Message enregistré pour le cabinet')}}/></section>}
  {book&&<AppointmentEditor portal onClose={()=>setBook(false)}/>}
  {doc&&<DocumentPreview item={doc} onClose={()=>setDoc(undefined)}/>}
  {edit&&patient&&<PatientEditor patient={patient} onClose={()=>setEdit(false)}/>}
  {request&&<Confirm title={'Demande de '+request.action.toLowerCase()} body={formatDate(request.item.date)+' · '+request.item.time} onClose={()=>setRequest(undefined)} onConfirm={async()=>{const ok=await perform(()=>saveAppointment({request:request.action},request.item.id),'Demande transmise au cabinet');if(ok)setRequest(undefined)}}/>}</>
}
