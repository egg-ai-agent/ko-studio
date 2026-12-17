import { instrument, validateInstrument } from './instrument.ts'
import { validId } from '../samples/assets.ts'
import { byNote } from '../midi/profile.ts'
import { presets, voices, type Pattern } from './pattern.ts'

export type Quantise = 1 | 2 | 4
export interface Project {
  version: 2
  id:string
  seed:number
  kitId:string|null
  pattern: Pattern
  prefs: { channel: number, velocity: number, quantise: Quantise, numbers: boolean }
}
export function initial(): Project {
  return { version: 2, id:crypto.randomUUID(), seed:133, kitId:null, pattern: presets[0].create(), prefs: { channel:1, velocity:100, quantise:1, numbers:false } }
}

function integer(n: unknown, min: number, max: number) {
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max
}
function name(n: unknown) { return typeof n === 'string' && n.trim() && n.length <= 48 }
function exact(obj: unknown, keys: string) {
  return !!obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).sort().join(' ') === keys
}

export function validate(raw: unknown): Project {
  let doc = raw as Project
  if ((raw as {version?:unknown})?.version===1) {
    if (!exact(doc,'pattern prefs version') || !exact(doc.pattern,'bars bpm name swing tracks') ||
      !Array.isArray(doc.pattern.tracks) || doc.pattern.tracks.length>48 ||
      doc.pattern.tracks.some(t=>!exact(t,'mute name note solo steps voice'))) throw Error('Invalid legacy project.')
    doc = structuredClone(doc)
    Object.assign(doc,{version:2,id:crypto.randomUUID(),seed:133,kitId:null})
    doc.pattern.id=crypto.randomUUID()
    for (const row of doc.pattern.tracks) Object.assign(row,{id:crypto.randomUUID(),instrument:instrument()})
  }
  if (doc?.version !== 2) throw Error('Unsupported project version. Expected version 1 or 2.')
  const { pattern: p, prefs } = doc
  if (!exact(doc,'id kitId pattern prefs seed version') || !validId(doc.id) || !validId(p?.id) ||
      !integer(doc.seed,0,2147483647) || (doc.kitId!==null && !validId(doc.kitId)) || !exact(prefs,'channel numbers quantise velocity') ||
      !integer(prefs.channel,1,16) || !integer(prefs.velocity,1,127) ||
      ![1,2,4].includes(prefs.quantise) || typeof prefs.numbers !== 'boolean' ||
      !exact(p,'bars bpm id name swing tracks') || !name(p.name) || !integer(p.bpm,40,240) ||
      !integer(p.swing,50,70) || ![1,2,4].includes(p.bars) ||
      !Array.isArray(p.tracks) || !integer(p.tracks.length,1,48)) throw Error('Invalid pattern or preferences.')
  const assigned = new Set<number>()
  const ids = new Set<string>()
  for (const t of p.tracks) {
    if (!exact(t,'id instrument mute name note solo steps voice') || !validId(t.id) || !name(t.name) || !voices.includes(t.voice) ||
      typeof t.mute !== 'boolean' || typeof t.solo !== 'boolean' || !byNote.has(t.note) ||
      assigned.has(t.note) || !Array.isArray(t.steps) || t.steps.length !== 64)
      throw Error('Expected unique pad addresses, track labels and 64 slots per track.')
    validateInstrument(t.instrument)
    for (const id of [t.id,t.instrument.id]) {
      if (ids.has(id)) throw Error('Duplicate track or instrument ID.')
      ids.add(id)
    }
    assigned.add(t.note)
    for (const h of t.steps) {
      if (h !== null && (!exact(h,h?.ticks===undefined?'duration probability velocity':'duration probability ticks velocity') ||
        (h.ticks!==undefined && !integer(h.ticks,1,65535)) || !integer(h.velocity,1,127) ||
        !integer(h.probability,0,100) || !integer(h.duration,5,95))) throw Error('Invalid step values.')
    }
  }
  return doc
}

export function parseJson(text: string) {
  if (text.length > 512000) throw Error('Project is too large.')
  return validate(JSON.parse(text))
}

// One atomic record per named snapshot plus a separate working copy.
export class Library {
  private db?: IDBDatabase
  async open() {
    this.db = await new Promise<IDBDatabase>((resolve,reject) => {
      const request = indexedDB.open('ko-studio',1)
      request.onupgradeneeded = () => request.result.createObjectStore('patterns')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(Error('Close other KO Studio tabs to unlock local storage.'))
    })
    this.db.onversionchange = () => this.db?.close()
  }

  private transaction<T>(mode: IDBTransactionMode, run:(store: IDBObjectStore) => IDBRequest<T>) {
    return new Promise<T>((resolve,reject) => {
      if (!this.db) throw Error('Local storage unavailable. Export JSON to keep your work.')
      const tx = this.db.transaction('patterns', mode)
      const request = run(tx.objectStore('patterns'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error ?? Error('Storage transaction failed.'))
    })
  }

  async read(title?: string) {
    const key=title ? 'saved/'+title : 'workspace'
    let migrated:Project|undefined
    const raw=await this.transaction('readwrite',s=>{
      const request=s.get(key)
      request.onsuccess=()=>{
        if(request.result?.version!==1) return
        try {
          migrated=validate(request.result)
          s.put(migrated,key)
        } catch { /* Leave malformed data intact for the recovery flow below. */ }
      }
      return request
    })
    if (raw === undefined && !title) return initial()
    return migrated ?? validate(raw)
  }

  put(doc: Project, named = false, previous?: string) {
    validate(doc)
    return this.transaction('readwrite', s => {
      if (previous && previous !== doc.pattern.name) s.delete('saved/' + previous)
      return s.put(doc, named ? 'saved/' + doc.pattern.name : 'workspace')
    })
  }

  async names() {
    const keys = await this.transaction('readonly', s => s.getAllKeys())
    return keys.map(String).filter(k => k.startsWith('saved/')).map(k => k.slice(6))
  }

  remove(title?: string) {
    return this.transaction('readwrite', s => s.delete(title ? 'saved/' + title : 'workspace'))
  }
}

const recoveryKey = 'ko-studio.pending.v1'

export class Workspace {
  private history: Project[] = []
  private future: Project[] = []
  private observers = new Set<() => void>()
  private state = { doc:initial(), ready:false, saved:false, error:'', undo:false, redo:false, names:[] as string[] }
  private library = new Library()
  private writable = false
  private writes = 0
  snapshot = () => this.state
  subscribe = (fn: () => void) => {
    this.observers.add(fn)
    return () => { this.observers.delete(fn) }
  }
  private update(change: Partial<typeof this.state>) {
    this.state = { ...this.state, ...change, undo:!!this.history.length, redo:!!this.future.length }
    this.observers.forEach(fn => fn())
  }
  get doc() { return this.state.doc }
  report = (error: unknown) => this.update({ error: error instanceof Error ? error.message : String(error) })

  async restore() {
    try {
      await this.library.open()
      this.update({ names:await this.library.names() })
      const pending = localStorage.getItem(recoveryKey)
      const doc = pending ? parseJson(pending) : await this.library.read()
      if (pending) {
        await this.library.put(doc)
        if (localStorage.getItem(recoveryKey) === pending) localStorage.removeItem(recoveryKey)
      }
      this.writable = true
      this.update({ doc, saved:true })
    } catch (error) {
      this.report('Autosave paused. Reset the workspace to recover or export JSON. ' + String(error))
    } finally { this.update({ ready:true }) }
  }

  // Navigating can abort an IndexedDB transaction. Journal just the unsaved
  // working copy at the lifecycle boundary, never in the scheduling loop.
  checkpoint() {
    if (this.writable && !this.state.saved) {
      try { localStorage.setItem(recoveryKey, JSON.stringify(this.doc)) }
      catch (error) { this.report(error) }
    }
  }

  private apply(doc: Project) {
    this.update({ doc, saved:false })
    if (!this.writable) return
    const id = ++this.writes
    void this.library.put(doc).then(() => {
      if (this.writes === id) {
        this.update({saved:true})
        const pending = localStorage.getItem(recoveryKey)
        if (pending && pending === JSON.stringify(doc)) localStorage.removeItem(recoveryKey)
      }
    }).catch(this.report)
  }

  edit(change: (doc: Project) => void, merge = false) {
    if (!this.state.ready) return
    const doc = structuredClone(this.doc)
    change(doc)
    validate(doc)
    if (!merge) {
      this.history.push(this.doc)
      if (this.history.length > 64) this.history.shift()
    }
    this.future = []
    this.apply(doc)
  }
  replace(doc: Project) { this.edit(next => Object.assign(next, structuredClone(validate(doc)))) }
  undo = () => {
    const old = this.history.pop()
    if (old) { this.future.push(this.doc); this.apply(old) }
  }
  redo = () => {
    const next = this.future.pop()
    if (next) { this.history.push(this.doc); this.apply(next) }
  }

  async save(previous?: string) {
    await this.library.put(this.doc, true, previous)
    this.update({ names: await this.library.names() })
  }
  async load(title: string) { this.replace((await this.library.read(title))) }
  async rename(from: string,to: string) {
    const saved = await this.library.read(from)
    saved.pattern.name = to
    await this.library.put(saved,true,from)
    this.update({ names:await this.library.names() })
  }
  async remove(title: string) {
    await this.library.remove(title)
    this.update({ names:await this.library.names() })
  }
  async reset() {
    localStorage.removeItem(recoveryKey)
    await this.library.remove()
    this.writable = true
    this.history = []
    this.future = []
    this.update({ error:'' })
    this.apply(initial())
  }
}
