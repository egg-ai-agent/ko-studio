import { useState } from 'react'
import type { Inspection } from '../device/local-copy.ts'
import { patternLayout } from '../device/project.ts'

export function NativeMembers({project}:{project:Inspection}) {
  const names=[...project.entries.keys()].sort()
  const [name,choose]=useState(names.find(n=>/^patterns\//i.test(n))??names[0])
  const [start,page]=useState(0)
  const {offset,bytes}=project.entries.get(name)!
  const pattern=/^patterns\/([a-d])(\d\d)$/i.exec(name)
  const layout=pattern && patternLayout(bytes)
  const unknown=project.unknown.includes(name)
  const end=Math.min(start+256,bytes.length)
  const lines=[]
  for(let at=start;at<end;at+=16) {
    const hex=Array.from(bytes.subarray(at,at+16),n=>n.toString(16).padStart(2,'0'))
    lines.push(at.toString(16).padStart(6,'0')+'  '+hex.join(' '))
  }
  const refs=pattern && project.scenes.filter(s=>s.patterns['ABCD'.indexOf(pattern[1].toUpperCase())]===Number(pattern[2]))
  return <details className="native-members">
    <summary>Original project bytes · {names.length} files</summary>
    <select aria-label="Project member" value={name} onChange={e=>{choose(e.target.value);page(0)}}>
      {names.map(n=><option key={n}>{n}</option>)}
    </select>
    <p>{bytes.length} bytes · TAR offset {offset} · {unknown?'Undecoded':'Partially decoded'} · Original preserved</p>
    {layout && <p>Marker {layout.marker} · byte 1 = {layout.second} · little-endian word at 2 = {layout.word}
      {layout.stride?' · '+layout.stride+' bytes per possible record':''}
      {unknown?' · Layout hypothesis only. No musical interpretation.':' · 8-byte layout. Final flag meaning unknown.'}</p>}
    {refs && <p>Referenced by scenes {refs.map(s=>s.number).join(', ')||'—'}</p>}
    <pre>{lines.join('\n')}</pre>
    <button className="control" disabled={!start} onClick={()=>page(start-256)}>Previous bytes</button>
    <button className="control" disabled={end===bytes.length} onClick={()=>page(end)}>Next bytes</button>
  </details>
}
