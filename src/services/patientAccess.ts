import {z} from 'zod'
import type {Data,Patient,User} from '../types'
import {normalize,uid} from '../utils/format'
import {demoPassword} from '../mocks/seed'
import {audit,requireUser,transact} from './transaction'

type Verifier=NonNullable<User['portalPassword']>
async function derive(password:string,salt:string,iterations:number){
  if(!globalThis.crypto?.subtle)throw Error('Utilisez HTTPS ou localhost pour gérer les mots de passe.')
  const encoder=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits'])
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations},key,256)
  return btoa(String.fromCharCode(...new Uint8Array(bits)))
}

export async function verifyPassword(user:User,password:string){
  const saved=user.portalPassword
  if(!saved)return password===demoPassword
  return saved.hash===await derive(password,saved.salt,saved.iterations)
}

export async function preparePortalPassword(password:string){
  const {user}=requireUser('owner','manage')
  if(password.trim().length<8||password===demoPassword)throw Error('Choisissez un mot de passe personnel de 8 caractères minimum, différent du mot de passe de démonstration.')
  const salt=uid(),iterations=600000
  const hash=await derive(password,salt,iterations)
  if(requireUser('owner','manage').user.id!==user.id)throw Error('La session a changé.')
  return {salt,iterations,hash}
}

export function attachPortal(data:Data,owner:User,patient:Patient,email:string,portalPassword:Verifier){
  if(owner.role!=='CABINET_OWNER'||patient.tenantId!==owner.tenantId||patient.archived)throw Error('Dossier indisponible.')
  const address=z.string().trim().email('Adresse de connexion invalide.').parse(email)
  if(data.users.some(u=>u.tenantId===owner.tenantId&&u.patientId===patient.id))throw Error('Un compte existe déjà pour ce dossier.')
  if(data.users.some(u=>normalize(u.email)===normalize(address)))throw Error('Cet email est déjà utilisé.')
  const account:User={id:uid(),tenantId:owner.tenantId,patientId:patient.id,name:patient.name,role:'PATIENT',active:true,email:address,portalPassword}
  data.users.push(account)
  audit(data,owner,'Créer le compte patient',account.id)
}

export async function resetPatientPassword(patientId:string,password:string){
  const portalPassword=await preparePortalPassword(password)
  return transact('owner','manage','Réinitialiser le mot de passe patient',(data,owner)=>{
    const account=data.users.find(u=>u.tenantId===owner.tenantId&&u.role==='PATIENT'&&u.patientId===patientId)
    if(!account)throw Error('Compte patient introuvable.')
    account.portalPassword=portalPassword
    return {id:account.id}
  })
}

export async function createPatientAccount(patientId:string,email:string,password:string){
  const verifier=await preparePortalPassword(password)
  return transact('owner','manage','Activer le portail patient',(data,owner)=>{
    const patient=data.patients.find(p=>p.id===patientId&&p.tenantId===owner.tenantId)
    if(!patient)throw Error('Dossier introuvable.')
    attachPortal(data,owner,patient,email,verifier)
    return patient
  })
}
