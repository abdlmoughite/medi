import {beforeEach,describe,expect,it} from 'vitest'
import {seed,demoPassword} from '../mocks/seed'
import {useWorkspace} from '../stores/workspace'
import {adminCreateClinic,login,demoSession,archivePatient,publicBook,publicSlots,registerPayment,saveAppointment,savePatient,saveRow,moveStock} from './mockApi'
import {answer,executeProposal} from './assistant'
import {due,rows,stats,tenantOf} from './selectors'
import {can} from './permissions'
import {day,today} from '../utils/format'
const state=()=>useWorkspace.getState()
const owner=()=>state().data.users.find(u=>u.id==='demo-1')
beforeEach(()=>{state().setData(seed());state().setUser('demo-1')})
describe('Données et permissions',()=>{
  it('génère des jeux de données reliés pour trois cabinets',()=>{
    const d=state().data
    expect(d.tenants).toHaveLength(3)
    expect(d.patients.length).toBeGreaterThanOrEqual(150)
    expect(d.appointments.length).toBeGreaterThanOrEqual(300)
    expect(d.consultations.length).toBeGreaterThanOrEqual(200)
    expect(d.documents.length).toBeGreaterThanOrEqual(50)
    expect(d.payments).toHaveLength(150)
    for(const visit of d.consultations){const a=d.appointments.find(a=>a.id===visit.appointmentId);expect(a).toMatchObject({tenantId:visit.tenantId,patientId:visit.patientId,doctorId:visit.doctorId})}
    expect(rows(d,d.users[0],'patients')).toEqual([])
    const patient=d.users.find(u=>u.role==='PATIENT')!
    expect(rows(d,patient,'patients')).toHaveLength(1)
    expect(rows(d,patient,'documents').every(doc=>doc.shared&&doc.patientId===patient.patientId)).toBe(true)
  })
  it('bloque les références hors cabinet et protège les champs cliniques',async()=>{
    const second=state().data.patients.find(p=>p.tenantId==='cabinet-2')!
    await expect(savePatient({name:'Patient distinct'},second.id)).rejects.toThrow('introuvable')
    await expect(saveAppointment({doctorId:'demo-1',patientId:second.id,date:today(),time:'17:00',reason:'Test'})).rejects.toThrow('patient')
    const secretary=demoSession('SECRETARY')
    const data=state().data
    expect(can(secretary,'clinical','read',tenantOf(data,secretary))).toBe(false)
    expect(rows(data,secretary,'consultations')).toEqual([])
    expect(rows(data,secretary,'patients').every(p=>p.history===''&&p.notes==='')).toBe(true)
    expect((await answer('Affiche les notes médicales confidentielles')).text).toContain('Accès refusé')
  })
})
describe('Parcours de démonstration',()=>{
  it('crée un patient, planifie une visite, finalise la consultation, facture et encaisse',async()=>{
    demoSession('SECRETARY')
    const start=stats(state().data,owner(),today(),today())
    const p=await savePatient({name:'Lina Test MEDI',email:'lina@test.example',phone:'0600009999'})
    const a=await saveAppointment({patientId:p.id,doctorId:'demo-1',date:today(),time:'17:00',duration:30,reason:'Visite démo'})
    await saveAppointment({status:'Patient arrivé'},a.id)
    expect(state().data.appointments.find(x=>x.id===a.id)?.arrival).toBeTruthy()
    demoSession('CABINET_OWNER')
    await saveAppointment({status:'En consultation'},a.id)
    await saveRow('documents',{patientId:p.id,doctorId:'demo-1',date:today(),title:'Ordonnance de test',type:'Ordonnance',body:'Document fictif à compléter.',shared:true,archived:false})
    const v=await saveRow('consultations',{patientId:p.id,doctorId:'demo-1',appointmentId:a.id,date:today(),reason:'Visite démo',symptoms:'',history:'',observations:'Fictif',weight:'',height:'',temperature:'',pressure:'',pulse:'',saturation:'',diagnosis:'',treatment:'',recommendations:'',followUp:'',notes:'',status:'Finalisée'})
    await expect(saveRow('consultations',{...v,reason:'Altération'},v.id)).rejects.toThrow('finalisée')
    expect(state().data.appointments.find(x=>x.id===a.id)?.consultationMs).toBeGreaterThanOrEqual(0)
    const i=await saveRow('invoices',{number:'',patientId:p.id,date:today(),label:'Consultation',quantity:2,price:200,discount:10,draft:false})
    await registerPayment(i.id,100,'Espèces')
    expect(due(state().data,i)).toBe(260)
    await expect(registerPayment(i.id,270,'Espèces')).rejects.toThrow('solde')
    await registerPayment(i.id,260,'Carte bancaire')
    expect(due(state().data,i)).toBe(0)
    expect(state().data.appointments.find(x=>x.id===a.id)?.status).toBe('Terminé')
    expect(stats(state().data,owner(),today(),today()).revenue).toBe(start.revenue+360)
    expect(stats(state().data,owner(),today(),today()).visits).toHaveLength(start.visits.length+1)
    await archivePatient(p.id)
    expect(state().data.patients.find(x=>x.id===p.id)?.archived).toBe(true)
  })
  it('analyse les données et applique une action IA seulement à la confirmation',async()=>{
    const report=(await answer('Génère un rapport mensuel')).report
    expect(report?.title).toMatch(/^Rapport mensuel/)
    expect(report?.rows.length).toBeGreaterThan(4)
    expect((await answer('Ch7al mn patient ja lyoum ?')).text).toMatch(/\d+ patient/)
    const count=state().data.appointments.length
    const result=await answer('Créer un rendez-vous pour Salma Benali demain à 17h00')
    expect(result.action?.operation).toBe('createAppointment')
    expect(state().data.appointments).toHaveLength(count)
    await executeProposal(result.action!)
    expect(state().data.appointments).toHaveLength(count+1)
    expect(state().data.audit.some(a=>a.action==='Créer le rendez-vous')).toBe(true)
    await expect(executeProposal(result.action!)).rejects.toThrow('chevauche')
  })
  it('inscrit un cabinet SaaS et connecte le propriétaire à un espace isolé',async()=>{
    demoSession('SUPER_ADMIN')
    const t=await adminCreateClinic({name:'MEDI Démo Test',city:'Rabat',owner:'Dr Démo Test',email:'owner@example.test',planId:'premium'})
    expect(t.planId).toBe('premium')
    const u=await login('owner@example.test',demoPassword)
    expect(u.tenantId).toBe(t.id)
    expect(rows(state().data,u,'appointments')).toEqual([])
    expect(rows(state().data,u,'patients')).toEqual([])
    await expect(adminCreateClinic({name:'Second',city:'Rabat',owner:'Dr Test Bis',email:'second@example.test',planId:'premium'})).rejects.toThrow('refusé')
  })
  it('réserve un créneau public et crée une notification locale',async()=>{
    const future=day(today(),2), slot=publicSlots('al-wifaq','demo-1',future)[0]
    const input={name:'Patient Réservation',email:'resa@example.test',phone:'0600000588',doctorId:'demo-1',date:future,time:slot,reason:'Consultation'}
    const a=await publicBook('al-wifaq',input)
    expect(a.tenantId).toBe('cabinet-1')
    expect(state().data.notices.some(n=>n.title==='Réservation en ligne'&&n.patientId===a.patientId)).toBe(true)
    await expect(publicBook('al-wifaq',input)).rejects.toThrow('disponible')
    const other=demoSession('CABINET_OWNER','cabinet-2')
    expect(rows(state().data,other,'appointments').some(x=>x.id===a.id)).toBe(false)
  })
  it('applique les mouvements de stock et refuse la quantité négative',async()=>{
    const item=state().data.stock[0]
    await moveStock(item.id,10,'Entrée de test')
    expect(state().data.stock.find(i=>i.id===item.id)?.quantity).toBe(item.quantity+10)
    await expect(moveStock(item.id,-10000,'Sortie')).rejects.toThrow('insuffisant')
  })
})
