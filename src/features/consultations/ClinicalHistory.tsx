import type {Patient,Consultation} from '../../types'
import {DataTable} from '../../components/ui'
import {formatDate} from '../../utils/format'

export function ClinicalAlerts({patient}:{patient?:Patient}){
  if(!patient?.allergies?.trim()&&!patient?.chronic?.trim())return null
  return <div className="error-box preline" role="note">
    {patient.allergies&&<p><strong>Allergies · </strong>{patient.allergies}</p>}
    {patient.chronic&&<p><strong>Maladies chroniques · </strong>{patient.chronic}</p>}
  </div>
}
export function VitalHistory({visits}:{visits:Consultation[]}){
  const history=visits.filter(v=>v.status==='Finalisée').sort((a,b)=>b.date.localeCompare(a.date))
  return <DataTable rows={history} columns={[{label:'Date',read:v=>formatDate(v.date)},{label:'Poids (kg)',read:v=>v.weight||'—'},
    {label:'Tension',read:v=>v.pressure||'—'},{label:'Glycémie (g/L)',read:v=>v.glucose||'—'},
    {label:'Temp. (°C)',read:v=>v.temperature||'—'},{label:'Pouls (bpm)',read:v=>v.pulse||'—'},{label:'SpO₂ (%)',read:v=>v.saturation||'—'}]}/>
}
