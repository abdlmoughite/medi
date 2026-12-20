import {useState} from 'react'
import {Activity,ArrowDownRight,ArrowRight,ArrowUpRight,Bell,CalendarDays,CalendarPlus,ChartNoAxesCombined,CheckCircle2,ChevronDown,Clock3,FileText,Plus,Receipt,Sparkles,Stethoscope,UserPlus,Users,Wallet} from 'lucide-react'
import {Link} from 'react-router-dom'
import {Area,AreaChart,Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import {motion} from 'framer-motion'
import {Avatar,Badge,ButtonLink,DataTable,Empty,Title} from '../../components/ui'
import {followUps} from '../../services/owner'
import {useCabinet} from '../../hooks/useCabinet'
import {useTranslate} from '../../locales'
import {insights,periodRange,periods,series,stats,type Period} from '../../services/selectors'
import {formatDate,longDate,money,today} from '../../utils/format'
import {methods,statuses,type Appointment} from '../../types'
function ControlNotice(){
  const {data,user}=useCabinet()
  const count=followUps(data,user!).filter(p=>p.control).length
  return count?<Link className="info-box inline" to="/owner?tab=1"><Bell size={15}/>{count} contrôle(s) en retard ou dans les 7 jours · Voir les patients</Link>:null
}
export default function Dashboard(){
  const {data,user,tenant,list,allowed}=useCabinet(),tr=useTranslate()
  const [period,setPeriod]=useState<Period>('7 derniers jours')
  const [metric,setMetric]=useState<'Consultations'|'Revenus'>('Consultations')
  const date=today(), overview=insights(data,user), {daily,monthly}=overview
  const range=periodRange(period),filtered=stats(data,user,...range)
  const patients=list('patients'),users=list('users')
  const appointments=daily.appts.slice().sort((a,b)=>a.time.localeCompare(b.time))
  const previous=stats(data,user,...periodRange('Aujourd’hui',today(new Date(Date.now()-86400000))))
  const liveVisits=daily.visits.length||daily.appts.filter(a=>a.status==='Terminé').length
  const metrics=[
    {title:'Rendez-vous du jour',value:daily.appts.length,icon:CalendarDays,color:'blue',context:'vs. hier',diff:daily.appts.length-previous.appts.length,link:'/appointments',show:allowed('appointments')},
    {title:'Patients reçus',value:daily.seen,icon:Users,color:'teal',context:'vs. hier',diff:daily.seen-previous.seen,link:'/patients',show:allowed('patients')},
    {title:'En salle d’attente',value:daily.waiting,icon:Clock3,color:'amber',context:daily.waiting?'En attente de consultation':'Salle disponible',link:'/waiting-room',show:allowed('appointments')},
    {title:'Chiffre d’affaires',value:money(monthly.revenue),icon:Wallet,color:'violet',context:'Encaissé ce mois',link:'/billing',show:allowed('owner')},
  ].filter(k=>k.show)
  const chartData=series(data,user,period)
  const activity=list('notices').slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4)
  const details=[
    {label:'Consultations terminées',value:liveVisits,show:allowed('appointments')},
    {label:'Nouveaux patients',value:filtered.patients.length,show:allowed('patients')},
    {label:'Rendez-vous annulés',value:filtered.cancelled,show:allowed('appointments')},
    {label:'Factures impayées',value:monthly.unpaid.length,show:allowed('owner')},
    {label:'Dépenses du mois',value:money(monthly.costs),show:allowed('expenses')},
    {label:'Revenu net estimé',value:money(monthly.net),show:allowed('owner')}
  ].filter(k=>k.show)
  const groups=[
    {title:'Rendez-vous par statut',values:statuses.map(name=>({name,value:filtered.appts.filter(a=>a.status===name).length})),show:allowed('appointments')},
    {title:'Patients et fréquentation par date',values:chartData.map(v=>({name:v.name,value:v['Rendez-vous'],'Nouveaux dossiers':v.Patients})),show:allowed('appointments')},
    {title:'Moyens de paiement',values:methods.map(name=>({name,value:filtered.payments.filter(p=>p.method===name).reduce((sum,p)=>sum+p.amount*(p.refund?-1:1),0)})),show:allowed('owner')}
  ].filter(k=>k.show)
  return <motion.div className="dashboard" initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} transition={{duration:.24}}>
    <Title eyebrow={<><CalendarDays size={15}/><span>{longDate(date)}</span></>} title={tr('Bonjour')+', '+(user?.role==='CABINET_OWNER'||user?.role==='DOCTOR'?user.name.replace(/^Dr\s+/,'Dr. ').split(' ').slice(0,2).join(' '):user?.name.split(' ')[0]||'')+' !'} description="Voici ce qui se passe dans votre cabinet aujourd’hui." actions={<>{allowed('owner')&&<ButtonLink to="/owner"><Stethoscope size={16}/>Espace propriétaire</ButtonLink>}{allowed('analytics')&&<ButtonLink to="/reports"><FileText size={16}/>Rapports</ButtonLink>}{allowed('appointments','create')&&<ButtonLink kind="primary" to="/appointments?new=1"><Plus size={18}/>{tr('Nouveau rendez-vous')}</ButtonLink>}</>}/>
    {user?.role==='CABINET_OWNER'&&<ControlNotice/>}
    <div className="section-heading overview-heading"><div><h2>{tr('Vue d’ensemble')}</h2><p>{tenant?.name} · Indicateurs d’activité</p></div><label className="period-picker"><CalendarDays size={15}/><select aria-label="Période du tableau de bord" value={period} onChange={e=>setPeriod(e.target.value as Period)}>{periods.map(value=><option key={value}>{value}</option>)}</select><ChevronDown size={14}/></label></div>
    <div className="kpi-grid">{metrics.map(k=><Link className="card kpi" key={k.title} to={k.link}><div className="kpi-top"><span className={'metric-icon soft-'+k.color}><k.icon size={20}/></span><ArrowUpRight className="metric-link" size={17}/></div><div className="kpi-label">{tr(k.title)}</div><div className="kpi-value">{k.value}</div><div className="kpi-caption">{k.diff!==undefined&&<span className={'trend '+(k.diff<0?'negative':'')}>{k.diff<0?<ArrowDownRight size={12}/>:<ArrowUpRight size={12}/>} {k.diff>=0?'+':''}{k.diff}</span>}{k.context}</div></Link>)}</div>
    <div className="dashboard-middle">
      <section className="card chart-card"><div className="card-heading"><div><h2>{tr('Activité du cabinet')}</h2><p>Évolution sur la période sélectionnée</p></div><div className="segmented"><button className={metric==='Consultations'?'selected':''} onClick={()=>setMetric('Consultations')}>Consultations</button>{allowed('owner')&&<button className={metric==='Revenus'?'selected':''} onClick={()=>setMetric('Revenus')}>Revenus</button>}</div></div>
        <div className="chart-meta"><span><i/>{metric}</span><strong>{metric==='Consultations'?(filtered.visits.length||filtered.appts.filter(a=>a.status==='Terminé').length):money(filtered.revenue)}</strong></div>
        <div className="chart-body"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{top:10,left:-25,right:10,bottom:0}}><defs><linearGradient id="activity-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5184ff" stopOpacity={.24}/><stop offset="100%" stopColor="#5184ff" stopOpacity={.01}/></linearGradient></defs><CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4"/><XAxis dataKey="name" stroke="var(--muted)" tickLine={false} axisLine={false} tick={{fontSize:11}} tickMargin={10}/><YAxis stroke="var(--muted)" tickLine={false} axisLine={false} tick={{fontSize:11}} allowDecimals={false}/><Tooltip contentStyle={{background:'var(--surface)',border:'1px solid var(--line)',borderRadius:10}}/><Area type="monotone" dataKey={metric} stroke="#3472f4" strokeWidth={3} fill="url(#activity-fill)" activeDot={{r:6,strokeWidth:2}} isAnimationActive={false}/></AreaChart></ResponsiveContainer></div>
      </section>
      {allowed('ai')?<section className="ai-overview"><div className="ai-orbit"/><div className="ai-card-top"><span className="ai-symbol"><Sparkles size={23}/></span><Badge tone="violet">MEDI AI</Badge></div><h2>{tr('Résumé intelligent')}</h2><p>Votre activité du jour en un coup d’œil.</p><div className="ai-summary"><div><CheckCircle2 size={16}/><span><strong>{liveVisits}</strong> consultation{liveVisits!==1?'s':''} terminée{liveVisits!==1?'s':''}</span></div><div><CalendarDays size={16}/><span><strong>{overview.pending}</strong> rendez-vous à confirmer</span></div>{allowed('owner')&&<div><Receipt size={16}/><span><strong>{monthly.unpaid.length}</strong> facture{monthly.unpaid.length!==1?'s':''} impayée{monthly.unpaid.length!==1?'s':''} ce mois</span></div>}</div><Link className="ai-cta" to="/assistant"><Sparkles size={15}/>Ouvrir l’assistant<ArrowRight size={16}/></Link></section>:<section className="card chart-card"><div className="card-heading"><div><h2>Indicateurs du mois</h2><p>Activité enregistrée</p></div></div><div className="simple-list"><p>Rendez-vous <strong>{monthly.appts.length}</strong></p><p>Consultations <strong>{monthly.visits.length}</strong></p><p>Total encaissé <strong>{money(monthly.revenue)}</strong></p><p>Dépenses <strong>{money(monthly.costs)}</strong></p></div></section>}
    </div>
    <div className="dashboard-middle lower">
      <section className="card appointments-card"><div className="card-heading"><div><h2>Rendez-vous du jour</h2><p>{appointments.length} rendez-vous programmés</p></div>{allowed('appointments')&&<Link className="link-action" to="/appointments">Voir l’agenda <ArrowRight size={15}/></Link>}</div>
      {appointments.length?<DataTable<Appointment> pageSize={5} rows={appointments} columns={[{label:'Patient',read:a=>{const full=patients.find(p=>p.id===a.patientId)?.name||'Patient';return <Link to={allowed('patients')?'/patients/'+a.patientId:'/appointments?edit='+a.id} className="person"><Avatar name={full} index={a.time.localeCompare('10:00')+2} size={31}/><strong>{full}</strong></Link>}},{label:'Heure',read:a=><span className="inline"><Clock3 size={13}/>{a.time}</span>},{label:'Motif',read:a=><span title={users.find(u=>u.id===a.doctorId)?.name}>{a.reason}</span>},{label:'Statut',read:a=><Badge>{a.status}</Badge>}]} />:<Empty title="Aucun rendez-vous aujourd’hui" message="Les prochains rendez-vous apparaîtront dans l’agenda."/>}</section>
      <section className="card activity-card"><div className="card-heading"><div><h2>Activité récente</h2><p>Les dernières mises à jour</p></div>{allowed('notices')&&<Link className="icon-button" aria-label="Voir les notifications" to="/notifications"><Bell size={17}/></Link>}</div>{activity.length?<div className="activity-list">{activity.map((n,i)=>{const Icon=[CalendarDays,Activity,Receipt,UserPlus][i%4];return <Link to="/notifications" key={n.id} className="activity-item"><span className={'metric-icon soft-'+['blue','teal','violet','amber'][i%4]}><Icon size={16}/></span><div><strong>{n.title}</strong><small>{n.date===date?'Aujourd’hui':formatDate(n.date)} · {n.category}</small></div>{!n.read&&<i/>}</Link>})}</div>:<Empty title="Aucune activité récente" message="Les notifications du cabinet apparaîtront ici."/>}</section>
    </div>
    <div className="section-heading quick"><div><h2>Actions rapides</h2><p>Accédez aux opérations courantes du cabinet.</p></div></div><div className="quick-grid">{[{icon:UserPlus,label:'Ajouter un patient',to:'/patients?new=1',show:allowed('patients','create')},{icon:CalendarPlus,label:'Planifier un rendez-vous',to:'/appointments?new=1',show:allowed('appointments','create')},{icon:Stethoscope,label:'Nouvelle consultation',to:'/consultations?new=1',show:allowed('consultations','create')},{icon:ChartNoAxesCombined,label:'Ouvrir les statistiques',to:'/analytics',show:allowed('analytics')}].filter(a=>a.show).map(a=><Link className="card quick-item" to={a.to} key={a.label}><a.icon size={21}/>{a.label}<ArrowRight size={16}/></Link>)}</div>
    <div className="section-heading quick"><div><h2>Indicateurs détaillés</h2><p>Statistiques de la période et bilan du mois.</p></div></div>
    <div className="stat-strip">{details.map(item=><div className="card" key={item.label}><small>{item.label}</small><strong>{item.value}</strong></div>)}</div>
    <div className="analytics-grid">{groups.map(group=><section className="card padded" key={group.title}><h2>{group.title}</h2><div className="chart-body"><ResponsiveContainer width="100%" height="100%"><BarChart data={group.values} margin={{left:-17}}><CartesianGrid stroke="var(--line)" vertical={false}/><XAxis dataKey="name" tick={{fontSize:9}}/><YAxis tick={{fontSize:10}}/><Tooltip contentStyle={{background:'var(--surface)',border:'1px solid var(--line)',borderRadius:9}}/><Bar dataKey="value" name={group.title==='Moyens de paiement'?'Montant MAD':'Total'} fill="#467cf1" radius={[5,5,0,0]}/>{group.title==='Patients et fréquentation par date'&&<Bar dataKey="Nouveaux dossiers" fill="#32ae9c" radius={[5,5,0,0]}/>}</BarChart></ResponsiveContainer></div></section>)}</div>
  </motion.div>
}
