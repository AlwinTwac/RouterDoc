import { useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import { useStore } from './store/useStore'
import { generateMockData, generateMockRouterLogs, generateStreamingLog } from './lib/mockData'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Devices from './pages/Devices'
import ConnectedDevices from './pages/ConnectedDevices'
import SmartAnalysis from './pages/SmartAnalysis'
import Faults from './pages/Faults'
import Configuration from './pages/Configuration'
import Analytics from './pages/Analytics'

function App() {
  const { isDarkMode, setConnectedDevices, setWifiDevices, setLanDevices, setConnectedDeviceCount, setFaults, faults, setLogs, logs, addLog } = useStore()

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
  }, [isDarkMode])

  // Request notification permissions
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then(permission => {
        console.log('Notification permission:', permission)
      })
    }
  }, [])

  // Listen for device list updates from WebSocket
  useEffect(() => {
    const handleDeviceListUpdate = (event: CustomEvent) => {
      console.log('📱 Device list update received in App:', event.detail)
      const { devices, connectedDevices, totalDevices, wifiClients, lanClients } = event.detail
      
      setConnectedDevices(devices || [])
      setConnectedDeviceCount(connectedDevices || 0) // Only online devices
      setWifiDevices(wifiClients || 0)
      setLanDevices(lanClients || 0)
      
      console.log(`✅ Store updated: ${connectedDevices || 0} online / ${totalDevices || devices?.length || 0} total devices (WiFi: ${wifiClients}, LAN: ${lanClients})`)
    }

    window.addEventListener('deviceListUpdate', handleDeviceListUpdate as EventListener)

    return () => {
      window.removeEventListener('deviceListUpdate', handleDeviceListUpdate as EventListener)
    }
  }, [setConnectedDevices, setWifiDevices, setLanDevices, setConnectedDeviceCount])

  // Listen for device connection/disconnection events
  useEffect(() => {
    const handleDeviceEvent = (event: CustomEvent) => {
      const { device, eventType } = event.detail
      console.log(`📢 Device ${eventType}:`, device)
      
      // Show browser notification if permission granted
      if (Notification.permission === 'granted') {
        const title = eventType === 'connected' ? '🟢 Device Connected' : '🔴 Device Disconnected'
        const body = `${device.hostname || device.mac} ${eventType === 'connected' ? 'joined' : 'left'} the network`
        
        new Notification(title, {
          body,
          icon: '/router-icon.png',
          badge: '/router-icon.png',
          tag: device.mac
        })
      }

      // Show in-app toast notification
      const toast = document.createElement('div')
      toast.className = `fixed top-20 right-4 z-50 p-4 rounded-lg shadow-lg border-2 ${
        eventType === 'connected' 
          ? 'bg-green-500/90 border-green-600 text-white' 
          : 'bg-red-500/90 border-red-600 text-white'
      } animate-in slide-in-from-right`
      toast.innerHTML = `
        <div class="flex items-center space-x-3">
          <div class="text-2xl">${eventType === 'connected' ? '🟢' : '🔴'}</div>
          <div>
            <div class="font-bold">${eventType === 'connected' ? 'Device Connected' : 'Device Disconnected'}</div>
            <div class="text-sm opacity-90">${device.hostname || device.ip || 'Unknown Device'}</div>
          </div>
        </div>
      `
      document.body.appendChild(toast)
      
      // Remove toast after 5 seconds
      setTimeout(() => {
        toast.classList.add('animate-out', 'slide-out-to-right')
        setTimeout(() => toast.remove(), 300)
      }, 5000)
    }

    window.addEventListener('deviceEvent', handleDeviceEvent as EventListener)

    return () => {
      window.removeEventListener('deviceEvent', handleDeviceEvent as EventListener)
    }
  }, [])

  // Initialize mock faults and logs on first load
  useEffect(() => {
    if (faults.length === 0) {
      console.log('🔧 Initializing mock fault data...')
      const mockData = generateMockData()
      setFaults(mockData.faults)
      console.log(`✅ Loaded ${mockData.faults.length} mock faults`)
    }
    
    if (logs.length === 0) {
      console.log('📋 Initializing mock router logs...')
      const mockLogs = generateMockRouterLogs(150) // Generate 150 log entries
      setLogs(mockLogs)
      console.log(`✅ Loaded ${mockLogs.length} mock router logs`)
    }
  }, [faults.length, logs.length, setFaults, setLogs])

  // Stream live logs every 5-10 seconds
  useEffect(() => {
    const streamInterval = setInterval(() => {
      const newLog = generateStreamingLog()
      addLog(newLog)
      console.log('📡 Streaming log:', newLog.message)
    }, Math.random() * 5000 + 5000) // Random interval between 5-10 seconds

    return () => clearInterval(streamInterval)
  }, [addLog])

  return (
    <Router>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/devices" element={<Devices />} />
          <Route path="/connected-devices" element={<ConnectedDevices />} />
          <Route path="/smart-analysis" element={<SmartAnalysis />} />
          <Route path="/faults" element={<Faults />} />
          <Route path="/configuration" element={<Configuration />} />
          <Route path="/analytics" element={<Analytics />} />
        </Routes>
      </Layout>
    </Router>
  )
}

export default App
