import {expect,it} from 'vitest'
import {seed} from '../mocks/seed'
import {averageConsultationTime,formatDuration,updateConsultationTime} from './consultationTime'

it('cumule uniquement les périodes en consultation et conserve la durée finale',()=>{
  const a=seed().appointments.find(a=>a.status==='Patient arrivé')!
  a.status='En consultation'
  updateConsultationTime(a,undefined,1000)
  updateConsultationTime(a,undefined,2000)
  a.status='Patient arrivé'
  updateConsultationTime(a,undefined,61000)
  a.status='En consultation'
  updateConsultationTime(a,undefined,91000)
  a.status='Terminé'
  updateConsultationTime(a,undefined,121000)
  updateConsultationTime(a,undefined,140000)
  expect(a.consultationStartedAt).toBeUndefined()
  expect(a.consultationMs).toBe(90000)
  expect(formatDuration(a.consultationMs!)).toBe('00:01:30')
})

it('calcule la moyenne des visites terminées et chronométrées du patient',()=>{
  const a=seed().appointments.find(a=>a.status==='Terminé')!
  expect(averageConsultationTime([a],a.patientId)).toBeUndefined()
  expect(averageConsultationTime([a,{...a,consultationMs:60000},{...a,consultationMs:120000},
    {...a,patientId:'autre',consultationMs:5000},{...a,status:'En consultation',consultationMs:4000}
  ],a.patientId)).toBe(90000)
})
