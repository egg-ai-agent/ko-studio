import { crc32 as checksum,deflateRawSync } from 'node:zlib'
import { example } from '../src/samples/examples.ts'

// Synthetic test data only. No hardware dumps, no actual device IDs or personal data.
export function projectFixture(mode:'mixed'|'notes'|'folders'|'recent'|'prefixes'='mixed') {
  const settings=Buffer.alloc(222,0x7b)
  settings.writeFloatLE(126,4)
  const pad=Buffer.alloc(26)
  pad[1]=17
  pad[24]=60
  const scenes=Buffer.alloc(712)
  scenes.set([1,0,0,0,4,4],7)
  scenes.set([2,1,1],612)
  const entries=new Map([
    ['pads/a/p01',pad],
    ['patterns/a01',Buffer.from([0,1,2,0,0,0,0,60,96,20,0,7, 24,0,1,0,0,2,0,3])],
    ['settings',settings],['scenes',scenes],['opaque',Buffer.from('preserve me')],
  ])
  if(mode==='notes') {
    entries.delete('opaque')
    entries.set('patterns/a01',Buffer.from([0,1,2,0,0,0,0,60,96,20,0,0, 48,0,0,60,72,12,0,0]))
  }
  if(mode==='folders') {
    entries.clear()
    entries.set('pads',Buffer.alloc(0))
    entries.set('patterns',Buffer.alloc(0))
  }
  if(mode==='prefixes') {
    entries.delete('patterns/a01')
    entries.set('patterns/a22', Buffer.concat([Buffer.from([1,1,12,0,0,0]),Buffer.alloc(82)]))
    entries.set('patterns/b04', Buffer.concat([Buffer.from([1,1,4,0,35,0]),Buffer.alloc(26)]))
    scenes.set([22,4,6,6,4,4],7+5*6)
  }
  if(mode==='recent') {
    entries.delete('opaque')
    entries.set('patterns/a22', Buffer.concat([Buffer.from([1,1,12,0]), Buffer.alloc(84)]))
  }
  const blocks:Buffer[]=[]
  for(const [name,content] of entries) {
    const header=Buffer.alloc(512)
    header.write(name)
    header.write(content.length.toString(8),124)
    header.fill(32,148,156)
    header[156]=mode==='folders'?53:48
    const sum=header.reduce((s,v)=>s+v,0)
    header.write(sum.toString(8).padStart(6,'0')+'\0 ',148)
    blocks.push(header,content,Buffer.alloc((512-content.length%512)%512))
  }
  return Buffer.concat([...blocks,Buffer.alloc(1024)])
}

export function archiveFixture(extra='opaque',mode:Parameters<typeof projectFixture>[0]='mixed') {
  const chunks:Buffer[]=[],list:Buffer[]=[]
  let offset=0
  const meta=JSON.stringify({pak_type:'project',pak_version:1,device_version:'2.5.1',device_sku:'fixture'})
  for (const [key,bytes] of [
    ['/meta.json',Buffer.from(meta)],['/projects/P01.tar',projectFixture(mode)],
    ['/sounds/017 Generated.wav',Buffer.from(example('Handclap'))],[extra,Buffer.from('ok')],
  ] as const) {
    const filename=Buffer.from(key)
    const method=key==='/meta.json'?0:8
    const data=method?deflateRawSync(bytes):bytes
    const local=Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50)
    local.writeUInt16LE(20,4)
    local.writeUInt16LE(method,8)
    local.writeUInt32LE(checksum(bytes),14)
    local.writeUInt32LE(data.length,18)
    local.writeUInt32LE(bytes.length,22)
    local.writeUInt16LE(filename.length,26)
    const header=Buffer.alloc(46)
    header.writeUInt32LE(0x02014b50)
    header.writeUInt16LE(20,4)
    local.copy(header,6,4,30)
    header.writeUInt32LE(offset,42)
    list.push(header,filename)
    chunks.push(local,filename,data)
    offset+=local.length+filename.length+data.length
  }
  const directory=Buffer.concat(list)
  const footer=Buffer.alloc(22)
  footer.writeUInt32LE(0x06054b50)
  footer.writeUInt16LE(4,8)
  footer.writeUInt16LE(4,10)
  footer.writeUInt32LE(directory.length,12)
  footer.writeUInt32LE(offset,16)
  return Buffer.concat([...chunks,directory,footer])
}
