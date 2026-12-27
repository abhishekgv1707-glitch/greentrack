import { StrictMode, Component } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

class StartupBoundary extends Component {
  state = {failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if(this.state.failed)return <main style={{padding:'10vh 8%'}} role="alert"><h2>GreenTrack could not open this page</h2><button className="button" onClick={()=>window.location.reload()}>Retry</button> <a href="/">Home</a></main>
    return this.props.children
  }
}
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <StartupBoundary><App /></StartupBoundary>
  </StrictMode>,
)
