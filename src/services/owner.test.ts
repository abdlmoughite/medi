import {beforeEach,expect,it} from 'vitest'
import {seed} from '../mocks/seed'
import {useWorkspace} from '../stores/workspace'
import {demoSession} from './accountApi'
import {answer} from './assistant'
import {can} from './permissions'
import {closeCash} from './recordsApi'
import {activity,forecast,latestControl,saveGoal} from './owner'
import {day,today} from '../utils/format'
const state=useWorkspace.getState
beforeEach(()=>{state().setData(seed());state().setUser('demo-1')})
it('protège les finances, les clôtures et le journal malgré les permissions personnalisées',async()=>{
  const secretary=demoSession('SECRETARY')
  for(const key of ['owner','audit','closings'] as const)expect(can({...secretary,rights:{[key]:['read']}},key)).toBe(false)
  await expect(saveGoal(4000)).rejects.toThrow('refusé')
  await expect(closeCash(0,'')).rejects.toThrow('refusé')
  expect((await answer('شحال ربحت هاد الشهر؟')).text).toContain('refusé')
  expect(state().data.audit.some(a=>a.actor===secretary.name&&a.action==='Connexion')).toBe(true)
  state().setUser(null)
  expect(state().data.audit[0].action).toBe('Déconnexion')
})
it('répond aux cinq questions du propriétaire',async()=>{
  expect((await answer('شحال ربحت هاد الشهر؟')).text).toContain('net estimé')
  expect((await answer('شكون باقي ماخلصنيش؟')).report?.title).toBe('Factures impayées')
  expect((await answer('شحال كندوز فالعادة مع كل مريض؟')).report?.title).toBe('Durée moyenne par patient')
  expect((await answer('شكون خاصو يرجع يدير contrôle؟')).report?.title).toBe('Contrôles à suivre')
  expect((await answer('فوقاش غنسالي اليوم تقريباً؟')).text).toContain('Fin estimée')
})
it('estime la file par médecin et distingue attente et temps médical',()=>{
  const a=state().data.appointments.find(a=>a.status==='Patient arrivé')!
  const previous={...a,id:'before',date:day(today(),-1),status:'Terminé' as const,consultationMs:1200000,firstSeenAt:Date.parse(a.arrival!)+300000}
  const plan=forecast([a,previous,{...a,doctorId:'other'},{...a,id:'urgent',priority:true}],a.doctorId)
  expect(plan.next.id).toBe('urgent')
  expect(plan.schedule).toHaveLength(2)
  expect(plan.schedule[1].start-plan.schedule[0].start).toBe(20)
  expect(activity([previous])).toMatchObject({duration:1200000,wait:300000,rate:3})
})
it('retire le rappel après une nouvelle visite et conserve les écarts de caisse',async()=>{
  const visit={...state().data.consultations[0],date:day(today(),-10),followUp:day(today(),-1)}
  expect(latestControl([visit])).toBe(visit.followUp)
  expect(latestControl([visit,{...visit,date:today(),followUp:''}])).toBeUndefined()
  await expect(closeCash(123.45,'')).rejects.toThrow('écart')
  expect(await closeCash(123.45,'Écart test')).toMatchObject({counted:123.45,explanation:'Écart test'})
  await expect(closeCash(123.45,'')).rejects.toThrow('déjà clôturée')
})
