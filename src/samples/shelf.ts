import { validateEdit, type Edit } from './edit.ts'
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
    const entry:Entry = await transaction('readonly',store=>store.get(name))
    if (entry?.version !== 1 || !(entry.file instanceof ArrayBuffer) || !entry.edit)
      throw Error('Missing or incompatible sample.')
    const sound = readWave(entry.file)
    validateEdit(sound,entry.edit)
    return {name,sound,file:entry.file,edit:entry.edit}
  },
  async save(name:string, file:ArrayBuffer, edit:Edit) {
    if (!name.trim() || name.length > 64) throw Error('Enter a name up to 64 characters.')
    const entry:Entry = {version:1,file,edit}
    // A snapshot is append-only even when another tab saves the same name.
    await transaction('readwrite',store=>store.add(entry,name))
  },
  remove(name:string) {
    return transaction('readwrite',store=>store.delete(name))
  },
}
