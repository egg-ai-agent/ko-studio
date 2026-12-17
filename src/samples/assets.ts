import { render, validateBounds, validateEdit, type Edit } from './edit.ts'
import { readWave } from './wave.ts'

export interface Revision {
  asset:string
  revision:string
  soundId:string
  name:string
  edit:Edit
}

export async function digest(bytes:ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
}

function revisionId(asset:string,e:Edit) {
  return digest(new TextEncoder().encode(JSON.stringify(['pcm-v1',asset,e.start,e.end,e.fadeIn,e.fadeOut,e.gain])).buffer)
}

export async function describe(name:string,file:ArrayBuffer,edit:Edit,soundId:string=crypto.randomUUID()) {
  if (!name.trim() || name.length>64) throw Error('Choose a sound name up to 64 characters.')
  const sound = readWave(file)
  validateEdit(sound,edit)
  const asset = await digest(file)
  const revision = await revisionId(asset,edit)
  return {asset,revision,soundId,name,edit}
}

export function validRevision(ref:Revision) {
  const hash = /^[0-9a-f]{64}$/
  if (!ref || typeof ref.name!=='string' || !ref.name.trim() || ref.name.length>64 ||
    !validId(ref.soundId) || typeof ref.revision!=='string' || !hash.test(ref.revision) ||
    typeof ref.asset!=='string' || !hash.test(ref.asset) ||
    Object.keys(ref).sort().join(' ')!=='asset edit name revision soundId') return false
  validateBounds(1440000,ref.edit)
  return true
}

export function validId(id:unknown): id is string {
  return typeof id==='string' && /^[a-f0-9-]{36}$/.test(id)
}

export async function decodeRevision(ref:Revision,file:ArrayBuffer) {
  if (!validRevision(ref) || await digest(file)!==ref.asset || await revisionId(ref.asset,ref.edit)!==ref.revision)
    throw Error('Sample integrity check failed for '+ref.name)
  const sound = readWave(file)
  validateEdit(sound,ref.edit)
  return {name:ref.name,sound,file,edit:ref.edit,ref}
}

// Originals are immutable and content-addressed. Named clips and projects
// can be removed without breaking other references to the same bytes.
export function database<T>(table:'assets'|'kits',mode:IDBTransactionMode,
  action:(store:IDBObjectStore)=>IDBRequest<T>,assets?:Map<string,ArrayBuffer>):Promise<T> {
  return new Promise((resolve,reject)=>{
    const open = indexedDB.open('ko-studio-instruments',1)
    open.onupgradeneeded=()=>{
      open.result.createObjectStore('assets')
      open.result.createObjectStore('kits')
    }
    open.onerror=()=>reject(open.error)
    open.onblocked=()=>reject(Error('Close other tabs to access local instruments.'))
    open.onsuccess=()=>{
      const db=open.result
      // A named kit and its freshly imported originals commit or abort together.
      const tx=db.transaction(assets?[table,'assets']:table,mode)
      try {
        if(assets) for(const [id,file] of assets) tx.objectStore('assets').put(file,id)
        const request=action(tx.objectStore(table))
        tx.oncomplete=()=>resolve(request.result)
        tx.onabort=()=>reject(tx.error ?? Error('Local storage unavailable.'))
      } catch(error) { tx.abort();reject(error) }
      finally { db.close() }
    }
  })
}

export async function storeFiles(files:Map<string,ArrayBuffer>) {
  if (!files.size) return
  await database('assets','readwrite',store=>{
    let request!:IDBRequest
    for (const [key,bytes] of files) request=store.put(bytes,key)
    return request
  })
}

export async function assetFile(ref:Revision) {
  const file = await database('assets','readonly',s=>s.get(ref.asset))
  if (!(file instanceof ArrayBuffer)) throw Error('Missing sound “'+ref.name+'”. Restore its bundle or replace it.')
  return file
}
export async function loadRevision(ref:Revision) {
  return decodeRevision(ref,await assetFile(ref))
}

export async function saveRevision(name:string,file:ArrayBuffer,edit:Edit,soundId?:string) {
  const ref=await describe(name,file,edit,soundId)
  const result=render(readWave(file),edit)
  if (result.peak>1) throw Error('Reduce gain or normalise before assigning this sound.')
  await storeFiles(new Map([[ref.asset,file]]))
  return ref
}
