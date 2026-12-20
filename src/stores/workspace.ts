import {create} from 'zustand'
import {createJSONStorage,persist,type StateStorage} from 'zustand/middleware'
import {uid} from '../utils/format'
import {seed} from '../mocks/seed'
import type {Data} from '../types'
interface Workspace {
  data:Data; userId:string|null; theme:'light'|'dark'; language:'fr'|'en'|'ar'; compact:boolean; notifications:boolean;
  setUser:(id:string|null)=>void; setData:(data:Data)=>void; setTheme:(theme:Workspace['theme'])=>void;
  setLanguage:(language:Workspace['language'])=>void; toggleCompact:()=>void; toggleNotifications:()=>void; reset:()=>void;
}
const storageKey='medi-workspace-v1'
const memory=new Map<string,string>()
let receivingUpdate=false
const storage:StateStorage={
  getItem:key=>typeof window==='undefined'?memory.get(key)??null:window.localStorage.getItem(key),
  setItem:(key,value)=>{
    if(receivingUpdate)return
    if(typeof window==='undefined')memory.set(key,value)
    else window.localStorage.setItem(key,value)
  },
  removeItem:key=>typeof window==='undefined'?void memory.delete(key):window.localStorage.removeItem(key)
}
export const useWorkspace=create<Workspace>()(persist(set=>({
  data:seed(),userId:'demo-1',theme:'light',language:'fr',compact:false,notifications:true,
  setUser:userId=>set(state=>{
    const data={...state.data,audit:[...state.data.audit]}
    for(const [id,action] of [[state.userId,'Déconnexion'],[userId,'Connexion']] as const){
      const actor=data.users.find(u=>u.id===id)
      if(actor)data.audit.unshift({id:uid(),tenantId:actor.tenantId,actor:actor.name,action,target:actor.id,date:new Date().toISOString()})
    }
    return {data,userId}
  }),setData:data=>set({data}),setTheme:theme=>set({theme}),setLanguage:language=>set({language}),
  toggleCompact:()=>set(state=>({compact:!state.compact})),toggleNotifications:()=>set(state=>({notifications:!state.notifications})),
  reset:()=>set({data:seed(),userId:'demo-1'})
}),{name:storageKey,storage:createJSONStorage(()=>storage),
  onRehydrateStorage:()=>state=>{
    if(!state)return
    // Older workspaces have no start time. Count only time observed since upgrade.
    const untimed=state.data.appointments.filter(a=>a.status==='En consultation'&&a.consultationStartedAt==null)
    if(untimed.length){
      for(const a of untimed)a.consultationStartedAt=Date.now()
      state.setData(state.data)
    }
  }
}))
if(typeof window!=='undefined'){
  window.addEventListener('storage',event=>{
    if(event.key!==storageKey||!event.newValue)return
    try{
      const next=JSON.parse(event.newValue)?.state?.data as Data|undefined
      if(!next||!Array.isArray(next.tenants)||!Array.isArray(next.users))return
      receivingUpdate=true
      useWorkspace.setState({data:next})
    }catch{return}finally{receivingUpdate=false}
  })
}
export function activeUser(){const {data,userId}=useWorkspace.getState(); return data.users.find(user=>user.id===userId&&user.active)}
export function useUser(){return useWorkspace(state=>state.data.users.find(u=>u.id===state.userId&&u.active))}
