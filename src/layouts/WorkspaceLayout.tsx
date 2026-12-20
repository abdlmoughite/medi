import {lazy,Suspense,useEffect,useState} from 'react'
import {Outlet,Link,NavLink,useLocation,useNavigate} from 'react-router-dom'
import {Bell,Building2,ChevronDown,ChevronRight,ChevronsUpDown,Command,Globe,LogOut,Menu,Moon,PanelLeftClose,PanelLeftOpen,Search,ShieldCheck,Sparkles,Sun,X} from 'lucide-react'
import {Avatar,Badge,Brand,Empty,IconButton,Modal,TextSearch,matches,notify} from '../components/ui'
import {useCabinet} from '../hooks/useCabinet'
import {useWorkspace} from '../stores/workspace'
import {demoSession} from '../services/mockApi'
import {roles,rolesFR,type Role} from '../types'
import {cabinetNav,homeFor,patientNav,platformNav} from '../routes/navigation'
import {useTranslate} from '../locales'
const Assistant=lazy(()=>import('../features/ai-assistant/Assistant'))
export function WorkspaceLayout(){
  const {user,tenant,data,list,allowed}=useCabinet()
  const theme=useWorkspace(s=>s.theme),language=useWorkspace(s=>s.language),setLanguage=useWorkspace(s=>s.setLanguage),setTheme=useWorkspace(s=>s.setTheme),setUser=useWorkspace(s=>s.setUser)
  const compact=useWorkspace(s=>s.compact),toggleCompact=useWorkspace(s=>s.toggleCompact)
  const navigate=useNavigate(),location=useLocation(),tr=useTranslate()
  const staff=user?.role!=='PATIENT'&&user?.role!=='SUPER_ADMIN'
  const nav=(user?.role==='SUPER_ADMIN'?platformNav:user?.role==='PATIENT'?patientNav:cabinetNav).map(group=>({...group,items:group.items.filter(i=>allowed(i.resource)&&(i.to!=='/staff'||allowed('users','manage')))})).filter(group=>group.items.length)
  const [mobile,setMobile]=useState(false)
  const [popover,setPopover]=useState('')
  const [palette,setPalette]=useState(false)
  const [roleModal,setRoleModal]=useState(false)
  const [demoTenant,setDemoTenant]=useState(tenant?.id||'cabinet-1')
  const [query,setQuery]=useState('')
  const [ai,setAI]=useState(false)
  const showNotices=useWorkspace(s=>s.notifications)
  const notices=list('notices'),unread=showNotices?notices.filter(n=>!n.read).length:0
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setPalette(x=>!x)}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])
  useEffect(()=>{setMobile(false);setPopover('');setPalette(false);setAI(false)},[location.pathname])
  if(!user)return null
  const currentPage=nav.flatMap(g=>g.items).filter(i=>location.pathname===i.to||location.pathname.startsWith(i.to+'/')).sort((a,b)=>b.to.length-a.to.length)[0]
  const searchResults=[
    ...nav.flatMap(g=>g.items.map(i=>({label:tr(i.label),type:'Page',to:i.to}))),
    ...list('patients').filter(p=>!p.archived).map(p=>({label:p.name,type:'Patient',to:user.role==='PATIENT'?'/portal/profile':'/patients/'+p.id})),
    ...list('appointments').map(a=>({label:a.reason+' · '+a.date+' '+a.time,type:'Rendez-vous',to:user.role==='PATIENT'?'/portal/appointments':'/appointments?edit='+a.id})),
    ...list('invoices').map(i=>({label:i.number+' · '+i.label,type:'Facture',to:user.role==='PATIENT'?'/portal/invoices':'/billing?open='+i.id})),
    ...list('documents').filter(d=>!d.archived).map(d=>({label:d.title,type:'Document',to:user.role==='PATIENT'?'/portal/documents':'/documents?open='+d.id}))
  ].filter(i=>matches(query,i.label,i.type)).slice(0,9)
  function switchRole(role:Role,tenantId=demoTenant){
    try{const next=demoSession(role,tenantId);setRoleModal(false);setPopover('');navigate(homeFor(next.role))}catch(err){notify(err instanceof Error?err.message:'Compte indisponible.',true)}
  }
  return <div className={'workspace '+(compact?'compact':'')}>
    {mobile&&<button className="mobile-scrim" aria-label="Fermer le menu" onClick={()=>setMobile(false)}/>}
    <aside className={'sidebar '+(mobile?'mobile-open':'')}>
      <div className="sidebar-brand"><Link to={homeFor(user.role)} aria-label="MEDI" className="brand-link"><Brand compact={compact}/></Link><button className="icon-button sidebar-collapse" title={compact?'Agrandir le menu':'Réduire le menu'} aria-label={compact?'Agrandir le menu':'Réduire le menu'} onClick={toggleCompact}>{compact?<PanelLeftOpen size={17}/>:<PanelLeftClose size={17}/>}</button><button className="icon-button mobile-only" aria-label="Fermer le menu" onClick={()=>setMobile(false)}><X size={18}/></button></div>
      <div className="clinic-holder"><button className="clinic-switch" onClick={()=>setPopover(popover==='clinic'?'':'clinic')} aria-label="Changer de cabinet"><span className="clinic-icon"><Building2 size={18}/></span><span className="clinic-label"><strong>{tenant?.name||'Plateforme MEDI'}</strong><small>{tenant?.city||tr('Espace Super Admin')}</small></span><ChevronsUpDown size={15} className="clinic-chevron"/></button>
      {popover==='clinic'&&<div className="popover clinic-pop"><strong>Changer de cabinet — Mode démo</strong>{data.tenants.filter(t=>t.status!=='Suspendu').map(t=><button key={t.id} onClick={()=>{setDemoTenant(t.id);switchRole(user.role==='SUPER_ADMIN'?'CABINET_OWNER':user.role,t.id)}}><Building2 size={15}/>{t.name}</button>)}</div>}</div>
      <nav className="sidebar-nav" aria-label="Navigation principale">{nav.map(group=><div className="nav-group" key={group.label}><p>{tr(group.label)}</p>{group.items.map(i=><NavLink key={i.to} end={['/admin','/portal'].includes(i.to)} title={tr(i.label)} to={i.to} className={({isActive})=>isActive?'nav-item active':'nav-item'}><i.icon size={18}/><span>{tr(i.label)}</span>{i.resource==='ai'&&<small className="ai-tag">IA</small>}{i.resource==='notices'&&i.label==='Notifications'&&!!unread&&<small className="notice-count">{unread}</small>}</NavLink>)}</div>)}</nav>
      <div className="sidebar-bottom">
        {staff&&allowed('ai')&&<Link to="/assistant" className="sidebar-ai"><span><Sparkles size={17}/></span><div><strong>MEDI AI</strong><small>Votre assistant cabinet</small></div><ChevronRight size={15}/></Link>}
        <div className="demo-label"><span/>{tr('Environnement de démonstration')}</div>
      </div>
    </aside>
    <div className="workspace-main">
      <header className="topbar">
        <div className="breadcrumbs"><button className="icon-button mobile-only" aria-label="Ouvrir le menu" onClick={()=>setMobile(true)}><Menu size={22}/></button><span>{tr(staff?'Espace cabinet':user.role==='PATIENT'?'Portail patient':'Espace Super Admin')}</span><ChevronRight size={14}/><strong>{tr(currentPage?.label||'Tableau de bord')}</strong></div>
        <div className="top-actions">
          <button className="global-search" onClick={()=>{setQuery('');setPalette(true)}}><Search size={16}/><span>{tr('Rechercher…')}</span><kbd><Command size={11}/> K</kbd></button>
          <IconButton title={theme==='dark'?'Mode clair':'Mode sombre'} onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={19}/>:<Moon size={18}/>}</IconButton>
          {(staff||user.role==='PATIENT')&&<button className="icon-button bell-button" aria-label={tr('Notifications')} onClick={()=>navigate(user.role==='PATIENT'?'/portal/notifications':'/notifications')}><Bell size={19}/>{unread>0&&<i/>}</button>}
          <div className="profile-wrap"><button className="profile-button" aria-label="Menu du profil" onClick={()=>setPopover(popover==='profile'?'':'profile')}><Avatar name={user.name} index={4} size={35}/><div><strong>{user.name}</strong><small>{rolesFR[roles.indexOf(user.role)]}</small></div><ChevronDown size={14}/></button>
          {popover==='profile'&&<div className="popover profile-pop"><strong>{user.email}</strong>{!user.portalPassword&&<button onClick={()=>{setDemoTenant(tenant?.id||'cabinet-1');setRoleModal(true);setPopover('')}}><ShieldCheck size={16}/>Changer de rôle — Mode démo</button>}<label><Globe size={16}/><select aria-label="Langue" value={language} onChange={e=>setLanguage(e.target.value as typeof language)}><option value="fr">Français</option><option value="en">English</option><option value="ar">العربية</option></select></label><Link to="/accueil"><Building2 size={16}/>Site public</Link><button onClick={()=>{setUser(null);navigate('/login')}}><LogOut size={16}/>Se déconnecter</button></div>}</div>
        </div>
      </header>
      <main className="main-content"><Outlet/></main>
    </div>
    {staff&&allowed('ai')&&location.pathname!=='/assistant'&&<button className="floating-ai" aria-label="Ouvrir le panneau MEDI AI" title="Ouvrir MEDI AI" onClick={()=>setAI(true)}><Sparkles size={22}/></button>}
    {ai&&<Modal title="MEDI AI" drawer onClose={()=>setAI(false)}><Suspense fallback={<div className="skeleton loading-panel" aria-label="Chargement"/>}><Assistant embedded/></Suspense></Modal>}
    {palette&&<Modal title="Recherche globale" onClose={()=>setPalette(false)}><TextSearch value={query} onChange={setQuery} placeholder={tr('Rechercher…')}/><div className="command-results">{searchResults.length?searchResults.map((item,i)=><Link to={item.to} onClick={()=>setPalette(false)} key={item.to+i}><Search size={15}/><span>{item.label}</span><small>{item.type}</small></Link>):<Empty/>}</div></Modal>}
    {roleModal&&<Modal title="Changer de rôle — Mode démo" onClose={()=>setRoleModal(false)}><label className="field"><span>Cabinet</span><select value={demoTenant} onChange={e=>setDemoTenant(e.target.value)}>{data.tenants.filter(t=>t.status!=='Suspendu').map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><div className="role-options">{roles.map((role,i)=><button key={role} className="role-option" onClick={()=>switchRole(role)}><ShieldCheck size={17}/><strong>{rolesFR[i]}</strong>{role===user.role&&<Badge tone="blue">Actuel</Badge>}<ChevronRight size={16}/></button>)}</div></Modal>}
  </div>
}
