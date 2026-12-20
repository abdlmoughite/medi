import {useState} from 'react'
import {useParams} from 'react-router-dom'
import {Building2,CalendarCheck,Clock3,MapPin} from 'lucide-react'
import {ButtonLink,DataForm,Empty,Title,notify} from '../../components/ui'
import {PublicHeader} from '../auth/Public'
import {publicBook,publicClinic,publicSlots} from '../../services/mockApi'
import {useWorkspace} from '../../stores/workspace'
import {day,formatDate,today} from '../../utils/format'
import type {Appointment} from '../../types'
export default function Booking(){
  const {slug=''}=useParams()
  useWorkspace(s=>s.data)
  const clinic=publicClinic(slug),[doctor,setDoctor]=useState(''),[date,setDate]=useState(()=>publicSlots(slug,clinic?.doctors[0]?.id||'',today()).length?today():day(today(),1)),[saved,setSaved]=useState<Appointment>()
  const id=doctor||clinic?.doctors[0]?.id||'',slots=publicSlots(slug,id,date)
  return <div className="public-site"><PublicHeader/><main className="public-width booking-page">{!clinic?<div className="card"><Empty title="Cabinet indisponible" message="Vérifiez le lien de réservation." action={<ButtonLink to="/accueil">Accueil MEDI</ButtonLink>}/></div>:<>
  <Title title={clinic.name} description={clinic.specialty+' · '+clinic.city}/>
  <div className="booking-grid"><section className="card padded booking-info">{clinic.logo?<img className="clinic-logo" src={clinic.logo} alt={'Logo '+clinic.name}/>:<span className="metric-icon soft-blue"><Building2 size={24}/></span>}<h2>Informations du cabinet</h2><p className="inline"><MapPin size={16}/>{clinic.address} · {clinic.city}</p><p className="inline"><Clock3 size={16}/>{clinic.start} – {clinic.end}</p><h3>Médecins</h3>{clinic.doctors.map(d=><p key={d.id}>{d.name}</p>)}<h3>Services proposés</h3>{(clinic.services.length?clinic.services:['Consultation générale']).map(s=><p key={s}>{s}</p>)}</section>
  <section className="card padded">{saved?<div className="stack"><span className="metric-icon soft-teal"><CalendarCheck size={23}/></span><h2>Réservation enregistrée</h2><p>{formatDate(saved.date)} à {saved.time} · {clinic.doctors.find(d=>d.id===saved.doctorId)?.name}</p><p>Le cabinet retrouve votre demande dans son agenda.</p><button className="btn secondary" onClick={()=>setSaved(undefined)}>Faire une autre réservation</button></div>:<><h2>Réserver un rendez-vous</h2><div className="form-grid section-gap"><label className="field"><span>Médecin</span><select value={id} onChange={e=>setDoctor(e.target.value)}>{clinic.doctors.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label className="field"><span>Date</span><input type="date" min={today()} value={date} onChange={e=>setDate(e.target.value)}/></label></div>
  {slots.length?<DataForm fields={[{key:'time',label:'Créneau disponible',type:'select',required:true,options:slots},{key:'reason',label:'Service',type:'select',required:true,options:clinic.services.length?clinic.services:['Consultation générale']},{key:'name',label:'Nom complet',required:true,wide:true},{key:'phone',label:'Téléphone',type:'tel',required:true},{key:'email',label:'Email',type:'email',required:true}]} initial={{reason:clinic.services[0]||'Consultation générale'}} label="Confirmer la réservation" onSubmit={async v=>{const result=await publicBook(slug,{doctorId:id,date,time:String(v.time),name:String(v.name),phone:String(v.phone),email:String(v.email),reason:String(v.reason)});setSaved(result);notify('Réservation enregistrée')}}/>:<Empty title="Aucun créneau disponible" message="Choisissez une autre date ou un autre médecin."/>}</>}</section></div></>}</main></div>
}
