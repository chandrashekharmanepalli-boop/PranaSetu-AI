import React, { useEffect, useState, useRef } from 'react'
import { io } from 'socket.io-client'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export default function ReceiverConsole() {
  const [emergencies, setEmergencies] = useState([])
  const [selectedEmergency, setSelectedEmergency] = useState(null)
  const [connected, setConnected] = useState(false)
  const [darkTheme, setDarkTheme] = useState(false)
  const mapRef = useRef(null)

  useEffect(() => {
    const socket = io('http://localhost:8787')
    socket.on('connect', () => setConnected(true))
    socket.on('disconnect', () => setConnected(false))
    
    socket.on('emergency_sync', (data) => {
      const sorted = data.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      setEmergencies(sorted)
      if (sorted.length > 0 && !selectedEmergency) setSelectedEmergency(sorted[0])
    })
    
    socket.on('emergency_new', (emg) => {
      setEmergencies((prev) => {
        const next = [emg, ...prev].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
        return next
      })
      setSelectedEmergency(emg)
      
      // Trigger a system notification for the operator
      if (Notification.permission === 'granted') {
        const title = `🚨 NEW ALERT: ${emg.priority} PRIORITY`
        const body = `${emg.type}\nLocation: ${emg.location?.lat?.toFixed(4) || 'Unknown'}, ${emg.location?.lng?.toFixed(4) || 'Unknown'}`
        new Notification(title, { body, icon: import.meta.env.BASE_URL + 'pranasetu-symbol.svg' })
      }
    })
    
    socket.on('emergency_update', (emg) => {
      setEmergencies((prev) => prev.map((e) => e.id === emg.id ? emg : e))
      setSelectedEmergency((prev) => prev?.id === emg.id ? emg : prev)
    })

    // Request notification permission if not already granted
    if ('Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied') {
      Notification.requestPermission()
    }

    return () => socket.disconnect()
  }, [])

  useEffect(() => {
    try {
      const pastStr = localStorage.getItem('pranasetu-incidents')
      if (pastStr) {
        const pastArr = JSON.parse(pastStr)
        if (Array.isArray(pastArr) && pastArr.length > 0) {
          const pastEmgs = pastArr.map((inc, idx) => ({
            id: `INCIDENT-HISTORY-${idx + 1}`,
            priority: inc.urgency === 'CRITICAL' || inc.urgency === 'HIGH' ? inc.urgency : 'MODERATE',
            type: inc.emergencyType || 'Safety Alert',
            language: inc.language || 'en',
            userMessage: inc.incident || 'User triggered safety flow.',
            timestamp: typeof inc.time === 'string' ? inc.time : new Date().toISOString(),
            location: { lat: 18.5204 + (Math.random() * 0.05), lng: 73.8567 + (Math.random() * 0.05) },
            hospital: { name: 'City Relief Hospital', address: 'Central Pune', lat: 18.5262, lng: 73.8521, distance: 2.1, eta: 7 }
          }))
          setEmergencies(prev => prev.length === 0 ? pastEmgs : prev)
          setSelectedEmergency(prev => prev ? prev : pastEmgs[0])
        }
      }
    } catch(e) { console.error(e) }
  }, []) // Load past incidents on mount

  useEffect(() => {
    if (!mapRef.current) return
    
    const lat = selectedEmergency?.location?.lat || 18.5262
    const lng = selectedEmergency?.location?.lng || 73.8521
    
    const map = L.map(mapRef.current, { zoomControl: false }).setView([lat, lng], 13)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap'
    }).addTo(map)
    L.control.zoom({ position: 'topleft' }).addTo(map)

    if (selectedEmergency) {
      const incidentIcon = L.divIcon({
        html: `<div style="background:#ff3b30;color:white;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-weight:bold;border:3px solid white;box-shadow:0 4px 10px rgba(0,0,0,0.3)">!</div>`,
        className: '',
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      })
      L.marker([lat, lng], { icon: incidentIcon }).addTo(map)

      if (selectedEmergency.hospital?.lat) {
        const hLat = selectedEmergency.hospital.lat
        const hLng = selectedEmergency.hospital.lng
        const hospitalIcon = L.divIcon({
          html: `<div style="background:#ff9500;color:white;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-weight:bold;border:3px solid white;box-shadow:0 4px 10px rgba(0,0,0,0.3)">H</div>`,
          className: '',
          iconSize: [32, 32],
          iconAnchor: [16, 16]
        })
        L.marker([hLat, hLng], { icon: hospitalIcon }).addTo(map)

        const latlngs = [[lat, lng], [hLat, hLng]]
        const polyline = L.polyline(latlngs, { color: '#075476', weight: 4, opacity: 0.6, dashArray: '8, 8' }).addTo(map)
        map.fitBounds(polyline.getBounds(), { padding: [40, 40] })
      }
    }
    
    const resizeObserver = new ResizeObserver(() => {
        map.invalidateSize();
    });
    resizeObserver.observe(mapRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove()
    }
  }, [selectedEmergency])

  const loadDemoAlert = async () => {
    const res = await fetch('/api/emergency', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: `PS-${Date.now()}`,
        priority: 'CRITICAL',
        emergencyType: 'Heart emergency',
        language: 'te',
        userMessage: 'నా గుండెలో నొప్పి వస్తోంది',
        location: { lat: 18.5262, lng: 73.8521 }
      })
    })
    console.log(await res.json())
  }

  const navigateAction = () => {
    if (!selectedEmergency?.hospital || !selectedEmergency?.location) return
    const { hospital, location } = selectedEmergency
    const url = `https://www.google.com/maps/dir/?api=1&origin=${location.lat},${location.lng}&destination=${hospital.lat},${hospital.lng}`
    window.open(url, '_blank')
  }

  return (
    <div className={`receiver-console-app ${darkTheme ? 'dark' : ''}`}>
      <header className="rc-header">
        <div className="rc-brand">
          <img src={import.meta.env.BASE_URL + 'pranasetu-symbol.svg'} alt="PranaSetu" width="36" />
          <div className="rc-brand-text">
            <strong>PranaSetu</strong>
            <span>BRIDGE OF LIFE</span>
          </div>
        </div>
        
        <div className="rc-top-actions">
          <div className="rc-dropdown">
            <span>English</span>
          </div>
          <div className="rc-network-status">
            <span className={`rc-dot ${connected ? 'active' : ''}`}></span>
            Demo response network
          </div>
          <div className="rc-tab-group">
            <button onClick={() => window.location.href = import.meta.env.BASE_URL}>Sender app</button>
            <button className="active">Dispatch desk</button>
          </div>
          <button className="rc-theme-btn" onClick={() => setDarkTheme(!darkTheme)}>
            <span className="icon">{darkTheme ? '☼' : '◐'}</span> {darkTheme ? 'Light' : 'Dark'}
          </button>
        </div>
      </header>

      <main className="rc-main">
        <div className="rc-hero">
          <button className="rc-back-btn" onClick={() => window.location.href = import.meta.env.BASE_URL}>← Back</button>
          
          <div className="rc-hero-top">
            <div className="rc-hero-content">
              <span className="rc-eyebrow"><span className="red-dot"></span> RECEIVER CONSOLE - LIVE DISPATCH</span>
              <h1>Emergency alert received</h1>
              <p>A live alert from Aarav Sharma is ready for response.</p>
            </div>
            <button className="rc-load-demo" onClick={loadDemoAlert}>Load demo alert</button>
          </div>

          {emergencies.length > 0 && (
             <div className="rc-history-list" style={{display: 'flex', gap: '10px', overflowX: 'auto', marginBottom: '20px'}}>
               {emergencies.map(emg => (
                 <button key={emg.id} onClick={() => setSelectedEmergency(emg)} 
                         style={{cursor: 'pointer', padding: '8px 16px', borderRadius: '20px', border: emg.id === selectedEmergency?.id ? '2px solid var(--teal)' : '1px solid var(--border)', background: 'var(--panel)', color: 'var(--text)', whiteSpace: 'nowrap'}}>
                   {emg.type} - {new Date(emg.timestamp).toLocaleTimeString([], {timeStyle: 'short'})}
                 </button>
               ))}
             </div>
          )}

          {!selectedEmergency ? (
             <div className="rc-empty-state">No active tracking selected.</div>
          ) : (
            <div className="rc-content-grid">
              
              <div className="rc-critical-banner">
                <div className="rc-crit-left">
                  <div className="rc-crit-icon">!</div>
                  <div className="rc-crit-text">
                    <span className="rc-crit-id">ACTIVE INCIDENT - {selectedEmergency.id}</span>
                    <h2>{selectedEmergency.type}</h2>
                    <p>{selectedEmergency.userMessage || 'Emergency reported.'}</p>
                  </div>
                </div>
                <div className="rc-crit-right">
                  <div className="rc-urgency-block">
                    <span>Urgency</span>
                    <strong className={selectedEmergency.priority.toLowerCase()}>{selectedEmergency.priority}</strong>
                  </div>
                  <button className="rc-call-btn">Call 112</button>
                </div>
              </div>

              <div className="rc-panels">
                <div className="rc-map-panel">
                  <div className="rc-panel-header map-header">
                    <div className="rc-map-titles">
                      <span className="rc-sub">LIVE INCIDENT MAP</span>
                      <h2>Where help is needed</h2>
                    </div>
                    <span className="rc-gps">GPS active</span>
                  </div>
                  <div className="rc-map-container" ref={mapRef}></div>
                  <div className="rc-map-footer">
                    <div className="rc-map-legend">
                      <span><i className="dot red"></i> Incident location</span>
                      <span><i className="dot orange"></i> Nearest care</span>
                    </div>
                    <div className="rc-map-target">
                      ↗ south-east - {selectedEmergency.hospital?.distance || '2.4'} km to {selectedEmergency.hospital?.name || 'City Emergency Hospital'}
                    </div>
                  </div>
                </div>

                <div className="rc-route-panel">
                  <div className="rc-panel-header route-header">
                    <div>
                      <span className="rc-sub">RESPONSE ROUTE</span>
                      <h2>Send help now</h2>
                    </div>
                    <span className="rc-badge-ready">Ready</span>
                  </div>
                  
                  <div className="rc-steps">
                    <div className="rc-step">
                      <div className="rc-step-num">01</div>
                      <div className="rc-step-text">
                        <strong>Nearest medical facility</strong>
                        <span>{selectedEmergency.hospital?.name || 'City Emergency Hospital'}</span>
                        <small>{selectedEmergency.hospital?.address || 'Market Road, Pune'} - ETA {selectedEmergency.hospital?.eta || '8'} min</small>
                      </div>
                    </div>
                    <div className="rc-step">
                      <div className="rc-step-num">02</div>
                      <div className="rc-step-text">
                        <strong>Incident direction</strong>
                        <span>South-East</span>
                        <small>From your response base to the live incident point</small>
                      </div>
                    </div>
                  </div>

                  <div className="rc-route-actions">
                    <button className="rc-btn-primary" onClick={navigateAction}>Open navigation ↗</button>
                    <button className="rc-btn-outline">Acknowledge alert</button>
                  </div>

                  <div className="rc-route-meta">
                    <div className="meta-row">
                      <span>Reported</span>
                      <strong>{new Date(selectedEmergency.timestamp).toLocaleTimeString([], {timeStyle: 'short'})}</strong>
                    </div>
                    <div className="meta-row">
                      <span>Language</span>
                      <strong>{selectedEmergency.language || 'en'}</strong>
                    </div>
                    <div className="meta-row">
                      <span>Coordinates</span>
                      <strong>{selectedEmergency.location?.lat?.toFixed(4) || '18.5262'}, {selectedEmergency.location?.lng?.toFixed(4) || '73.8521'}</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <style>{`
        .receiver-console-app {
          --bg: #f4f7f8;
          --panel: #ffffff;
          --border: #e2e8e9;
          --text: #1a2b33;
          --muted: #82959e;
          --teal: #12475e;
          --teal-hover: #0d3648;
          --red: #da3e41;
          --red-bg: #fbebee;
          --green: #25a073;
          
          min-height: 100vh;
          background: var(--bg);
          font-family: 'Segoe UI', -apple-system, sans-serif;
          color: var(--text);
        }

        .receiver-console-app.dark {
          --bg: #09131a;
          --panel: #11212a;
          --border: #1a3240;
          --text: #d8e6eb;
          --muted: #6f8993;
          --teal: #43a687;
          --teal-hover: #57c6c0;
          --red: #ff5961;
          --red-bg: rgba(255, 89, 97, 0.1);
        }
        
        .receiver-console-app.dark .rc-hero-top h1, 
        .receiver-console-app.dark .rc-panel-header h2,
        .receiver-console-app.dark .rc-step-text strong,
        .receiver-console-app.dark .meta-row strong,
        .receiver-console-app.dark .rc-crit-text h2 {
          color: #effaf7;
        }
        
        .receiver-console-app.dark .rc-step-num {
          background: #1a3240;
        }

        .rc-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 16px 40px;
          background: var(--panel);
          border-bottom: 1px solid var(--border);
        }

        .rc-brand {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .rc-brand-text strong {
          display: block;
          font-size: 1.25rem;
          color: var(--teal);
          line-height: 1;
        }

        .rc-brand-text span {
          display: block;
          font-size: 0.6rem;
          color: var(--muted);
          letter-spacing: 0.15em;
          margin-top: 4px;
        }

        .rc-top-actions {
          display: flex;
          align-items: center;
          gap: 24px;
        }

        .rc-dropdown {
          border: 1px solid var(--border);
          padding: 8px 16px;
          border-radius: 8px;
          font-size: 0.9rem;
          font-weight: 500;
          color: var(--teal);
        }

        .rc-network-status {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.85rem;
          color: var(--muted);
        }
        
        .rc-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #ccc;
        }
        
        .rc-dot.active {
          background: var(--green);
        }

        .rc-tab-group {
          background: transparent;
          display: flex;
          gap: 8px;
        }
        
        .rc-tab-group button {
          border: none;
          background: transparent;
          padding: 10px 18px;
          border-radius: 20px;
          font-weight: 600;
          font-size: 0.9rem;
          color: var(--teal);
        }

        .rc-tab-group button.active {
          background: var(--teal);
          color: white;
        }

        .rc-theme-btn {
          border: 1px solid var(--border);
          background: transparent;
          padding: 8px 16px;
          border-radius: 20px;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 6px;
          color: var(--teal);
        }

        .rc-main {
          max-width: 1400px;
          margin: 0 auto;
          padding: 40px 24px;
        }
        
        .rc-back-btn {
          background: transparent;
          border: 1px solid var(--border);
          border-radius: 6px;
          padding: 6px 16px;
          font-weight: 600;
          color: var(--teal);
          margin-bottom: 24px;
        }
        
        .rc-hero-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          margin-bottom: 32px;
        }

        .rc-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          color: var(--red);
          font-weight: 700;
          font-size: 0.75rem;
          letter-spacing: 0.1em;
          text-transform: uppercase;
        }
        
        .rc-eyebrow .red-dot {
          width: 8px;
          height: 8px;
          background: var(--red);
          border-radius: 50%;
          border: 2px solid #fbbb;
        }
        
        .rc-hero-top h1 {
          font-size: 2.8rem;
          color: #0b1f2b;
          margin: 12px 0 8px;
          letter-spacing: -0.02em;
        }
        
        .rc-hero-top p {
          margin: 0;
          color: var(--muted);
          font-size: 1.1rem;
        }
        
        .rc-load-demo {
          background: var(--teal);
          color: white;
          border: none;
          padding: 14px 24px;
          border-radius: 8px;
          font-weight: 600;
          font-size: 0.95rem;
          cursor: pointer;
        }

        .rc-critical-banner {
          background: var(--red-bg);
          border: 1px solid #f1d5db;
          border-radius: 12px;
          padding: 24px 32px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 24px;
        }

        .rc-crit-left {
          display: flex;
          align-items: center;
          gap: 20px;
        }

        .rc-crit-icon {
          width: 54px;
          height: 54px;
          background: var(--red);
          color: white;
          font-size: 1.8rem;
          font-weight: bold;
          border-radius: 50%;
          display: grid;
          place-items: center;
          box-shadow: 0 4px 12px rgba(218, 62, 65, 0.2);
        }

        .rc-crit-text h2 {
          margin: 4px 0;
          font-size: 1.5rem;
          color: #2b1112;
        }

        .rc-crit-id {
          font-size: 0.75rem;
          color: var(--red);
          font-weight: bold;
          letter-spacing: 0.05em;
        }
        
        .rc-crit-text p {
          margin: 0;
          color: #8c5b60;
          font-size: 0.95rem;
        }
        
        .rc-crit-right {
          display: flex;
          align-items: center;
          gap: 32px;
        }

        .rc-urgency-block {
          text-align: right;
        }

        .rc-urgency-block span {
          display: block;
          font-size: 0.7rem;
          color: #b58085;
          letter-spacing: 0.1em;
          text-transform: uppercase;
        }

        .rc-urgency-block strong {
          display: block;
          font-size: 1.3rem; 
        }
        
        .rc-urgency-block strong.critical {
          color: var(--red);
        }

        .rc-call-btn {
          background: #db494f;
          color: white;
          border: none;
          padding: 14px 28px;
          border-radius: 8px;
          font-weight: bold;
          font-size: 1rem;
          box-shadow: 0 4px 12px rgba(218, 62, 65, 0.2);
        }

        .rc-panels {
          display: grid;
          grid-template-columns: 1.8fr 1fr;
          gap: 24px;
        }
        
        .rc-map-panel, .rc-route-panel {
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 24px;
        }

        .rc-panel-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 24px;
        }
        
        .rc-sub {
          display: block;
          color: var(--muted);
          font-weight: 700;
          font-size: 0.7rem;
          letter-spacing: 0.12em;
          margin-bottom: 6px;
        }

        .rc-panel-header h2 {
          margin: 0;
          font-size: 1.5rem;
          color: #0b1f2b;
        }

        .rc-gps {
          color: var(--green);
          font-weight: 700;
          font-size: 0.8rem;
        }
        
        .rc-badge-ready {
          background: #e6f6ef;
          color: var(--green);
          padding: 6px 14px;
          border-radius: 20px;
          font-weight: bold;
          font-size: 0.85rem;
        }

        .rc-map-container {
          height: 400px;
          background: #e6ebf0;
          border-radius: 12px;
          overflow: hidden;
          margin-bottom: 16px;
        }

        .rc-map-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.85rem;
        }
        
        .rc-map-legend {
          display: flex;
          gap: 16px;
          color: var(--muted);
        }

        .rc-map-legend .dot {
          display: inline-block;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          margin-right: 6px;
        }
        .rc-map-legend .dot.red { background: var(--red); }
        .rc-map-legend .dot.orange { background: #ff9500; }
        
        .rc-map-target {
          color: var(--teal);
          font-weight: bold;
        }

        .rc-steps {
          display: flex;
          flex-direction: column;
          gap: 24px;
          margin-bottom: 32px;
        }
        
        .rc-step {
          display: flex;
          gap: 16px;
          position: relative;
        }
        
        .rc-step:not(:last-child)::after {
          content: '';
          position: absolute;
          top: 36px;
          left: 17px;
          bottom: -16px;
          width: 1px;
          background: #d8e1e5;
        }

        .rc-step-num {
          background: #e9f2f5;
          color: var(--teal);
          width: 34px;
          height: 34px;
          border-radius: 50%;
          display: grid;
          place-items: center;
          font-weight: bold;
          font-size: 0.85rem;
          z-index: 1;
        }

        .rc-step-text strong {
          display: block;
          color: #0b1f2b;
          margin-bottom: 6px;
          font-size: 1.05rem;
        }

        .rc-step-text span {
          display: block;
          color: var(--teal);
          font-weight: bold;
          font-size: 0.95rem;
          margin-bottom: 4px;
        }
        
        .rc-step-text small {
          color: var(--muted);
          font-size: 0.8rem;
        }

        .rc-route-actions {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-bottom: 32px;
        }

        .rc-btn-primary {
          background: var(--teal);
          color: white;
          border: none;
          padding: 14px;
          border-radius: 8px;
          font-weight: bold;
          font-size: 1.05rem;
          cursor: pointer;
          transition: background 0.2s;
        }
        
        .rc-btn-primary:hover {
          background: var(--teal-hover);
        }

        .rc-btn-outline {
          background: transparent;
          border: 1px solid var(--border);
          color: var(--teal);
          padding: 14px;
          border-radius: 8px;
          font-weight: bold;
          font-size: 1.05rem;
          cursor: pointer;
        }

        .rc-route-meta {
          border-top: 1px solid var(--border);
          padding-top: 20px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .meta-row {
          display: flex;
          justify-content: space-between;
          font-size: 0.85rem;
        }

        .meta-row span {
          color: var(--muted);
        }

        .meta-row strong {
          color: #0b1f2b;
        }
        
        .rc-empty-state {
          text-align: center;
          padding: 100px;
          background: var(--panel);
          border-radius: 12px;
          border: 1px dashed var(--border);
          color: var(--muted);
        }
      `}</style>
    </div>
  )
}
