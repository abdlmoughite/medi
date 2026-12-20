import {beforeEach,expect,it} from 'vitest'
import {seed,demoPassword} from '../mocks/seed'
import {useWorkspace} from '../stores/workspace'
import {demoSession,login} from './accountApi'
import {savePatient} from './clinicalApi'
import {createPatientAccount,resetPatientPassword} from './patientAccess'
import {rows} from './selectors'

const state=useWorkspace.getState
beforeEach(()=>{state().setData(seed());state().setUser('demo-1')})
it('rattache un compte unique à un dossier existant et permet de remplacer le mot de passe',async()=>{
  const patient=state().data.patients[1]
  const email='portail@example.test',password='Exemple-prive-123'
  await createPatientAccount(patient.id,email,password)
  const owner=state().data.users.find(u=>u.id==='demo-1')
  expect(rows(state().data,owner,'users').find(u=>u.email===email)).not.toHaveProperty('portalPassword')
  expect(JSON.stringify(state().data)).not.toContain(password)
  await expect(createPatientAccount(patient.id,'autre@example.test',password)).rejects.toThrow('déjà')
  await resetPatientPassword(patient.id,password+'!')
  await expect(login(email,password)).rejects.toThrow('incorrect')
  await expect(login(email,demoPassword)).rejects.toThrow('incorrect')
  const user=await login(email.toUpperCase(),password+'!')
  expect(rows(state().data,user,'patients').map(p=>p.id)).toEqual([patient.id])
  expect(rows(state().data,user,'appointments').every(a=>a.patientId===patient.id)).toBe(true)
  await expect(resetPatientPassword(patient.id,password)).rejects.toThrow('refusé')
},15000)
it('refuse les doublons, les autres cabinets et les comptes non autorisés',async()=>{
  const count=state().data.patients.length
  await expect(savePatient({name:'Essai doublon',email:'CABINET@medi.test'},undefined,'MotDePasse-Test')).rejects.toThrow('déjà')
  expect(state().data.patients.length).toBe(count)
  const other=state().data.patients.find(p=>p.tenantId==='cabinet-2')!
  await expect(createPatientAccount(other.id,other.email,'MotDePasse-Test')).rejects.toThrow('introuvable')
  demoSession('SECRETARY')
  await expect(savePatient({name:'Essai secrétaire',email:'essai@example.test'},undefined,'MotDePasse-Test')).rejects.toThrow('refusé')
  expect(state().data.patients.length).toBe(count)
})
