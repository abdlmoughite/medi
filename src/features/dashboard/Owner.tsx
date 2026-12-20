import {useEffect,useState} from 'react'
import {Link,useNavigate,useSearchParams} from 'react-router-dom'
import {Badge,ButtonLink,DataTable,TextSearch,Title,matches,perform} from '../../components/ui'
import {useCabinet} from '../../hooks/useCabinet'
import {comparisons,displayTime,followUps,forecast,saveGoal} from '../../services/owner'
import {saveAppointment} from '../../services/mockApi'
import {formatDuration} from '../../services/consultationTime'
import {doctors,stats} from '../../services/selectors'
import {formatDate,localClock,money,today} from '../../utils/format'

const sections=['Activité','Suivi des patients','Finances privées','Journal du personnel']
const duration=(ms?:number)=>ms==null?'—':formatDuration(ms)
export default function Owner(){
  const {data,user,tenant,list}=useCabinet(),navigate=useNavigate()
  const [params,setParams]=useSearchParams(),tab=Number(params.get('tab')||0)
  const [doctor,setDoctor]=useState(user!.id),[now,setNow]=useState(()=>new Date()),[query,setQuery]=useState('')
  const [goal,setGoal]=useState(String(tenant?.monthlyGoal??0))
  useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),15000);return ()=>clearInterval(timer)},[])
  const date=today(now),patients=list('patients'),appointments=list('appointments')
  const name=(id:string)=>patients.find(p=>p.id===id)?.name||'Patient'
  const periods=comparisons(data,user!,date),[daily,,monthly]=periods
  const plan=forecast(appointments,doctor,now),current=plan.running[0]
  const reminders=followUps(data,user!,date),controls=reminders.filter(p=>p.control)
  const byAct=new Map<string,number>()
  for(const p of monthly.payments){
    const label=list('invoices').find(i=>i.id===p.invoiceId)?.label||'Autre'
    byAct.set(label,(byAct.get(label)||0)+(p.refund?-p.amount:p.amount))
  }
  const target=tenant?.monthlyGoal||0
  const entries=list('audit').map(a=>{
    const appt=appointments.find(v=>v.id===a.target),payment=list('payments').find(v=>v.id===a.target)
    const invoice=list('invoices').find(i=>i.id===payment?.invoiceId||i.id===a.target)
    const detail=appt?name(appt.patientId):invoice?invoice.number+' · '+name(invoice.patientId):list('users').find(u=>u.id===a.target)?.email||patients.find(p=>p.id===a.target)?.name||a.target
    return {...a,detail:[detail,a.detail].filter(Boolean).join(' · ')}
  })
  async function start(){
    if(!plan.next)return
    const saved=await perform(()=>saveAppointment({status:'En consultation'},plan.next.id),'Consultation démarrée')
    if(saved)navigate('/consultations?appointment='+saved.id)
  }
  return <div className="owner-view stack">
    <Title title="Espace propriétaire" description={tenant?.name+' · '+formatDate(date)} actions={<ButtonLink to="/waiting-room">Salle d’attente</ButtonLink>}/>
    <div className="card tabs">{sections.map((label,i)=><button key={label} className={tab===i?'selected':''} onClick={()=>setParams({tab:String(i)})}>{label}{i===1&&controls.length>0?' · '+controls.length:''}</button>)}</div>
    {tab===0&&<>
      <section className="card padded stack">
        <div className="card-heading"><div><h2>File du jour</h2><p>Actualisée à {localClock(now)}</p></div>
          <select aria-label="Médecin de la file" value={doctor} onChange={e=>setDoctor(e.target.value)}>{doctors(data,tenant!.id).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
        <div className="owner-numbers">{[['Attente en salle',plan.schedule.filter(a=>a.status==='Patient arrivé').length],['Retard estimé',plan.delay+' min'],['Fin estimée',plan.finish],['Prochain patient',plan.next?name(plan.next.patientId):'—']].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
        <div className="actions">{current?<ButtonLink kind="primary" to={'/consultations?appointment='+current.id}>Consultation rapide · {name(current.patientId)}</ButtonLink>:<button className="btn primary" disabled={!plan.next} onClick={()=>void start()}>Appeler le prochain patient</button>}
        <ButtonLink to="/owner?tab=1">{controls.length} contrôle(s) à suivre</ButtonLink></div>
        <p className="muted">Priorité aux patients arrivés. Estimation selon la moyenne du patient ou la durée réservée. Le retard correspond au prochain passage.</p>
        <DataTable rows={plan.schedule} columns={[{label:'Patient',read:a=><Link to={'/patients/'+a.patientId}>{name(a.patientId)}</Link>},{label:'État',read:a=><Badge>{a.status}</Badge>},{label:'Prévu',read:a=>a.time},{label:'Passage',read:a=>displayTime(a.start)},{label:'Retard',read:a=>a.delay+' min'},{label:'Fin estimée',read:a=>displayTime(a.end)}]}/>
      </section>
      <section className="card padded stack"><h2>Activité du cabinet</h2><DataTable rows={periods} columns={[{label:'Période',read:p=>p.id},{label:'Visites terminées',read:p=>p.count},{label:'Durée moyenne',read:p=>duration(p.duration)},{label:'Attente moyenne',read:p=>duration(p.wait)},{label:'Patients / heure',read:p=>p.rate?.toFixed(1)??'—'}]}/>
      <p className="muted">Les moyennes utilisent les horaires enregistrés. Le débit est calculé par heure de consultation chronométrée.</p></section>
    </>}
    {tab===1&&<section className="card padded stack"><h2>Contrôles et patients à revoir</h2><p className="muted">Dernier contrôle prescrit en retard ou dans les 7 jours, et patients sans visite depuis au moins 90 jours.</p>
      <DataTable rows={reminders} columns={[{label:'Patient',read:p=><Link to={'/patients/'+p.id}>{p.name}</Link>},{label:'Téléphone',read:p=><a href={'tel:'+p.phone}>{p.phone}</a>},{label:'Dernière visite',read:p=>formatDate(p.last||'')},{label:'Suivi',read:p=><div className="actions">{p.control&&<Badge tone={p.control<date?'rose':'amber'}>Contrôle · {formatDate(p.control)}</Badge>}{p.inactive&&<Badge>90 jours ou plus</Badge>}</div>},{label:'Action',read:p=><ButtonLink to={'/appointments?new=1&patient='+p.id}>Planifier</ButtonLink>}]}/></section>}
    {tab===2&&<>
      <section className="card padded stack"><div className="card-heading"><h2>Résultats du cabinet</h2><ButtonLink to="/cash">Clôturer la caisse</ButtonLink></div>
      <div className="owner-numbers">{[['Net du jour',daily.net],['Net du mois',monthly.net],['Impayés cumulés',stats(data,user,'0000-01-01',date).outstanding]].map(([label,n])=><div key={label}><small>{label}</small><strong>{money(Number(n))}</strong></div>)}</div>
      <DataTable rows={periods} columns={[{label:'Période',read:p=>p.id},{label:'Encaissements nets',read:p=>money(p.revenue)},{label:'Dépenses',read:p=>money(p.costs)},{label:'Résultat net',read:p=>money(p.net)},{label:'Net / h mesurée',read:p=>p.hours?money(p.net/p.hours):'—'}]}/>
      <p className="muted">Résultat estimé sur les encaissements moins remboursements et dépenses enregistrées. Le ratio horaire utilise uniquement les heures chronométrées.</p></section>
      <section className="card padded stack"><h2>Objectif mensuel d’encaissements</h2>
      <form className="actions" onSubmit={e=>{e.preventDefault();void perform(()=>saveGoal(Number(goal)),'Objectif enregistré')}}><label className="field">Objectif (MAD)<input required type="number" min="0" step="0.01" value={goal} onChange={e=>setGoal(e.target.value)}/></label><button className="btn primary">Enregistrer</button></form>
      {target>0&&<><progress max={target} value={Math.max(0,monthly.revenue)}/><strong>{money(monthly.revenue)} / {money(target)} · {Math.round(monthly.revenue/target*100)} %</strong></>}
      <h2>Chiffre d’affaires encaissé par acte ce mois</h2><DataTable rows={Array.from(byAct,([id,value])=>({id,value}))} columns={[{label:'Acte facturé',read:a=>a.id},{label:'Montant',read:a=>money(a.value)}]}/></section>
      <section className="card padded stack"><h2>Écarts de caisse</h2><DataTable rows={list('closings')} columns={[{label:'Date',read:c=>formatDate(c.date)},{label:'Attendu',read:c=>money(c.amount)},{label:'Compté',read:c=>c.counted==null?'—':money(c.counted)},{label:'Écart',read:c=>c.counted==null?'—':money(c.counted-c.amount)},{label:'Justification',read:c=>c.explanation||'—'}]}/></section>
    </>}
    {tab===3&&<section className="card padded stack"><div className="card-heading"><h2>Historique des actions</h2><ButtonLink to="/staff">Gérer les permissions</ButtonLink></div>
    <TextSearch value={query} onChange={setQuery} placeholder="Auteur, patient, facture ou action…"/>
    <DataTable rows={entries.filter(a=>matches(query,a.actor,a.action,a.detail))} columns={[{label:'Heure du cabinet',read:a=>new Date(a.date).toLocaleString('fr-FR',{timeZone:'Africa/Casablanca'})},{label:'Auteur',read:a=>a.actor},{label:'Action',read:a=>a.action},{label:'Détail',read:a=>a.detail}]}/></section>}
  </div>
}
