import {BrowserRouter,Link,Navigate,useLocation,useNavigate,matchPath} from 'react-router-dom'
import {useState,useEffect,useRef} from 'react'
import {Sprout,EllipsisVertical,X,QrCode,Plus,MapPin,Download} from 'lucide-react'
import {QRCodeSVG} from 'qrcode.react'


import './App.css'
import FieldMonitoring from './FieldMonitoring'
const base=import.meta.env.VITE_SUPABASE_URL
const apiKey=import.meta.env.VITE_SUPABASE_ANON_KEY
const adminId='6feee33a-e6da-424e-837b-f9ae50724176'
async function request(path,token,body,method='GET'){
 if(!base||!apiKey)throw new Error('Database configuration missing.')
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),method==='GET'?15000:30000)
 try{
 const res=await fetch(base.replace(/\/$/,'')+path,{signal:controller.signal,method,headers:{apikey:apiKey,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',Prefer:method==='DELETE'?'return=representation':'return=minimal'},...(body?{body:JSON.stringify(body)}:{})})
 const raw=await res.text();let data;try{data=JSON.parse(raw)}catch{data=raw}
 if(!res.ok)throw new Error(data?.message||data?.msg||data?.error_description||'Database request failed ('+res.status+')')
 return data
 }catch(e){
   if(controller.signal.aborted)throw Error(method==='GET'?'Connection timed out. Check your network and retry.':'Request timed out. Refresh to check before submitting again.')
   throw e
 }finally{clearTimeout(timer)}
}
async function readPlants(){
 const [plants,measurements,logs,photos]=await Promise.all(['plants?select=*&order=id','measurements?select=*&order=measured_on.asc.nullsfirst,id.asc','maintenance_logs?select=*&order=activity_date.desc,id.desc','field_inspections?select=plant_id,photo_path,checked_on,id&photo_path=not.is.null&order=checked_on.desc,id.desc'].map(x=>request('/rest/v1/'+x)))
 return plants.map(p=>({...p,photo:photos.find(r=>r.plant_id===p.id),measurements:measurements.filter(m=>m.plant_id===p.id).map(m=>({measured:m.measured_on||m.label||"Undated",date:m.label||m.measured_on||'Undated',height:Number(m.height)})),logs:logs.filter(l=>l.plant_id===p.id).map(l=>({date:l.activity_date,task:l.activity,note:l.notes}))}))
}
function PlantPhoto({plant}){
 const [failed,setFailed]=useState(false)
 useEffect(()=>setFailed(false),[plant.photo?.photo_path])
 return <div style={{marginBottom:16,borderRadius:12,overflow:'hidden',background:'#e7efe4'}}>{plant.photo&&!failed?<img loading="lazy" alt={plant.name+' photograph'} src={base+'/storage/v1/object/public/plant-photos/'+plant.photo.photo_path} onError={()=>setFailed(true)} style={{display:'block',width:'100%',height:220,objectFit:'cover'}}/>:<div style={{height:180,display:'grid',placeContent:'center',justifyItems:'center',gap:8}}><Sprout size={42}/><span>{failed?'Photo unavailable':'No photograph yet'}</span></div>}</div>
}
const today=()=>new Date().toLocaleDateString('en-CA')
function GrowthPlot({p}){
 const [lib,setLib]=useState(null)
 useEffect(()=>{
   let active=true
   import('recharts').then(m=>{if(active)setLib(m)}).catch(()=>{if(active)setLib(false)})
   return ()=>{active=false}
 },[])
 if(lib===null)return <p role="status">Loading chart…</p>
 if(!lib)return <p>Chart unavailable. Reload to retry.</p>
 const {ResponsiveContainer,LineChart,Line,XAxis,YAxis,Tooltip,CartesianGrid}=lib
 return <ResponsiveContainer width="100%" height="100%"><LineChart data={p.measurements}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="measured" tick={{fontSize:10}}/><YAxis width={40}/><Tooltip/><Line type="linear" dataKey="height" stroke="#287144" strokeWidth={3} isAnimationActive={false}/></LineChart></ResponsiveContainer>
}
function findPlants(plants,input){
 const term=input.trim().toLowerCase()
 if(!term)return []
 const exact=plants.find(p=>p.id.toLowerCase()===term)
 if(exact)return [exact]
 return plants.filter(p=>[p.name,p.location,p.id].some(v=>v?.toLowerCase().includes(term)))
}

function PlantFinder({plants,loading,onScan,select}){
 const [query,setQuery]=useState(''),[source,setSource]=useState(null),[issue,setIssue]=useState('')
 const file=useRef(null),callback=useRef(onScan)
 useEffect(()=>{callback.current=onScan},[onScan])
 useEffect(()=>{
   if(!source)return
   let live=true,reader,started=false,handled=false
   async function stop(){
     if(started){started=false;await reader.stop().catch(()=>{})}
   }
   function accept(value){
     if(!live||handled)return
     handled=true
     setSource(null)
     callback.current(value.trim())
   }
   async function run(){
     try{
       const {Html5Qrcode}=await import('html5-qrcode')
       if(!live)return
       reader=new Html5Qrcode('reader')
       if(source==='camera'){
         await reader.start({facingMode:'environment'},{fps:10},accept,()=>{})
         started=true
         if(!live)await stop()
       }else accept(await reader.scanFile(source,false))
     }catch{
       if(!live||handled)return
       setIssue(source==='camera'?'Camera unavailable. Allow camera access or choose a QR image.':'Could not read a QR code. Try a clearer photo or search below.')
       setSource(null)
     }
   }
   run()
   return ()=>{live=false;void stop()}
 },[source])
 const results=findPlants(plants,query)
 return <section id="scan" style={{maxWidth:720,margin:'auto'}}>
   <div className="heading"><h2>Find a plant</h2><p>Scan its tag or search by name or location.</p></div>
   <article className="chart" style={{display:'grid',gap:14}}>
     <button className="button" disabled={loading} onClick={()=>{setIssue('');setSource(source?null:'camera')}}>{source?<><X size={19}/>Close scanner</>:<><QrCode size={20}/>Scan QR code</>}</button>
     {source&&<div role="status">{source==='camera'?'Point your camera at the plant tag.':'Reading image…'}<div id="reader" style={{width:'100%',overflow:'hidden',borderRadius:12}}/></div>}
     {!source&&<button className="secondary" disabled={loading} onClick={()=>file.current.click()}>Choose QR image</button>}
     <input hidden style={{display:'none'}} ref={file} type="file" accept="image/*" onChange={e=>{const image=e.target.files?.[0];e.target.value='';if(image){setIssue('');setSource(image)}}}/>
     {issue&&<p role="alert">{issue}</p>}
     <label>Search plants<input type="search" placeholder="Try Mango or SJBIT" value={query} onFocus={()=>setSource(null)} onChange={e=>{setQuery(e.target.value);setIssue('')}} onKeyDown={e=>{if(e.key==='Enter'&&results.length===1)select(results[0].id)}}/></label>
     {loading?<span role="status">Loading plants…</span>:query.trim()&&!results.length?<span role="status">No match. Try another name or location.</span>:null}
     {results.slice(0,8).map(p=><button key={p.id} className="secondary" style={{display:'grid',justifyContent:'stretch',textAlign:'left',overflowWrap:'anywhere'}} onClick={()=>select(p.id)}>
       <strong>{p.name}</strong><small>{p.location} · {p.id}</small></button>)}
     {results.length>8&&<small>Showing 8 of {results.length}. Type more to narrow the list.</small>}
     <Link style={{textAlign:'center',padding:10}} to="/plants">Browse all plants →</Link>
   </article>
 </section>
}
const guidance = {
  Neem:'Full sun · warm, free-draining soil. Avoid standing water.',
  Mango:'Full sun · warm, frost-free site with fertile, well-drained soil.',
  Banyan:'Sunny, warm site · deep soil. Allow ample space for spreading roots.',
  Peepal:'Full sun · warm site with good drainage. Keep roots clear of walls.',
  Jamun:'Sunny, warm site · deep loam. Check moisture closely in dry spells.',
  Guava:'Full sun · warm, well-drained soil. Protect young growth from frost.',
  'Indian Gooseberry (Amla)':'Full sun · warm conditions and well-drained soil.',
  Ashoka:'Confirm the species first. True Ashoka prefers moist, drained soil and shelter during establishment.',
  'Honge (Pongamia)':'Full sun · warm site. Keep the root ball moist during establishment.',
  Tamarind:'Full sun · warm site with deep, well-drained soil.',
  Jackfruit:'Full sun · warm and humid. Keep soil moist with good drainage.',
  Coconut:'Full sun · humid conditions around 27–30 °C and well-aerated soil.',
  Teak:'Full sun · warm site with deep, fertile soil and good drainage.',
  Sandalwood:'Warm, sunny site · well-drained soil. Confirm a suitable host plant with the nursery.',
  Gulmohar:'Full sun · warm, frost-free site. Allow space for the canopy and ensure drainage.'
}
function splitPlace(value=''){
  const match=value.match(/ · GPS (-?\d{1,2}\.\d{6}), (-?\d{1,3}\.\d{6})$/)
  const valid=match&&Math.abs(+match[1])<=90&&Math.abs(+match[2])<=180
  const label=valid?value.slice(0,match.index):value
  const parts=label.split(' · Landmark: ')
  return {site:parts.shift(),landmark:parts.join(' · Landmark: '),pin:valid?match[1]+', '+match[2]:''}
}
function mapLink(pin){
  return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(pin)
}
function Place({value}){
  const {pin,site,landmark}=splitPlace(value)
  return <>{site}{landmark&&' · '+landmark}{pin&&<> · <a style={{textDecoration:'underline'}} href={mapLink(pin)} target="_blank" rel="noreferrer">View GPS pin ↗</a></>}</>
}
function LocationPicker({plants,initial=''}){
  const saved=splitPlace(initial)
  const [site,setSite]=useState(saved.site),[landmark,setLandmark]=useState(saved.landmark)
  const [pin,setPin]=useState(saved.pin),[share,setShare]=useState(Boolean(saved.pin))
  const [waiting,setWaiting]=useState(false),[message,setMessage]=useState('')
  const requestId=useRef(0)
  const sites=[...new Set(plants.map(p=>splitPlace(p.location||'').site.trim()).filter(Boolean))]
  const matches=sites.filter(s=>s!==site&&s.toLowerCase().includes(site.trim().toLowerCase())).slice(0,5)
  const value=site.trim()?site.trim()+(landmark.trim()?' · Landmark: '+landmark.trim():'')+(share&&pin?' · GPS '+pin:''):''
  function locate(){
    if(!navigator.geolocation){setMessage('GPS unavailable. Enter the site manually.');return}
    const id=++requestId.current
    setWaiting(true);setMessage('Finding your position…')
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(requestId.current!==id)return
      setPin(coords.latitude.toFixed(6)+', '+coords.longitude.toFixed(6))
      setShare(false);setWaiting(false)
      setMessage('Estimated accuracy ±'+Math.round(coords.accuracy)+' m. Check the pin before sharing.')
    },()=>{
      if(requestId.current!==id)return
      setWaiting(false);setMessage('Could not get your location. Allow location access or continue with the site name.')
    },{enableHighAccuracy:true,timeout:12000,maximumAge:0})
  }
  return <div style={{gridColumn:'1/-1',display:'grid',gap:10,minWidth:0}}>
    <label>Planting site<input placeholder="e.g. SJBIT campus, Bengaluru" value={site} onChange={e=>setSite(e.target.value)} required/></label>
    {matches.length>0&&<div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{matches.map(s=><button key={s} type="button" className="secondary" style={{width:'auto',padding:10,overflowWrap:'anywhere'}} onClick={()=>setSite(s)}>{s}</button>)}</div>}
    <label>Landmark (optional)<input placeholder="e.g. Beside the ISE block entrance" value={landmark} onChange={e=>setLandmark(e.target.value)}/></label>
    <small>Site and landmark are public. Avoid private addresses. Capture GPS only when standing beside the plant.</small>
    <button className="secondary" type="button" disabled={waiting} onClick={locate}><MapPin size={18}/>{waiting?'Locating…':pin?'Recapture GPS':'Use current GPS (optional)'}</button>
    {message&&<small role="status">{message}</small>}
    {pin&&<>
      <a href={mapLink(pin)} target="_blank" rel="noreferrer" style={{textDecoration:'underline'}}>Preview {pin} on Google Maps ↗</a>
      <label style={{display:'flex',alignItems:'center',gap:10}}><input type="checkbox" style={{width:22,height:22}} checked={share} onChange={e=>setShare(e.target.checked)}/>Publish this exact GPS pin on the plant profile</label>
      <button className="secondary" type="button" onClick={()=>{requestId.current++;setWaiting(false);setPin('');setShare(false);setMessage('')}}>Remove GPS pin</button>
    </>}
    <input type="hidden" name="location" value={value}/>{waiting&&<input type="hidden" name="pendingGps" value="yes"/>}
    {value&&<small style={{overflowWrap:'anywhere'}}>Public location · {value}</small>}
  </div>
}
function plantId(){
  const bytes=crypto.getRandomValues(new Uint8Array(6))
  return 'GT-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase()
}
const extraNames='Acacia|African tulip tree|Almond|Aloe vera|Areca palm|Arjuna|Avocado|Bael|Bamboo|Banana|Bauhinia|Beetroot|Black pepper|Bottlebrush|Bougainvillea|Butterfly pea|Cashew|Cassia|Champa|Chikoo (Sapota)|Chilli|Chrysanthemum|Cinnamon|Clove|Coffee|Coriander|Curry leaf|Custard apple|Drumstick (Moringa)|Eucalyptus|Fig|Golden shower tree|Grapevine|Hibiscus|Indian almond|Indian rosewood|Jacaranda|Jasmine|Kadamba|Lemon|Lemongrass|Lime|Mahogany|Marigold|Mint|Mulberry|Nagalinga (Cannonball tree)|Orange|Papaya|Parijata|Pineapple|Pomegranate|Rain tree|Red sandalwood|Rose|Rudraksha|Sapindus (Soapnut)|Silver oak|Star fruit|Sunflower|Sweet lime|Tabebuia|Tulsi (Holy basil)|Turmeric|Wood apple'.split('|')
const aliases=new Map(Object.entries({
  Neem:'bevu ಬೇವು azadirachta indica',Mango:'maavu ಮಾವು mangifera indica',
  Peepal:'arali ಅರಳಿ ficus religiosa',Banyan:'alada ಆಲ ficus benghalensis',
  Guava:'seebe ಸೀಬೆ',Jackfruit:'halasu ಹಲಸು',Coconut:'tengu ತೆಂಗು',
  Jamun:'nerale ನೇರಳೆ','Honge (Pongamia)':'honge ಹೊಂಗೆ indian beech',
  'Custard apple':'sitaphal seethaphala','Indian Gooseberry (Amla)':'nelli ನೆಲ್ಲಿ'
}))
const normalizeName=value=>value.trim().replace(/\s+/g,' ').toLowerCase()
function speciesOptions(plants){
  const names=new Map()
  for(const name of [...Object.keys(guidance),...extraNames,...plants.map(p=>p.name||'')]){
    const key=normalizeName(name)
    if(key&&key!=='other'&&!names.has(key))names.set(key,name.trim())
  }
  return names
}
function SpeciesPicker({plants,initial=''}){
  const [value,setValue]=useState(initial)
  const [expanded,setExpanded]=useState(false)
  const names=speciesOptions(plants)
  const term=normalizeName(value)
  const matches=[...names.values()].filter(name=>normalizeName(name+' '+(aliases.get(name)||'')).includes(term))
  const selected=names.get(term)
  return <div style={{gridColumn:'1/-1',minWidth:0}}>
    <label>Species<input required name="name" autoComplete="off" placeholder="Search or type any plant name" value={value}
      onChange={e=>{setValue(e.target.value);setExpanded(false)}}/></label>
    <div style={{display:'flex',flexWrap:'wrap',gap:6,margin:'10px 0',maxHeight:expanded?240:undefined,overflowY:'auto'}}>
      {matches.slice(0,expanded?matches.length:6).map(name=>
        <button key={name} type="button" className={selected===name?'button':'secondary'} style={{width:'auto',padding:'9px 12px',fontSize:14}}
         onClick={()=>{setValue(name);setExpanded(false)}}>{name}</button>)}
      {matches.length>6&&<button type="button" className="secondary" onClick={()=>setExpanded(!expanded)}>{expanded?'Show less':'Show all ('+matches.length+')'}</button>}
    </div>
    {term&&!selected&&<p role="status">Choose a match or save “{value.trim()}” as a new species.</p>}
    {selected&&<Guide name={selected}/>}
  </div>
}
function Guide({name}){
  if(!name)return null
  return <aside className="gt-guide"><strong>{name} · suggested care</strong>
    <p>{Object.hasOwn(guidance,name)?guidance[name]: 'Confirm the species, sunlight and drainage requirements with the nursery.'}</p>
    <small>For new saplings, check moisture daily for two weeks, then every 2–3 days through week 12. Water if the root ball is drying. Adjust for rain and local advice.</small>
  </aside>
}
function weekly(p,now=new Date()){
  const monday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-(now.getDay()+6)%7)
  const local=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
  const start=local(monday),end=local(now)
  const count=p.logs.filter(l=>l.task==='Watering'&&l.date>=start&&l.date<=end).length
  const remaining=Math.max(0,(p.watering_target??0)-count)
  return {count,remaining,summary:p.watering_target==null?'Set a watering target':p.watering_target===0?'No watering scheduled':remaining?remaining+' more this week · check soil first':'Weekly target met'}
}
function Status({plant}){
  const {count,summary}=weekly(plant)
  return <div className="gt-status"><span data-health={plant.health}>{plant.health}</span>
    {plant.health!=='Dead'&&<Link to={'/plants/'+encodeURIComponent(plant.id)+'/maintenance'}>Watering · {count} logged since Monday<br/>{summary} →</Link>}
  </div>
}
function Report({plant:p,inspections}){
  const first=p.measurements[0]?.height,last=p.measurements.at(-1)?.height
  const change=p.measurements.length>1&&first>0?((last-first)/first*100).toFixed(1)+'%':'Pending two measurements'
  function download(){
    const lines=['GreenTrack · '+p.name+' ('+p.id+')','Location: '+p.location,'Planted: '+p.planted,'Health: '+p.health,'Height change: '+change,
      'Watering this week: '+weekly(p).count+' / '+(p.watering_target??'unset'),'Care: '+(p.care_requirements||(Object.hasOwn(guidance,p.name)?guidance[p.name]:'Unspecified')),
      '', 'Height measurements',...p.measurements.map(m=>m.measured+' · '+m.height+' cm'),
      '', 'Inspections',...inspections.map(r=>[r.checked_on,r.inspection_week?'Week '+r.inspection_week:'',r.condition,r.height!=null?r.height+' cm':'',r.notes,r.photo_path?base+'/storage/v1/object/public/plant-photos/'+r.photo_path:''].filter(Boolean).join(' · ')),
      '', 'Care log',...p.logs.map(l=>[l.date,l.task,l.note].filter(Boolean).join(' · '))]
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}))
    a.download='GreenTrack-'+p.id+'.txt'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  return <div className="gt-report"><strong>Height change · {change}</strong><button disabled={!inspections} className="secondary" onClick={download}><Download size={17}/> {inspections?'Download report (.txt)':'Report unavailable'}</button></div>
}

function PlantSummary({plant}){
 const [rows,setRows]=useState(null),[failure,setFailure]=useState('')
 useEffect(()=>{
   let active=true
   request('/rest/v1/field_inspections?plant_id=eq.'+encodeURIComponent(plant.id)+'&order=checked_on.asc,id.asc')
     .then(data=>{if(active)setRows(data)}).catch(e=>{if(active)setFailure(e.message)})
   return ()=>{active=false}
 },[plant.id])
 return <article className="chart"><Status plant={plant}/>
 {failure?<p role="alert">Cannot load inspections. {failure}</p>:rows?<Report plant={plant} inspections={rows}/>:<p>Preparing report…</p>}
 {plant.care_requirements&&<p>Saved care plan · {plant.care_requirements}</p>}
 <Guide name={plant.name}/></article>
}
function reviewPlant(plant,checks,date){
  const rows=checks.filter(r=>r.plant_id===plant.id)
  const completed=new Set(rows.map(r=>r.inspection_week).filter(w=>w>=1&&w<=4))
  const days=Math.floor((Date.parse(date)-Date.parse(plant.planted))/86400000)
  const missing=[1,2,3,4].filter(w=>days>=7*(w-1)&&!completed.has(w))
  const latest=rows.find(r=>r.condition&&r.condition!=='Not assessed')
  const health=latest?.condition||plant.health
  const active=health!=='Dead'
  const water=weekly(plant,new Date(date+'T12:00:00'))
  const tasks=[]
  if(['Critical','Needs care'].includes(health))tasks.push(['Health',health])
  if(active&&missing.length)tasks.push(['Inspections','Check week '+missing.join(', ')])
  if(active&&water.remaining)tasks.push(['Watering',water.summary])
  if(active&&plant.watering_target==null)tasks.push(['Setup','Set watering target'])
  if(active&&!rows.some(r=>r.photo_kind==='Initial'&&r.photo_path))tasks.push(['Setup','Add initial photo'])
  if(health==='Not assessed')tasks.push(['Health','Assess condition'])
  return {plant,health,tasks,completed:completed.size,latest}
}

async function removePlant(plant,confirmation,session){
  if(session?.user?.id!==adminId||!session.access_token)throw Error('Sign in as administrator.')
  if(!plant.id||confirmation!==true)throw Error('Confirm this plant first.')
  const query=new URLSearchParams({id:'eq.'+plant.id,select:'id'})
  if(plant.created_at)query.set('created_at','eq.'+plant.created_at)
  const result=await request('/rest/v1/plants?'+query,session.access_token,null,'DELETE')
  if(!Array.isArray(result)||result.length!==1||result[0].id!==plant.id){
    throw Error('Deletion unconfirmed. Refresh records. If the plant remains, check admin delete permissions.')
  }
}

function DeleteControl({plant,session,onDeleted}){
  const dialog=useRef(null)
  const [confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
  async function confirm(e){
    e.preventDefault()
    if(busy||!confirmed)return
    setBusy(true)
    try{
      await removePlant(plant,confirmed,session)
      dialog.current.close()
      onDeleted(plant.id)
    }catch(err){setError(err.message);setBusy(false)}
  }
  return <>
    <button type="button" className="secondary" style={{color:'#982e22',borderColor:'#e6bcb5',marginTop:12}} onClick={()=>{setConfirmed(false);setError('');dialog.current.showModal()}}>Delete plant</button>
    <dialog ref={dialog} aria-label="Confirm plant deletion" onCancel={e=>{if(busy)e.preventDefault()}} style={{width:'min(92vw,420px)',border:0,borderRadius:18,padding:22,color:'#193d31'}}>
      <form onSubmit={confirm}>
        <h3>Delete {plant.name} · {plant.id}?</h3>
        <p>{plant.location} · Planted {plant.planted}</p>
        <p>This permanently removes the plant and any linked records configured for automatic deletion, including inspections. Photo files remain in storage and may still be public.</p>
        <label style={{display:'flex',gap:10,alignItems:'center'}}><input type="checkbox" style={{width:22,height:22}} checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>I want to permanently delete this {plant.name} at {plant.location}.</label>
        {error&&<p role="alert" style={{color:'#982e22'}}>{error}</p>}
        <button className="secondary" type="button" disabled={busy} onClick={()=>dialog.current.close()}>Cancel</button>
        <button className="button" style={{background:'#982e22'}} disabled={busy||!plant.id||!confirmed}>{busy?'Deleting…':'Permanently delete'}</button>
      </form>
    </dialog>
  </>
}

function AdminDesk({session,logout,exportData,setPlants}){
  const [deleted,setDeleted]=useState('')
  function afterDelete(id){
    const keep=p=>p.id!==id
    setPlants(current=>current.filter(keep))
    setData(current=>({...current,plants:current.plants.filter(keep),checks:current.checks.filter(r=>r.plant_id!==id)}))
    setDeleted(id)
  }
  const [data,setData]=useState(null),[failure,setFailure]=useState('')
  const [filter,setFilter]=useState('All'),[search,setSearch]=useState(''),[version,setVersion]=useState(0)
  useEffect(()=>{
    let live=true
    async function read(){
      const user=await request('/auth/v1/user',session.access_token)
      if(user.id!==adminId)throw Error('Administrator access required.')
      const [plants,checks]=await Promise.all([readPlants(),request('/rest/v1/field_inspections?select=plant_id,checked_on,condition,inspection_week,photo_kind,photo_path&order=checked_on.desc,id.desc',session.access_token)])
      if(live){setPlants(plants);setData({plants,checks,email:user.email})}
    }
    read().catch(e=>{if(live)setFailure(e.message)})
    return ()=>{live=false}
  },[session.access_token,version,setPlants])
  function reload(){setFailure('');setData(null);setVersion(v=>v+1)}
  if(failure)return <section><p role="alert">{failure}</p><button className="secondary" onClick={reload}>Retry</button> <button className="button" onClick={logout}>Sign out</button></section>
  if(!data)return <section role="status">Checking administrator access and loading records…</section>
  const now=new Date()
  const date=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
  const records=data.plants.map(p=>reviewPlant(p,data.checks,date))
  const matches=(r,k)=>k==='All'||r.tasks.some(([type])=>type===k)
  const list=records.filter(r=>matches(r,filter)&&[r.plant.name,r.plant.location,r.plant.id].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  list.sort((a,b)=>Number(b.health==='Critical')-Number(a.health==='Critical')||b.tasks.length-a.tasks.length)
  return <section className="desk">
    <aside>
      <div><small>GREENTRACK / ADMIN</small><h2>Field overview</h2><p>{data.email}</p></div>
      <Link to="/admin/register"><Plus size={18}/> Register plant</Link>
      <button onClick={reload}>Refresh records</button>
      <button onClick={exportData}><Download size={16}/> Export records</button>
      <button onClick={logout}>Sign out</button>
    </aside>
    <div className="desk-body">
      <h2>Admin dashboard</h2>{deleted&&<p role="status">Deleted {deleted}. Photo files were retained.</p>}
      <p>{records.filter(r=>r.tasks.length).length} of {records.length} plants have open tasks. Choose a category to filter.</p>
      <div className="desk-counts">{['All','Health','Inspections','Watering','Setup'].map(k=>
        <button key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)}><strong>{records.filter(r=>matches(r,k)).length}</strong>{k==='All'?'All plants':k}</button>)}</div>
      <input type="search" placeholder="Search by ID, species or location" aria-label="Search plants" value={search} onChange={e=>setSearch(e.target.value)}/>
      <p>Weeks start on planting day. Health uses the latest assessed inspection, falling back to the plant record.</p>
      {!list.length&&<p role="status">{records.length?'No plants match these filters.':'Register your first plant to begin.'}</p>}
      {list.map(({plant:p,health,tasks,completed,latest})=>{
        const id=encodeURIComponent(p.id)
        return <article key={p.id}>
          <div className="desk-head"><h3>{p.name} · {p.id}</h3><span data-health={health}>{health}</span></div>
          <p>{p.location} · {completed}/4 weeks recorded {latest&&' · Assessed '+latest.checked_on}</p>
          <progress max="4" value={completed} aria-label="Weeks recorded"/>
          <div className="desk-tasks">{tasks.length?tasks.map(([type,label])=><Link key={label} to={type==='Watering'?'/plants/'+id+'/maintenance':'/admin/inspection/'+id}>{label} →</Link>):'No pending tasks'}</div>
          <div className="route-actions"><Link className="button" to={'/admin/inspection/'+id}>Inspections</Link><Link className="secondary" to={'/plants/'+id+'/maintenance'}>Care log</Link><Link className="secondary" to={'/admin/edit/'+id}>Edit details</Link><Link className="secondary" to={'/plants/'+id}>Profile</Link></div>
          <DeleteControl plant={p} session={session} onDeleted={afterDelete}/>
        </article>
      })}
    </div>
  </section>
}
function App(){
 const [menu,setMenu]=useState(false)
 const controls=useRef(null)
 function logout(){setMenu(false);setSession(null);navigate('/login',{replace:true})}
 useEffect(()=>{
   if(!menu)return
   const outside=e=>{if(!controls.current?.contains(e.target))setMenu(false)}
   const escape=e=>{if(e.key==='Escape'){setMenu(false);controls.current?.querySelector('button')?.focus()}}
   document.addEventListener('pointerdown',outside)
   document.addEventListener('keydown',escape)
   return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
 },[menu])


 const route=useLocation(),navigate=useNavigate(); const path=route.pathname; const match=matchPath({path:"/plants/:id/*",end:true},path)||matchPath("/admin/inspection/:id",path)||matchPath("/admin/edit/:id",path); const requestedId=match?.params.id;
 useEffect(()=>{setMenu(false);window.scrollTo(0,0)},[path]);
const [plants,setPlants]=useState([]),[search,setSearch]=useState(''),[filter,setFilter]=useState('All'),[notice,setNotice]=useState(''),[error,setError]=useState('')
const [session,setSession]=useState(()=>{try{return JSON.parse(sessionStorage.getItem("gt-admin")||"null")}catch{return null}}),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true)

const admin=session?.user?.id===adminId && !!session?.access_token
 useEffect(()=>{try{if(session)sessionStorage.setItem('gt-admin',JSON.stringify(session));else sessionStorage.removeItem('gt-admin')}catch{}},[session])
 useEffect(()=>{if(!session?.refresh_token)return;let active=true;const renew=async()=>{try{const next=await request('/auth/v1/token?grant_type=refresh_token',null,{refresh_token:session.refresh_token},'POST');if(active)setSession(next)}catch{if(active){setSession(null);setError('Session expired. Please sign in again.')}}};const timer=setTimeout(renew,Math.max(0,(session.expires_at||0)*1000-Date.now()-60000));return()=>{active=false;clearTimeout(timer)}},[session])

useEffect(()=>{
  if(!notice) return
  const timer=setTimeout(()=>setNotice(''),3000)
  return ()=>clearTimeout(timer)
},[notice])
async function refresh(){setPlants(await readPlants())}
const independent=path==='/login'||path==='/admin'||path==='/admin/dashboard'
useEffect(()=>{
 let active=true
 if(independent){setLoading(false);return}
 setLoading(true)
 readPlants().then(rows=>{if(active)setPlants(rows)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)})
 return ()=>{active=false}
},[independent])
async function login(e){e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);try{const a=await request('/auth/v1/token?grant_type=password',null,{email:f.get('email'),password:f.get('password')},'POST');if(a.user?.id!==adminId)throw new Error('Administrator access required.');setSession(a);navigate(route.state?.from||'/admin/dashboard',{replace:true});setNotice('Administrator signed in.')}catch(e){setError(e.message)}finally{setBusy(false)}}
async function write(fn){if(!admin||busy)return;setBusy(true);setError('');try{await fn();await refresh();setNotice('Saved to shared database.')}catch(e){setError(e.message);try{await refresh()}catch{/* retain error */}}finally{setBusy(false)}}
const p=plants.find(x=>x.id===requestedId)||{id:'',name:'No plant selected',location:'',planted:'',health:'Not assessed',measurements:[],logs:[]}
const initial=p.measurements[0]?.height??0,current=p.measurements.at(-1)?.height??0,growth=current-initial
const plantPath='/plants/'+encodeURIComponent(p.id); const url=new URL(plantPath,window.location.origin);
function select(x){setNotice('');navigate('/plants/'+encodeURIComponent(x))}
function register(e){e.preventDefault();const form=e.currentTarget,f=new FormData(form),newId=plantId();write(async()=>{if(f.get('pendingGps'))throw Error('Wait for GPS to finish before saving.');if(!f.get('name').trim()||!f.get('location').trim())throw Error('Enter a species and location.');await request('/rest/v1/plants',session.access_token,{id:newId,name:speciesOptions(plants).get(normalizeName(f.get('name')))||f.get('name').trim(),location:String(f.get('location')).trim(),planted:f.get('date'),health:'Not assessed'},'POST');try{if(f.get('height'))await request('/rest/v1/measurements',session.access_token,{plant_id:newId,measured_on:f.get('date'),height:Number(f.get('height')),label:'Initial'},'POST')}catch(e){throw new Error('Plant registered but initial measurement failed. Add it in Growth: '+e.message)}form.reset();navigate('/admin/inspection/'+encodeURIComponent(newId))})}
function edit(e){e.preventDefault();const f=new FormData(e.currentTarget);write(async()=>{if(f.get('pendingGps'))throw Error('Wait for GPS to finish before saving.');if(!f.get('name').trim()||!f.get('location').trim())throw Error('Enter a species and location.');await request('/rest/v1/plants?id=eq.'+encodeURIComponent(p.id),session.access_token,{name:speciesOptions(plants).get(normalizeName(f.get('name')))||f.get('name').trim(),location:String(f.get('location')).trim(),planted:f.get('date'),health:f.get('health')},'PATCH');navigate('/admin')})}
function measure(e){e.preventDefault();const form=e.currentTarget,f=new FormData(form);write(async()=>{await request('/rest/v1/measurements',session.access_token,{plant_id:p.id,measured_on:f.get('date'),height:Number(f.get('height'))},'POST');form.reset()})}
function maintain(e){e.preventDefault();const form=e.currentTarget,f=new FormData(form);write(async()=>{await request('/rest/v1/maintenance_logs',session.access_token,{plant_id:p.id,activity_date:f.get('date'),activity:f.get('task'),notes:f.get('note')},'POST');try{await request('/rest/v1/plants?id=eq.'+encodeURIComponent(p.id),session.access_token,{health:f.get('health')},'PATCH')}catch(e){throw new Error('Care log saved but health update failed: '+e.message)}form.reset()})}
function exportData(){const u=URL.createObjectURL(new Blob([JSON.stringify(plants,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='greentrack-records.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function scanned(value){let target=value;try{const u=new URL(value);target=u.searchParams.get('plant')||matchPath('/plants/:id',u.pathname)?.params.id||value}catch{/* plain ID */}if(plants.some(x=>x.id===target)){select(target)}else setNotice('QR does not match a plant in the shared database.')}
const visible=plants.filter(x=>(x.id+' '+x.name+' '+x.location).toLowerCase().includes(search.toLowerCase())&&(filter==='All'||x.health===filter))
return <><header><Link className="brand" to="/"><Sprout/>GreenTrack</Link><nav>{[['Home','/'],['Plants','/plants'],['Scan QR','/scan']].map(([n,h])=><Link key={h} to={h}>{n}</Link>)}</nav>
<div className="controls" ref={controls}>
<button aria-label="More options and admin dashboard" aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<EllipsisVertical/>}</button>
{menu&&<div className="pop" onClick={()=>setMenu(false)}>
<Link to="/">Home</Link><Link to="/plants">Plants</Link><Link to="/scan">Scan QR</Link>
<Link className="desk-link" to="/admin/dashboard">Admin dashboard<small>{admin?'Open control panel':'Administrator sign-in'}</small></Link>
{admin&&<button onClick={logout}>Sign out</button>}</div>}</div></header><main className="routed-main"><div className="route-back">{path!=='/'&&path!=='/admin/dashboard'&&<Link to={requestedId?(path===plantPath?'/plants':path.startsWith('/admin/')?'/admin':plantPath):path.startsWith('/admin/')?'/admin':'/'}>← Back</Link>}</div>{(()=>{
const legacy=new URLSearchParams(route.search).get('plant'); if(path==='/'&&legacy)return <Navigate replace to={'/plants/'+encodeURIComponent(legacy)}/>;
if(path.startsWith('/admin')&&!admin)return <Navigate replace to="/login" state={{from:path}}/>;
if(requestedId&&loading)return <section><p>Loading plant…</p></section>;
if(requestedId&&!p.id)return <section><h2>Plant not found</h2><Link to="/plants">Explore plants</Link></section>;
if(path==='/')return <><section className="hero" id="home"><div><span className="tag">SJBIT · COMMUNITY AFFORESTATION</span><h1>Grow a greener <em>tomorrow.</em></h1><p>Register saplings, monitor growth and maintain a digital record of plantation activities.</p><div className="actions"><Link className="button" to="/plants"><Sprout size={18}/> Explore plants</Link><Link className="secondary" to="/scan"><QrCode size={18}/> Scan QR</Link><Link className="secondary" to={admin?"/admin":"/login"}>Admin access</Link></div></div><div className="visual"><Sprout size={100}/><h2>Plant. Protect.<br/>Track. Grow.</h2><span>{plants.length} registered plant records</span></div></section><div className="stats">{[[plants.length,'Registered'],[plants.filter(x=>x.health==='Healthy').length,'Healthy'],[plants.reduce((n,x)=>n+x.measurements.length,0),'Measurements'],[plants.reduce((n,x)=>n+x.logs.length,0),'Care logs']].map(([v,l])=><article key={l}><strong>{v}</strong><p>{l}</p></article>)}</div></>;
if(path==='/login')return <section id="admin"><article className="chart">{admin?<><p>Administrator signed in</p><button className="secondary" onClick={()=>{setSession(null);navigate('/login')}}>Sign out</button></>:<form onSubmit={login}><h3>Admin dashboard</h3><p>Sign in with your administrator account to manage field tasks.</p><label>Email<input name="email" autoComplete="username" type="email" required/></label><label>Password<input name="password" autoComplete="current-password" type="password" required/></label><button className="button" disabled={busy}>Sign in</button></form>}{loading&&<p>Loading shared records…</p>}</article></section>;
if(path==='/plants')return <section id="plants"><div className="heading"><h2>Plant catalogue</h2><p>Search and select a plant to view its record.</p></div><div className="filters"><input aria-label="Search plants" placeholder="Search name, ID or location" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Health filter" value={filter} onChange={e=>setFilter(e.target.value)}>{['All','Healthy','Needs care','Critical','Not assessed','Dead'].map(x=><option key={x}>{x}</option>)}</select></div><div className="plant-grid">{visible.map(x=><article key={x.id}><PlantPhoto plant={x}/><span className="tag">{x.id}</span><h3>{x.name}</h3><p><MapPin size={15}/> {x.location}</p><p><span data-health={x.health}>{x.health}</span> · {(x.measurements.at(-1)?.height??'—')} cm</p><button className="button" onClick={()=>select(x.id)}>Open record</button></article>)}</div>{!visible.length&&<p>No matching plants.</p>}</section>;
if(path==='/admin')return <Navigate replace to="/admin/dashboard"/>
if(path==='/admin/dashboard')return <AdminDesk session={session} logout={logout} exportData={exportData} setPlants={setPlants}/>
if(requestedId&&path.startsWith('/admin/edit/'))return <section><div className="heading"><h2>Edit {p.id}</h2></div><article className="chart"><form key={p.id} onSubmit={edit}><SpeciesPicker plants={plants} initial={p.name}/><LocationPicker plants={plants} initial={p.location}/><label>Plantation date<input name="date" type="date" defaultValue={p.planted} max={today()} required/></label><label>Health<select name="health" defaultValue={p.health}>{['Not assessed','Healthy','Needs care','Dead'].map(x=><option key={x}>{x}</option>)}</select></label><button className="button" disabled={busy}>Save details</button></form></article></section>;
if(path==='/admin/register')return <section id="register"><div className="heading"><h2>Register a sapling</h2></div><article className="chart">{admin?<form onSubmit={register}><p>GreenTrack creates the ID and QR code automatically.</p><SpeciesPicker plants={plants}/><LocationPicker plants={plants}/><label>Plantation date<input name="date" type="date" defaultValue={today()} required/></label><label>Initial height (cm)<input name="height" type="number" min="0.1" max="100000" step="0.1"/></label><p>Leave height blank if not measured. Add your initial photo on the next page.</p><button className="button" disabled={busy}>Register plant</button></form>:<p><Link className="secondary" to="/login" state={{from:path}}>Administrator sign in to edit</Link></p>}</article></section>;
if(path==='/scan')return <PlantFinder plants={plants} loading={loading} onScan={scanned} select={select}/>;
if(requestedId&&path===plantPath)return <section className="soft"><div className="heading"><span className="tag">{p.id}</span><h2>{p.name}</h2><p><Place value={p.location}/> · Planted {p.planted}</p><p>{p.health} · Initial {p.measurements.length?initial+' cm':'Not measured'} · Latest {p.measurements.length?current+' cm':'Not measured'}</p></div><div className="route-actions"><Link className="button" to={plantPath+'/growth'}>Growth & Photos</Link><Link className="secondary" to={plantPath+'/maintenance'}>Maintenance History</Link>{admin?<><Link className="secondary" to={'/admin/inspection/'+encodeURIComponent(p.id)}>Field Inspection</Link><Link className="secondary" to={'/admin/edit/'+encodeURIComponent(p.id)}>Edit plant details</Link></>:<Link className="secondary" to="/login" state={{from:path}}>Administrator sign in</Link>}</div><PlantSummary key={p.id} plant={p}/><article className="chart"><PlantPhoto plant={p}/>{p.photo&&<p>Photo record: {p.photo.checked_on}</p>}</article><article className="qr-paper"><QRCodeSVG value={url.href} size={180} marginSize={4}/><strong>{p.id} · {p.name}</strong><p>QR opens this plant ID. Records are shared across devices.</p></article></section>;
if(requestedId&&path===plantPath+'/growth')return <><section id="profile" className="soft"><div className="heading"><span className="tag">{p.id}</span><h2>{p.name} · Growth record</h2><p><Place value={p.location}/> · Planted {p.planted}</p></div><div className="stats profile-stats">{[[p.measurements.length?initial+' cm':'Not measured','Initial'],[p.measurements.length?current+' cm':'Not measured','Latest'],[p.measurements.length>1?Number(growth.toFixed(2))+' cm':'—','Change'],[p.measurements.length>1&&initial?(growth/initial*100).toFixed(1)+'%':'—','Relative growth']].map(([v,l])=><article key={l}><strong>{v}</strong><p>{l}</p></article>)}</div><article className="chart"><div className="route-actions">{admin&&<><Link className="secondary" to={'/admin/edit/'+encodeURIComponent(p.id)}>Edit plant details</Link><Link className="secondary" to={plantPath+'/maintenance'}>Record watering / care</Link></>}</div><h3>Height history (cm)</h3><div style={{height:250,minWidth:0}}>{p.measurements.length?<GrowthPlot p={p}/>:<p>Add a measurement to start the chart.</p>}</div>{admin&&p.id?<form onSubmit={measure}><h3>Add measurement</h3><label>Date<input name="date" type="date" defaultValue={today()} required/></label><label>Height (cm)<input name="height" type="number" min="0.1" max="100000" step="0.1" required/></label><button className="button" disabled={busy}>Save measurement</button></form>:<p><Link className="secondary" to="/login" state={{from:path}}>Administrator sign in to edit</Link></p>}</article></section>{p.id&&<FieldMonitoring key={p.id} loginPath={path} plant={p} admin={admin} token={session?.access_token} request={request} base={base} apiKey={apiKey} refresh={refresh}/>}</>;
if(requestedId&&path===plantPath+'/maintenance')return <section id="maintenance" className="soft"><div className="heading"><h2>Maintenance · {p.id}</h2><p>{p.name} · {weekly(p).summary}</p></div><article className="chart">{admin&&p.id?<form onSubmit={maintain}><label>Date<input name="date" type="date" min={p.planted} max={today()} defaultValue={today()} required/></label><label>Activity<select name="task"><option>Watering</option><option>Weeding</option><option>Inspection</option><option>Protection</option></select></label><label>Health<select name="health" key={p.id} defaultValue={p.health}>{['Not assessed','Healthy','Needs care','Critical','Dead'].map(x=><option key={x}>{x}</option>)}</select></label><label>Notes<textarea name="note" rows="3"/></label><button className="button" disabled={busy}>Save care log</button></form>:<p><Link className="secondary" to="/login" state={{from:path}}>Administrator sign in to edit</Link></p>}<h3>Care history</h3>{p.logs.length?p.logs.map((l,i)=><div className="log" key={i}><strong>{l.task} · {l.date}</strong><p>{l.note}</p></div>):<p>No care logs yet.</p>}</article></section>;
if(requestedId&&path.startsWith('/admin/inspection/'))return <>{p.id&&<FieldMonitoring key={p.id} loginPath={path} plant={p} admin={admin} token={session?.access_token} request={request} base={base} apiKey={apiKey} refresh={refresh}/>}</>;
return <section><h2>Page not found</h2><Link to="/">Return home</Link></section>;
})()}</main>{(notice||error)&&<div className="notice" role="status">{error||notice}<button aria-label="Dismiss message" onClick={()=>{setNotice('');setError('')}}><X size={18}/></button></div>}<footer><strong>GreenTrack</strong><p>Plant · Protect · Track · Grow</p></footer></>}
export default function RoutedApp(){return <BrowserRouter><App/></BrowserRouter>}
