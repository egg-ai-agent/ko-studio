import { validateEdit, type Edit } from './edit.ts'
import { digest, describe, storeFiles, loadRevision, type Revision } from './assets.ts'
import { readWave } from './wave.ts'

interface Entry {
  version: 1
  file: ArrayBuffer
  edit: Edit
}

function transaction<T>(mode:IDBTransactionMode, run:(store:IDBObjectStore)=>IDBRequest<T>) {
  return new Promise<T>((resolve,reject) => {
    const open = indexedDB.open('ko-studio-samples',1)
    open.onupgradeneeded = () => open.result.createObjectStore('clips')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('clips',mode)
        const result = run(tx.objectStore('clips'))
        tx.oncomplete = () => resolve(result.result)
        tx.onabort = () => reject(tx.error)
      } catch (error) { reject(error) }
      finally { db.close() }
    }
  })
}

export const shelf = {
  async names() {
    const keys = await transaction('readonly',store=>store.getAllKeys())
    return keys.filter((k): k is string => typeof k === 'string')
  },
  async load(name:string) {
    const entry:Entry | {version:2,ref:Revision} = await transaction('readonly',store=>store.get(name))
    if (entry?.version===2) return loadRevision(entry.ref)
    if (entry?.version !== 1 || !(entry.file instanceof ArrayBuffer) || !entry.edit)
      throw Error('Missing or incompatible sample.')
    const sound = readWave(entry.file)
    validateEdit(sound,entry.edit)
    // Stable lineage for legacy named snapshots without rewriting their bytes.
    const id=await digest(new TextEncoder().encode('legacy/'+name+'/'+await digest(entry.file)).buffer)
    const ref=await describe(name,entry.file,entry.edit,id.slice(0,36))
    return {name,sound,file:entry.file,edit:entry.edit,ref}
  },
  async save(name:string, file:ArrayBuffer, edit:Edit,soundId?:string) {
    if (!name.trim() || name.length > 64) throw Error('Enter a name up to 64 characters.')
    const ref=await describe(name,file,edit,soundId)
    await storeFiles(new Map([[ref.asset,file]]))
    const entry={version:2,ref}
    // A snapshot is append-only even when another tab saves the same name.
    await transaction('readwrite',store=>store.add(entry,name))
    return ref
  },
  remove(name:string) {
    return transaction('readwrite',store=>store.delete(name))
  },
}
