import {useEffect,useRef,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {ArrowRight,AudioLines,BarChart3,CalendarDays,Check,Copy,Download,FileText,MessageSquare,MoreHorizontal,Paperclip,Plus,RotateCcw,Send,Sparkles,Trash2} from 'lucide-react'
import {motion} from 'framer-motion'
import {Bar,BarChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import {Badge,Confirm,DataForm,Empty,IconButton,Modal,Title,notify,perform,type Field} from '../../components/ui'
import {useCabinet} from '../../hooks/useCabinet'
import {answer,executeProposal,functions} from '../../services/assistant'
import {removeChat,saveChat} from '../../services/mockApi'
import {formatDate,money,uid} from '../../utils/format'
import {insights} from '../../services/selectors'
import type {Chat,Message,Proposal,Report} from '../../types'
const ownerQuestions=['شحال ربحت هاد الشهر؟','شكون باقي ماخلصنيش؟','شحال كندوز فالعادة مع كل مريض؟','شكون خاصو يرجع يدير contrôle؟','فوقاش غنسالي اليوم تقريباً؟'].map(prompt=>({prompt,title:prompt,icon:Sparkles}))
const suggestions=[{title:'Résumer mon activité du jour',prompt:'Donne-moi un résumé de mon activité aujourd’hui.',icon:Sparkles},{title:'Voir le planning de demain',prompt:'Quels sont mes rendez-vous de demain ?',icon:CalendarDays},{title:'Générer un rapport mensuel',prompt:'Génère un rapport mensuel.',icon:FileText},{title:'Comparer les encaissements',prompt:'Compare les revenus de ce mois avec le mois précédent.',icon:BarChart3}]
const fieldLabels:Record<string,string>={patientId:'Patient',doctorId:'Médecin',date:'Date',time:'Heure',duration:'Durée',reason:'Motif',name:'Nom complet',status:'Statut',phone:'Téléphone',email:'Email',title:'Titre',due:'Échéance',label:'Acte',price:'Prix (MAD)',body:'Message ou contenu',channel:'Canal'}
export function ReportView({report,download=true}:{report:Report;download?:boolean}){
  const [size,setSize]=useState(8),[sort,setSort]=useState<number>(),[reverse,setReverse]=useState(false)
  const records=sort===undefined?report.rows:[...report.rows].sort((a,b)=>String(a[sort]).localeCompare(String(b[sort]),'fr',{numeric:true})*(reverse?-1:1))
  return <div className="report-view"><div className="report-title"><strong>{report.title}</strong>{download&&<div className="actions"><button className="btn secondary" onClick={()=>void perform(()=>functions.exportReportPDF(report),'PDF téléchargé')}><Download size={14}/>PDF</button><button className="btn secondary" onClick={()=>void perform(()=>functions.exportReportExcel(report),'Excel téléchargé')}>Excel</button></div>}</div>
    {!!report.chart?.length&&<div className="mini-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={report.chart} margin={{left:-24,bottom:8,right:8,top:8}}><XAxis dataKey="name" tick={{fontSize:10}} tickLine={false}/><YAxis tick={{fontSize:10}} tickLine={false}/><Tooltip contentStyle={{background:'var(--surface)',border:'1px solid var(--line)',borderRadius:9}}/><Bar dataKey="value" name="Valeur" fill="#7664e9" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div>}
    {records.length?<><div className="table-scroll"><table><thead><tr>{report.headers.map((h,index)=><th key={h}><button onClick={()=>{setSort(index);setReverse(sort===index?!reverse:false)}}>{h}{sort===index?(reverse?' ↓':' ↑'):''}</button></th>)}</tr></thead><tbody>{records.slice(0,size).map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div>{size<records.length&&<button className="link-action padded" onClick={()=>setSize(size+10)}>Voir plus de lignes</button>}</>:<Empty title="Aucune donnée pour cette période" message=""/>}
  </div>
}
export default function Assistant({embedded=false}:{embedded?:boolean}){
  const {data,user,tenant,list,allowed}=useCabinet(),[params]=useSearchParams()
  const chats=list('chats'),patients=list('patients'),users=list('users')
  const [active,setActive]=useState(''),[entry,setEntry]=useState(''),[busy,setBusy]=useState(false),[file,setFile]=useState(''),[menu,setMenu]=useState(false),[rename,setRename]=useState(false),[deleting,setDeleting]=useState(false),[modify,setModify]=useState<string>(),[pending,setPending]=useState<Message>()
  const [insightPanel,setInsightPanel]=useState(false)
  const bottom=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null),running=useRef(false)
  const chat=chats.find(c=>c.id===active)
  const messages=chat?.messages||[]
  const patient=patients.find(p=>p.id===params.get('patient'))
  const label=(key:string,value:string)=>key==='patientId'?patients.find(p=>p.id===value)?.name||value:key==='doctorId'?users.find(u=>u.id===value)?.name||value:value
  useEffect(()=>{bottom.current?.scrollIntoView({block:'nearest',behavior:'smooth'})},[messages.length,busy,active])
  async function send(text:string,regenerate=false){
    if(!user||!text.trim()||running.current)return
    const previous=regenerate?messages.slice(0,-1):messages
    const message:Message={id:uid(),role:'user',text:text.trim()+(file?'\nPièce jointe simulée · '+file:'')}
    const transcript=regenerate?previous:[...previous,message]
    const thread:Omit<Chat,'id'|'tenantId'>={userId:user.id,title:chat?.title||text.trim().slice(0,54),messages:transcript}
    running.current=true;setBusy(true);setEntry('');setFile('');setPending(regenerate?undefined:message)
    try{
      const result=await answer(text,previous.filter(m=>m.role==='user').map(m=>m.text),patient?.id)
      const updated=await saveChat({...thread,messages:[...transcript,result]},chat?.id)
      setActive(updated.id)
    }catch(err){notify(err instanceof Error?err.message:'Assistant indisponible.',true);setEntry(text)}
    finally{running.current=false;setPending(undefined);setBusy(false)}
  }
  async function update(message:Message,changes:Partial<Message>){
    if(!chat)return
    await saveChat({...chat,messages:messages.map(m=>m.id===message.id?{...m,...changes}:m)},chat.id)
  }
  async function confirm(message:Message){
    if(!message.action||message.status||running.current)return
    running.current=true;setBusy(true)
    try{await executeProposal(message.action);await update(message,{status:'Confirmée'});notify('Action exécutée et enregistrée dans le journal')}
    catch(err){notify(err instanceof Error?err.message:'Action indisponible.',true)}
    finally{running.current=false;setBusy(false)}
  }
  function newChat(){if(busy)return;setActive('');setMenu(false);setEntry('');setFile('')}
  return <>{!embedded&&<Title title="MEDI AI" description="Consultez l’activité du cabinet et préparez vos opérations administratives." actions={<><Badge tone="violet">Assistant IA — Mode démonstration</Badge><button className="btn secondary" onClick={()=>setInsightPanel(true)}><BarChart3 size={16}/>Insights du cabinet</button></>}/>}
    <div className={'assistant card '+(embedded?'embedded':'')}>
      {!embedded&&<aside className="chat-sidebar"><button className="btn primary" onClick={newChat} disabled={busy}><Plus size={17}/>Nouvelle conversation</button><small>Conversations</small>{[...chats].sort((a,b)=>Number(b.messages.length>0)-Number(a.messages.length>0)).map(c=><button className={'chat-history '+(c.id===active?'selected':'')} key={c.id} onClick={()=>{if(!busy){setActive(c.id);setMenu(false)}}}><MessageSquare size={15}/><span>{c.title}</span></button>)}</aside>}
      <div className="chat-main">
        <div className="chat-top"><span className="metric-icon soft-violet"><Sparkles size={20}/></span><div><strong>{chat?.title||'Assistant du cabinet'}</strong><small>{patient?'Dossier administratif · '+patient.name:'Données du cabinet · '+(tenant?.name||'MEDI')}</small></div>{embedded&&<IconButton title="Nouvelle conversation" onClick={newChat}><Plus size={18}/></IconButton>}{chat&&<div className="chat-menu"><IconButton title="Options de conversation" onClick={()=>setMenu(!menu)}><MoreHorizontal size={19}/></IconButton>{menu&&<div className="popover"><button onClick={()=>{setRename(true);setMenu(false)}}>Renommer</button><button onClick={()=>{setDeleting(true);setMenu(false)}}><Trash2 size={15}/>Supprimer</button></div>}</div>}</div>
        <div className="chat-body">
          {!messages.length&&!busy&&<div className="chat-welcome"><span className="ai-symbol"><Sparkles size={29}/></span><h2>Comment puis-je vous aider ?</h2><p>Posez une question sur votre cabinet ou choisissez une suggestion.</p><div className="suggestions">{(allowed('owner')?[...suggestions,...ownerQuestions]:suggestions.slice(0,3)).map(s=><button key={s.title} onClick={()=>void send(s.prompt)}><s.icon size={19}/><span>{s.title}</span><ArrowRight size={15}/></button>)}</div></div>}
          {[...messages,...(pending?[pending]:[])].map((m,i)=><motion.div key={m.id} className={'chat-message '+m.role} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{duration:.22}}>{m.role==='assistant'&&<span className="message-icon"><Sparkles size={17}/></span>}<div className="message-content"><p className="preline">{m.text}</p>{m.report&&<ReportView report={m.report} download={allowed('analytics','export')||allowed('appointments','export')}/>}
          {m.action&&<div className="action-proposal"><strong>{m.action.title}</strong>{m.action.before&&<p className="muted">Avant · {m.action.before}</p>}<dl className="definition-grid">{Object.entries(m.action.fields).map(([key,value])=><div key={key}><dt>{fieldLabels[key]||key}</dt><dd>{label(key,value)||'—'}</dd></div>)}</dl>{m.status?<Badge tone={m.status==='Confirmée'?'green':'gray'}>{m.status}</Badge>:<div className="actions"><button className="btn primary" disabled={busy} onClick={()=>void confirm(m)}><Check size={15}/>Confirmer</button><button className="btn secondary" disabled={busy} onClick={()=>setModify(m.id)}>Modifier</button><button className="btn secondary" disabled={busy} onClick={()=>void perform(()=>update(m,{status:'Annulée'}),'Action annulée')}>Annuler</button></div>}</div>}
          {m.link&&<Link className="link-action" to={m.link}>Ouvrir la page <ArrowRight size={14}/></Link>}
          {m.role==='assistant'&&<div className="message-tools"><IconButton title="Copier la réponse" onClick={()=>void perform(()=>navigator.clipboard.writeText(m.text),'Réponse copiée')}><Copy size={14}/></IconButton><IconButton title="Exporter la réponse" onClick={()=>void perform(()=>functions.exportReportPDF(m.report||{title:'Réponse MEDI AI',headers:['Réponse'],rows:[[m.text]]}),'PDF téléchargé')}><Download size={14}/></IconButton>{i===messages.length-1&&!m.status&&<IconButton title="Régénérer" onClick={()=>{const previous=messages.slice(0,i).reverse().find(p=>p.role==='user');if(previous)void send(previous.text,true)}}><RotateCcw size={14}/></IconButton>}</div>}</div></motion.div>)}
          {busy&&<div className="thinking"><Sparkles size={16}/><span/><span/><span/> Analyse en cours</div>}<div ref={bottom}/>
        </div>
        <form className="chat-compose" onSubmit={e=>{e.preventDefault();void send(entry)}}>{file&&<Badge tone="violet">{file}</Badge>}<div className="composer"><input aria-label="Votre message" placeholder="Posez une question à MEDI AI…" value={entry} onChange={e=>setEntry(e.target.value)}/><input ref={input} type="file" hidden onChange={e=>{setFile(e.target.files?.[0]?.name||'');e.target.value=''}}/><IconButton title="Joindre un fichier simulé" onClick={()=>input.current?.click()}><Paperclip size={18}/></IconButton><IconButton title="Dictée simulée" onClick={()=>{setEntry('Donne-moi un résumé de mon activité aujourd’hui.');notify('Dictée simulée ajoutée')}}><AudioLines size={18}/></IconButton><button className="btn primary send-button" type="submit" aria-label="Envoyer" disabled={!entry.trim()||busy}><Send size={18}/></button></div><small>Assistant IA — Mode démonstration</small></form>
      </div>
    </div>
    {insightPanel&&(()=>{const summary=insights(data,user);return <Modal drawer title="Insights du cabinet" onClose={()=>setInsightPanel(false)}><div className="stack">
      <section className="card padded"><h3>Résumé du matin</h3><p>{summary.daily.appts.length} rendez-vous programmés, {summary.daily.seen} patients reçus et {summary.daily.waiting} en salle d’attente.</p><Link className="link-action" to="/appointments">Planning du jour</Link></section>
      <section className="card padded"><h3>Analyse de la semaine</h3><p>{summary.weekly.appts.length} rendez-vous, {summary.weekly.cancelled} annulation(s) et {summary.weekly.visits.length} consultation(s) finalisée(s) enregistrée(s).</p></section>
      {allowed('owner')&&<section className="card padded"><h3>Encaissements et impayés</h3><p>{money(summary.monthly.revenue)} ce mois, contre {money(summary.previous.revenue)} sur le mois précédent. {summary.monthly.unpaid.length} facture(s) avec un solde dû ce mois.</p><Link className="link-action" to="/billing">Consulter les factures</Link></section>}
      {allowed('stock')&&<section className="card padded"><h3>Stock et péremptions</h3>{summary.stock.length?summary.stock.map(item=><p key={item.id}>{item.title} · {item.quantity} en stock · {formatDate(item.expiry)}</p>):<p>Aucune alerte de stock sur les 30 prochains jours.</p>}<Link className="link-action" to="/inventory">Vérifier le stock</Link></section>}
      {allowed('consultations')&&<section className="card padded"><h3>Rappels de suivi</h3>{summary.followups.length?summary.followups.slice(0,5).map(visit=><p key={visit.id}>{patients.find(p=>p.id===visit.patientId)?.name||'Patient'} · {formatDate(visit.followUp)}</p>):<p>Aucun contrôle enregistré sur les 30 prochains jours.</p>}</section>}
      <section className="card padded"><h3>Organisation du planning</h3><p>{summary.pending?summary.pending+' rendez-vous à confirmer. Vérifiez les demandes en attente avant de proposer les créneaux restants.':'Tous les rendez-vous à venir sont traités. Vous pouvez vérifier les disponibilités du lendemain.'}</p><button className="link-action" onClick={()=>{setInsightPanel(false);void send('Quels sont les créneaux disponibles demain ?')}}>Vérifier les créneaux</button></section>
    </div></Modal>})()}
    {rename&&chat&&<Modal title="Renommer la conversation" onClose={()=>setRename(false)}><DataForm fields={[{key:'title',label:'Titre',required:true}]} initial={{title:chat.title}} onSubmit={async v=>{await saveChat({...chat,title:String(v.title)},chat.id);setRename(false);notify('Conversation renommée')}}/></Modal>}
    {deleting&&chat&&<Confirm title="Supprimer la conversation" body={chat.title} onClose={()=>setDeleting(false)} onConfirm={async()=>{await perform(()=>removeChat(chat.id),'Conversation supprimée');setDeleting(false);newChat()}}/>}
    {modify&&(()=>{const m=messages.find(item=>item.id===modify);if(!m?.action)return null;const a=m.action;const fields:Field[]=Object.keys(a.fields).map(key=>({key,label:fieldLabels[key]||key,required:!['phone','email'].includes(key),type:key==='patientId'||key==='doctorId'?'select':key==='date'||key==='due'?'date':key==='time'?'time':key==='body'?'textarea':'text',options:key==='patientId'?patients.map(p=>({label:p.name,value:p.id})):key==='doctorId'?users.filter(u=>['CABINET_OWNER','DOCTOR'].includes(u.role)).map(u=>({label:u.name,value:u.id})):undefined}));return <Modal title={a.title} onClose={()=>setModify(undefined)}><DataForm fields={fields} initial={a.fields} onCancel={()=>setModify(undefined)} onSubmit={async v=>{await update(m,{action:{...a,fields:Object.fromEntries(Object.entries(v).map(([k,value])=>[k,String(value)]))} as Proposal});setModify(undefined)}}/></Modal>})()}
  </>
}
