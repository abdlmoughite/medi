import {useEffect,useState} from 'react'
import {Timer} from 'lucide-react'
import type {Appointment} from '../types'
import {averageConsultationTime,formatDuration} from '../services/consultationTime'
import {useTranslate} from '../locales'

function Stopwatch({start,elapsed}:{start:number;elapsed:number}){
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    const timer=window.setInterval(()=>setNow(Date.now()),1000)
    return ()=>window.clearInterval(timer)
  },[])
  return <strong role="timer" dir="ltr">{formatDuration(elapsed+Math.max(0,now-start))}</strong>
}

export function ConsultationTime({appointment:a}:{appointment:Appointment}){
  const t=useTranslate()
  const running=a.status==='En consultation' && a.consultationStartedAt!=null
  if(!running && (a.status!=='Terminé'||a.consultationMs==null))return <>—</>
  return <span className="inline consultation-time" title={t('Durée de consultation')}>
    <Timer size={15}/>{running?<Stopwatch start={a.consultationStartedAt!} elapsed={a.consultationMs??0}/>:<bdi dir="ltr">{formatDuration(a.consultationMs!)}</bdi>}
  </span>
}

export function PatientAverage({appointments,patientId}:{appointments:Appointment[];patientId:string}){
  const t=useTranslate()
  const average=averageConsultationTime(appointments,patientId)
  return average==null?null:<span className="muted consultation-time">{t('Durée moyenne de consultation')} · <bdi dir="ltr">{formatDuration(average)}</bdi></span>
}
