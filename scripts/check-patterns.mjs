// Offline only. Compare local member shapes against the historical P01 observations.
// No sample decoding, archive extraction, device access or persistent output.
import { openAsBlob } from 'node:fs'
import { createHash } from 'node:crypto'
import { inspectBackup } from '../src/device/reads.ts'
import { inspectProject, patternLayout } from '../src/device/project.ts'

const observations=[
  {group:'A',number:22,bytes:88,prefix:[1,1,12,0,0,0]},
  {group:'B',number:4,bytes:32,prefix:[1,1,4,0,35,0]},
]

function compare(project,expected) {
  const label=expected.group+String(expected.number).padStart(2,'0')
  const refs=project.scenes.filter(s=>s.patterns['ABCD'.indexOf(expected.group)]===expected.number)
  const result={label,referencedBy:refs.map(s=>s.number)}
  const member=[...project.entries].find(([name])=>name.toUpperCase()==='PATTERNS/'+label)?.[1]
  if(!member) return {...result,status:'missing'}
  const {bytes}=member
  const same=bytes.length===expected.bytes && expected.prefix.every((byte,n)=>bytes[n]===byte)
  const layout=patternLayout(bytes)
  return {...result,status:same?'size and prefix match':'different',bytes:bytes.length,
    marker:layout?.marker,secondByte:layout?.second,wordAt2:layout?.word,possibleStride:layout?.stride,
    decoded:project.patterns.some(p=>p.group===expected.group && p.number===expected.number)}
}

async function check(path) {
  if(!path) throw Error('Supply a local .pak or .ppak path.')
  const file=await openAsBlob(path)
  const backup=await inspectBackup(file)
  try {
    const hash=createHash('sha256')
    for await(const bytes of file.stream()) hash.update(bytes)
    const report={sha256:hash.digest('hex'),bytes:file.size,kind:backup.kind,capturedOS:backup.version,
      projectCount:backup.projects.size,archivedSounds:backup.samples.size,
      scope:'Local P01 only. A prefix match cannot establish content identity or musical meaning.'}
    if(!backup.projects.has(1)) return {...report,project:null}
    const tar=await backup.session.request({kind:'project',slot:1})
    const project=inspectProject(tar)
    const assigned=[...project.assignments.values()].filter(p=>p.slot)
    return {...report,project:{slot:1,bytes:tar.length,bpm:project.bpm,assigned:assigned.length,
      missingSounds:assigned.filter(p=>!backup.samples.has(p.slot)).length,
      scene6:project.scenes.find(s=>s.number===6)?.patterns??null,
      targets:observations.map(t=>compare(project,t))}}
  } finally {backup.session.close()}
}

check(process.argv[2]).then(report=>{
  console.log(JSON.stringify(report,null,2))
  if(!report.project || report.project.targets.some(t=>t.status==='missing')) process.exitCode=2
}).catch(error=>{
  console.error(error.code?'Could not read the local archive.':error.message)
  process.exitCode=1
})
