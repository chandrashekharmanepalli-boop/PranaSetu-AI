import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ReceiverConsole from './ReceiverConsole.jsx'

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js'))
}

const isReceiver = window.location.pathname.includes('/receiver') || window.location.search.includes('receiver')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isReceiver ? <ReceiverConsole /> : <App />}
  </StrictMode>,
)
