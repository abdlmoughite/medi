import {useState} from 'react'
import {DataForm,Modal,notify,type Field,type FormValues} from '../../components/ui'
import {can,rights} from '../../services/permissions'
import {saveRow} from '../../services/recordsApi'
import type {Resource,Right,Role,User} from '../../types'

const modules:Partial<Record<Resource,string>>={
  patients:'Patients',appointments:'Rendez-vous',waitlist:'Liste d’attente',availability:'Disponibilités',
  clinical:'Dossier médical',consultations:'Consultations',documents:'Documents',templates:'Modèles',
  invoices:'Factures',payments:'Paiements',catalog:'Catalogue',expenses:'Dépenses',
  stock:'Stock',movements:'Mouvements',suppliers:'Fournisseurs',tasks:'Tâches',notices:'Notifications',
  ai:'Assistant IA',analytics:'Statistiques',users:'Annuaire',tickets:'Support',settings:'Paramètres'
}
const labels:Record<Right,string>={read:'Voir',create:'Créer',update:'Modifier',archive:'Archiver',export:'Exporter',manage:'Gérer'}
const keys=Object.keys(modules) as Resource[]
const columns=rights.filter(r=>r!=='manage')
const available:Record<Right,Resource[]>={
  read:keys,
  create:['patients','appointments','waitlist','availability','consultations','documents','templates','invoices','payments','catalog','expenses','stock','suppliers','tasks','notices','ai','tickets'],
  update:['patients','appointments','clinical','consultations','documents','templates','invoices','expenses','stock','suppliers','tasks','notices','ai','tickets','settings'],
  archive:['patients','documents'],
  export:['patients','appointments','consultations','documents','templates','invoices','payments','expenses','stock','suppliers','tasks','analytics','tickets'],
  manage:[]
}
function defaults(role:Role,custom?:User['rights']){
  const u:User={role,rights:custom,id:'',tenantId:'',name:'',email:'',active:true}
  return Object.fromEntries(keys.map(k=>[k,columns.filter(r=>available[r].includes(k)&&can(u,k,r))]))
}

export function StaffEditor({member,fields,onClose}:{member?:User;fields:Field[];onClose:()=>void}){
  const [role,setRole]=useState<Role>(member?.role??'SECRETARY')
  const [matrix,setMatrix]=useState(()=>defaults(role,member?.rights))
  const owner=role==='CABINET_OWNER'
  const formFields=fields.map(f=>f.key==='role'?{...f,onChange:(value:string)=>{
    setRole(value as Role)
    setMatrix(defaults(value as Role,value===member?.role?member.rights:undefined))
  }}:f)
  function toggle(key:Resource,right:typeof columns[number],checked:boolean){
    const updated=new Set(matrix[key])
    if(checked){updated.add('read');updated.add(right)}
    else if(right==='read')updated.clear()
    else updated.delete(right)
    setMatrix({...matrix,[key]:[...updated]})
  }
  return <Modal title={member?'Modifier · '+member.name:'Créer un utilisateur'} drawer onClose={onClose}>
    <DataForm fields={formFields} initial={{active:true,role,...member} as unknown as FormValues} onCancel={onClose}
      label={member?'Enregistrer':'Créer le compte'} onSubmit={async v=>{
        await saveRow('users',{name:String(v.name),email:String(v.email),active:Boolean(v.active),role:v.role as Role,rights:owner?{}:matrix},member?.id)
        notify(member?'Compte et permissions enregistrés':'Compte créé avec les permissions choisies')
        onClose()
      }} extra={<div className="staff-permissions">
        <div className="actions"><h2>Permissions</h2>{!owner&&<button type="button" className="link-action" onClick={()=>setMatrix(defaults(role))}>Valeurs du rôle</button>}</div>
        {owner?<p className="info-box">Le propriétaire a tous les accès, y compris les finances privées et la gestion du personnel.</p>:role&&<>
          <p className="muted">Les droits sont préremplis selon le rôle. Décochez « Voir » pour retirer tout accès au module.</p>
          <div className="table-scroll"><table><thead><tr><th>Module</th>{columns.map(r=><th key={r}>{labels[r]}</th>)}</tr></thead>
          <tbody>{keys.map(key=><tr key={key}><td>{modules[key]}</td>{columns.map(r=>{
            const locked=!available[r].includes(key)||(['clinical','consultations','documents'].includes(key)&&role!=='DOCTOR')
            return <td key={r}>{locked?'—':<input type="checkbox" aria-label={modules[key]+' · '+labels[r]} checked={matrix[key].includes(r)} onChange={e=>toggle(key,r,e.target.checked)}/>}</td>
          })}</tr>)}</tbody></table></div>
        </>}
      </div>}/>
  </Modal>
}
