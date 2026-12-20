import {useUser,useWorkspace} from '../stores/workspace'
import type {Collection,Resource,Right} from '../types'
import {can} from '../services/permissions'
import {rows,tenantOf} from '../services/selectors'
export function useCabinet(){
  const data=useWorkspace(s=>s.data), user=useUser(), tenant=tenantOf(data,user)
  return {data,user,tenant,allowed:(resource:Resource,right:Right='read')=>can(user,resource,right,tenant),list:<K extends Collection>(key:K)=>rows(data,user,key)}
}
