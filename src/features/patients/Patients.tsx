import {createPatientAccount,resetPatientPassword} from '../../services/patientAccess'
import {ClinicalAlerts,VitalHistory} from '../consultations/ClinicalHistory'
import {ConsultationTime,PatientAverage} from '../../components/ConsultationTime'
import {useState} from 'react'
import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom'
import {Archive,CalendarPlus,Download,FileUp,LayoutGrid,List,Plus,Search,SquarePen,UserRound} from 'lucide-react'
import {Avatar,Badge,ButtonLink,Confirm,DataForm,DataTable,Empty,IconButton,Modal,TextSearch,Title,matches,notify,perform,type Field,type FormValues} from '../../components/ui'
import {useCabinet} from '../../hooks/useCabinet'
import {archivePatient,importPatients,savePatient} from '../../services/mockApi'
import {exportExcel,readCSV} from '../../lib/export'
import {formatDate,money,normalize} from '../../utils/format'
import {invoiceStatus,total} from '../../services/selectors'
import type {Patient} from '../../types'
export const patientFields:Field[]=[
  {key:'name',label:'Nom complet',required:true,wide:true},{key:'birth',label:'Date de naissance',type:'date'},
  {key:'sex',label:'Sexe',type:'select',options:['Féminin','Masculin','Autre']},{key:'phone',label:'Téléphone',type:'tel'},
  {key:'email',label:'Email',type:'email'},{key:'address',label:'Adresse',wide:true},{key:'profession',label:'Profession'},
  {key:'insurance',label:'Assurance',type:'select',options:['AMO','CNSS','CNOPS','Privée','Aucune']},{key:'emergency',label:'Contact d’urgence',type:'tel'}
]
const clinicalFields:Field[]=[{key:'blood',label:'Groupe sanguin',type:'select',options:['A+','A-','B+','B-','AB+','AB-','O+','O-']},{key:'history',label:'Antécédents',type:'textarea'},{key:'chronic',label:'Maladies chroniques',type:'textarea'},{key:'allergies',label:'Allergies',type:'textarea'},{key:'treatment',label:'Traitements',type:'textarea'},{key:'notes',label:'Notes confidentielles',type:'textarea'}]
const passwordFields:Field[]=[
  {key:'password',type:'password',label:'Mot de passe',placeholder:'8 caractères minimum',required:true},
  {key:'confirmPassword',type:'password',label:'Confirmer le mot de passe',required:true}
]
function checkedPassword(v:FormValues){
  if(v.password!==v.confirmPassword)throw Error('Les mots de passe ne correspondent pas.')
  return String(v.password)
}
function PortalAccount({patient}:{patient:Patient}){
  const {list}=useCabinet(),[open,setOpen]=useState(false)
  const account=list('users').find(u=>u.role==='PATIENT'&&u.patientId===patient.id)
  const title=account?'Compte patient':'Créer un compte patient'
  return <>
    <button className="btn secondary" onClick={()=>setOpen(true)}><UserRound size={16}/>{title}</button>
    {open&&<Modal title={title+' · '+patient.name} onClose={()=>setOpen(false)}>
      <p className="info-box">{account?'Identifiant · '+account.email+' · Le nouveau mot de passe remplacera l’ancien.':'Ce compte donne accès uniquement au portail de ce patient. L’email de connexion peut différer de l’email de contact.'}</p>
      <DataForm fields={account?passwordFields:[{key:'email',label:'Email de connexion',type:'email',wide:true,required:true},...passwordFields]}
        initial={{email:patient.email}} label={account?'Changer le mot de passe':'Créer le compte'} onCancel={()=>setOpen(false)}
        onSubmit={async v=>{
          const password=checkedPassword(v)
          if(account)await resetPatientPassword(patient.id,password)
          else await createPatientAccount(patient.id,String(v.email),password)
          notify(account?'Mot de passe modifié':'Compte patient créé')
          setOpen(false)
        }}/>
    </Modal>}
  </>
}
export function PatientEditor({patient,onClose,after}:{patient?:Patient;onClose:()=>void;after?:(p:Patient)=>void}){
  const {allowed,list}=useCabinet(),[portal,setPortal]=useState(false)
  const staff=list('users').filter(u=>u.role==='MEDICAL_ASSISTANT'&&u.active)
  const access:Field[]=!patient&&allowed('owner')?[{key:'portal',label:'Créer un compte patient avec cet email',type:'checkbox',wide:true,onChange:value=>setPortal(!!value)},...(portal?passwordFields:[])]:[]
  const fields:Field[]=[...patientFields.map(f=>f.key==='email'&&portal?{...f,required:true}:f),...access,...(allowed('clinical','update')?[...clinicalFields,{key:'assignedTo',label:'Assistant référent',type:'select' as const,options:staff.map(u=>({label:u.name,value:u.id}))}]:[])]
  return <Modal title={patient?'Modifier le patient':'Nouveau patient'} onClose={onClose} drawer><DataForm fields={fields} initial={patient as unknown as FormValues} onCancel={onClose} onSubmit={async v=>{const {password,confirmPassword,portal:createAccess,...record}=v
    const result=await savePatient(record,patient?.id,createAccess?checkedPassword(v):undefined)
    notify(patient?'Dossier mis à jour':createAccess?'Dossier et compte patient créés':'Dossier patient créé');onClose();after?.(result)}}/></Modal>
}
export function Patients(){
  const {list,allowed}=useCabinet(), [params,setParams]=useSearchParams(), navigate=useNavigate()
  const [search,setSearch]=useState(''),[view,setView]=useState('table'),[filter,setFilter]=useState('Actifs'),[insurance,setInsurance]=useState(''),[sort,setSort]=useState('Nom'),[importing,setImport]=useState(false),[file,setFile]=useState<File>(),[edit,setEdit]=useState<Patient>(),[archiving,setArchive]=useState<Patient>()
  const patients=list('patients').filter(p=>(filter==='Tous'||p.archived===(filter==='Archivés'))&&(!insurance||p.insurance===insurance)&&matches(search,p.name,p.phone,p.email,p.id)).sort((a,b)=>sort==='Nom'?a.name.localeCompare(b.name):b.created.localeCompare(a.created))
  const exportPatients=()=>exportExcel({title:'Patients MEDI',headers:['ID','Nom','Téléphone','Email','Naissance','Assurance','Création'],rows:patients.map(p=>[p.id,p.name,p.phone,p.email,formatDate(p.birth),p.insurance,formatDate(p.created)])})
  async function importFile(){
    if(!file)throw Error('Sélectionnez un fichier CSV.')
    const csv=await readCSV(file)
    const entries=csv.map(line=>{const columns=Object.fromEntries(Object.entries(line).map(([key,value])=>[normalize(key),String(value)]));return {name:columns.nom||columns.name||'',phone:columns.telephone||columns.phone||'',email:columns.email||'',birth:columns.naissance||columns.birth||'',insurance:columns.assurance||''}})
    await importPatients(entries);setImport(false);return entries.length
  }
  return <><Title title="Patients" description="Gérez les dossiers et les informations de vos patients." actions={<>{allowed('patients','create')&&<button className="btn secondary" onClick={()=>setImport(true)}><FileUp size={16}/>Importer CSV</button>}{allowed('patients','export')&&<button className="btn secondary" onClick={()=>void perform(exportPatients,'Export Excel téléchargé')}><Download size={16}/>Excel</button>}{allowed('patients','create')&&<ButtonLink kind="primary" to="/patients?new=1"><Plus size={18}/>Nouveau patient</ButtonLink>}</>}/>
  <section className="card"><div className="toolbar"><TextSearch value={search} onChange={setSearch} placeholder="Rechercher un patient…"/><select aria-label="Statut patient" value={filter} onChange={e=>setFilter(e.target.value)}>{['Actifs','Archivés','Tous'].map(v=><option key={v}>{v}</option>)}</select><select aria-label="Assurance" value={insurance} onChange={e=>setInsurance(e.target.value)}><option value="">Toutes les assurances</option>{['AMO','CNSS','CNOPS','Privée','Aucune'].map(v=><option key={v}>{v}</option>)}</select><select aria-label="Trier" value={sort} onChange={e=>setSort(e.target.value)}><option>Nom</option><option>Création récente</option></select><div className="segmented"><button aria-label="Vue tableau" className={view==='table'?'selected':''} onClick={()=>setView('table')}><List size={17}/></button><button aria-label="Vue cartes" className={view==='cards'?'selected':''} onClick={()=>setView('cards')}><LayoutGrid size={17}/></button></div></div>
  {view==='table'?<DataTable rows={patients} columns={[{label:'Patient',read:p=><Link className="person" to={'/patients/'+p.id}><Avatar name={p.name} index={p.name.length}/><span><strong>{p.name}</strong><small>{p.email||'—'}</small></span></Link>},{label:'Téléphone',read:p=>p.phone||'—'},{label:'Date de naissance',read:p=>formatDate(p.birth)},{label:'Assurance',read:p=>p.insurance||'—'},{label:'Statut',read:p=><Badge tone={p.archived?'gray':'green'}>{p.archived?'Archivé':'Actif'}</Badge>},{label:'Actions',read:p=><div className="actions">{allowed('patients','update')&&<IconButton title="Modifier le patient" onClick={()=>setEdit(p)}><SquarePen size={16}/></IconButton>}{allowed('patients','archive')&&<IconButton title={p.archived?'Restaurer le patient':'Archiver le patient'} onClick={()=>setArchive(p)}><Archive size={16}/></IconButton>}</div>}]} />:<div className="tile-grid padded">{patients.length?patients.map(p=><Link key={p.id} className="card person-tile" to={'/patients/'+p.id}><Avatar name={p.name} index={p.name.length} size={46}/><strong>{p.name}</strong><span>{p.phone||p.email||'—'}</span><Badge>{p.archived?'Archivé':'Actif'}</Badge></Link>):<Empty/>}</div>}</section>
  {(params.has('new')&&allowed('patients','create')||edit)&&<PatientEditor patient={edit} onClose={()=>{setEdit(undefined);setParams({})}} after={p=>{if(!edit)navigate('/patients/'+p.id)}}/>}
  {archiving&&<Confirm title={archiving.archived?'Restaurer le dossier':'Archiver le dossier'} body={archiving.name} onClose={()=>setArchive(undefined)} onConfirm={async()=>{await perform(()=>archivePatient(archiving.id));setArchive(undefined)}}/>}
  {importing&&<Confirm title="Importer des patients" label="Importer" body={<div className="stack"><p>Choisissez un CSV avec les colonnes Nom, Téléphone, Email, Naissance et Assurance.</p><input type="file" accept=".csv,text/csv" aria-label="Fichier CSV" onChange={e=>setFile(e.target.files?.[0])}/></div>} onClose={()=>setImport(false)} onConfirm={async()=>{await perform(importFile,'Import terminé')}}/>}</>
}
const clinicalTabs=['Historique médical','Évolution des constantes','Consultations','Antécédents','Allergies','Traitements','Ordonnances','Analyses et examens','Documents','Notes']
export function PatientDetail(){
  const {id}=useParams(),{list,data,allowed}=useCabinet(),[tab,setTab]=useState('Informations générales'),[edit,setEdit]=useState(false)
  const patient=list('patients').find(p=>p.id===id)
  if(!patient)return <section className="card"><Empty title="Dossier indisponible" message="Vérifiez le lien ou les permissions de votre rôle." action={<ButtonLink to="/patients">Retour aux patients</ButtonLink>}/></section>
  const visits=list('consultations').filter(c=>c.patientId===id),appts=list('appointments').filter(c=>c.patientId===id).sort((a,b)=>b.date.localeCompare(a.date)),docs=list('documents').filter(c=>c.patientId===id&&!c.archived),invoices=list('invoices').filter(c=>c.patientId===id)
  const tabs=['Informations générales','Rendez-vous',...(allowed('clinical')?clinicalTabs:[]),...(allowed('invoices')?['Factures et paiements']:[]),'Chronologie des événements']
  const general=[['Identifiant',patient.id],['Naissance',formatDate(patient.birth)],['Sexe',patient.sex],['Téléphone',patient.phone],['Email',patient.email],['Adresse',patient.address],['Profession',patient.profession],['Assurance',patient.insurance],['Contact d’urgence',patient.emergency],['Date de création',formatDate(patient.created)],...(allowed('clinical')?[['Groupe sanguin',patient.blood]]:[])]
  return <><Title eyebrow={<><UserRound size={15}/><Link to="/patients">Patients</Link></>} title={patient.name} description={patient.archived?'Dossier archivé':'Dossier patient'} actions={<>{allowed('owner')&&!patient.archived&&<PortalAccount patient={patient}/>}{allowed('ai')&&<ButtonLink to={'/assistant?patient='+patient.id}><Search size={16}/>Consulter MEDI AI</ButtonLink>}{allowed('appointments','create')&&<ButtonLink to={'/appointments?new=1&patient='+patient.id}><CalendarPlus size={16}/>Rendez-vous</ButtonLink>}{allowed('patients','update')&&<button className="btn primary" onClick={()=>setEdit(true)}><SquarePen size={16}/>Modifier</button>}</>}/>
  {allowed('clinical')&&<ClinicalAlerts patient={patient}/>}
  <section className="card"><div className="tabs">{tabs.map(label=><button className={tab===label?'selected':''} onClick={()=>setTab(label)} key={label}>{label}</button>)}</div>
  {tab==='Informations générales'?<dl className="definition-grid padded">{general.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value||'—'}</dd></div>)}</dl>:tab==='Rendez-vous'?<><PatientAverage appointments={appts} patientId={patient.id}/><DataTable rows={appts} columns={[{label:'Date',read:a=>formatDate(a.date)+' · '+a.time},{label:'Motif',read:a=>a.reason},{label:'Statut',read:a=><Badge>{a.status}</Badge>},{label:'Durée de consultation',read:a=><ConsultationTime appointment={a}/>}]} /></>:tab==='Évolution des constantes'?<VitalHistory visits={visits}/>:tab==='Consultations'?<DataTable rows={visits} columns={[{label:'Date',read:v=>formatDate(v.date)},{label:'Motif',read:v=><Link to={'/consultations?open='+v.id}>{v.reason}</Link>},{label:'Statut',read:v=><Badge>{v.status}</Badge>},{label:'Durée de consultation',read:v=>{const a=appts.find(a=>a.id===v.appointmentId);return a?<ConsultationTime appointment={a}/>:'—'}}]}/>:tab==='Factures et paiements'?<DataTable rows={invoices} columns={[{label:'Facture',read:i=><Link to={'/billing?open='+i.id}>{i.number}</Link>},{label:'Montant',read:i=>money(total(i))},{label:'Statut',read:i=><Badge>{invoiceStatus(data,i)}</Badge>}]}/>:['Documents','Ordonnances','Analyses et examens'].includes(tab)?<DataTable rows={docs.filter(d=>tab==='Documents'||(tab==='Ordonnances'?d.type==='Ordonnance':/analyses|examens/.test(d.type)))} columns={[{label:'Document',read:d=><Link to={'/documents?open='+d.id}>{d.title}</Link>},{label:'Date',read:d=>formatDate(d.date)}]}/>:tab==='Chronologie des événements'?<div className="simple-list padded">{[...appts.map(a=>({id:a.id,date:a.date,label:a.reason+' · '+a.status})),...visits.map(v=>({id:v.id,date:v.date,label:'Consultation · '+v.reason})),{id:patient.id,date:patient.created,label:'Création du dossier'}].sort((a,b)=>b.date.localeCompare(a.date)).map(entry=><p key={entry.id}>{entry.label}<strong>{formatDate(entry.date)}</strong></p>)}</div>:<div className="padded"><p className="preline">{{'Historique médical':patient.history,'Antécédents':patient.history,'Allergies':patient.allergies,'Traitements':patient.treatment,'Notes':patient.notes}[tab]||'Aucune information enregistrée.'}</p></div>}</section>
  {edit&&<PatientEditor patient={patient} onClose={()=>setEdit(false)}/>}</>
}
