import type {Appointment} from '../types'

export function updateConsultationTime(item:Appointment,previous?:Appointment,now=Date.now()){
  if(previous && (previous.patientId!==item.patientId || previous.date!==item.date)){
    delete item.consultationStartedAt
    delete item.firstSeenAt
    delete item.consultationMs
  }
  if(item.status==='En consultation'){
    item.firstSeenAt??=item.consultationStartedAt??now
    item.consultationStartedAt??=now
  }else if(item.consultationStartedAt!=null){
    item.consultationMs=(item.consultationMs??0)+Math.max(0,now-item.consultationStartedAt)
    delete item.consultationStartedAt
  }
  if(item.status==='Annulé'||item.status==='Absent'){delete item.consultationMs;delete item.firstSeenAt}
}

export function averageConsultationTime(appointments:Appointment[],patientId:string){
  let sum=0,count=0
  for(const a of appointments){
    if(a.patientId===patientId && a.status==='Terminé' && a.consultationMs!=null){
      sum+=a.consultationMs
      count++
    }
  }
  return count?sum/count:undefined
}

export function formatDuration(ms:number){
  const seconds=Math.floor(ms/1000)
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
    .map(n=>String(n).padStart(2,'0')).join(':')
}
