import { assetFile, decodeRevision, storeFiles, type Revision } from '../samples/assets.ts'
import { maxBytes } from '../samples/wave.ts'
import { validateKit, type Kit } from './kits.ts'
import { validate, type Project } from './library.ts'

export const maxBundle=128*1024*1024
export type Content={kind:'project',value:Project}|{kind:'kit',value:Kit}

function references(doc:Content) {
  const slots=doc.kind==='kit'?validateKit(doc.value).slots:validate(doc.value).pattern.tracks
  return slots.flatMap(s=>s.instrument.clip ? [s.instrument.clip] : [])
}

// Length-prefixed UTF-8 manifest followed by unique source files in first-use order.
export async function pack(doc:Content,fetchFile:(ref:Revision)=>Promise<ArrayBuffer>=assetFile) {
  const files=new Map<string,ArrayBuffer>()
  let size=0
  for (const ref of references(doc)) {
    if (!files.has(ref.asset)) {
      const file=await fetchFile(ref)
      size+=file.byteLength
      if (size>maxBundle) throw Error('Bundle exceeds 128 MiB.')
      files.set(ref.asset,file)
    }
    await decodeRevision(ref,files.get(ref.asset)!)
  }
  const header=new TextEncoder().encode(JSON.stringify({format:'KO1',...doc,sizes:[...files.values()].map(f=>f.byteLength)}))
  if (size+4+header.length>maxBundle) throw Error('Bundle exceeds 128 MiB.')
  const prefix=new DataView(new ArrayBuffer(4))
  prefix.setUint32(0,header.length,true)
  return new Blob([prefix,header,...files.values()],{type:'application/octet-stream'})
}

export async function unpack(blob:Blob) {
  if (blob.size<5 || blob.size>maxBundle) throw Error('Invalid bundle size.')
  const length=new DataView(await blob.slice(0,4).arrayBuffer()).getUint32(0,true)
  if (length>512000 || length+4>blob.size) throw Error('Invalid manifest size.')
  const header=JSON.parse(await blob.slice(4,4+length).text())
  if (header?.format!=='KO1'||!['project','kit'].includes(header.kind)||!Array.isArray(header.sizes) ||
    Object.keys(header).sort().join(' ')!=='format kind sizes value') throw Error('Unknown bundle.')
  const content:Content=header.kind==='project'?{kind:'project',value:validate(header.value)}:
    {kind:'kit',value:validateKit(header.value)}
  let offset=4+length
  const files=new Map<string,ArrayBuffer>()
  for (const ref of references(content)) {
    if (!files.has(ref.asset)) {
      const bytes=header.sizes[files.size]
      if (!Number.isInteger(bytes)||bytes<=0||bytes>maxBytes||offset+bytes>blob.size) throw Error('Missing bundle audio.')
      files.set(ref.asset,await blob.slice(offset,offset+bytes).arrayBuffer())
      offset+=bytes
    }
    await decodeRevision(ref,files.get(ref.asset)!)
  }
  if (offset!==blob.size || header.sizes.length!==files.size) throw Error('Unexpected bundle data.')
  return {content,files}
}

export async function restoreBundle(file:File) {
  const {content,files}=await unpack(file)
  await storeFiles(files)
  return content
}
