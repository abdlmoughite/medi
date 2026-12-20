import {ClinicalAlerts,VitalHistory} from './ClinicalHistory'
import {forecast} from '../../services/owner'
import {ConsultationTime,PatientAverage} from '../../components/ConsultationTime'
import {useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {Download,FileText,Plus,Printer,Sparkles,Stethoscope} from 'lucide-react'
import {Badge,ButtonLink,DataForm,DataTable,Empty,Modal,TextSearch,Title,matches,notify,perform,type Field,type FormValues} from '../../components/ui'
import {useCabinet} from '../../hooks/useCabinet'
import {saveRow} from '../../services/mockApi'
import {exportPDF} from '../../lib/export'
import {formatDate,today} from '../../utils/format'
import type {Consultation} from '../../types'
const clinicalFields:Field[]=[
 {key:'symptoms',label:'Symptômes déclarés',type:'textarea'},{key:'history',label:'Antécédents',type:'textarea'},{key:'observations',label:'Observations',type:'textarea'},
 {key:'weight',label:'Poids (kg)'},{key:'height',label:'Taille (cm)'},{key:'temperature',label:'Température (°C)'},{key:'pressure',label:'Tension artérielle'},{key:'glucose',label:'Glycémie (g/L)'},
 {key:'pulse',label:'Fréquence cardiaque (bpm)'},{key:'saturation',label:'Saturation (%)'},
 {key:'diagnosis',label:'Diagnostic saisi par le médecin',type:'textarea'},{key:'treatment',label:'Traitement saisi par le médecin',type:'textarea'},
 {key:'recommendations',label:'Recommandations',type:'textarea'},{key:'followUp',label:'Date de contrôle',type:'date'},{key:'notes',label:'Notes confidentielles',type:'textarea'}
]
export default function Consultations(){
  const {list,allowed,user,tenant}=useCabinet(),[params,setParams]=useSearchParams(),[query,setQuery]=useState(''),[mode,setMode]=useState('Tous'),[summary,setSummary]=useState(false)
  const patients=list('patients'),staff=list('users').filter(u=>['CABINET_OWNER','DOCTOR'].includes(u.role)&&u.active),all=list('consultations'),appointment=list('appointments').find(a=>a.id===params.get('appointment'))
  const visit=all.find(v=>v.id===params.get('open')||(appointment&&v.appointmentId===appointment.id)),active=!!visit||allowed('consultations','create')&&(params.has('new')||!!appointment)
  const name=(id:string)=>patients.find(p=>p.id===id)?.name||'Patient'
  const timedAppointment=appointment||list('appointments').find(a=>a.id===visit?.appointmentId)
  const rapid=timedAppointment?.status==='En consultation'
  const next=rapid&&allowed('appointments','update')?forecast(list('appointments'),timedAppointment.doctorId).next:undefined
  const patient=patients.find(p=>p.id===(timedAppointment?.patientId||visit?.patientId||params.get('patient')))
  const history=all.filter(v=>v.patientId===patient?.id&&v.status==='Finalisée'&&v.id!==visit?.id).sort((a,b)=>b.date.localeCompare(a.date))
  const previous=appointment?all.filter(v=>v.patientId===appointment.patientId&&v.appointmentId!==appointment.id&&v.status==='Finalisée').sort((a,b)=>b.date.localeCompare(a.date))[0]:visit?all.filter(v=>v.id!==visit.id&&v.patientId===visit.patientId&&v.status==='Finalisée'&&v.date<=visit.date).sort((a,b)=>b.date.localeCompare(a.date))[0]:undefined
  const fields:Field[]=[{key:'patientId',label:'Patient',type:'select',required:true,options:patients.filter(p=>!p.archived).map(p=>({label:p.name,value:p.id}))},{key:'doctorId',label:'Médecin',type:'select',required:true,options:staff.map(u=>({label:u.name,value:u.id}))},{key:'date',label:'Date',type:'date',required:true},{key:'reason',label:'Motif',required:true},...clinicalFields,...(rapid&&allowed('documents','create')?[{key:'prescription',label:'Ordonnance · document privé',type:'textarea' as const},{key:'analyses',label:'Demande d’analyses · document privé',type:'textarea' as const}]:[]),{key:'status',label:'Enregistrer comme',type:'select',required:true,options:['Brouillon','Finalisée']}]
  const values={patientId:appointment?.patientId||params.get('patient')||'',doctorId:appointment?.doctorId||user?.id||'',date:appointment?.date||today(),reason:appointment?.reason||'',status:'Brouillon',...visit}
  const report=(v:Consultation)=>({title:'Compte rendu · '+name(v.patientId),headers:['Élément','Informations'],rows:[['Cabinet',tenant?.name||'MEDI'],['Patient',name(v.patientId)],['Date',formatDate(v.date)],['Motif',v.reason],...clinicalFields.filter(f=>f.key!=='notes').map(f=>[f.label,String(v[f.key as keyof Consultation]||'—')])]})
  return <><Title title="Consultations" description="Renseignez, finalisez et retrouvez les consultations du cabinet." actions={allowed('consultations','create')&&<ButtonLink kind="primary" to="/consultations?new=1"><Plus size={18}/>Nouvelle consultation</ButtonLink>}/>
  <section className="card"><div className="toolbar"><TextSearch value={query} onChange={setQuery} placeholder="Patient ou motif…"/><select aria-label="Statut" value={mode} onChange={e=>setMode(e.target.value)}><option>Tous</option><option>Brouillon</option><option>Finalisée</option></select></div><DataTable rows={all.filter(v=>(mode==='Tous'||v.status===mode)&&matches(query,v.reason,name(v.patientId))).sort((a,b)=>b.date.localeCompare(a.date))} columns={[{label:'Patient',read:v=><strong>{name(v.patientId)}</strong>},{label:'Date',read:v=>formatDate(v.date)},{label:'Motif',read:v=>v.reason},{label:'Statut',read:v=><Badge>{v.status}</Badge>},{label:'Actions',read:v=><button className="link-action" onClick={()=>setParams({open:v.id})}>Ouvrir</button>}]}/></section>
  {active&&<Modal title={rapid?'Consultation rapide · '+name(timedAppointment.patientId):visit?'Consultation · '+name(visit.patientId):'Nouvelle consultation'} onClose={()=>{setParams({});setSummary(false)}} drawer>
    <div className="actions modal-toolbar">{timedAppointment&&<>{(timedAppointment.consultationStartedAt!=null||timedAppointment.consultationMs!=null)&&<ConsultationTime appointment={timedAppointment}/>}<PatientAverage appointments={list('appointments')} patientId={timedAppointment.patientId}/></>}{!rapid&&(appointment||visit)&&<ButtonLink to={'/patients/'+(appointment?.patientId||visit?.patientId)}><Stethoscope size={15}/>Dossier patient</ButtonLink>}{previous&&!rapid&&<button className="btn secondary" onClick={()=>setParams({open:previous.id})}>Consultation précédente</button>}{!rapid&&(appointment||visit)&&allowed('documents','create')&&<ButtonLink to={'/prescriptions?new=1&patient='+(appointment?.patientId||visit?.patientId)}><FileText size={15}/>Créer une ordonnance</ButtonLink>}{visit&&allowed('consultations','export')&&<><button className="btn secondary" onClick={()=>void perform(()=>exportPDF(report(visit)),'PDF téléchargé')}><Download size={15}/>PDF</button><button className="btn secondary" onClick={()=>window.print()}><Printer size={15}/>Imprimer</button></>}</div>
    <ClinicalAlerts patient={patient}/>
    {rapid&&<div className="clinical-history"><strong>Prochain patient · {next?name(next.patientId):'Personne en attente'}</strong>
      <details><summary>Historique médical · {history.length} visite(s)</summary><p>{patient?.history||'Aucun antécédent renseigné.'}</p>{patient?.treatment&&<p>Traitements · {patient.treatment}</p>}
      {history.map(v=><p key={v.id}><strong>{formatDate(v.date)} · {v.reason}</strong> {[v.diagnosis,v.observations,v.treatment].filter(Boolean).join(' · ')}</p>)}
      <VitalHistory visits={history}/><Link target="_blank" rel="noopener" to={'/patients/'+timedAppointment.patientId}>Ouvrir le dossier complet dans un nouvel onglet</Link></details>
      <p>Les documents saisis ici sont créés à l’enregistrement et restent privés.</p></div>}
    {visit?.status==='Finalisée'?<article className="print-sheet"><div className="document-mark">DOCUMENT DE DÉMONSTRATION</div><h2>{report(visit).title}</h2><dl className="definition-grid">{report(visit).rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><div className="padded"><strong>Notes confidentielles</strong><p>{visit.notes||'—'}</p></div></article>:allowed('consultations',visit?'update':'create')?<DataForm key={visit?.id||appointment?.id||'new'} fields={fields} initial={values as unknown as FormValues} onCancel={()=>setParams({})} onSubmit={async (v,action)=>{
      const nextId=action==='next'?next?.id:undefined
      const status=nextId?'Finalisée':v.status
      await saveRow('consultations',{...v,status,appointmentId:timedAppointment?.id} as never,visit?.id,rapid?{nextId,prescription:String(v.prescription||''),analyses:String(v.analyses||'')}:undefined)
      notify(status==='Finalisée'?'Consultation finalisée':'Brouillon enregistré')
      setSummary(false)
      setParams(nextId?{appointment:nextId}:{})
    }} extra={<div className="stack">{next&&<button className="btn primary" type="submit" value="next">Terminer et appeler le suivant</button>}<button className="btn secondary" type="button" onClick={()=>setSummary(!summary)}><Sparkles size={16}/>Brouillon de résumé IA</button>{summary&&<p className="info-box">Résumé simulé · {values.reason||'Motif à renseigner'} · {formatDate(values.date)}. {visit?.observations||'Aucune observation enregistrée.'}</p>}</div>}/>:<Empty title="Consultation indisponible"/>}
  </Modal>}</>
}
