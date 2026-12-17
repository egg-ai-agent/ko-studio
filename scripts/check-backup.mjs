// Read only the path provided. No extracted files, filenames, sample names or MIDI.
import { openAsBlob } from 'node:fs'
import { createHash } from 'node:crypto'
import { inspectBackup } from '../src/device/reads.ts'
import { inspectProject } from '../src/device/project.ts'
import { readWave } from '../src/samples/wave.ts'

async function check(path) {
  if(!path) throw Error('Supply a local .pak or .ppak path.')
  const file=await openAsBlob(path)
  const pack=await inspectBackup(file)
  const hash=createHash('sha256')
  for await(const chunk of file.stream()) hash.update(chunk)
  const formats={}, projects=[]
  let rejectedWavs=0
  try {
    for(const slot of pack.samples.keys()) {
      const data=await pack.session.request({kind:'sample',slot})
      try {
        const wav=readWave(data.buffer)
        const key=wav.rate+' Hz · '+wav.channels.length+' ch'
        formats[key]=(formats[key]??0)+1
      } catch {rejectedWavs++}
    }
    for(const slot of pack.projects.keys()) {
      const data=await pack.session.request({kind:'project',slot})
      const project=inspectProject(data)
      const pads=[...project.assignments.values()]
      projects.push({slot,directoriesOnly:project.directoriesOnly,padRecords:pads.length,
        assigned:pads.filter(p=>p.slot).length,missing:pads.filter(p=>p.slot&&!pack.samples.has(p.slot)).length,
        patterns:project.patterns.length,scenes:project.scenes.length,opaque:project.unknown.length})
    }
  } finally {pack.session.close()}
  console.log(JSON.stringify({sha256:hash.digest('hex'),bytes:file.size,kind:pack.kind,
    capturedOS:pack.version,sounds:pack.samples.size,formats,rejectedWavs,projects},null,2))
  if(rejectedWavs||projects.some(p=>p.missing)) process.exitCode=1
}
check(process.argv[2]).catch(error=>{
  console.error(error.code==='ENOENT'?'Backup file not found.':error.message)
  process.exitCode=1
})
