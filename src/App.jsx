import { useState } from 'react'
import { Sprout, ShieldCheck, QrCode, TrendingUp, MapPin, ArrowRight, Menu, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import './App.css'

const steps = [
  [Sprout,'Plant','Restore degraded land with suitable saplings.'],
  [ShieldCheck,'Protect','Water, weed and inspect young trees.'],
  [QrCode,'Track','Connect each sapling to a digital identity.'],
  [TrendingUp,'Grow','Measure height and monitor progress.']
]
const links = [['Home','home'],['About','about'],['Plants','plants'],['Growth','growth'],['QR','qr'],['Team','team']]
export default function App() {
  const [open,setOpen] = useState(false)
  const [search,setSearch] = useState('')
  const profileUrl = window.location.origin + window.location.pathname + '#plants'
  return <>
    <header><a className="brand" href="#home"><Sprout/> GreenTrack</a><button className="menu" aria-label="Toggle navigation" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button><nav className={open?'open':''}>{links.map(([label,id])=><a key={id} href={'#'+id} onClick={()=>setOpen(false)}>{label}</a>)}</nav><a className="button desktop" href="#qr"><QrCode size={18}/> Plant QR</a></header>
    <main>
      <section className="hero" id="home"><div><span className="tag">SJBIT • COMMUNITY AFFORESTATION</span><h1>Growing a greener tomorrow, <em>one plant at a time.</em></h1><p>Connecting environmental conservation with digital plant records, QR identification and growth monitoring.</p><div className="actions"><a className="button" href="#plants">Explore our plants <ArrowRight size={18}/></a><a className="secondary" href="#growth">View growth</a></div><p className="location"><MapPin size={17}/> Kurubarahalli, Bengaluru · 07 Nov 2026</p></div><div className="visual"><Sprout size={150} strokeWidth={1}/><h2>Plant today.<br/>Protect tomorrow.</h2><span>GT-01 · Neem · +92% recorded growth</span></div></section>
      <div className="stats">{[['25 cm','Initial height'],['48 cm','Current height'],['23 cm','Total growth'],['92%','Relative growth']].map(([v,l])=><article key={l}><strong>{v}</strong><p>{l}</p></article>)}</div>
      <section id="about"><div className="heading"><span className="tag">OUR METHODOLOGY</span><h2>Plant. Protect. Track. Grow.</h2><p>From degraded land to a monitored plantation.</p></div><div className="grid">{steps.map(([Icon,title,desc])=><article key={title}><Icon size={32}/><h3>{title}</h3><p>{desc}</p></article>)}</div></section>
      <section id="plants" className="soft"><div className="heading"><span className="tag">PLANT CATALOGUE</span><h2>Meet our plants</h2><p>Documented plant records from the project report.</p></div><label className="search">Search by name or ID<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search plants"/></label>{('neem gt-01 azadirachta indica'.includes(search.trim().toLowerCase()))?<article className="plant"><div className="plant-art"><Sprout size={100} strokeWidth={1}/></div><div className="plant-body"><span className="tag">GT-01</span><h3>Neem</h3><i>Azadirachta indica</i><p>Kurubarahalli, Bengaluru</p><p>Planted: 07 November 2026</p><p>Recorded height: 48 cm</p><a className="button" href="#growth">View growth</a></div></article>:<p role="status">No matching plant records.</p>}</section>
      <section id="growth"><div className="heading"><span className="tag">GROWTH TELEMETRY</span><h2>Measuring every milestone</h2><p>GT-01 · Neem · Reported height comparison</p></div><article className="chart">{[['Initial height',25],['Current height',48]].map(([label,height])=><div key={label}><div className="chart-label"><span>{label}</span><strong>{height} cm</strong></div><div className="track"><div style={{width:height/48*100+'%'}}/></div></div>)}<h3>+23 cm · 92% relative growth</h3><p>Survival rate is not calculated here because the total planted and surviving counts have not been verified.</p></article></section>
      <section id="qr"><div className="qr"><div><span className="tag">DIGITAL IDENTITY</span><h2>Scan. Discover. Track.</h2><p>Scan this QR code with your phone camera to open the Neem plant record.</p><p>Use the deployed website to generate a publicly accessible QR link.</p><a href={profileUrl}>Open GT-01 record</a></div><div className="qr-paper"><QRCodeSVG value={profileUrl} size={180} marginSize={4}/><strong>GT-01 · Neem</strong></div></div></section>
      <section id="team"><div className="heading"><h2>Meet our team</h2><p>Department of ISE · SJB Institute of Technology</p></div><div className="grid">{[['Abhishek G V','Project coordination'],['Jeevan Y','Website development'],['Ganeshkumar R Hegde','Plantation and maintenance'],['Gagan Maharathi O R','Growth monitoring']].map(([name,role])=><article key={name}><span className="avatar">{name[0]}</span><h3>{name}</h3><p>{role}</p></article>)}</div><p className="guide">Under the guidance of Prof. Navyaa Jayaraj</p></section>
    </main><footer><strong>GreenTrack</strong><p>Community / Societal Project · 25PRJS03 · 2026–27</p><p>Supporting SDG 11, 13 and 15</p></footer>
  </>
}
