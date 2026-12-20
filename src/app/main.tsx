import React,{lazy,Suspense,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter,Navigate,Outlet,Route,Routes,useLocation} from 'react-router-dom'
import {ShieldAlert} from 'lucide-react'
import '@fontsource-variable/inter'
import './styles.css'
import {ButtonLink,Empty,Toasts} from '../components/ui'
import {useCabinet} from '../hooks/useCabinet'
import {useWorkspace} from '../stores/workspace'
import {WorkspaceLayout} from '../layouts/WorkspaceLayout'
import {homeFor} from '../routes/navigation'
import type {Resource} from '../types'
import Dashboard from '../features/dashboard/Dashboard'
const Auth=lazy(()=>import('../features/auth/Public').then(module=>({default:module.Auth})))
const Landing=lazy(()=>import('../features/auth/Public').then(module=>({default:module.Landing})))
const PatientDetail=lazy(()=>import('../features/patients/Patients').then(module=>({default:module.PatientDetail})))
const Patients=lazy(()=>import('../features/patients/Patients').then(module=>({default:module.Patients})))
const Appointments=lazy(()=>import('../features/appointments/Appointments'))
const Owner=lazy(()=>import('../features/dashboard/Owner'))
const WaitingRoom=lazy(()=>import('../features/waiting-room/WaitingRoom'))
const Consultations=lazy(()=>import('../features/consultations/Consultations'))
const Documents=lazy(()=>import('../features/documents/Documents'))
const Billing=lazy(()=>import('../features/billing/Billing').then(module=>({default:module.Billing})))
const Records=lazy(()=>import('../features/records/Records'))
const Notifications=lazy(()=>import('../features/notifications/Notifications'))
const Analytics=lazy(()=>import('../features/analytics/Analytics'))
const Assistant=lazy(()=>import('../features/ai-assistant/Assistant'))
const Portal=lazy(()=>import('../features/patient-portal/Portal'))
const Booking=lazy(()=>import('../features/booking/Booking'))
const Admin=lazy(()=>import('../features/super-admin/Admin'))
const Settings=lazy(()=>import('../features/settings/Settings'))
const Subscription=lazy(()=>import('../features/subscriptions/Subscription'))
function Loading(){
  return <div className="loading-layout" aria-live="polite" aria-label="Chargement"><div className="skeleton loading-title"/><div className="kpi-grid">{[0,1,2,3].map(key=><div className="skeleton loading-card" key={key}/>)}</div><div className="skeleton loading-panel"/></div>
}
function Problem({forbidden=false}:{forbidden?:boolean}){
  const {user}=useCabinet()
  return <div className="problem card"><ShieldAlert size={32}/><Empty title={forbidden?'Accès refusé':'Page introuvable'} message={forbidden?'Cette page est indisponible pour votre rôle ou votre cabinet.':'Vérifiez l’adresse ou retournez à votre espace.'} action={<ButtonLink kind="primary" to={user?homeFor(user.role):'/accueil'}>Retour à l’accueil</ButtonLink>}/></div>
}
function Protected(){
  const {user,tenant}=useCabinet(), location=useLocation()
  if(!user)return <Navigate replace to="/login" state={{from:location.pathname+location.search}}/>
  if(tenant?.status==='Suspendu')return <div className="padded"><Problem forbidden/><div className="actions"><ButtonLink to="/login">Changer de compte</ButtonLink></div></div>
  return <Outlet/>
}
function Guard({resource,area='cabinet',manage=false,children}:{resource:Resource;area?:'cabinet'|'portal'|'platform';manage?:boolean;children:React.ReactNode}){
  const {user,allowed}=useCabinet()
  const userArea=user?.role==='SUPER_ADMIN'?'platform':user?.role==='PATIENT'?'portal':'cabinet'
  return area===userArea&&allowed(resource,manage?'manage':'read')?<Suspense fallback={<Loading/>}>{children}</Suspense>:<Problem forbidden/>
}
const cabinetPages:[string,Resource,React.ReactNode,boolean?][]=[
  ['dashboard','dashboard',<Dashboard/>],['owner','owner',<Owner/>],['assistant','ai',<Assistant/>],['notifications','notices',<Notifications/>],
  ['patients','patients',<Patients/>],['patients/:id','patients',<PatientDetail/>],['appointments','appointments',<Appointments/>],
  ['waiting-room','appointments',<WaitingRoom/>],['consultations','consultations',<Consultations/>],['prescriptions','documents',<Documents prescriptions/>],
  ['documents','documents',<Documents/>],['tasks','tasks',<Records kind="tasks"/>],['billing','invoices',<Billing/>],['cash','closings',<Billing cash/>],
  ['expenses','expenses',<Records kind="expenses"/>],['inventory','stock',<Records kind="stock"/>],['suppliers','suppliers',<Records kind="suppliers"/>],
  ['staff','users',<Records kind="users"/>,true],['analytics','analytics',<Analytics/>],['reports','analytics',<Analytics reports/>],
  ['settings','settings',<Settings/>],['subscription','subscription',<Subscription/>],['support','tickets',<Records kind="tickets"/>]
]
const portalPages:[string,Resource][]=[['appointments','appointments'],['documents','documents'],['invoices','invoices'],['profile','patients'],['contact','notices']]
function App(){
  const {user}=useCabinet(),theme=useWorkspace(s=>s.theme),lang=useWorkspace(s=>s.language),location=useLocation()
  useEffect(()=>{document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.documentElement.dataset.theme=theme},[lang,theme])
  useEffect(()=>{if(!location.hash)window.scrollTo(0,0)},[location.pathname,location.hash])
  return <><Suspense fallback={<Loading/>}><Routes>
    <Route path="/" element={<Navigate replace to={user?homeFor(user.role):'/accueil'}/>}/>
    <Route path="/accueil" element={<Landing/>}/><Route path="/login" element={<Auth key="login" mode="login"/>}/>
    <Route path="/signup" element={<Auth key="signup" mode="signup"/>}/><Route path="/register-cabinet" element={<Navigate to="/signup" replace/>}/>
    <Route path="/plans" element={<Auth key="plan" mode="plan"/>}/><Route path="/forgot-password" element={<Auth key="forgot" mode="forgot"/>}/><Route path="/reset-password" element={<Auth key="reset" mode="reset"/>}/>
    <Route path="/booking/:slug" element={<Booking/>}/>
    <Route element={<Protected/>}>
      <Route path="/onboarding" element={<Auth key="onboarding" mode="onboarding"/>}/>
      <Route element={<WorkspaceLayout/>}>
        {cabinetPages.map(([path,resource,element,manage])=><Route key={path} path={path} element={<Guard resource={resource} manage={manage}>{element}</Guard>}/>)}
        <Route path="/portal" element={<Guard area="portal" resource="dashboard"><Portal/></Guard>}/>
        <Route path="/portal/notifications" element={<Guard area="portal" resource="notices"><Notifications/></Guard>}/>
        {portalPages.map(([page,resource])=><Route key={page} path={'/portal/'+page} element={<Guard area="portal" resource={resource}><Portal key={page} page={page}/></Guard>}/>)}
        {['home','clinics','plans','ai','support','users','audit','settings','monitoring'].map(page=><Route key={page} path={page==='home'?'/admin':'/admin/'+page} element={<Guard area="platform" resource="platform"><Admin key={page} page={page}/></Guard>}/>)}
      </Route>
    </Route>
    <Route path="*" element={<div className="padded"><Problem/></div>}/>
  </Routes></Suspense><Toasts/></>
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><BrowserRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><App/></BrowserRouter></React.StrictMode>)
