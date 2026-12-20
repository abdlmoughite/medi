import {useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import {CalendarDays,ChevronLeft,ChevronRight,Clock3,Plus,Settings2} from 'lucide-react'
import {Badge,ButtonLink,DataForm,DataTable,Empty,IconButton,Modal,TextSearch,Title,matches,notify,perform,type Field} from '../../components/ui'
import {useCabinet} from '../../hooks/useCabinet'
import {saveAppointment,saveRow} from '../../services/mockApi'
import {availableSlots,validDate} from '../../services/scheduling'
import {statuses,type Appointment,type Status} from '../../types'
import {clock,day,formatDate,longDate,minutes,month,today,week} from '../../utils/format'
export function AppointmentEditor({item,defaults,onClose,portal=false}:{item?:Appointment;defaults?:Partial<Appointment>;onClose:()=>void;portal?:boolean}){
  const {data,list,tenant,user,allowed}=useCabinet()
  const doctors=list('users').filter(u=>u.active&&['CABINET_OWNER','DOCTOR'].includes(u.role)),patients=list('patients').filter(p=>!p.archived)
  const [doctor,setDoctor]=useState(item?.doctorId||defaults?.doctorId||doctors[0]?.id||'')
  const [date,setDate]=useState(item?.date||defaults?.date||(portal&&tenant&&!availableSlots(data,tenant,doctor,today()).length?day(today(),1):today()))
  const options=doctors.map(u=>({label:u.name,value:u.id}))
  const fields:Field[]=[...(!portal?[{key:'patientId',label:'Patient',type:'select' as const,required:true,options:patients.map(p=>({value:p.id,label:p.name}))}]:[]),{key:'reason',label:'Motif',required:true,wide:portal},...(!portal?[{key:'doctorId',label:'Médecin',type:'select' as const,required:true,options},{key:'date',label:'Date',type:'date' as const,required:true}]:[]),{key:'time',label:'Heure',type:portal?'select':'time',required:true,options:tenant?availableSlots(data,tenant,doctor,date):[]},...(!portal?[{key:'duration',label:'Durée (minutes)',type:'number' as const,min:5,max:240},{key:'status',label:'Statut',type:'select' as const,options:[...statuses],required:true},{key:'notes',label:'Notes administratives',type:'textarea' as const},{key:'priority',label:'Priorité administrative',type:'checkbox' as const},...(!item?[{key:'repeat',label:'Occurrences hebdomadaires',type:'number' as const,min:1,max:12}]:[])]:[])]
  const selected={patientId:patients[0]?.id||'',doctorId:doctor,date,time:'09:00',duration:tenant?.duration||30,status:'En attente',reason:'Consultation générale',notes:'',priority:false,repeat:1,...defaults,...item}
  return <Modal title={item?'Modifier le rendez-vous':'Nouveau rendez-vous'} onClose={onClose} drawer>
    {item?.request&&<p className="info-box">Demande du patient · {item.request}</p>}
    {portal&&<div className="form-grid"><label className="field"><span>Médecin</span><select value={doctor} onChange={e=>setDoctor(e.target.value)}>{options.map(o=><option value={o.value} key={o.value}>{o.label}</option>)}</select></label><label className="field"><span>Date</span><input type="date" min={today()} value={date} onChange={e=>setDate(e.target.value)}/></label></div>}
    <DataForm fields={fields} initial={selected as unknown as Record<string,string|number|boolean>} onCancel={onClose} onSubmit={async values=>{await saveAppointment(portal?{...values,doctorId:doctor,date,patientId:user?.patientId}:{...values,request:item?.request?'':undefined},item?.id,portal?1:Number(values.repeat??1));notify(item?'Rendez-vous mis à jour':'Rendez-vous enregistré');onClose()}}/>
    {item&&allowed('appointments','update')&&!['Annulé','Terminé'].includes(item.status)&&!portal&&<button className="btn danger" onClick={()=>void perform(async()=>{await saveAppointment({status:'Annulé'},item.id);onClose()},'Rendez-vous annulé')}>Annuler le rendez-vous</button>}
  </Modal>
}
export default function Appointments(){
  const {list,tenant,allowed}=useCabinet(),[params,setParams]=useSearchParams()
  const linkDate=params.get('date')||''
  const [view,setView]=useState('Semaine'),[active,setActive]=useState(validDate(linkDate)?linkDate:today()),[doctor,setDoctor]=useState(''),[status,setStatus]=useState(''),[manage,setManage]=useState<'availability'|'waitlist'|''>('')
  const [slot,setSlot]=useState<Partial<Appointment>>()
  const [query,setQuery]=useState('')
  const staff=list('users').filter(u=>u.active&&['CABINET_OWNER','DOCTOR'].includes(u.role)),patients=list('patients')
  const name=(id:string)=>patients.find(p=>p.id===id)?.name||'Patient'
  const start=view==='Mois'?week(month(active,0)):view==='Jour'?active:week(active)
  const dates=Array.from({length:view==='Mois'?42:view==='Jour'?1:7},(_,i)=>day(start,i))
  const appointments=list('appointments').filter(a=>(!doctor||a.doctorId===doctor)&&(!status||a.status===status)&&matches(query,name(a.patientId),a.reason,a.time)).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
  const item=appointments.find(a=>a.id===params.get('edit'))
  const hours=Array.from({length:Math.max(1,Math.ceil((minutes(tenant?.end||'18:00')-minutes(tenant?.start||'08:00'))/60))},(_,i)=>clock(minutes(tenant?.start||'08:00')+i*60))
  const clickSlot=(date:string,time:string)=>{if(allowed('appointments','create'))setSlot({date,time,doctorId:doctor||staff[0]?.id})}
  const drop=(e:React.DragEvent,date:string,time?:string)=>{
    e.preventDefault();const id=e.dataTransfer.getData('text/plain')
    if(allowed('appointments','update')&&id)void perform(()=>saveAppointment({date,...(time?{time}:{})},id),'Rendez-vous déplacé')
  }
  const move=(step:number)=>setActive(view==='Mois'?month(active,step):day(active,view==='Jour'?step:step*7))
  const allowedEdit=allowed('appointments','update')
  return <><Title title="Rendez-vous" description="Planifiez et suivez les rendez-vous de votre cabinet." actions={<>{allowed('availability','read')&&<button className="btn secondary" onClick={()=>setManage('availability')}><Settings2 size={16}/>Disponibilités</button>}{allowed('waitlist','read')&&<button className="btn secondary" onClick={()=>setManage('waitlist')}>Liste d’attente</button>}{allowed('appointments','create')&&<ButtonLink kind="primary" to="/appointments?new=1"><Plus size={18}/>Nouveau rendez-vous</ButtonLink>}</>}/>
  <section className="card"><div className="calendar-toolbar"><div className="actions"><IconButton title="Période précédente" onClick={()=>move(-1)}><ChevronLeft size={19}/></IconButton><IconButton title="Période suivante" onClick={()=>move(1)}><ChevronRight size={19}/></IconButton><button className="btn secondary" onClick={()=>setActive(today())}>Aujourd’hui</button><strong>{view==='Mois'?new Intl.DateTimeFormat('fr',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(active+'T12:00:00Z')):view==='Jour'?longDate(active):formatDate(start)+' – '+formatDate(day(start,6))}</strong></div><div className="segmented">{['Jour','Semaine','Mois','Liste'].map(v=><button className={view===v?'selected':''} key={v} onClick={()=>setView(v)}>{v}</button>)}</div></div>
  <div className="toolbar"><TextSearch value={query} onChange={setQuery} placeholder="Patient ou motif…"/><select aria-label="Médecin" value={doctor} onChange={e=>setDoctor(e.target.value)}><option value="">Tous les médecins</option>{staff.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select><select aria-label="Statut" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Tous les statuts</option>{statuses.map(s=><option key={s}>{s}</option>)}</select></div>
  {view==='Liste'?<DataTable rows={appointments.filter(a=>a.date>=start&&a.date<=day(start,6))} columns={[{label:'Date',read:a=>formatDate(a.date)},{label:'Heure',read:a=>a.time},{label:'Patient',read:a=>name(a.patientId)},{label:'Médecin',read:a=>staff.find(u=>u.id===a.doctorId)?.name},{label:'Motif',read:a=>a.reason},{label:'Statut',read:a=><Badge>{a.status}</Badge>},{label:'Actions',read:a=>allowedEdit&&<button className="link-action" onClick={()=>setParams({edit:a.id})}>Modifier</button>}]} />:
    <div className="calendar-scroll"><div className={view==='Mois'?'month-grid':'calendar-grid '+(view==='Jour'?'day-grid':'')} style={{gridTemplateColumns:view==='Mois'?'repeat(7,minmax(115px,1fr))':'64px repeat('+dates.length+',minmax(119px,1fr))'}}>
    {view!=='Mois'&&<><div className="calendar-head"><Clock3 size={16}/></div>{dates.map(d=><div key={d} className={'calendar-head '+(d===today()?'current':'')}><small>{longDate(d).split(' ')[0]}</small><strong>{Number(d.slice(8))}</strong></div>)}</>}
    {view==='Mois'?dates.map(d=><div className={'month-cell '+(d===today()?'current':'')} key={d} onDragOver={e=>e.preventDefault()} onDrop={e=>drop(e,d)}><button aria-label={'Ajouter le '+formatDate(d)} onClick={()=>clickSlot(d,tenant?.start||'09:00')}>{Number(d.slice(8))}</button>{appointments.filter(a=>a.date===d).map(a=><button className="month-event" title={name(a.patientId)} key={a.id} draggable={allowedEdit} onDragStart={e=>e.dataTransfer.setData('text/plain',a.id)} onClick={()=>allowedEdit&&setParams({edit:a.id})}>{a.time} {name(a.patientId)}</button>)}</div>):hours.map(h=><div className="calendar-row" key={h}><div className="calendar-hour">{h}</div>{dates.map(d=><div className="calendar-cell" key={d} onDragOver={e=>e.preventDefault()} onDrop={e=>drop(e,d,h)}><button className="add-slot" aria-label={'Ajouter le '+formatDate(d)+' à '+h} onClick={()=>clickSlot(d,h)}><Plus size={13}/></button>{appointments.filter(a=>a.date===d&&minutes(a.time)>=minutes(h)&&minutes(a.time)<minutes(h)+60).map(a=><button className={'calendar-event event-'+statuses.indexOf(a.status)} key={a.id} draggable={allowedEdit} onDragStart={e=>e.dataTransfer.setData('text/plain',a.id)} onClick={()=>allowedEdit&&setParams({edit:a.id})}><strong>{a.time} · {name(a.patientId)}</strong><small>{a.reason}</small>{a.request&&<small>Demande · {a.request}</small>}</button>)}</div>)}</div>)}
    </div></div>}
  </section>
  {(slot||params.has('new')&&allowed('appointments','create')||item&&allowedEdit)&&<AppointmentEditor item={item} defaults={{date:active,patientId:params.get('patient')||patients[0]?.id,...slot}} onClose={()=>{setSlot(undefined);setParams({})}}/>}
  {manage&&<Modal title={manage==='availability'?'Disponibilités et congés':'Liste d’attente'} onClose={()=>setManage('')} drawer>
    {manage==='availability'?<><DataTable rows={list('availability')} columns={[{label:'Médecin',read:v=>staff.find(u=>u.id===v.doctorId)?.name},{label:'Date',read:v=>formatDate(v.date)},{label:'Disponibilité',read:v=>v.closed?'Congé':v.start+' – '+v.end}]} />{allowed('availability','create')&&<DataForm fields={[{key:'doctorId',label:'Médecin',type:'select',required:true,options:staff.map(u=>({label:u.name,value:u.id}))},{key:'date',label:'Date',type:'date',required:true},{key:'start',label:'Début',type:'time',required:true},{key:'end',label:'Fin',type:'time',required:true},{key:'closed',label:'Jour de congé',type:'checkbox'}]} initial={{date:active,start:tenant?.start||'08:00',end:tenant?.end||'18:00'}} onSubmit={async v=>{await saveRow('availability',v as never);notify('Disponibilité enregistrée')}}/>}</>:<><DataTable rows={list('waitlist')} columns={[{label:'Patient',read:v=>name(v.patientId)},{label:'Date',read:v=>formatDate(v.date)},{label:'Motif',read:v=>v.reason}]} />{allowed('waitlist','create')&&<DataForm fields={[{key:'patientId',label:'Patient',type:'select',required:true,options:patients.map(p=>({label:p.name,value:p.id}))},{key:'doctorId',label:'Médecin',type:'select',required:true,options:staff.map(u=>({label:u.name,value:u.id}))},{key:'date',label:'Date souhaitée',type:'date',required:true},{key:'reason',label:'Motif',required:true}]} initial={{date:active}} onSubmit={async v=>{await saveRow('waitlist',v as never);notify('Patient ajouté à la liste d’attente')}}/>}</>}
  </Modal>}
  </>
}
