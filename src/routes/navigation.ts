import {Activity,BarChart3,Bell,Building2,CalendarDays,ChartNoAxesCombined,ClipboardCheck,Clock,FileBarChart,FileText,HeartPulse,LayoutDashboard,LifeBuoy,ListTodo,Package,Receipt,Settings,Shield,Sparkles,Stethoscope,Truck,UserRound,Users,Wallet,CreditCard,ScrollText,type LucideIcon} from 'lucide-react'
import type {Resource} from '../types'
type NavItem={label:string;to:string;icon:LucideIcon;resource:Resource}
type Group={label:string;items:NavItem[]}
const item=(label:string,to:string,icon:LucideIcon,resource:Resource):NavItem=>({label,to,icon,resource})
export const cabinetNav:Group[]=[
 {label:'Général',items:[item('Tableau de bord','/dashboard',LayoutDashboard,'dashboard'),item('Espace propriétaire','/owner',Shield,'owner'),item('Assistant IA','/assistant',Sparkles,'ai'),item('Notifications','/notifications',Bell,'notices')]},
 {label:'Cabinet',items:[item('Patients','/patients',Users,'patients'),item('Rendez-vous','/appointments',CalendarDays,'appointments'),item('Salle d’attente','/waiting-room',Clock,'appointments'),item('Consultations','/consultations',Stethoscope,'consultations'),item('Ordonnances','/prescriptions',ClipboardCheck,'documents'),item('Documents','/documents',FileText,'documents'),item('Tâches','/tasks',ListTodo,'tasks')]},
 {label:'Gestion',items:[item('Facturation','/billing',Receipt,'invoices'),item('Caisse','/cash',Wallet,'closings'),item('Dépenses','/expenses',CreditCard,'expenses'),item('Stock','/inventory',Package,'stock'),item('Fournisseurs','/suppliers',Truck,'suppliers'),item('Personnel','/staff',UserRound,'users')]},
 {label:'Analyse',items:[item('Statistiques','/analytics',ChartNoAxesCombined,'analytics'),item('Rapports','/reports',FileBarChart,'analytics')]},
 {label:'Administration',items:[item('Abonnement','/subscription',CreditCard,'subscription'),item('Paramètres','/settings',Settings,'settings'),item('Aide et support','/support',LifeBuoy,'tickets')]}
]
export const platformNav:Group[]=[{label:'Espace Super Admin',items:[
 item('Vue globale','/admin',LayoutDashboard,'platform'),item('Cabinets','/admin/clinics',Building2,'platform'),item('Offres SaaS','/admin/plans',CreditCard,'platform'),item('Consommation IA','/admin/ai',Sparkles,'platform'),item('Support','/admin/support',LifeBuoy,'platform'),item('Utilisateurs','/admin/users',Users,'platform'),item('Journal d’audit','/admin/audit',ScrollText,'platform'),item('Paramètres','/admin/settings',Shield,'platform'),item('Monitoring','/admin/monitoring',Activity,'platform')
]}]
export const patientNav:Group[]=[{label:'Portail patient',items:[
 item('Vue d’ensemble','/portal',HeartPulse,'dashboard'),item('Mes rendez-vous','/portal/appointments',CalendarDays,'appointments'),item('Mes documents','/portal/documents',FileText,'documents'),item('Mes factures','/portal/invoices',Receipt,'invoices'),item('Notifications','/portal/notifications',Bell,'notices'),item('Mon profil','/portal/profile',UserRound,'patients'),item('Contacter le cabinet','/portal/contact',LifeBuoy,'notices')
]}]
export const homeFor=(role?:string)=>role==='SUPER_ADMIN'?'/admin':role==='PATIENT'?'/portal':'/dashboard'
export {BarChart3}
