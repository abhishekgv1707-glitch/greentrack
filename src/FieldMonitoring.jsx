import {useState,useEffect} from 'react';
import {Link} from 'react-router-dom';
const day=()=>new Date().toLocaleDateString('en-CA')
async function compressPhoto(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)){
    throw Error('Please select a JPEG, PNG or WebP photograph.')
  }

  const url=URL.createObjectURL(file)

  try{
    const img=new Image()
    img.src=url
    await img.decode()

    const scale=Math.min(1,1600/Math.max(img.width,img.height))
    const canvas=document.createElement('canvas')

    canvas.width=Math.max(1,Math.round(img.width*scale))
    canvas.height=Math.max(1,Math.round(img.height*scale))

    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#ffffff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,0,0,canvas.width,canvas.height)

    for(const quality of [0.85,0.7,0.55,0.4]){
      const blob=await new Promise(resolve=>
        canvas.toBlob(resolve,'image/jpeg',quality)
      )

      if(blob && blob.size<=5242880){
        return new File([blob],'plant-photo.jpg',{
          type:'image/jpeg'
        })
      }
    }

    throw Error('Unable to compress photograph. Try another image.')
  }finally{
    URL.revokeObjectURL(url)
  }
}

function weekPlan(rows,selectedWeek){
 const weeks=[1,2,3,4]
 const recorded=new Set(rows.map(r=>r.inspection_week))
 const visible=weeks.filter(w=>w===1||recorded.has(w)||selectedWeek===w)
 const next=weeks.find(w=>!recorded.has(w))
 return {visible,next}
}

export default function FieldMonitoring({plant,admin,token,request,base,apiKey,refresh,loginPath}){
 const [rows,setRows]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[gps,setGps]=useState(null),[locating,setLocating]=useState(false)
 const [selectedWeek,setSelectedWeek]=useState(null); const [editing,setEditing]=useState(null); const [selectedDate,setSelectedDate]=useState(null); const [photoMode,setPhotoMode]=useState(null); const [formVersion,setFormVersion]=useState(0); const [notice,setNotice]=useState('')
 function openPhoto(label,row){setSelectedWeek(null);setEditing(label==='Initial'?row||null:null);setSelectedDate(null);setPhotoMode(label==='Initial'?'Initial':'Follow-up');setFormVersion(v=>v+1);setGps(null);setError('');setTimeout(()=>document.getElementById('inspection-form')?.scrollIntoView({behavior:'smooth'}),50)}
 const [ready,setReady]=useState(false)
 const query='/rest/v1/field_inspections?plant_id=eq.'+encodeURIComponent(plant.id)+'&order=checked_on.asc,id.asc'
 async function load(){setRows(await request(query))}
 useEffect(()=>{let active=true;request(query).then(r=>{if(active){setRows(r);setReady(true)}}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[query,request])
 function locate(){setLocating(true);setGps(null);setError('');if(!navigator.geolocation){setError('GPS unavailable');setLocating(false);return}navigator.geolocation.getCurrentPosition(p=>{setGps({latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy});setLocating(false)},e=>{setError(e.message);setLocating(false)},{enableHighAccuracy:true,timeout:15000,maximumAge:0})}
 async function save(e){e.preventDefault();if(!ready||busy)return;const form=e.currentTarget,f=new FormData(form),file=f.get('photo');setBusy(true);setError('');setNotice('');let path=editing?.photo_path||null;let uploaded=false;try{
 if(photoMode&&!file?.size)throw Error('Select a photograph first.');
 if(file?.size){if(!gps&&!f.get('historical'))throw Error('Capture GPS at the plant or confirm this is an existing photograph.');const compressed=await compressPhoto(file);const ext='jpg';path=encodeURIComponent(plant.id)+'/'+crypto.randomUUID()+'.'+ext;const res=await fetch(base+'/storage/v1/object/plant-photos/'+path,{method:'POST',headers:{apikey:apiKey,Authorization:'Bearer '+token,'Content-Type':compressed.type},body:compressed});if(!res.ok){throw Error('Photo upload failed: '+res.status)}uploaded=true}
 try{await request('/rest/v1/field_inspections'+(editing?'?id=eq.'+editing.id+'&plant_id=eq.'+encodeURIComponent(plant.id):''),token,{plant_id:plant.id,inspection_week:selectedWeek??editing?.inspection_week??(photoMode?null:((weekOf(f.get('date'))>=1&&weekOf(f.get('date'))<=4)?weekOf(f.get('date')):null)),checked_on:f.get('date'),condition:f.get('condition'),height:f.get('height')?Number(f.get('height')):null,notes:f.get('notes'),photo_path:path,photo_kind:path?f.get('kind'):null,...(f.get('historical')?{latitude:null,longitude:null,accuracy:null}:gps?gps:uploaded?{latitude:null,longitude:null,accuracy:null}:{})},editing?'PATCH':'POST')}catch(err){if(uploaded&&path)await fetch(base+'/storage/v1/object/plant-photos/'+path,{method:'DELETE',headers:{apikey:apiKey,Authorization:'Bearer '+token}}).catch(()=>{});throw err}
 form.reset();setGps(null);setEditing(null);setSelectedDate(null);setSelectedWeek(null);setPhotoMode(null);setFormVersion(v=>v+1);setReady(false)
 try{await load();setReady(true);await refresh();setNotice('Inspection saved.')}
 catch{setError('Inspection saved. Refresh this page before continuing.')}
 }catch(e){setError(e.message)}finally{setBusy(false)}}
 async function settings(e){e.preventDefault();if(busy)return;const f=new FormData(e.currentTarget);setBusy(true);setError('');try{await request('/rest/v1/plants?id=eq.'+encodeURIComponent(plant.id),token,{watering_target:f.get('target')===''?null:Number(f.get('target')),care_requirements:f.get('requirements')},'PATCH');await refresh()}catch(e){setError(e.message)}finally{setBusy(false)}}
 const now=new Date(),monday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-(now.getDay()+6)%7),start=monday.toLocaleDateString('en-CA'),end=new Date(monday.getFullYear(),monday.getMonth(),monday.getDate()+6).toLocaleDateString('en-CA')
 const water=plant.logs.filter(l=>l.task==='Watering'&&l.date>=start&&l.date<=end&&l.date<=day()).length
 const photos=rows.filter(r=>r.photo_path),initial=photos.find(r=>r.photo_kind==='Initial'),latest=photos.at(-1)
 const weekOf=d=>Math.floor((Date.parse(d)-Date.parse(plant.planted))/604800000)+1
 const week=Math.max(1,weekOf(day())||1)
 const {visible,next}=weekPlan(rows,selectedWeek)
 function openWeek(w){
   setSelectedWeek(w)
   setPhotoMode(null)
   setFormVersion(v=>v+1)
   setSelectedDate(day())
   setEditing(rows.filter(r=>r.inspection_week===w).at(-1)||null)
   setGps(null)
   setError('')
   setNotice('')
   setTimeout(()=>document.getElementById('inspection-form')?.scrollIntoView({behavior:'smooth'}),50)
 }
 return <section id="field-monitoring" className="soft"><div className="heading"><h2>Field monitoring · {plant.name}</h2><p>{admin?"Administrator · Editing enabled":"Public record · Read only"}</p>{!admin&&<Link className="secondary" to="/login" state={{from:loginPath}}>Sign in to edit this plant</Link>}<p>Plantation week {week} · Last checked: {rows.at(-1)?.checked_on||'Not recorded'}</p></div><article className="chart"><h3>Weekly watering</h3>{admin&&<Link className="secondary" to={'/plants/'+encodeURIComponent(plant.id)+'/maintenance'}>Record watering / care</Link>}<p>{water} / {plant.watering_target??'Not set'} watering events this week</p>{plant.watering_target>0&&<progress style={{width:'100%'}} value={Math.min(water,plant.watering_target)} max={plant.watering_target}/>}<h3>Species care requirements</h3><p style={{whiteSpace:'pre-wrap'}}>{plant.care_requirements||'Not recorded. Set species-specific temperature, sunlight, soil and watering guidance.'}</p>{admin&&<form onSubmit={settings}><label>Weekly watering target<input name="target" type="number" min="0" max="21" defaultValue={plant.watering_target??''}/></label><label>Environmental requirements<textarea name="requirements" rows="4" defaultValue={plant.care_requirements||''} placeholder="Temperature, sunlight, soil, rainfall and source of guidance"/></label><button className="button" disabled={busy}>Save care requirements</button></form>}</article><article className="chart"><h3>Initial and latest photographs</h3>
 {initial&&latest&&initial.id!==latest.id&&<p>{Math.round((Date.parse(latest.checked_on)-Date.parse(initial.checked_on))/86400000)} days between photos</p>}<div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:12}}>{[['Initial',initial],['Latest',latest===initial?null:latest]].map(([label,r])=><div key={label}><strong>{label}</strong>{r?<><a href={base+"/storage/v1/object/public/plant-photos/"+r.photo_path} target="_blank" rel="noreferrer"><img alt={label+' plant condition'} loading="lazy" style={{width:'100%',aspectRatio:'3/4',objectFit:'contain',borderRadius:12}} src={base+'/storage/v1/object/public/plant-photos/'+r.photo_path}/></a><p>{r.checked_on}</p>{r.latitude!=null&&<a href={'https://www.google.com/maps?q='+r.latitude+','+r.longitude} target="_blank" rel="noreferrer">GPS location</a>}</>:<p>No photo recorded</p>}{admin&&<button type="button" className="secondary photo-action" disabled={!ready||busy||locating} onClick={()=>openPhoto(label,r)}>{label==='Initial'?(r?'Replace initial':'Upload initial'):'Upload latest'}</button>}</div>)}</div></article><article className="chart"><h3>Weekly inspection history</h3>
 {!ready&&<p>{error?'Refresh to retry loading inspections.':'Loading inspections…'}</p>}
 {ready&&<div className="gt-weeks" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,155px),1fr))'}}>
   {visible.map(w=>{
     const entry=rows.filter(r=>r.inspection_week===w).at(-1)
     return <div className="log" key={w}>
       <strong>Week {w}</strong>
       <p data-health={entry?.condition}>{entry?.condition||'Not recorded'}</p>
       {admin&&<button type="button" className="secondary" disabled={busy||locating||selectedWeek===w}
         onClick={()=>openWeek(w)} aria-pressed={selectedWeek===w}>
         {selectedWeek===w?'Editing':entry?'Edit':'Record'} Week {w}
       </button>}
     </div>
   })}
 </div>}
 {admin&&ready&&next>1&&!selectedWeek&&!photoMode&&<button type="button" className="button" disabled={busy||locating} onClick={()=>openWeek(next)}>+ Add Week {next}</button>}
 {rows.slice().reverse().map(r=><div className="log" key={r.id}><strong>{r.inspection_week?`Week ${r.inspection_week} · `:""}{r.checked_on} · {r.condition}</strong><p>{r.height!=null?r.height+' cm · ':''}{r.notes}</p>{r.photo_path&&<a href={base+'/storage/v1/object/public/plant-photos/'+r.photo_path} target="_blank" rel="noreferrer">View photograph</a>}{r.latitude!=null&&<p>GPS: {r.latitude.toFixed(5)}, {r.longitude.toFixed(5)} (±{Math.round(r.accuracy)} m)</p>}</div>)}{admin&&(selectedWeek||photoMode||!next)&&<form id="inspection-form" key={formVersion+":"+(editing?.id||selectedDate||"new")} onSubmit={save}><h3>{selectedWeek?(editing?"Edit Week ":"Record Week ")+selectedWeek:photoMode?"Upload "+(photoMode==="Initial"?"initial":"latest")+" photograph":editing?"Edit field inspection":"Record field inspection"}</h3>{(editing||photoMode||selectedDate||selectedWeek)&&<button type="button" className="secondary" disabled={!ready||busy||locating} onClick={()=>{setEditing(null);setSelectedDate(null);setSelectedWeek(null);setPhotoMode(null);setGps(null);setFormVersion(v=>v+1)}}>Cancel editing</button>}<label>Date checked<input type="date" name="date" min={plant.planted} max={day()} defaultValue={editing?.checked_on||selectedDate||day()} required/></label><label>Plant condition<select name="condition" defaultValue={editing?.condition||"Not assessed"}>{['Not assessed','Healthy','Needs care','Critical','Dead'].map(x=><option key={x}>{x}</option>)}</select></label><label>Observed height (cm)<input name="height" defaultValue={editing?.height??""} type="number" min=".1" step=".1"/></label><label>Maintenance and observations<textarea name="notes" rows="3" defaultValue={editing?.notes||""}/></label><label>Photo type<select name="kind" defaultValue={photoMode||editing?.photo_kind||(initial?"Follow-up":"Initial")}><option>Follow-up</option><option>Initial</option></select></label><label>{editing?"Replacement photograph (optional)":"Plant photograph"}<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"/></label><label><input type="checkbox" name="historical" style={{width:"auto"}}/> Existing photograph — original GPS unavailable</label><button type="button" className="secondary" onClick={locate} disabled={!ready||locating||busy}>{locating?'Getting GPS…':'Capture GPS location'}</button><p>{gps?'GPS captured (±'+Math.round(gps.accuracy)+' m)':'Capture GPS only at the plant. Existing photos may be saved without GPS. Photos and recorded location are public.'}</p><button className="button" disabled={!ready||busy||locating}>{busy?'Processing and saving...':editing?'Update inspection':'Save inspection'}</button></form>}{notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}</article></section>
}
