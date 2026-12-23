import jpeg from 'npm:jpeg-js@0.4.4'
import {zipSync,unzipSync,strToU8} from 'npm:fflate@0.8.4'
import {SaxesParser} from 'npm:saxes@6.0.0'
import {Input,Output,MP4,WEBM,BufferSource,BufferTarget,Mp4OutputFormat,WebMOutputFormat,Conversion} from 'npm:mediabunny@1.66.8'
function check(ok){if(!ok)throw Error('format')}
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b)
function number(x){
 check(typeof x==='number'||typeof x==='string'&&/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(x))
 check(Math.abs(+x)<=1e8)
 return +x
}
function stl(b){
 const view=new DataView(b.buffer,b.byteOffset,b.byteLength)
 const count=b.length>=84?view.getUint32(80,true):0
 const binary=count>0&&84+50*count===b.length
 const out=new Uint8Array(binary?b.length:Math.min(20971520,b.length+84))
 const data=new DataView(out.buffer)
 let n=0
 function face(values){
  check(values.length===12)
  values.forEach((x,i)=>data.setFloat32(84+n*50+i*4,number(x),true))
  n++
 }
 if(binary){
  for(let j=0;j<count;j++)face(Array.from({length:12},(_,i)=>view.getFloat32(84+j*50+i*4,true)))
 }else{
  check(b.length<=8000000)
  const s=decode(b).trim()
  const re=/^solid(?:[ \t][^\r\n]*)?\r?\n([\s\S]+)\bendsolid(?:[ \t][^\r\n]*)?$/i.exec(s)
  check(re)
  const rows=re[1].trim().split(/\s+/)
  for(let i=0;i<rows.length;i+=21){
   const a=rows.slice(i,i+21)
   check([0,1,5,6,7,11,15,19,20].map(j=>a[j]).join(' ')==='facet normal outer loop vertex vertex vertex endloop endfacet')
   face([2,3,4,8,9,10,12,13,14,16,17,18].map(j=>a[j]))
  }
 }
 check(n>0)
 data.setUint32(80,n,true)
 return out.slice(0,84+50*n)
}
// Rebuild a core mesh package from geometry only. Never copy auxiliary archive entries.
function model(b){
 check(b[0]===80&&b[1]===75)
 let found=0,entries=0
 const z=unzipSync(b,{filter:f=>{
  check(++entries<=128)
  if(f.name.toLowerCase()!=='3d/3dmodel.model')return false
  check(++found===1&&f.originalSize>0&&f.originalSize<=10_000_000)
  return true
 }})
 check(found===1)
 const xml=decode(Object.values(z)[0])
 check(!/<!DOCTYPE/i.test(xml))
 const core='http://schemas.microsoft.com/3dmanufacturing/core/2015/02'
 const rel='http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel'
 let body='',stack=[],vertices=0,faces=0,items=0
 const ids=new Set()
 const parser=new SaxesParser()
 const id=x=>{const n=number(x);check(Number.isInteger(n)&&n>0);return n}
 parser.on('opentag',({name:k,attributes:a})=>{
  const parent=stack.at(-1)
  stack.push(k)
  check(stack.length<=24)
  if(stack.includes('metadata'))return
  check(({model:undefined,resources:'model',object:'resources',mesh:'object',vertices:'mesh',vertex:'vertices',triangles:'mesh',triangle:'triangles',build:'model',item:'build'})[k]===parent)
  let attrs=''
  switch(k){
   case 'model':{
    const unit=a.unit||'millimeter'
    check(['micron','millimeter','centimeter','inch','foot','meter'].includes(unit))
    attrs=' xmlns="'+core+'" unit="'+unit+'"';break
   }
   case 'object':{
    const n=id(a.id);check(!ids.has(n));ids.add(n)
    vertices=faces=0;attrs=' id="'+n+'" type="model"';break
   }
   case 'vertex':
    vertices++
    for(const key of ['x','y','z'])attrs+=' '+key+'="'+number(a[key])+'"'
    break
   case 'triangle':
    faces++
    for(const key of ['v1','v2','v3']){
     const v=number(a[key]);check(Number.isInteger(v)&&v>=0&&v<vertices)
     attrs+=' '+key+'="'+v+'"'
    }
    break
   case 'item':{
    const n=id(a.objectid);check(ids.has(n));items++
    attrs=' objectid="'+n+'"'
    if(a.transform){const t=a.transform.trim().split(/\s+/).map(number);check(t.length===12);attrs+=' transform="'+t.join(' ')+'"'}
    break
   }
   case 'resources':case 'mesh':case 'vertices':case 'triangles':case 'build':break
   default:check(false)
  }
  body+='<'+k+attrs+'>'
  check(body.length<14000000)
 })
 parser.on('closetag',()=>{
  const k=stack.pop()
  if(k==='metadata'||stack.includes('metadata'))return
  if(k==='object')check(faces>0)
  body+='</'+k+'>'
 })
 parser.write(xml).close()
 check(items&&faces&&body.startsWith('<model '))
 return zipSync({
  '[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
  '_rels/.rels':strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="'+rel+'"/></Relationships>'),
  '3D/3dmodel.model':strToU8(body)
 },{level:1})
}
export async function clean(ext,b){
 check(b.length&&b.length<=20971520)
 if(ext==='stl')return stl(b)
 if(ext==='3mf')return model(b)
 if(ext==='jpg'){
  const img=jpeg.decode(b,{maxResolutionInMP:5,maxMemoryUsageInMB:90,tolerantDecoding:false,useTArray:true})
  return jpeg.encode({width:img.width,height:img.height,data:img.data},91).data
 }
 check(ext==='mp4'||ext==='webm')
 const mp4=ext==='mp4'
 const input=new Input({formats:[mp4?MP4:WEBM],source:new BufferSource(b)})
 const video=await input.getPrimaryVideoTrack()
 check(video&&await video.getFirstTimestamp()>=-1)
 const output=new Output({format:mp4?new Mp4OutputFormat():new WebMOutputFormat(),target:new BufferTarget()})
 const conversion=await Conversion.init({input,output,tags:{},tracks:'primary'})
 check(conversion.isValid&&conversion.utilizedTracks.includes(video))
 await conversion.execute()
 return new Uint8Array(output.target.buffer)
}
