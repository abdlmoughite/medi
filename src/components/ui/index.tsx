import {useEffect,useId,useMemo,useRef,useState,type ReactNode} from 'react'
import {Check,ChevronLeft,ChevronRight,FileSearch,LoaderCircle,Plus,Search,X} from 'lucide-react'
import {Link} from 'react-router-dom'
import {createPortal} from 'react-dom'
import {useForm} from 'react-hook-form'
import {zodResolver} from '@hookform/resolvers/zod'
import {z} from 'zod'
import {create} from 'zustand'
import {initials,normalize} from '../../utils/format'
import {useTranslate} from '../../locales'
export function Brand({compact=false}:{compact?:boolean}){
  return <div className="brand"><span className="brand-mark"><Plus size={25} strokeWidth={3}/><i/></span>{!compact&&<span>MEDI<span className="brand-dot">.</span></span>}</div>
}
export function Avatar({name,index=0,size=34}:{name:string;index?:number;size?:number}){
  return <span className={'avatar tone-'+Math.abs(index%5)} style={{width:size,height:size}}>{initials(name)}</span>
}
const hues:Record<string,string>={'Actif':'green','Finalisée':'green','Confirmé':'green','Terminé':'green','Payée':'green','Résolu':'green','Patient arrivé':'amber','En attente':'amber','Impayée':'rose','Annulé':'rose','Suspendu':'rose','Haute':'rose','Absent':'rose','En consultation':'violet','Partielle':'amber','En cours':'blue','Essai':'blue','Ouvert':'blue','Brouillon':'gray','À faire':'gray'}
export function Badge({children,tone}:{children:ReactNode;tone?:string}){const tr=useTranslate();return <span className={'badge badge-'+(tone||hues[String(children)]||'gray')}><i/>{typeof children==='string'?tr(children):children}</span>}
export function Empty({title='Aucun résultat',message='Essayez de modifier les filtres ou lancez une nouvelle recherche.',action}:{title?:string;message?:string;action?:ReactNode}){const tr=useTranslate();return <div className="empty"><span><FileSearch size={25}/></span><strong>{tr(title)}</strong><p>{tr(message)}</p>{action}</div>}
export function Title({title,description,actions,eyebrow}:{title:string;description?:string;actions?:ReactNode;eyebrow?:ReactNode}){
  const tr=useTranslate()
  return <div className="page-heading"><div>{eyebrow&&<div className="eyebrow">{eyebrow}</div>}<h1>{tr(title)}</h1>{description&&<p>{tr(description)}</p>}</div>{actions&&<div className="actions">{actions}</div>}</div>
}
export function ButtonLink({to,children,kind='secondary'}:{to:string;children:ReactNode;kind?:string}){const tr=useTranslate();return <Link to={to} className={'btn '+kind}>{typeof children==='string'?tr(children):children}</Link>}
export function IconButton({title,onClick,children}:{title:string;onClick:()=>void;children:ReactNode}){return <button type="button" className="icon-button" title={title} aria-label={title} onClick={onClick}>{children}</button>}
export function TextSearch({value,onChange,placeholder='Rechercher…'}:{value:string;onChange:(value:string)=>void;placeholder?:string}){return <label className="search-input"><Search size={16}/><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)}/></label>}
export interface Option {value:string; label:string}
export type FormValues=Record<string,string|number|boolean>
export interface Field {key:string;label:string;type?:'date'|'time'|'number'|'email'|'tel'|'text'|'password'|'textarea'|'select'|'checkbox'|'file';options?:(string|Option)[];required?:boolean;min?:number;max?:number;wide?:boolean;placeholder?:string;onChange?:(value:string)=>void}
const useToast=create<{items:{id:number;text:string;error:boolean}[];add:(text:string,error:boolean)=>void}>((set,get)=>({items:[],add:(text,error)=>{
  const id=Date.now()+Math.random()
  set({items:[...get().items,{id,text,error}]})
  window.setTimeout(()=>set({items:get().items.filter(i=>i.id!==id)}),3900)
}}))
export const notify=(text:string,error=false)=>useToast.getState().add(text,error)
export function errorText(err:unknown){return err instanceof z.ZodError?err.issues.map(i=>i.message).join(' · '):err instanceof Error?err.message:'Une erreur est survenue.'}
export async function perform<T>(operation:()=>Promise<T>|T,success='Modifications enregistrées'){
  try{const result=await operation();notify(success);return result}catch(err){notify(errorText(err),true);return undefined}
}
export function Toasts(){const items=useToast(s=>s.items);return <div className="toasts" aria-live="polite">{items.map(item=><div className={'toast '+(item.error?'error':'')} key={item.id}>{item.error?<X size={17}/>:<Check size={17}/>}<span>{item.text}</span></div>)}</div>}
let openDialogs=0
export function Modal({title,onClose,children,drawer=false}:{title:string;onClose:()=>void;children:ReactNode;drawer?:boolean}){
  const heading=useId()
  const tr=useTranslate()
  const dialog=useRef<HTMLElement>(null),close=useRef(onClose)
  close.current=onClose
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:undefined
    const element=dialog.current
    if(!element)return
    const root=document.getElementById('root')
    openDialogs++
    if(root)root.inert=true
    const selector='button:not(:disabled), a[href], input:not([type="hidden"]):not([hidden]):not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]'
    const focusables=()=>Array.from(element.querySelectorAll<HTMLElement>(selector)).filter(item=>item.getClientRects().length)
    const start=element.querySelector<HTMLElement>('input:not([hidden]),textarea,select')||focusables()[0]||element
    start.focus({preventScroll:true})
    const listener=(e:KeyboardEvent)=>{
      if(element!==Array.from(document.querySelectorAll('[role="dialog"]')).at(-1))return
      if(e.key==='Escape'){e.preventDefault();close.current()}
      if(e.key==='Tab'){
        const elements=focusables(),first=elements[0],last=elements.at(-1)
        if(!first||!last)return
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
      }
    }
    document.addEventListener('keydown',listener)
    return()=>{
      document.removeEventListener('keydown',listener)
      openDialogs--
      if(root&&!openDialogs)root.inert=false
      previous?.focus({preventScroll:true})
    }
  },[])
  return createPortal(<div className={'overlay '+(drawer?'drawer-wrap':'')} onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section ref={dialog} tabIndex={-1} className={'modal '+(drawer?'drawer':'')} role="dialog" aria-modal="true" aria-labelledby={heading}><header><h2 id={heading}>{tr(title)}</h2><IconButton title={tr('Fermer')} onClick={onClose}><X size={20}/></IconButton></header><div className="modal-body">{children}</div></section></div>,document.body)
}
export function Confirm({title,body,label='Confirmer',onClose,onConfirm}:{title:string;body:ReactNode;label?:string;onClose:()=>void;onConfirm:()=>void|Promise<void>}){
  const [busy,setBusy]=useState(false)
  return <Modal title={title} onClose={onClose}><div className="muted">{body}</div><div className="form-actions"><button className="btn secondary" onClick={onClose}>Annuler</button><button disabled={busy} className="btn primary" onClick={async()=>{setBusy(true);try{await onConfirm()}finally{setBusy(false)}}}>{busy?'En cours…':label}</button></div></Modal>
}
export function DataForm({fields,initial={},onSubmit,label='Enregistrer',onCancel,extra}:{fields:Field[];initial?:FormValues;onSubmit:(values:FormValues,submitter?:string)=>Promise<unknown>|unknown;label?:string;onCancel?:()=>void;extra?:ReactNode}){
  const tr=useTranslate()
  const [error,setError]=useState('')
  const schema=useMemo(()=>z.object(Object.fromEntries(fields.map(field=>{
    if(field.type==='checkbox')return [field.key,z.boolean()]
    if(field.type==='number')return [field.key,z.number({invalid_type_error:'Saisissez un nombre.'}).min(field.min??0).max(field.max??Number.MAX_SAFE_INTEGER)]
    let string=z.string()
    if(field.required)string=(field.type==='password'?string:string.trim()).min(1,'Champ obligatoire.')
    const validation=field.type==='email'?string.email('Email invalide.'):string
    return [field.key,field.type==='email'&&!field.required?validation.or(z.literal('')):validation]
  }))),[fields])
  const {register,handleSubmit,formState:{errors,isSubmitting},setValue}=useForm<FormValues>({resolver:zodResolver(schema),defaultValues:Object.fromEntries(fields.map(f=>[f.key,initial[f.key]??(f.type==='checkbox'?false:f.type==='number'?0:'')]))})
  return <form noValidate onSubmit={handleSubmit(async (values,event)=>{setError('');try{await onSubmit(values,((event?.nativeEvent as SubmitEvent)?.submitter as HTMLButtonElement|null)?.value)}catch(err){setError(errorText(err))}})}>
    <div className="form-grid">{fields.map(field=><label key={field.key} className={'field '+(field.wide||field.type==='textarea'?'wide':'')+(field.type==='checkbox'?' checkbox':'')}>
      {field.type!=='checkbox'&&<span>{tr(field.label)}{field.required&&<em> *</em>}</span>}
      {field.type==='textarea'?<textarea rows={4} placeholder={field.placeholder} {...register(field.key)}/>:field.type==='select'?<select {...register(field.key,{onChange:e=>field.onChange?.(e.target.value)})}><option value="">{tr('Sélectionner…')}</option>{field.options?.map(option=>{const item=typeof option==='string'?{value:option,label:option}:option;return <option value={item.value} key={item.value}>{tr(item.label)}</option>})}</select>:field.type==='file'?<input type="file" onChange={e=>setValue(field.key,e.target.files?.[0]?.name||'')}/>:<input type={field.type||'text'} autoComplete={field.type==='password'?(label==='Se connecter'?'current-password':'new-password'):undefined} placeholder={field.placeholder} step={field.type==='number'?'any':undefined} {...register(field.key,{valueAsNumber:field.type==='number',onChange:e=>field.onChange?.(field.type==='checkbox'?(e.target.checked?'1':''):e.target.value)})}/>}
      {field.type==='checkbox'&&<span>{tr(field.label)}</span>}
      {errors[field.key]&&<small className="form-error">{tr(errors[field.key]?.message||'')}</small>}
    </label>)}</div>
    {extra}{error&&<p className="error-box" role="alert">{error}</p>}
    <div className="form-actions">{onCancel&&<button type="button" className="btn secondary" onClick={onCancel}>{tr('Annuler')}</button>}<button className="btn primary" disabled={isSubmitting}>{isSubmitting&&<LoaderCircle size={15} className="animate-spin"/>}{tr(label)}</button></div>
  </form>
}
export function DataTable<T extends {id:string}>({rows,columns,onRow,pageSize=10}:{rows:T[];columns:{label:string;read:(item:T)=>ReactNode}[];onRow?:(item:T)=>void;pageSize?:number}){
  const tr=useTranslate()
  const [page,setPage]=useState(0)
  const pages=Math.max(1,Math.ceil(rows.length/pageSize)),active=Math.min(page,pages-1)
  if(!rows.length)return <Empty/>
  return <><div className="table-scroll"><table><thead><tr>{columns.map(column=><th key={column.label}>{tr(column.label)}</th>)}</tr></thead><tbody>{rows.slice(active*pageSize,active*pageSize+pageSize).map(row=><tr key={row.id} onClick={onRow?()=>onRow(row):undefined} className={onRow?'clickable':''}>{columns.map(column=><td key={column.label}>{column.read(row)}</td>)}</tr>)}</tbody></table></div>{rows.length>pageSize&&<div className="pagination"><span>{active*pageSize+1}–{Math.min((active+1)*pageSize,rows.length)} sur {rows.length}</span><div className="actions"><button className="icon-button" aria-label="Page précédente" disabled={!active} onClick={()=>setPage(active-1)}><ChevronLeft size={16}/></button><span>{active+1} / {pages}</span><button className="icon-button" aria-label="Page suivante" disabled={active===pages-1} onClick={()=>setPage(active+1)}><ChevronRight size={16}/></button></div></div>}</>
}
export const matches=(search:string,...values:unknown[])=>normalize(values.join(' ')).includes(normalize(search))
