import { crc32 } from './archive.ts'

// Single-volume, uncompressed, UTF-8 ZIP. Only generated relative paths.
// Stored WAVs avoid a compression dependency and can be inspected individually.
export function storeZip(files:Map<string,Uint8Array<ArrayBuffer>>,limit:number) {
  const enc=new TextEncoder()
  const data:BlobPart[]=[], index:BlobPart[]=[]
  let start=0,size=0
  if(!files.size || files.size>64) throw Error('Invalid exchange entry count.')
  for(const [name,bytes] of files) {
    if(!/^(?:samples\/)?[A-Za-z0-9_-]+\.(?:wav|txt|json)$/.test(name)||name.length>128)
      throw Error('Invalid exchange path.')
    const key=enc.encode(name)
    const local=new DataView(new ArrayBuffer(30))
    local.setUint32(0,0x04034b50,true)
    local.setUint16(4,20,true)
    local.setUint16(6,0x800,true)
    local.setUint16(12,33,true) // DOS 1980-01-01, no local timestamps
    local.setUint32(14,crc32(bytes),true)
    local.setUint32(18,bytes.length,true)
    local.setUint32(22,bytes.length,true)
    local.setUint16(26,key.length,true)
    const record=new DataView(new ArrayBuffer(46))
    record.setUint32(0,0x02014b50,true)
    record.setUint16(4,20,true)
    new Uint8Array(record.buffer,6,26).set(new Uint8Array(local.buffer,4))
    record.setUint32(42,start,true)
    data.push(local.buffer,key,bytes)
    index.push(record.buffer,key)
    start+=30+key.length+bytes.length
    size+=46+key.length
    if(start+size+22>limit) throw Error('Manual ZIP exceeds 128 MiB. Select a smaller kit.')
  }
  const end=new DataView(new ArrayBuffer(22))
  end.setUint32(0,0x06054b50,true)
  end.setUint16(8,files.size,true)
  end.setUint16(10,files.size,true)
  end.setUint32(12,size,true)
  end.setUint32(16,start,true)
  return new Blob([...data,...index,end.buffer],{type:'application/zip'})
}
