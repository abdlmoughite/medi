import {useState} from 'react'
import {Download,Printer} from 'lucide-react'
import {PieChart,Pie,Cell,BarChart,Bar,ResponsiveContainer,XAxis,YAxis,Tooltip} from 'recharts'
import {DataTable,Title,perform} from '../../components/ui'
import {useCabinet} from '../../hooks/useCabinet'
import {exportExcel,exportPDF} from '../../lib/export'
import {periods,periodRange,series,stats,type Period} from '../../services/selectors'
import {day,formatDate,money,today} from '../../utils/format'
import {methods,statuses} from '../../types'
const colors=['#3878f5','#65b6ff','#7b65e8','#17a896','#efb35b','#ed7293','#7e92b7']
export default function Analytics({reports=false}:{reports?:boolean}){
  const {data,user,list,allowed}=useCabinet(),[period,setPeriod]=useState<Period>('30 derniers jours'),[custom,setCustom]=useState(false),[from,setFrom]=useState(day(today(),-29)),[to,setTo]=useState(today()),[category,setCategory]=useState('Activité du cabinet')
  const [start,end]=custom?[from,to]:periodRange(period)
  const summary=stats(data,user,start,end),duration=Math.max(1,Math.floor((Date.parse(end)-Date.parse(start))/86400000)+1)
  const prior=stats(data,user,day(start,-Math.min(duration,3650)),day(start,-1))
  const types=[
    {label:'Activité du cabinet',records:[['Rendez-vous',summary.appts.length,prior.appts.length],['Patients reçus',summary.seen,prior.seen],['Nouveaux patients',summary.patients.length,prior.patients.length],['Consultations finalisées',summary.visits.length,prior.visits.length],['Annulations',summary.cancelled,prior.cancelled]]},
    ...(allowed('owner')?[{label:'Finances',records:[['Recettes',summary.revenue,prior.revenue],['Dépenses',summary.costs,prior.costs],['Solde impayé',summary.outstanding,prior.outstanding],['Résultat estimé',summary.net,prior.net]]}]:[]),
    ...(allowed('users','manage')?[{label:'Personnel',records:list('users').filter(u=>u.role!=='PATIENT').map(u=>[u.name,summary.appts.filter(a=>a.doctorId===u.id).length,prior.appts.filter(a=>a.doctorId===u.id).length])}]:[]),
    ...(allowed('stock')?[{label:'Stock',records:list('stock').map(i=>[i.title,i.quantity,i.minimum])}]:[])
  ]
  const selected=types.find(t=>t.label===category)||types[0]
  const report={title:(reports?'Rapport · ':'Statistiques · ')+selected.label,headers:['Indicateur',category==='Stock'?'Quantité':'Période actuelle',category==='Stock'?'Seuil':'Période précédente'],rows:selected.records}
  const dateLabel=formatDate(start)+' – '+formatDate(end)
  const graph=custom?Array.from({length:Math.min(31,duration)},(_,i)=>{const date=day(start,i*Math.ceil(duration/31)),current=stats(data,user,date,day(date,Math.max(0,Math.ceil(duration/31)-1))>end?end:day(date,Math.max(0,Math.ceil(duration/31)-1)));return {name:formatDate(date).slice(0,5),Consultations:current.visits.length,'Rendez-vous':current.appts.length,Revenus:current.revenue,Patients:current.patients.length}}):series(data,user,period)
  const dist=statuses.map(name=>({name,value:summary.appts.filter(a=>a.status===name).length})).filter(i=>i.value)
  const pay=methods.map(name=>({name,value:summary.payments.filter(p=>p.method===name).reduce((sum,p)=>sum+p.amount*(p.refund?-1:1),0)})).filter(i=>i.value>0)
  return <div className="analytics print-sheet"><Title title={reports?'Rapports':'Statistiques'} description="Analysez l’activité et comparez les périodes à partir des données du cabinet." actions={<>{allowed('analytics','export')&&<><button className="btn secondary" onClick={()=>void perform(()=>exportExcel(report),'Excel téléchargé')}><Download size={16}/>Excel</button><button className="btn secondary" onClick={()=>void perform(()=>exportPDF(report),'PDF téléchargé')}><Download size={16}/>PDF</button></>}<button className="btn primary" onClick={()=>window.print()}><Printer size={16}/>Imprimer</button></>}/>
  <div className="card toolbar"><select value={category} aria-label="Rapport" onChange={e=>setCategory(e.target.value)}>{types.map(t=><option key={t.label}>{t.label}</option>)}</select><select value={custom?'custom':period} aria-label="Période" onChange={e=>{setCustom(e.target.value==='custom');if(e.target.value!=='custom')setPeriod(e.target.value as Period)}}>{periods.map(p=><option key={p}>{p}</option>)}<option value="custom">Personnalisée</option></select>{custom&&<><input aria-label="Début" type="date" value={from} max={to} onChange={e=>{if(e.target.value)setFrom(e.target.value)}}/><input aria-label="Fin" type="date" min={from} value={to} onChange={e=>{if(e.target.value)setTo(e.target.value)}}/></>}<span className="muted">{dateLabel}</span></div>
  {!reports&&<div className="analytics-grid section-gap"><section className="card padded"><h2>Évolution et fréquentation</h2><div className="chart-body"><ResponsiveContainer width="100%" height="100%"><BarChart data={graph} margin={{left:-20}}><XAxis dataKey="name" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/><Tooltip/><Bar dataKey="Rendez-vous" fill={colors[0]} radius={[4,4,0,0]}/><Bar dataKey="Consultations" fill={colors[2]} radius={[4,4,0,0]}/><Bar dataKey="Patients" fill={colors[3]} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div></section>
  <PiePanel title="Rendez-vous par statut" data={dist}/><PiePanel title="Nouveaux patients et patients existants" data={[{name:'Nouveaux dossiers',value:summary.patients.length},{name:'Patients reçus avec dossier antérieur',value:new Set(summary.appts.filter(a=>['Patient arrivé','En consultation','Terminé'].includes(a.status)&&!summary.patients.some(p=>p.id===a.patientId)).map(a=>a.patientId)).size}]}/>
  {allowed('owner')&&<><PiePanel title="Encaissements par moyen de paiement" data={pay}/><section className="card padded"><h2>Évolution des revenus</h2><div className="chart-body"><ResponsiveContainer width="100%" height="100%"><BarChart data={graph}><XAxis dataKey="name" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/><Tooltip formatter={value=>money(Number(value))}/><Bar dataKey="Revenus" fill={colors[2]} radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></section></>}</div>}
  <section className="card section-gap"><div className="card-heading"><div><h2>{selected.label}</h2><p>{dateLabel}</p></div></div><DataTable rows={selected.records.map(([label,current,previous],i)=>({id:String(i),label:String(label),current:Number(current),previous:Number(previous)}))} columns={[{label:'Indicateur',read:r=>r.label},{label:report.headers[1],read:r=>category==='Finances'?money(r.current):r.current},{label:report.headers[2],read:r=>category==='Finances'?money(r.previous):r.previous},{label:'Écart',read:r=>category==='Finances'?money(r.current-r.previous):r.current-r.previous}]}/></section></div>
}
function PiePanel({title,data}:{title:string;data:{name:string;value:number}[]}){
  return <section className="card padded"><h2>{title}</h2><div className="pie-body"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>{data.map((p,i)=><Cell fill={colors[i%colors.length]} key={p.name}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></div><div className="legend">{data.map((entry,i)=><span key={entry.name}><i style={{background:colors[i%colors.length]}}/>{entry.name}</span>)}</div></section>
}
