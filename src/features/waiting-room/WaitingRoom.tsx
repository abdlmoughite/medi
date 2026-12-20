import {ConsultationTime,PatientAverage} from '../../components/ConsultationTime'
import {forecast,displayTime,queueOrder} from '../../services/owner'
import {useEffect,useState} from 'react'
import {Link,useNavigate} from 'react-router-dom'
import {Clock3,Megaphone,Plus,Stethoscope} from 'lucide-react'
import {Avatar,Badge,ButtonLink,Empty,Title,perform} from '../../components/ui'
import {useCabinet} from '../../hooks/useCabinet'
import {saveAppointment} from '../../services/mockApi'
import {today} from '../../utils/format'
import type {Status} from '../../types'
import {AppointmentEditor} from '../appointments/Appointments'
const stages:{label:string;statuses:Status[];next:Status;color:string}[]=[
 {label:'Attendus',statuses:['En attente','Confirmé'],next:'Confirmé',color:'blue'},{label:'Arrivés',statuses:['Patient arrivé'],next:'Patient arrivé',color:'amber'},{label:'En consultation',statuses:['En consultation'],next:'En consultation',color:'violet'},{label:'Terminés',statuses:['Terminé'],next:'Terminé',color:'green'}]
export default function WaitingRoom(){
  const {list,allowed}=useCabinet(),[walkin,setWalkin]=useState(false),navigate=useNavigate()
  const [now,setNow]=useState(()=>new Date())
  useEffect(()=>{const id=setInterval(()=>setNow(new Date()),15000);return ()=>clearInterval(id)},[])
  const appointments=list('appointments')
  const items=appointments.filter(a=>a.date===today()).sort((a,b)=>a.time.localeCompare(b.time))
  const waiting=items.filter(a=>a.status==='Patient arrivé').sort(queueOrder)
  const predictions=new Map([...new Set(items.map(a=>a.doctorId))].flatMap(id=>forecast(appointments,id,now).schedule.map(a=>[a.id,a] as const)))
  const patients=list('patients')
  const update=(id:string,status:Status)=>perform(()=>saveAppointment({status},id),'Salle d’attente mise à jour')
  async function start(id:string){const saved=await update(id,'En consultation');if(saved&&allowed('consultations','create'))navigate('/consultations?appointment='+id)}
  return <><Title title="Salle d’attente" description="Suivez les arrivées et l’avancement des consultations du jour." actions={<>{allowed('appointments','create')&&<button className="btn secondary" onClick={()=>setWalkin(true)}><Plus size={17}/>Patient sans rendez-vous</button>}{allowed('appointments','update')&&<button className="btn primary" disabled={!waiting.length} onClick={()=>void start(waiting[0].id)}><Megaphone size={17}/>Appeler le patient suivant</button>}</>}/>
  <div className="kanban">{stages.map(stage=>{const cards=items.filter(a=>stage.statuses.includes(a.status));return <section className="kanban-col" key={stage.label} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(id&&allowed('appointments','update'))void update(id,stage.next)}}><div className="kanban-heading"><Badge tone={stage.color}>{stage.label}</Badge><strong>{cards.length}</strong></div>
  {cards.length?cards.map(a=>{const p=patients.find(p=>p.id===a.patientId);const elapsed=a.arrival?Math.max(0,Math.floor((Date.now()-new Date(a.arrival).getTime())/60000)):0;return <article className="card kanban-item" key={a.id} draggable={allowed('appointments','update')} onDragStart={e=>e.dataTransfer.setData('text/plain',a.id)}><div className="person"><Avatar name={p?.name||'Patient'} index={a.patientId.length}/><div><strong>{p?.name||'Patient'}</strong><small>Passage #{String(items.indexOf(a)+1).padStart(2,'0')} · {a.time}</small></div></div><p>{a.reason}</p>{a.priority&&<Badge tone="rose">Prioritaire</Badge>}{a.status==='Patient arrivé'&&<span className="inline muted"><Clock3 size={14}/>{elapsed} min d’attente</span>}
  {(a.status==='En consultation'||(a.status==='Terminé'&&a.consultationMs!=null))&&<ConsultationTime appointment={a}/>}
  {a.status!=='En consultation'&&predictions.has(a.id)&&<small className="muted">Passage estimé · {displayTime(predictions.get(a.id)!.start)}</small>}
  <PatientAverage appointments={appointments} patientId={a.patientId}/>
  {allowed('appointments','update')&&<div className="actions">{stage.label==='Attendus'?<button className="btn secondary" onClick={()=>void update(a.id,'Patient arrivé')}>Enregistrer l’arrivée</button>:a.status==='Patient arrivé'?<button className="btn primary" onClick={()=>void start(a.id)}><Stethoscope size={15}/>Démarrer</button>:a.status==='En consultation'?<><button className="btn secondary" onClick={()=>void update(a.id,'Terminé')}>Terminer</button>{allowed('consultations','create')&&<Link className="link-action" to={'/consultations?appointment='+a.id}>Ouvrir</Link>}</>:null}</div>}</article>}):<Empty title="Aucun patient" message=""/>}</section>})}</div>
  {walkin&&<AppointmentEditor defaults={{date:today(),status:'Patient arrivé',reason:'Consultation sans rendez-vous'}} onClose={()=>setWalkin(false)}/>}</>
}
