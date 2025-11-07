import express from 'express'
import cors from 'cors'
import { WebSocketServer, WebSocket } from 'ws'
import { createServer } from 'http'
import { exec, execFile } from 'child_process'
import { promisify } from 'util'
import net from 'net'
import { Client } from 'ssh2'
import snmp from 'snmp-native'
import axios from 'axios'
import * as cheerio from 'cheerio'
import { scrapeHuaweiRouter, startHuaweiMonitoring } from './huaweiScraper.js'

// Remove telnet-client import and implement native telnet
// import telnetPkg from 'telnet-client'
// const { Telnet } = telnetPkg

const execAsync = promisify(exec)
const app = express()

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173', 'http://127.0.0.1:3000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}))
app.use(express.json())
const server = createServer(app)
const wss = new WebSocketServer({ server })

// Make WebSocket server globally available for broadcasting
global.wss = wss

// Add network interface detection at startup
console.log(' Network Interface Information:')
const os = await import('os')

const interfaces = os.networkInterfaces()
for (const [name, addresses] of Object.entries(interfaces)) {
  console.log(`  ${name}:`)
  addresses.forEach(addr => {
    if (addr.family === 'IPv4' && !addr.internal) {
      console.log(`    ${addr.address}/${addr.netmask} (Gateway: ${addr.address.split('.').slice(0, 3).join('.')}.1)`)
    }
  })
}
console.log('') // Empty line for readability

const PORT = process.env.PORT || 3001

// In-memory store for active router monitors
const huaweiMonitors = new Map()
const webMonitors = new Map()

// Session storage for processed device data
const deviceStorage = new Map() // Key: routerIP, Value: { devices, wifiCount, lanCount, lastUpdate, metrics }

// Helper function to store device data and detect changes
function storeDeviceData(routerIp, deviceData) {
  const previousData = deviceStorage.get(routerIp)
  const newDevices = deviceData.devices || []
  
  // Detect device changes (connect/disconnect)
  if (previousData && previousData.devices) {
    const previousDevices = previousData.devices
    const prevMACs = new Set(previousDevices.map(d => d.mac))
    const newMACs = new Set(newDevices.map(d => d.mac))
    
    // Find newly connected devices
    const connected = newDevices.filter(d => d.mac && !prevMACs.has(d.mac))
    
    // Find disconnected devices
    const disconnected = previousDevices.filter(d => d.mac && !newMACs.has(d.mac))
    
    // Broadcast notifications for changes
    if (connected.length > 0) {
      connected.forEach(device => {
        console.log(`🔌 Device CONNECTED: ${device.hostname} (${device.mac})`)
        broadcastDeviceEvent(routerIp, 'connected', device)
      })
    }
    
    if (disconnected.length > 0) {
      disconnected.forEach(device => {
        console.log(`🔌 Device DISCONNECTED: ${device.hostname} (${device.mac})`)
        broadcastDeviceEvent(routerIp, 'disconnected', device)
      })
    }
  }
  
  // Store new data
  deviceStorage.set(routerIp, {
    devices: newDevices,
    wifiCount: deviceData.wifiClients || 0,
    lanCount: deviceData.lanClients || 0,
    totalDevices: deviceData.connectedDevices || 0,
    bandwidth: deviceData.bandwidth || { up: null, down: null },
    lastUpdate: new Date(),
    timestamp: new Date().toISOString()
  })
  console.log(`💾 Stored ${deviceData.devices?.length || 0} devices for ${routerIp} in session storage`)
}

// Helper function to get stored device data
function getStoredDeviceData(routerIp) {
  return deviceStorage.get(routerIp) || null
}

// Broadcast device connect/disconnect events
function broadcastDeviceEvent(routerIp, eventType, device) {
  // Guard against undefined device
  if (!device) {
    console.error('⚠️ broadcastDeviceEvent called with undefined device')
    return
  }
  
  const event = {
    type: 'device-event',
    eventType, // 'connected' or 'disconnected'
    routerIp,
    device: {
      hostname: device.hostname || 'Unknown',
      ip: device.ip || null,
      mac: device.mac || null,
      connectionType: device.connectionType || 'Unknown'
    },
    timestamp: new Date().toISOString()
  }
  
  // Send to WebSocket clients
  if (global.wss && global.wss.clients) {
    global.wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN && client.routerSubscriptions?.has(routerIp)) {
        client.send(JSON.stringify(event))
      }
    })
  }
  
  console.log(`📡 Broadcasting ${eventType} event for ${device.hostname}`)
}

// Store active connections
const activeConnections = new Map()
const routerConnections = new Map()
const routerSessions = new Map()

// Device tracking for connected clients
const deviceTracker = new Map() // routerIp -> { devices: Map(ipAddress -> deviceInfo), lastCheck: Date }

// Network scanning endpoint
app.get('/api/network-scan', async (req, res) => {
  console.log('🔍 Network scan API called from:', req.headers.origin || req.ip)
  try {
    console.log('Starting network scan...')
    const routers = await scanForRouters()
    const response = { routers, timestamp: new Date().toISOString() }
    console.log('Network scan response:', JSON.stringify(response, null, 2))
    res.json(response)
  } catch (error) {
    console.error('Network scan error:', error)
    res.status(500).json({ error: 'Network scan failed', message: error.message })
  }
})

// Get network interface information
app.get('/api/network-info', async (req, res) => {
  try {
    const networkInfo = await getNetworkInfo()
    res.json(networkInfo)
  } catch (error) {
    console.error('Network info error:', error)
    res.status(500).json({ error: 'Failed to get network info', message: error.message })
  }
})

// Get stored device data for a router
app.get('/api/router/:ip/devices', (req, res) => {
  const { ip } = req.params
  
  console.log(`📱 Fetching device data for ${ip}`)
  
  const deviceData = getStoredDeviceData(ip)
  
  if (!deviceData) {
    console.log(`⚠️ No device data found for ${ip}`)
    return res.status(404).json({ 
      error: 'No device data found', 
      message: 'Router not monitored or no data available yet'
    })
  }
  
  console.log(`✅ Returning ${deviceData.devices.length} devices for ${ip}`)
  res.json(deviceData)
})

// Test connectivity to a specific IP
app.post('/api/test-connectivity', async (req, res) => {
  const { ip } = req.body

  if (!ip) {
    return res.status(400).json({ error: 'IP address is required' })
  }

  console.log(`🔍 Testing connectivity to ${ip}...`)

  try {
    const isReachable = await testConnectivity(ip)
    console.log(`📡 Ping test: ${isReachable ? '✅ Reachable' : '❌ Not reachable'}`)

    // Also test common router ports with more detail
    console.log(`🔌 Testing ports on ${ip}...`)
    const portTests = await Promise.all([
      testPort(ip, 22),    // SSH
      testPort(ip, 23),    // Telnet
      testPort(ip, 80),    // HTTP
      testPort(ip, 443),   // HTTPS
      testPort(ip, 161),   // SNMP
      testPort(ip, 2222),  // Alternative SSH
      testPort(ip, 2323)   // Alternative Telnet
    ])

    const portResults = {
      ssh: portTests[0],
      telnet: portTests[1],
      http: portTests[2],
      https: portTests[3],
      snmp: portTests[4],
      ssh_alt: portTests[5],
      telnet_alt: portTests[6]
    }

    const openPorts = []
    if (portTests[0]) openPorts.push('SSH (22)')
    if (portTests[1]) openPorts.push('Telnet (23)')
    if (portTests[2]) openPorts.push('HTTP (80)')
    if (portTests[3]) openPorts.push('HTTPS (443)')
    if (portTests[4]) openPorts.push('SNMP (161)')
    if (portTests[5]) openPorts.push('SSH Alt (2222)')
    if (portTests[6]) openPorts.push('Telnet Alt (2323)')

    console.log(` Open ports: ${openPorts.length > 0 ? openPorts.join(', ') : 'None'}`)

    // Generate smart suggestions based on open ports
    let suggestion = ''
    if (openPorts.length === 0) {
      suggestion = 'No management ports open. Router may require web interface access or special configuration.'
    } else if (openPorts.includes('SNMP (161)')) {
      suggestion = 'SNMP available! This router supports standard monitoring protocols. We can monitor via SNMP.'
    } else if (openPorts.includes('HTTP (80)') || openPorts.includes('HTTPS (443)')) {
      suggestion = 'Web interface available! This router can be monitored through its web interface - most universal option.'
    } else if (openPorts.includes('Telnet (23)')) {
      suggestion = 'Router found! Try Telnet connection.'
    } else if (openPorts.includes('SSH (22)')) {
      suggestion = 'Router found! Try SSH connection.'
    } else {
      suggestion = 'Alternative ports available. Try ' + openPorts[0] + ' connection.'
    }

    res.json({
      ip,
      reachable: isReachable,
      openPorts,
      portDetails: portResults,
      timestamp: new Date().toISOString(),
      suggestion
    })
  } catch (error) {
    console.error('Connectivity test error:', error)
    res.status(500).json({
      error: 'Connectivity test failed',
      message: error.message,
      suggestion: 'Try checking your network configuration or router IP address'
    })
  }
})

// SNMP monitoring endpoint
app.post('/api/router/snmp-monitor', async (req, res) => {
  const { ip, community = 'public' } = req.body

  if (!ip) {
    return res.status(400).json({ error: 'IP address is required' })
  }

  console.log(`🔍 Starting SNMP monitoring for ${ip} with community '${community}'`)

  try {
    const session = new snmp.Session({ host: ip, community: community, timeout: 5000 })

    // Get system information
    const systemInfo = await getSNMPSystemInfo(session)

    // Get interface information
    const interfaces = await getSNMPInterfaces(session)

    session.close()

    console.log(`✅ SNMP monitoring successful for ${ip}`)
    res.json({
      ip,
      systemInfo,
      interfaces,
      timestamp: new Date().toISOString(),
      status: 'monitored'
    })

  } catch (error) {
    console.error(`SNMP monitoring failed for ${ip}:`, error.message)
    res.status(500).json({
      error: 'SNMP monitoring failed',
      message: error.message,
      suggestion: 'Try different SNMP community string (public, private) or check if SNMP is enabled on router'
    })
  }
})
app.post('/api/router/connect', async (req, res) => {
  const { ip, username, password, enablePassword, port, protocol } = req.body
  
  console.log(`Attempting to connect to router ${ip} via ${protocol}`)
  
  if (!ip || !username || !password) {
    return res.status(400).json({ error: 'IP, username, and password are required' })
  }

  try {
    let connection
    let routerInfo
    
    if (protocol === 'ssh') {
      console.log(`Connecting via SSH to ${ip}:${port || 22}`)
      connection = await connectSSH({ ip, username, password, port: port || 22 })
      routerInfo = await getRouterInfoSSH(connection)
    } else {
      console.log(`Connecting via Telnet to ${ip}:${port || 23}`)
      connection = await connectTelnet({ ip, username, password, enablePassword, port: port || 23 })
      routerInfo = await getRouterInfoTelnet(connection)
    }
    
    // Store the connection
    routerConnections.set(ip, connection)
    routerSessions.set(ip, { protocol, connected: true, lastSeen: new Date() })
    
    // Start log monitoring
    console.log(`Successfully connected to router ${ip}`)
    res.json({
      ...routerInfo,
      status: 'connected',
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    console.error(`Router connection failed for ${ip}:`, error.message)
    console.error('Full error:', error)
    res.status(500).json({ 
      error: 'Connection failed', 
      message: error.message,
      details: error.code || 'Unknown error'
    })
  }
})

// Rate limiting for ARP scans
let lastARPScan = null
let lastARPResult = null
const ARP_SCAN_COOLDOWN = 10000 // 10 seconds minimum between scans

// ARP scanning endpoint to get connected devices
app.get('/api/network/arp-scan', async (req, res) => {
  console.log('🔍 ARP scan API called for connected devices')
  
  // Check if we have a recent result (within cooldown period)
  const now = Date.now()
  if (lastARPScan && lastARPResult && (now - lastARPScan) < ARP_SCAN_COOLDOWN) {
    console.log(`⚡ Using cached ARP result (${Math.round((now - lastARPScan) / 1000)}s old)`)
    return res.json({
      deviceCount: lastARPResult.length,
      devices: lastARPResult,
      timestamp: new Date(lastARPScan).toISOString(),
      cached: true
    })
  }
  
  try {
    const connectedDevices = await scanARP()
    console.log(`ARP scan found ${connectedDevices.length} connected devices`)

    // Cache the result
    lastARPScan = now
    lastARPResult = connectedDevices

    res.json({
      deviceCount: connectedDevices.length,
      devices: connectedDevices,
      timestamp: new Date().toISOString(),
      cached: false
    })
  } catch (error) {
    console.error('ARP scan error:', error)
    res.status(500).json({ error: 'ARP scan failed', message: error.message })
  }
})

// Comprehensive network discovery endpoint
app.get('/api/network/discover', async (req, res) => {
  console.log('🔍 Starting comprehensive network discovery...')
  
  try {
    const discoveryStart = Date.now()
    const results = {
      devices: [],
      networkHealth: 0,
      latency: null,
      bandwidth: { up: null, down: null },
      activeConnections: 0,
      networkInterfaces: [],
      gatewayInfo: null,
      timestamp: new Date().toISOString()
    }

    // 1. Enhanced ARP scanning with device classification
    const arpDevices = await scanARPWithClassification()
    results.devices = arpDevices
    results.activeConnections = arpDevices.length

    // 2. Network interface discovery
    const networkInfo = await discoverNetworkInterfaces()
    results.networkInterfaces = networkInfo.interfaces
    results.gatewayInfo = networkInfo.gateway

    // 3. Gateway connectivity and latency testing
    if (results.gatewayInfo) {
      const gatewayTest = await performGatewayTest(results.gatewayInfo.ip)
      results.latency = gatewayTest.latency
      results.networkHealth = gatewayTest.healthScore
    }

    // 4. Network bandwidth estimation
    const bandwidthTest = await estimateNetworkBandwidth()
    results.bandwidth = bandwidthTest

    // 5. SNMP discovery for managed devices
    const snmpDevices = await discoverSNMPDevices(arpDevices)
    results.devices = results.devices.map(device => {
      const snmpInfo = snmpDevices.find(s => s.ip === device.ipAddress)
      return snmpInfo ? { ...device, ...snmpInfo } : device
    })

    const discoveryTime = Date.now() - discoveryStart
    console.log(`✅ Network discovery completed in ${discoveryTime}ms`)
    console.log(`📊 Found ${results.activeConnections} active devices, health: ${results.networkHealth}%`)

    res.json(results)
  } catch (error) {
    console.error('❌ Network discovery failed:', error)
    res.status(500).json({ error: 'Network discovery failed', message: error.message })
  }
})
app.post('/api/router/web-monitor', async (req, res) => {
  const { ip, username = 'admin', password = 'admin' } = req.body

  if (!ip) {
    return res.status(400).json({ error: 'IP address is required' })
  }

  console.log(`🌐 Starting web interface monitoring for ${ip}`)

  try {
    // Test basic connectivity first
    const pingResult = await performPingTest(ip)
    if (!pingResult.reachable) {
      throw new Error(`Router at ${ip} is not reachable via ping`)
    }

    // Try to access the web interface
    const httpResult = await performHTTPTest(ip)
    if (!httpResult.success) {
      throw new Error(`Web interface at ${ip} is not accessible: ${httpResult.error}`)
    }

    // Analyze the router content for device count and other metrics
    const analysis = await analyzeRouterContent(httpResult.data || '', ip)
    
    console.log(`✅ Web interface analysis for ${ip}:`, {
      connectedDevices: analysis.connectedDevices,
      bandwidth: analysis.bandwidth,
      interfaces: analysis.interfaces.length
    })

    // Start continuous monitoring and log broadcasting
    startWebLogMonitoring(ip, { hostname: analysis.title || `Router-${ip}` })

    // Return structured data for the frontend
    res.json({
      ip,
      systemInfo: {
        hostname: analysis.title || `Router-${ip}`,
        description: `Web Interface Monitoring - ${analysis.connectedDevices !== null ? analysis.connectedDevices + ' devices' : 'Device count unknown'}`,
        uptime: analysis.systemInfo.uptime || 'Unknown',
        contact: 'Web Interface',
        location: 'Network'
      },
      interfaces: analysis.interfaces,
      metrics: {
        connectedDevices: analysis.connectedDevices,
        bandwidthUp: analysis.bandwidth.up,
        bandwidthDown: analysis.bandwidth.down,
        latency: pingResult.latency,
        qualityScore: calculateNetworkQuality(pingResult, httpResult)
      },
      connectionType: 'web-interface',
      capabilities: ['web-monitoring', 'device-count', 'bandwidth-monitoring'],
      timestamp: new Date().toISOString(),
      status: 'monitored'
    })

  } catch (error) {
    console.error(`Web interface monitoring failed for ${ip}:`, error.message)
    res.status(500).json({
      error: 'Web interface monitoring failed',
      message: error.message,
      suggestion: 'Check if the router web interface is accessible and try different credentials'
    })
  }
})

// Subnet Ping Scan - Simple startup option
app.post('/api/network/subnet-scan', async (req, res) => {
  console.log('🔍 Starting subnet-wide ping scan...')
  
  try {
    const scanStart = Date.now()
    
    // Clear any old subnet scan data
    console.log('🧹 Clearing previous subnet scan data...')
    deviceStorage.delete('subnet-scan')
    
    // Get local network interfaces to determine subnet
    const networkInfo = await discoverNetworkInterfaces()
    
    if (!networkInfo.interfaces || networkInfo.interfaces.length === 0) {
      throw new Error('No network interfaces found')
    }
    
    // Log all detected interfaces for debugging
    console.log(`📡 Detected ${networkInfo.interfaces.length} network interface(s):`)
    networkInfo.interfaces.forEach((iface, idx) => {
      console.log(`   [${idx}] ${iface.name}: ${iface.ip}`)
    })
    
    // Select the best interface:
    // PRIORITY: Use 192.168.x.x network (typical home router network)
    // Then check for gateway-associated interface
    let selectedInterface = null
    let preferredGateway = null
    
    // Log gateway info
    if (networkInfo.gateway) {
      console.log(`🌐 Default gateway detected: ${networkInfo.gateway.ip} on ${networkInfo.gateway.interface}`)
    }
    
    // PRIORITY 1: Prefer interface that matches the gateway subnet
    if (networkInfo.gateway) {
      const gatewaySubnet = networkInfo.gateway.ip.split('.').slice(0, 3).join('.')
      selectedInterface = networkInfo.interfaces.find(iface => {
        const ifaceSubnet = iface.ip.split('.').slice(0, 3).join('.')
        return ifaceSubnet === gatewaySubnet
      })
      
      if (selectedInterface) {
        preferredGateway = networkInfo.gateway.ip
        console.log(`✅ Selected interface matching gateway subnet: ${selectedInterface.name}`)
      }
    }
    
    // PRIORITY 2: Prefer 192.168.x.x interfaces (typical home network)
    if (!selectedInterface) {
      selectedInterface = networkInfo.interfaces.find(iface => {
        const ip = iface.ip
        return ip.startsWith('192.168.')
      })
      
      if (selectedInterface) {
        console.log(`✅ Selected 192.168.x.x interface (home network priority)`)
      }
    }
    
    // PRIORITY 3: Use interface with gateway by name
    if (!selectedInterface && networkInfo.gateway) {
      selectedInterface = networkInfo.interfaces.find(iface => 
        iface.name === networkInfo.gateway.interface
      )
      preferredGateway = networkInfo.gateway.ip
      console.log(`✅ Selected interface with gateway: ${networkInfo.gateway.interface}`)
    }
    
    // PRIORITY 4: Any non-loopback private IP
    if (!selectedInterface) {
      selectedInterface = networkInfo.interfaces.find(iface => {
        const ip = iface.ip
        return !ip.startsWith('127.') && 
               !ip.startsWith('169.254') && 
               (ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.'))
      })
      console.log(`✅ Selected first private IP interface`)
    }
    
    // Last resort: use first interface
    if (!selectedInterface) {
      selectedInterface = networkInfo.interfaces[0]
      console.log(`⚠️ Using first available interface (last resort)`)
    }
    
    const localIP = selectedInterface.ip
    
    console.log(`\n========================================`)
    console.log(`📋 SUBNET SCAN CONFIGURATION`)
    console.log(`========================================`)
    console.log(`✅ Selected interface: ${selectedInterface.name}`)
    console.log(`📡 Local IP: ${localIP}`)
    console.log(`🌐 Gateway to use: ${preferredGateway || networkInfo.gateway?.ip || 'Unknown'}`)
    
    // Extract subnet (assuming /24 network - 192.168.x.0/24)
    const ipParts = localIP.split('.')
    const subnet = `${ipParts[0]}.${ipParts[1]}.${ipParts[2]}`
    
    console.log(`🔍 Target subnet: ${subnet}.0/24`)
    console.log(`🎯 Will scan IPs: ${subnet}.1 to ${subnet}.254`)
    console.log(`========================================\n`)
    
    // Ping all IPs in the subnet (1-254)
    const devices = await pingSubnet(subnet, preferredGateway || networkInfo.gateway?.ip)
    
    const scanTime = Date.now() - scanStart
    console.log(`✅ Subnet scan completed in ${scanTime}ms`)
    console.log(`📊 Found ${devices.length} active devices`)
    
    // Count WiFi and LAN devices
    const wifiDevices = devices.filter(d => d.connectionType === 'WiFi').length
    const lanDevices = devices.filter(d => d.connectionType === 'LAN').length
    const gatewayDevices = devices.filter(d => d.connectionType === 'Gateway').length
    
    console.log(`📊 Final breakdown: ${wifiDevices} WiFi, ${lanDevices} LAN, ${gatewayDevices} Gateway`)
    
    // Broadcast the device list to WebSocket clients
    const formattedDevices = devices.map(d => ({
      hostname: d.hostname || '--',
      ip: d.ip,
      mac: d.mac || null,
      vendor: d.vendor || 'Unknown',
      deviceType: d.deviceType || 'device',
      connectionType: d.connectionType || 'Unknown',
      signalStrength: null,
      connectedTime: null,
      connectedSince: null,
      bandwidth: null,
      speed: null,
      status: 'online',
      latency: d.latency || null
    }))
    
    broadcastDeviceList(
      'subnet-scan',
      formattedDevices,
      devices.length,      // connectedDevices (all are online from ping scan)
      devices.length,      // totalDevices
      wifiDevices,         // wifiClients (classified WiFi devices)
      lanDevices           // lanClients (classified LAN devices)
    )
    
    // Store the subnet scan results
    storeDeviceData('subnet-scan', {
      devices: formattedDevices,
      wifiClients: wifiDevices,
      lanClients: lanDevices,
      timestamp: new Date().toISOString()
    })
    
    console.log(`💾 Stored ${formattedDevices.length} devices from subnet scan`)
    
    res.json({
      success: true,
      subnet: `${subnet}.0/24`,
      localIP,
      gateway: networkInfo.gateway?.ip,
      devicesFound: devices.length,
      devices: devices,
      scanTime: scanTime,
      timestamp: new Date().toISOString(),
      connectionType: 'subnet-scan',
      capabilities: ['ping-detection', 'device-discovery']
    })
    
  } catch (error) {
    console.error('❌ Subnet scan failed:', error)
    res.status(500).json({ 
      success: false,
      error: 'Subnet scan failed', 
      message: error.message 
    })
  }
})

// Disconnect from router
app.post('/api/router/:ip/disconnect', (req, res) => {
  const { ip } = req.params
  
  try {
    const connection = routerConnections.get(ip)
    const session = routerSessions.get(ip)
    
    if (connection) {
      if (connection.end) {
        connection.end() // SSH
      } else if (connection.destroy) {
        connection.destroy() // Telnet
      }
      
      routerConnections.delete(ip)
    }
    
    // Clean up monitoring intervals
    if (session) {
      if (session.logInterval) {
        clearInterval(session.logInterval)
      }
      if (session.statusInterval) {
        clearInterval(session.statusInterval)
      }
      routerSessions.delete(ip)
    }
    
    res.json({ success: true, timestamp: new Date().toISOString() })
  } catch (error) {
    console.error('Disconnect error:', error)
    res.status(500).json({ error: 'Disconnect failed', message: error.message })
  }
})

// Get router interfaces
app.get('/api/router/:ip/interfaces', async (req, res) => {
  const { ip } = req.params
  
  try {
    const connection = routerConnections.get(ip)
    const session = routerSessions.get(ip)
    
    if (!connection || !session?.connected) {
      return res.status(404).json({ error: 'Router not connected' })
    }
    
    let interfaces
    if (session.protocol === 'ssh') {
      interfaces = await getInterfacesSSH(connection)
    } else {
      interfaces = await getInterfacesTelnet(connection)
    }
    
    res.json({ interfaces, timestamp: new Date().toISOString() })
  } catch (error) {
    console.error('Get interfaces error:', error)
    res.status(500).json({ error: 'Failed to get interfaces', message: error.message })
  }
})

// WebSocket connection handling
wss.on('connection', (ws, req) => {
  const clientId = generateClientId()
  activeConnections.set(clientId, ws)
  
  // Initialize router subscriptions for this client
  ws.routerSubscriptions = new Set()
  
  console.log(`Client ${clientId} connected`)
  
  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message.toString())
      handleWebSocketMessage(ws, data, clientId)
    } catch (error) {
      console.error('WebSocket message error:', error)
      ws.send(JSON.stringify({ error: 'Invalid message format' }))
    }
  })
  
  ws.on('close', () => {
    console.log(`Client ${clientId} disconnected`)
    activeConnections.delete(clientId)
  })
  
  ws.on('error', (error) => {
    console.error(`WebSocket error for client ${clientId}:`, error)
    activeConnections.delete(clientId)
  })
  
  // Send welcome message
  ws.send(JSON.stringify({
    type: 'connection',
    status: 'connected',
    clientId,
    timestamp: new Date().toISOString()
  }))
})

// Handle WebSocket messages
function handleWebSocketMessage(ws, data, clientId) {
  switch (data.type) {
    case 'ping':
      ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }))
      break
      
    case 'subscribe-logs':
      // Subscribe to router logs
      if (data.routerIp) {
        ws.routerSubscriptions.add(data.routerIp)
        console.log(`Client ${clientId} subscribed to logs for router ${data.routerIp}`)
        ws.send(JSON.stringify({
          type: 'subscription',
          status: 'subscribed',
          routerIp: data.routerIp,
          timestamp: new Date().toISOString()
        }))
      } else {
        ws.send(JSON.stringify({ error: 'routerIp required for subscription' }))
      }
      break
      
    default:
      ws.send(JSON.stringify({ error: 'Unknown message type', type: data.type }))
  }
}

async function scanForRouters() {
  console.log('Starting simple router scan...')

  try {
    // Test common router IPs directly, prioritizing user's network
    const commonRouterIPs = [
      '192.168.100.1',  // User's actual router (from network interface)
      '192.168.1.1',    // Common default
      '192.168.0.1',    // Common default
      '10.0.0.1',       // Common default
      '172.16.0.1',     // Common default
      '192.168.2.1',    // Alternative
      '192.168.10.1'    // Alternative
    ]

    const reachableRouters = []

    console.log('Testing router IPs...')
    for (const ip of commonRouterIPs) {
      try {
        console.log(`Testing ${ip}...`)
        const isReachable = await testConnectivity(ip)
        if (isReachable) {
          console.log(`✅ Router found at ${ip}`)
          reachableRouters.push(ip)
        } else {
          console.log(`❌ ${ip} not reachable`)
        }
      } catch (error) {
        console.log(`❌ Error testing ${ip}:`, error.message)
      }
    }

    console.log(`Scan complete. Found ${reachableRouters.length} routers:`, reachableRouters)
    return reachableRouters

  } catch (error) {
    console.error('Router scan error:', error)

    // Return user's router IP as fallback
    console.log('Using fallback router IP: 192.168.100.1')
    return ['192.168.100.1']
  }
}

async function getNetworkInfo() {
  try {
    if (process.platform === 'win32') {
      const { stdout } = await execAsync('ipconfig')
      return parseWindowsNetworkInfo(stdout)
    } else {
      const { stdout } = await execAsync('ip route show default')
      return parseLinuxNetworkInfo(stdout)
    }
  } catch (error) {
    console.error('Failed to get network info:', error)
    return { defaultGateway: '192.168.1.1' }
  }
}

function parseWindowsNetworkInfo(output) {
  const lines = output.split('\n')
  let defaultGateway = null
  
  for (const line of lines) {
    if (line.includes('Default Gateway') && line.includes(':')) {
      const parts = line.split(':')
      if (parts.length > 1) {
        defaultGateway = parts[1].trim()
        break
      }
    }
  }
  
  return {
    defaultGateway: defaultGateway || '192.168.1.1'
  }
}

function parseLinuxNetworkInfo(output) {
  const match = output.match(/default via (\d+\.\d+\.\d+\.\d+)/)
  return {
    defaultGateway: match ? match[1] : '192.168.1.1'
  }
}

async function scanARP() {
  try {
    console.log('🔍 Starting ARP scan...')
    const arpCmd = process.platform === 'win32' ? 'arp' : 'arp'
    const args = process.platform === 'win32' ? ['-a'] : ['-n']
    const fullCommand = `${arpCmd} ${args.join(' ')}`
    
    const { stdout, stderr } = await execAsync(fullCommand)
    
    if (stderr) {
      console.warn('⚠️ ARP command stderr:', stderr)
    }
    
    const devices = parseARPOutput(stdout)

    // Filter out router/gateway IPs, broadcast, multicast, and invalid addresses
    const filteredDevices = devices.filter(device => {
      const ip = device.ipAddress
      const mac = device.macAddress.toLowerCase()
      
      // Filter out gateways and invalid IPs
      if (ip.endsWith('.1') || ip.endsWith('.254') || ip === '127.0.0.1' || ip === '0.0.0.0' || ip.startsWith('169.254.')) {
        return false
      }
      
      // Filter out broadcast addresses (usually end with .255)
      if (ip.endsWith('.255')) {
        return false
      }
      
      // Filter out multicast addresses (224.0.0.0 to 239.255.255.255)
      const ipParts = ip.split('.').map(Number)
      if (ipParts[0] >= 224 && ipParts[0] <= 239) {
        return false
      }
      
      // Filter out broadcast MAC addresses (ff:ff:ff:ff:ff:ff)
      if (mac === 'ff:ff:ff:ff:ff:ff') {
        return false
      }
      
      // Filter out multicast MAC addresses (start with 01:00:5e)
      if (mac.startsWith('01:00:5e')) {
        return false
      }
      
      return true
    })

    console.log(`✅ ARP scan: Found ${filteredDevices.length} connected devices (filtered from ${devices.length} total)`)
    
    return filteredDevices
  } catch (error) {
    console.error('❌ ARP scan failed:', error.message)
    console.error('❌ Full error:', error)
    return []
  }
}

// Enhanced ARP scanning with device classification
async function scanARPWithClassification() {
  try {
    console.log('🔍 Starting enhanced ARP scan with classification...')
    const devices = await scanARP()
    
    // Classify devices based on MAC address and behavior
    const classifiedDevices = devices.map(device => {
      const classification = classifyDevice(device)
      return {
        ...device,
        deviceType: classification.type,
        vendor: classification.vendor,
        confidence: classification.confidence,
        isActive: true,
        lastSeen: new Date(),
        responseTime: null
      }
    })

    // Test connectivity for each device to determine if they're actually active
    const activeDevices = []
    
    for (const device of classifiedDevices) {
      try {
        const pingResult = await performPingTest(device.ipAddress, 1000) // 1 second timeout
        if (pingResult.reachable) {
          device.isActive = true
          device.responseTime = pingResult.latency
          activeDevices.push(device)
        }
      } catch (error) {
        // Silently skip unreachable devices
      }
    }

    console.log(`📊 Enhanced ARP: ${activeDevices.length} active devices detected`)
    return activeDevices
  } catch (error) {
    console.error('❌ Enhanced ARP scan failed:', error)
    return []
  }
}

// Device classification based on MAC address OUI (Organizationally Unique Identifier)
function classifyDevice(device) {
  const mac = device.macAddress.toLowerCase()
  const oui = mac.substring(0, 8) // First 3 octets
  
  // Common device classifications based on MAC OUI
  const deviceDatabase = {
    // Apple Mobile devices (iPhones, iPads)
    '28:f0:76': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    '3c:07:54': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    'f4:f5:d8': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    '00:cd:fe': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    '28:cf:e9': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    '40:b3:95': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    '4c:57:ca': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    '64:76:ba': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    '74:e1:b6': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    '7c:04:d0': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    '80:be:05': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    'a4:d1:d2': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    'bc:52:b7': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    'd0:03:4b': { vendor: 'Apple', type: 'mobile', confidence: 0.9 },
    
    // Samsung Mobile devices
    '20:c9:d0': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    '5c:0a:5b': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    '08:d4:0c': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    '10:30:47': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    '34:c3:ac': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    '38:aa:3c': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    '50:32:75': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    '68:9c:e2': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    '78:1f:db': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    '98:52:b1': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    'ac:36:13': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    'c8:19:f7': { vendor: 'Samsung', type: 'mobile', confidence: 0.9 },
    
    // Other Android manufacturers
    '00:1e:c2': { vendor: 'Huawei', type: 'mobile', confidence: 0.9 },
    '48:5d:36': { vendor: 'Huawei', type: 'mobile', confidence: 0.9 },
    'ac:e2:d3': { vendor: 'Huawei', type: 'mobile', confidence: 0.9 },
    '64:09:80': { vendor: 'Xiaomi', type: 'mobile', confidence: 0.9 },
    '78:02:f8': { vendor: 'Xiaomi', type: 'mobile', confidence: 0.9 },
    'f8:a4:5f': { vendor: 'Xiaomi', type: 'mobile', confidence: 0.9 },
    
    // Computers
    '00:1b:63': { vendor: 'Apple', type: 'computer', confidence: 0.8 },
    '00:23:df': { vendor: 'Apple', type: 'computer', confidence: 0.8 },
    '70:56:81': { vendor: 'Dell', type: 'computer', confidence: 0.8 },
    '18:03:73': { vendor: 'Dell', type: 'computer', confidence: 0.8 },
    '00:50:56': { vendor: 'VMware', type: 'virtual', confidence: 0.9 },
    
    // Network equipment
    '00:1f:ca': { vendor: 'Cisco', type: 'router', confidence: 0.9 },
    '00:26:99': { vendor: 'Cisco', type: 'router', confidence: 0.9 },
    '00:1b:67': { vendor: 'Netgear', type: 'router', confidence: 0.8 },
    '20:4e:7f': { vendor: 'Netgear', type: 'router', confidence: 0.8 },
    '48:f8:b3': { vendor: 'Huawei', type: 'router', confidence: 0.9 },
    '00:e0:fc': { vendor: 'Huawei', type: 'router', confidence: 0.9 },
    
    // IoT devices
    '18:b4:30': { vendor: 'Nest', type: 'iot', confidence: 0.8 },
    'b8:27:eb': { vendor: 'Raspberry Pi', type: 'iot', confidence: 0.9 },
    'dc:a6:32': { vendor: 'Raspberry Pi', type: 'iot', confidence: 0.9 }
  }
  
  // Check exact OUI match
  if (deviceDatabase[oui]) {
    return deviceDatabase[oui]
  }
  
  // Fallback classification based on IP patterns
  const ip = device.ipAddress
  const ipParts = ip.split('.').map(Number)
  
  // Router/Gateway detection
  if (ipParts[3] === 1 || ipParts[3] === 254) {
    return { vendor: 'Unknown', type: 'router', confidence: 0.7 }
  }
  
  // DHCP range detection (usually higher IPs are dynamic devices)
  if (ipParts[3] > 100) {
    return { vendor: 'Unknown', type: 'mobile', confidence: 0.5 }
  }
  
  // Default classification
  return { vendor: 'Unknown', type: 'device', confidence: 0.3 }
}

// Network interface discovery
async function discoverNetworkInterfaces() {
  try {
    const cmd = process.platform === 'win32' ? 'ipconfig /all' : 'ip route show'
    const { stdout } = await execAsync(cmd)
    
    const interfaces = []
    let gateway = null
    
    if (process.platform === 'win32') {
      // Parse Windows ipconfig output - try different splitting methods
      console.log('🔍 Parsing ipconfig output...')
      
      // Split by adapter sections (look for lines starting with "Ethernet adapter" or "Wireless")
      const lines = stdout.split('\n')
      let currentAdapter = null
      let currentIP = null
      let currentGateway = null
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim()
        
        // Match adapter headers
        if (line.match(/^(?:Ethernet adapter|Wireless LAN adapter)\s+(.+?):/)) {
          console.log(`🔍 Found adapter line: ${line}`)
          // Save previous adapter if it had an IP
          if (currentAdapter && currentIP) {
            // Skip VirtualBox and other virtual adapters
            if (currentAdapter.toLowerCase().includes('virtualbox') || 
                currentAdapter.toLowerCase().includes('vethernet') ||
                currentAdapter.toLowerCase().includes('vmware') ||
                currentIP.startsWith('192.168.56.') ||
                currentIP.startsWith('192.168.99.')) {
              console.log(`⏭️  Skipping virtual adapter: ${currentAdapter} (${currentIP})`)
            } else {
              const fullName = currentAdapter
              interfaces.push({
                name: fullName,
                ip: currentIP,
                status: 'up'
              })
              console.log(`✅ Added interface: ${fullName} (${currentIP})`)
              
              // Set gateway if it matches subnet
              if (currentGateway && currentGateway !== '0.0.0.0') {
                const interfaceSubnet = currentIP.split('.').slice(0, 3).join('.')
                const gatewaySubnet = currentGateway.split('.').slice(0, 3).join('.')
                
                if (interfaceSubnet === gatewaySubnet) {
                  gateway = { ip: currentGateway, interface: fullName }
                  console.log(`🌐 Found gateway ${currentGateway} for ${fullName}`)
                }
              }
            }
          }
          
          // Start new adapter
          const match = line.match(/^(?:Ethernet adapter|Wireless LAN adapter)\s+(.+?):/)
          currentAdapter = match ? match[0].replace(':', '') : line.replace(':', '')
          currentIP = null
          currentGateway = null
        }
        
        // Match IPv4 address
        if (line.match(/IPv4 Address/)) {
          const ipMatch = line.match(/:\s*([0-9.]+)/)
          if (ipMatch) {
            currentIP = ipMatch[1]
            console.log(`   📍 Found IP: ${currentIP}`)
          }
        }
        
        // Match gateway
        if (line.match(/Default Gateway/)) {
          const gwMatch = line.match(/:\s*([0-9.]+)/)
          if (gwMatch && gwMatch[1] !== '0.0.0.0') {
            currentGateway = gwMatch[1]
            console.log(`   🌐 Found gateway: ${currentGateway}`)
          }
        }
      }
      
      // Don't forget the last adapter
      if (currentAdapter && currentIP) {
        // Skip VirtualBox and other virtual adapters
        if (currentAdapter.toLowerCase().includes('virtualbox') || 
            currentAdapter.toLowerCase().includes('vethernet') ||
            currentAdapter.toLowerCase().includes('vmware') ||
            currentIP.startsWith('192.168.56.') ||
            currentIP.startsWith('192.168.99.')) {
          console.log(`⏭️  Skipping virtual adapter: ${currentAdapter} (${currentIP})`)
        } else {
          const fullName = currentAdapter
          interfaces.push({
            name: fullName,
            ip: currentIP,
            status: 'up'
          })
          console.log(`✅ Added interface: ${fullName} (${currentIP})`)
          
          // Set gateway if it matches subnet
          if (currentGateway && currentGateway !== '0.0.0.0') {
            const interfaceSubnet = currentIP.split('.').slice(0, 3).join('.')
            const gatewaySubnet = currentGateway.split('.').slice(0, 3).join('.')
            
            if (interfaceSubnet === gatewaySubnet) {
              gateway = { ip: currentGateway, interface: fullName }
              console.log(`🌐 Found gateway ${currentGateway} for ${fullName}`)
            }
          }
        }
      }
      
      console.log(`📊 Total interfaces found after filtering: ${interfaces.length}`)
      
      // If no interfaces found, show helpful error
      if (interfaces.length === 0) {
        console.error('❌ No valid network interfaces found!')
        console.error('💡 This usually means:')
        console.error('   1. All interfaces are virtual (VirtualBox, VMware, etc.)')
        console.error('   2. No network adapters have IP addresses assigned')
        console.error('   3. You may need to connect to a network (WiFi or Ethernet)')
      }
    } else {
      // Parse Linux ip route output
      const lines = stdout.split('\n')
      for (const line of lines) {
        const defaultMatch = line.match(/default via ([0-9.]+) dev (\w+)/)
        if (defaultMatch && !gateway) {
          gateway = { ip: defaultMatch[1], interface: defaultMatch[2] }
        }
      }
    }
    
    return { interfaces, gateway }
  } catch (error) {
    console.error('❌ Network interface discovery failed:', error)
    return { interfaces: [], gateway: null }
  }
}

// Gateway connectivity and health testing
async function performGatewayTest(gatewayIP) {
  try {
    const pingResult = await performPingTest(gatewayIP, 3000)
    
    let healthScore = 0
    if (pingResult.reachable) {
      // Calculate health score based on latency
      const latency = pingResult.latency
      if (latency < 10) healthScore = 100
      else if (latency < 50) healthScore = 90
      else if (latency < 100) healthScore = 80
      else if (latency < 200) healthScore = 70
      else if (latency < 500) healthScore = 60
      else healthScore = 40
    }
    return {
      latency: pingResult.latency,
      healthScore,
      reachable: pingResult.reachable
    }
  } catch (error) {
    console.error('❌ Gateway test failed:', error)
    return { latency: null, healthScore: 0, reachable: false }
  }
}

// Network bandwidth estimation
async function estimateNetworkBandwidth() {
  try {
    // Simple bandwidth estimation using ping response times and interface speeds
    // This is a basic estimation - for accurate results, you'd need actual speed tests
    
    const interfaces = await discoverNetworkInterfaces()
    let estimatedUp = null
    let estimatedDown = null
    
    // Basic estimation based on interface type
    for (const iface of interfaces.interfaces) {
      if (iface.name.toLowerCase().includes('ethernet')) {
        estimatedUp = 100 // Assume 100 Mbps for Ethernet
        estimatedDown = 100
      } else if (iface.name.toLowerCase().includes('wi-fi') || iface.name.toLowerCase().includes('wireless')) {
        estimatedUp = 50 // Assume 50 Mbps for WiFi
        estimatedDown = 50
      }
    }
    
    return { up: estimatedUp, down: estimatedDown }
  } catch (error) {
    console.error('❌ Bandwidth estimation failed:', error)
    return { up: null, down: null }
  }
}

// SNMP device discovery
async function discoverSNMPDevices(arpDevices) {
  try {
    const snmpDevices = []
    
    // Test common SNMP community strings
    const communities = ['public', 'private', 'community']
    
    for (const device of arpDevices.slice(0, 5)) { // Limit to first 5 devices for performance
      for (const community of communities) {
        try {
          const session = snmp.createSession(device.ipAddress, community, { timeout: 2000 })
          
          // Try to get system description (OID: 1.3.6.1.2.1.1.1.0)
          const oids = ['1.3.6.1.2.1.1.1.0']
          
          await new Promise((resolve, reject) => {
            session.get(oids, (error, varbinds) => {
              if (error) {
                reject(error)
              } else {
                const sysDescr = varbinds[0]?.value?.toString()
                if (sysDescr) {
                  snmpDevices.push({
                    ip: device.ipAddress,
                    snmpCommunity: community,
                    systemDescription: sysDescr,
                    managedDevice: true
                  })
                }
                resolve()
              }
              session.close()
            })
          })
          break // If successful, don't try other communities
        } catch (error) {
          // SNMP failed, continue to next community/device
        }
      }
    }
    return snmpDevices
  } catch (error) {
    console.error('❌ SNMP discovery failed:', error)
    return []
  }
}

function parseARPOutput(output) {
  const devices = []
  const lines = output.split('\n')

  for (const line of lines) {
    // Windows ARP output: "192.168.1.100    aa-bb-cc-dd-ee-ff     dynamic"
    // Linux ARP output: "192.168.1.100 dev eth0 lladdr aa:bb:cc:dd:ee:ff REACHABLE"
    const winMatch = line.match(/(\d+\.\d+\.\d+\.\d+)\s+([0-9a-f\-]+)\s+(dynamic|static)/i)
    const linuxMatch = line.match(/(\d+\.\d+\.\d+\.\d+).*lladdr\s+([0-9a-f:]+)/i)

    if (winMatch) {
      const [, ipAddress, macAddress] = winMatch
      devices.push({
        ipAddress,
        macAddress: macAddress.replace(/-/g, ':').toLowerCase(),
        interface: 'unknown'
      })
    } else if (linuxMatch) {
      const [, ipAddress, macAddress] = linuxMatch
      devices.push({
        ipAddress,
        macAddress: macAddress.toLowerCase(),
        interface: 'unknown'
      })
    }
  }

  return devices
}

async function testConnectivity(ip) {
  return new Promise((resolve) => {
    // Use system ping command for better reliability
    const pingCmd = process.platform === 'win32' ? 'ping' : 'ping'
    const args = process.platform === 'win32'
      ? ['-n', '1', '-w', '2000', ip]  // Windows: ping -n 1 -w 2000
      : ['-c', '1', '-W', '2', ip]     // Linux/Mac: ping -c 1 -W 2

    const child = execFile(pingCmd, args, { timeout: 3000 }, (error, stdout, stderr) => {
      if (error) {
        resolve(false)
        return
      }

      // Check for successful ping indicators
      const output = stdout.toLowerCase()
      const success = output.includes('reply from') ||
                     output.includes('bytes=') ||
                     output.includes('ttl=') ||
                     output.includes('time<')

      resolve(success)
    })

    // Fallback timeout
    setTimeout(() => {
      if (child && !child.killed) {
        child.kill()
        resolve(false)
      }
    }, 3000)
  })
}

// Network diagnostic functions for comprehensive monitoring

// Ping entire subnet to discover all active devices
async function pingSubnet(subnet, gatewayIP) {
  console.log(`🔍 Pinging all IPs in subnet ${subnet}.0/24...`)
  
  const devices = []
  const pingPromises = []
  
  // Ping all possible IPs (1-254) in parallel with batching for performance
  const batchSize = 50 // Ping 50 IPs at a time to avoid overwhelming the system
  
  for (let i = 1; i <= 254; i++) {
    const ip = `${subnet}.${i}`
    
    // Create ping promise for this IP
    const pingPromise = performQuickPing(ip).then(result => {
      if (result.reachable) {
        const device = {
          ip: ip,
          hostname: null, // Will try to resolve
          mac: null,
          latency: result.latency,
          type: ip === gatewayIP ? 'Gateway/Router' : 'Network Device',
          isGateway: ip === gatewayIP,
          discoveryMethod: 'ping-scan',
          timestamp: new Date().toISOString()
        }
        
        devices.push(device)
        console.log(`✅ Device found: ${ip} (${result.latency}ms)`)
      }
    }).catch(err => {
      // Silently ignore failed pings
    })
    
    pingPromises.push(pingPromise)
    
    // Process in batches
    if (pingPromises.length >= batchSize || i === 254) {
      await Promise.allSettled(pingPromises.splice(0, batchSize))
    }
  }
  
  // Wait for any remaining promises
  if (pingPromises.length > 0) {
    await Promise.allSettled(pingPromises)
  }
  
  // Try to get MAC addresses from ARP table
  console.log(`🔍 Checking ARP table for MAC addresses...`)
  try {
    const arpCmd = process.platform === 'win32' ? 'arp -a' : 'arp -n'
    const { stdout } = await execAsync(arpCmd)
    const arpEntries = parseARPOutput(stdout)
    
    // Match ARP entries with discovered devices
    devices.forEach(device => {
      const arpEntry = arpEntries.find(entry => entry.ipAddress === device.ip)
      if (arpEntry) {
        device.mac = arpEntry.macAddress
        device.macAddress = arpEntry.macAddress // For classifyDevice function
        device.ipAddress = device.ip // For classifyDevice function
        
        // Classify device based on MAC address
        const classification = classifyDevice(device)
        device.vendor = classification.vendor
        device.deviceType = classification.type
        device.confidence = classification.confidence
        
        console.log(`   📱 ${device.ip} → ${device.mac} (${classification.vendor} ${classification.type})`)
      }
    })
    
    const devicesWithMAC = devices.filter(d => d.mac).length
    console.log(`✅ Found MAC addresses for ${devicesWithMAC}/${devices.length} devices`)
  } catch (error) {
    console.warn('⚠️ ARP table lookup failed:', error.message)
  }
  
  // Try to resolve hostnames for discovered devices
  console.log(`🔍 Resolving hostnames for ${devices.length} devices...`)
  await resolveHostnames(devices)
  
  // Classify devices as WiFi or LAN based on device type heuristics
  let wifiCount = 0
  let lanCount = 0
  
  devices.forEach(device => {
    // Heuristic: Mobile devices, tablets, phones are usually WiFi
    // Routers, servers, desktops are usually LAN
    if (device.deviceType === 'mobile' || 
        device.deviceType === 'tablet' || 
        device.deviceType === 'iot' ||
        (device.hostname && (
          device.hostname.toLowerCase().includes('phone') ||
          device.hostname.toLowerCase().includes('iphone') ||
          device.hostname.toLowerCase().includes('android') ||
          device.hostname.toLowerCase().includes('ipad')
        ))) {
      device.connectionType = 'WiFi'
      wifiCount++
    } else if (device.deviceType === 'router' || device.isGateway) {
      device.connectionType = 'Gateway'
    } else {
      // Default to LAN for unknown, computer, and other types
      device.connectionType = 'LAN'
      lanCount++
    }
  })
  
  console.log(`📊 Device classification: ${wifiCount} WiFi, ${lanCount} LAN, ${devices.filter(d => d.connectionType === 'Gateway').length} Gateway`)
  
  // Sort devices: gateway first, then by IP
  devices.sort((a, b) => {
    if (a.isGateway) return -1
    if (b.isGateway) return 1
    
    const aNum = parseInt(a.ip.split('.')[3])
    const bNum = parseInt(b.ip.split('.')[3])
    return aNum - bNum
  })
  
  return devices
}

// Quick ping for subnet scanning (1 ping, fast timeout)
async function performQuickPing(ip) {
  return new Promise((resolve) => {
    const pingCmd = process.platform === 'win32' ? 'ping' : 'ping'
    const args = process.platform === 'win32'
      ? ['-n', '1', '-w', '500', ip]  // Windows: 1 ping, 500ms timeout
      : ['-c', '1', '-W', '1', ip]     // Linux/Mac: 1 ping, 1 second timeout

    const child = execFile(pingCmd, args, { timeout: 2000 }, (error, stdout, stderr) => {
      let reachable = false
      let latency = null

      if (!error) {
        const output = stdout.toLowerCase()
        reachable = output.includes('reply from') || output.includes('bytes=') || output.includes('ttl=')

        // Extract latency
        if (reachable) {
          const timeMatch = output.match(/time[<=]\s*(\d+)ms/i) ||
                          output.match(/time=(\d+(?:\.\d+)?)ms/i)
          if (timeMatch) {
            latency = parseFloat(timeMatch[1])
          }
        }
      }

      resolve({ reachable, latency })
    })

    // Fallback timeout
    setTimeout(() => {
      if (child && !child.killed) {
        child.kill()
        resolve({ reachable: false, latency: null })
      }
    }, 2000)
  })
}

// Resolve hostnames for discovered devices
async function resolveHostnames(devices) {
  const hostnamePromises = devices.map(async (device) => {
    try {
      // Try reverse DNS lookup
      const cmd = process.platform === 'win32' 
        ? `nslookup ${device.ip}` 
        : `host ${device.ip}`
      
      const { stdout } = await execAsync(cmd, { timeout: 2000 })
      
      if (process.platform === 'win32') {
        const nameMatch = stdout.match(/Name:\s+(.+)/)
        if (nameMatch && nameMatch[1]) {
          device.hostname = nameMatch[1].trim()
          console.log(`   🏷️  ${device.ip} → ${device.hostname}`)
        }
      } else {
        const nameMatch = stdout.match(/pointer\s+(.+)\./)
        if (nameMatch && nameMatch[1]) {
          device.hostname = nameMatch[1].trim()
          console.log(`   🏷️  ${device.ip} → ${device.hostname}`)
        }
      }
    } catch (error) {
      // Hostname resolution failed, leave as null
    }
  })
  
  const results = await Promise.allSettled(hostnamePromises)
  const resolvedCount = devices.filter(d => d.hostname).length
  console.log(`✅ Hostname resolution complete: ${resolvedCount}/${devices.length} devices have hostnames`)
}

// Perform ping test to measure latency
async function performPingTest(ip) {
  return new Promise((resolve) => {
    const pingCmd = process.platform === 'win32' ? 'ping' : 'ping'
    const args = process.platform === 'win32'
      ? ['-n', '3', '-w', '1000', ip]  // Windows: 3 pings, 1 second timeout
      : ['-c', '3', '-W', '1', ip]     // Linux/Mac: 3 pings, 1 second timeout

    const child = execFile(pingCmd, args, { timeout: 5000 }, (error, stdout, stderr) => {
      let reachable = false
      let latency = null

      if (!error) {
        const output = stdout.toLowerCase()
        reachable = output.includes('reply from') || output.includes('bytes=') || output.includes('ttl=')

        // Extract average latency
        if (reachable) {
          const avgMatch = output.match(/average\s*=\s*(\d+)ms/i) ||
                          output.match(/avg\s*=\s*(\d+(?:\.\d+)?)ms/i) ||
                          output.match(/(\d+(?:\.\d+)?)ms/i)
          if (avgMatch) {
            latency = parseFloat(avgMatch[1])
          }
        }
      }

      resolve({ reachable, latency })
    })

    // Fallback timeout
    setTimeout(() => {
      if (child && !child.killed) {
        child.kill()
        resolve({ reachable: false, latency: null })
      }
    }, 5000)
  })
}

// Perform HTTP connection test with bandwidth estimation
async function performHTTPTest(ip) {
  try {
    const requestStart = Date.now()
    const url = `http://${ip}/`
    
    const response = await axios.get(url, {
      timeout: 5000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      maxRedirects: 3
    })
    
    const responseTime = Date.now() - requestStart
    const responseSize = response.data.length
    
    // Rough bandwidth estimation (bytes per second)
    const bandwidthBps = responseSize / (responseTime / 1000)
    const bandwidthMbps = Math.round((bandwidthBps * 8) / 1000000 * 100) / 100 // Convert to Mbps
    
    return {
      success: true,
      responseTime,
      responseSize,
      bandwidthEstimate: bandwidthMbps > 0 && bandwidthMbps < 1000 ? bandwidthMbps : null, // Sanity check
      status: response.status
    }
  } catch (error) {
    return {
      success: false,
      error: error.message,
      responseTime: 0,
      responseSize: 0,
      bandwidthEstimate: null
    }
  }
}

// Analyze router content for detailed information extraction
async function analyzeRouterContent(data, ip) {
  const $ = cheerio.load(data)
  const text = $.text().toLowerCase()
  const title = $('title').text().trim()
  
  const analysis = {
    title,
    contentLength: text.length,
    tableCount: $('table').length,
    connectedDevices: null,
    bandwidth: { up: null, down: null },
    interfaces: extractInterfaceStatus($),
    systemInfo: {
      uptime: extractSystemUptime($),
      cpu: extractCpuUsage($),
      memory: extractMemoryUsage($)
    }
  }
  
  // Enhanced device count extraction
  const devicePatterns = [
    /connected\s+devices?\s*[:\-]?\s*(\d+)/i,
    /clients?\s*[:\-]?\s*(\d+)/i,
    /active\s+users?\s*[:\-]?\s*(\d+)/i,
    /(\d+)\s+devices?\s+connected/i,
    /(\d+)\s+clients?\s+online/i,
    /total\s+connected\s*[:\-]?\s*(\d+)/i,
    /wireless\s+clients?\s*[:\-]?\s*(\d+)/i
  ]
  
  for (const pattern of devicePatterns) {
    const match = text.match(pattern)
    if (match) {
      analysis.connectedDevices = parseInt(match[1])
      break
    }
  }
  
  // Enhanced bandwidth extraction
  const bandwidthPatterns = {
    up: [
      /upload\s+(?:speed|rate)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(mbps|mb\/s|kbps|kb\/s)/i,
      /up\s+(?:speed|rate)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(mbps|mb\/s|kbps|kb\/s)/i,
      /tx\s+(?:speed|rate)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(mbps|mb\/s|kbps|kb\/s)/i
    ],
    down: [
      /download\s+(?:speed|rate)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(mbps|mb\/s|kbps|kb\/s)/i,
      /down\s+(?:speed|rate)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(mbps|mb\/s|kbps|kb\/s)/i,
      /rx\s+(?:speed|rate)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(mbps|mb\/s|kbps|kb\/s)/i
    ]
  }
  
  for (const direction of ['up', 'down']) {
    for (const pattern of bandwidthPatterns[direction]) {
      const match = text.match(pattern)
      if (match) {
        let speed = parseFloat(match[1])
        if (match[2] && match[2].toLowerCase().includes('kb')) {
          speed = speed / 1000 // Convert to Mbps
        }
        analysis.bandwidth[direction] = Math.round(speed * 100) / 100 // Round to 2 decimal places
        break
      }
    }
  }
  
  return analysis
}

// Calculate network quality score based on ping and HTTP results
function calculateNetworkQuality(pingResult, httpResult) {
  let score = 0
  
  // Ping quality (40% weight)
  if (pingResult.reachable) {
    score += 40
    if (pingResult.latency < 50) score += 15 // Excellent latency
    else if (pingResult.latency < 100) score += 10 // Good latency
    else if (pingResult.latency < 200) score += 5 // Fair latency
  }
  
  // HTTP quality (60% weight)
  if (httpResult.success) {
    score += 40
    if (httpResult.responseTime < 100) score += 15 // Fast response
    else if (httpResult.responseTime < 500) score += 10 // Acceptable response
    else if (httpResult.responseTime < 1000) score += 5 // Slow response
    
    if (httpResult.bandwidthEstimate) {
      if (httpResult.bandwidthEstimate > 50) score += 5 // Good bandwidth
      else if (httpResult.bandwidthEstimate > 10) score += 3 // Fair bandwidth
    }
  }
  
  return Math.min(100, Math.max(0, score))
}

async function testPort(ip, port) {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    
    const timeout = setTimeout(() => {
      socket.destroy()
      resolve(false)
    }, 2000)
    
    socket.connect(port, ip, () => {
      clearTimeout(timeout)
      socket.destroy()
      resolve(true)
    })
    
    socket.on('error', () => {
      clearTimeout(timeout)
      resolve(false)
    })
  })
}

function generateClientId() {
  return Math.random().toString(36).substring(2, 15)
}

// Broadcast message to all connected clients
function broadcast(message) {
  console.log(`📡 Broadcasting to ${activeConnections.size} clients:`, message.type)
  const messageStr = JSON.stringify(message)
  activeConnections.forEach((ws, clientId) => {
    if (ws.readyState === ws.OPEN) {
      console.log(`📤 Sending to client ${clientId}`)
      ws.send(messageStr)
    } else {
      console.log(`❌ Client ${clientId} not ready (state: ${ws.readyState})`)
    }
  })
}

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    connections: activeConnections.size,
    uptime: process.uptime()
  })
})

// Start server
server.listen(PORT, () => {
  console.log(`🚀 Telecom Monitor Server running on port ${PORT}`)
  console.log(`📡 WebSocket server ready for connections`)
  console.log(`🔍 Network scanning capabilities enabled`)
})

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully')
  server.close(() => {
    console.log('Server closed')
    process.exit(0)
  })
})

// Router connection helper functions
async function connectSSH({ ip, username, password, port }) {
  return new Promise((resolve, reject) => {
    const client = new Client()
    
    // Set a timeout for the entire connection process
    const connectionTimeout = setTimeout(() => {
      client.end()
      reject(new Error(`SSH connection timeout to ${ip}:${port} after 15 seconds`))
    }, 15000)
    
    client.on('ready', () => {
      clearTimeout(connectionTimeout)
      console.log(`SSH connection established to ${ip}:${port}`)
      resolve(client)
    })
    
    client.on('error', (error) => {
      clearTimeout(connectionTimeout)
      console.error(`SSH connection error to ${ip}:${port}:`, error.message)
      reject(new Error(`SSH connection failed: ${error.message}`))
    })
    
    client.on('close', () => {
      clearTimeout(connectionTimeout)
      console.log(`SSH connection closed to ${ip}:${port}`)
    })
    
    try {
      console.log(`Attempting SSH connection to ${ip}:${port} with user ${username}`)
      client.connect({
        host: ip,
        port: port,
        username: username,
        password: password,
        readyTimeout: 10000,
        algorithms: {
          kex: ['diffie-hellman-group14-sha256', 'diffie-hellman-group14-sha1', 'diffie-hellman-group1-sha1'],
          cipher: ['aes128-ctr', 'aes192-ctr', 'aes256-ctr', 'aes128-gcm', 'aes256-gcm'],
          hmac: ['hmac-sha2-256', 'hmac-sha2-512', 'hmac-sha1'],
          compress: ['none']
        }
      })
    } catch (error) {
      clearTimeout(connectionTimeout)
      reject(new Error(`Failed to initiate SSH connection: ${error.message}`))
    }
  })
}

async function connectTelnet({ ip, username, password, enablePassword, port }) {
  return new Promise((resolve, reject) => {
    const client = new net.Socket()
    let buffer = ''
    let isConnected = false

    // Set timeout
    const timeout = setTimeout(() => {
      client.destroy()
      reject(new Error(`Telnet connection timeout to ${ip}:${port} after 15 seconds`))
    }, 15000)

    client.connect(port, ip, () => {
      console.log(`Telnet connected to ${ip}:${port}`)
      isConnected = true
      clearTimeout(timeout)
    })

    client.on('data', (data) => {
      const chunk = data.toString()
      buffer += chunk

      // Look for login prompt
      if (buffer.includes('sername') || buffer.includes('login') || buffer.includes('User')) {
        if (!buffer.includes('password')) {
          console.log(`Sending username: ${username}`)
          client.write(username + '\r\n')
        }
      }

      // Look for password prompt
      if (buffer.includes('assword') || buffer.includes('Password')) {
        console.log(`Sending password`)
        client.write(password + '\r\n')
      }

      // Look for enable prompt
      if (enablePassword && (buffer.includes('>') || buffer.includes('#'))) {
        if (!buffer.includes('enable')) {
          console.log(`Sending enable command`)
          client.write('enable\r\n')
        }
      }

      // Look for enable password prompt
      if (buffer.includes('Password:') && buffer.includes('enable')) {
        console.log(`Sending enable password`)
        client.write(enablePassword + '\r\n')
      }

      // Check if we're successfully logged in (prompt ends with #)
      if (buffer.includes('#') && !buffer.includes('Password:') && !buffer.includes('sername')) {
        clearTimeout(timeout)
        console.log(`Telnet login successful to ${ip}:${port}`)
        resolve({
          client,
          buffer,
          execute: async (command) => {
            return new Promise((resolveCmd, rejectCmd) => {
              const cmdTimeout = setTimeout(() => {
                rejectCmd(new Error('Command timeout'))
              }, 10000)

              const originalBuffer = buffer
              client.write(command + '\r\n')

              const checkResponse = () => {
                const newData = buffer.substring(originalBuffer.length)
                if (newData.includes('#') || newData.includes('>')) {
                  clearTimeout(cmdTimeout)
                  resolveCmd(newData.trim())
                } else {
                  setTimeout(checkResponse, 100)
                }
              }

              setTimeout(checkResponse, 500)
            })
          }
        })
      }
    })

    client.on('error', (error) => {
      clearTimeout(timeout)
      console.error(`Telnet connection error to ${ip}:${port}:`, error.message)
      reject(new Error(`Telnet connection failed: ${error.message}`))
    })

    client.on('close', () => {
      clearTimeout(timeout)
      console.log(`Telnet connection closed to ${ip}:${port}`)
    })
  })
}

async function getRouterInfoSSH(client) {
  return new Promise((resolve, reject) => {
    client.exec('show version', (err, stream) => {
      if (err) {
        reject(err)
        return
      }

      let output = ''
      stream.on('data', (data) => {
        output += data.toString()
      })

      stream.on('close', () => {
        const routerInfo = parseRouterInfo(output)
        resolve(routerInfo)
      })

      stream.on('error', reject)
    })
  })
}

async function getRouterInfoTelnet(telnetConnection) {
  try {
    const output = await telnetConnection.execute('show version')
    return parseRouterInfo(output)
  } catch (error) {
    console.error('Failed to get router info via Telnet:', error)
    throw error
  }
}

function parseRouterInfo(output) {
  const lines = output.split('\n')
  
  let hostname = 'Unknown'
  let model = 'Unknown'
  let version = 'Unknown'
  let uptime = 'Unknown'

  for (const line of lines) {
    if (line.includes('hostname') || line.includes('Router')) {
      const match = line.match(/(\w+)(?:\s+uptime|>|#)/i)
      if (match) hostname = match[1]
    }
    
    if (line.includes('Cisco') && line.includes('processor')) {
      const match = line.match(/Cisco\s+(\w+)/i)
      if (match) model = match[1]
    }
    
    if (line.includes('Version') || line.includes('IOS')) {
      const match = line.match(/Version\s+([\d.()A-Za-z\s]+)/i)
      if (match) version = match[1].trim()
    }
    
    if (line.includes('uptime')) {
      const match = line.match(/uptime is (.+)/i)
      if (match) uptime = match[1].trim()
    }
  }

  return {
    hostname,
    model,
    version,
    uptime,
    interfaces: []
  }
}

async function getInterfacesSSH(client) {
  return new Promise((resolve, reject) => {
    client.exec('show ip interface brief', (err, stream) => {
      if (err) {
        reject(err)
        return
      }

      let output = ''
      stream.on('data', (data) => {
        output += data.toString()
      })

      stream.on('close', () => {
        const interfaces = parseInterfaces(output)
        resolve(interfaces)
      })

      stream.on('error', reject)
    })
  })
}

async function getInterfacesTelnet(telnetConnection) {
  try {
    const output = await telnetConnection.execute('show ip interface brief')
    return parseInterfaces(output)
  } catch (error) {
    console.error('Failed to get interfaces via Telnet:', error)
    throw error
  }
}

function parseInterfaces(output) {
  const interfaces = []
  const lines = output.split('\n')
  
  for (const line of lines) {
    // Parse interface line: Interface IP-Address OK? Method Status Protocol
    const match = line.match(/^(\S+)\s+(\S+)\s+\S+\s+\S+\s+(\S+)\s+(\S+)/)
    if (match && !line.includes('Interface')) {
      const [, name, ipAddress, status] = match
      
      interfaces.push({
        name,
        status: status.toLowerCase() === 'up' ? 'up' : 'down',
        ipAddress: ipAddress !== 'unassigned' ? ipAddress : undefined
      })
    }
  }
  
  return interfaces
}

// SNMP helper functions
async function getSNMPSystemInfo(session) {
  return new Promise((resolve, reject) => {
    const oids = [
      [1, 3, 6, 1, 2, 1, 1, 1, 0], // sysDescr
      [1, 3, 6, 1, 2, 1, 1, 3, 0], // sysUpTime
      [1, 3, 6, 1, 2, 1, 1, 5, 0], // sysName
      [1, 3, 6, 1, 2, 1, 1, 4, 0], // sysContact
      [1, 3, 6, 1, 2, 1, 1, 6, 0]  // sysLocation
    ]

    session.getAll({ oids }, (error, varbinds) => {
      if (error) {
        reject(error)
        return
      }

      const systemInfo = {
        description: varbinds[0] ? varbinds[0].value.toString() : 'Unknown',
        uptime: varbinds[1] ? varbinds[1].value : 0,
        hostname: varbinds[2] ? varbinds[2].value.toString() : 'Unknown',
        contact: varbinds[3] ? varbinds[3].value.toString() : 'Unknown',
        location: varbinds[4] ? varbinds[4].value.toString() : 'Unknown'
      }

      resolve(systemInfo)
    })
  })
}

async function getSNMPInterfaces(session) {
  return new Promise((resolve, reject) => {
    // First get the number of interfaces
    session.get({ oid: [1, 3, 6, 1, 2, 1, 2, 1, 0] }, (error, varbind) => {
      if (error) {
        reject(error)
        return
      }

      const numInterfaces = varbind.value
      const interfaces = []

      // Get interface details for each interface
      for (let i = 1; i <= Math.min(numInterfaces, 10); i++) { // Limit to first 10 interfaces
        const interfaceOids = [
          [1, 3, 6, 1, 2, 1, 2, 2, 1, 2, i], // ifDescr
          [1, 3, 6, 1, 2, 1, 2, 2, 1, 8, i], // ifOperStatus
          [1, 3, 6, 1, 2, 1, 2, 2, 1, 10, i], // ifInOctets
          [1, 3, 6, 1, 2, 1, 2, 2, 1, 16, i]  // ifOutOctets
        ]

        session.getAll({ oids: interfaceOids }, (err, varbinds) => {
          if (!err && varbinds.length >= 4) {
            interfaces.push({
              name: varbinds[0] ? varbinds[0].value.toString() : `Interface ${i}`,
              status: varbinds[1] ? (varbinds[1].value === 1 ? 'up' : 'down') : 'unknown',
              inOctets: varbinds[2] ? varbinds[2].value : 0,
              outOctets: varbinds[3] ? varbinds[3].value : 0
            })
          }

          // Resolve when we've processed all interfaces
          if (interfaces.length === Math.min(numInterfaces, 10)) {
            resolve(interfaces)
          }
        })
      }

      // Fallback if no interfaces found
      setTimeout(() => {
        if (interfaces.length === 0) {
          resolve([])
        }
      }, 5000)
    })
  })
}


export default app

// Huawei router monitoring with Puppeteer
app.post('/api/router/huawei-monitor', async (req, res) => {
  const { ip, username = 'admin', password } = req.body

  if (!ip) {
    return res.status(400).json({ error: 'IP address is required' })
  }

  if (!password) {
    return res.status(400).json({ error: 'Password is required for Huawei router' })
  }

  console.log(`🔍 Starting Huawei Puppeteer monitoring for ${ip}`)

  try {
    // Initial scrape to verify credentials and get data
    const initialData = await scrapeHuaweiRouter(ip, username, password)

    console.log(`✅ Huawei router monitoring successful for ${ip}:`, initialData)
    
    // Store processed device data in session storage
    storeDeviceData(ip, initialData)

    // Stop any existing monitor for this IP
    const existingMonitor = huaweiMonitors.get(ip)
    if (existingMonitor) {
      existingMonitor.stop()
    }

    // Start continuous monitoring (pass initialData to avoid duplicate scrape)
    const monitor = await startHuaweiMonitoring(
      ip,
      username,
      password,
      (data) => {
        console.log(`📊 Huawei monitoring update for ${ip}:`, data)
        
        // Track device changes
        if (data.connectedDevices !== null) {
          // Store updated device data in session storage
          storeDeviceData(ip, data)
          
          trackDeviceChanges(ip, data.connectedDevices)
          
          // Broadcast metrics
          broadcastMetrics(ip, {
            connectedDevices: data.connectedDevices,
            bandwidthUp: data.bandwidth.up,
            bandwidthDown: data.bandwidth.down,
            latency: null,
            qualityScore: 90 // High quality since we have direct access
          })
          
          // Broadcast device list to frontend
          broadcastDeviceList(ip, data.devices || [], data.connectedDevices, data.totalDevices, data.wifiClients, data.lanClients)
          
          // Broadcast log
          broadcastLog(ip, 'info', 'HUAWEI', `Monitoring update: ${data.connectedDevices} devices connected (WiFi: ${data.wifiClients}, LAN: ${data.lanClients})`)
        }
      },
      60000, // Check every 60 seconds
      initialData // Pass initial data to avoid duplicate scrape
    )

    huaweiMonitors.set(ip, monitor)

    // Send initial response
    res.json({
      ip,
      systemInfo: {
        hostname: `Huawei-${ip}`,
        description: `Huawei EchoLife HG8145V5 - Puppeteer Monitoring`,
        uptime: 'Unknown',
        contact: 'Puppeteer Scraper',
        location: 'Network'
      },
      interfaces: [],
      metrics: {
        connectedDevices: initialData.connectedDevices,
        bandwidthUp: initialData.bandwidth.up,
        bandwidthDown: initialData.bandwidth.down,
        wifiClients: initialData.wifiClients,
        lanClients: initialData.lanClients,
        latency: null,
        qualityScore: 90
      },
      devices: initialData.devices,
      connectionType: 'puppeteer-scraping',
      capabilities: ['device-monitoring', 'real-time-tracking', 'authenticated-access'],
      timestamp: new Date().toISOString(),
      status: 'monitored'
    })

    // Broadcast initial device list
    console.log(`🔍 Initial broadcast - devices array length: ${initialData.devices?.length}, wifiClients: ${initialData.wifiClients}, lanClients: ${initialData.lanClients}`)
    console.log(`📋 Initial devices:`, initialData.devices)
    broadcastDeviceList(ip, initialData.devices || [], initialData.connectedDevices, initialData.totalDevices, initialData.wifiClients, initialData.lanClients)
    
    // Broadcast initial log
    broadcastLog(ip, 'info', 'HUAWEI', `Puppeteer monitoring established: ${initialData.connectedDevices} devices detected`)

  } catch (error) {
    console.error(`❌ Huawei monitoring failed for ${ip}:`, error.message)
    res.status(500).json({
      error: 'Huawei monitoring failed',
      message: error.message,
      suggestion: 'Check credentials, ensure router web interface is accessible, and verify Puppeteer is installed correctly'
    })
  }
})

// Web scraping monitoring endpoint for routers without SNMP/SSH/Telnet
app.post('/api/router/web-monitor', async (req, res) => {
  const { ip, username = 'admin', password = 'admin' } = req.body

  if (!ip) {
    return res.status(400).json({ error: 'IP address is required' })
  }

  console.log(`🌐 Starting web monitoring for ${ip} with credentials ${username}:***`)

  try {
    const monitoringResult = await monitorRouterWebInterface(ip, username, password)

    console.log(`✅ Web monitoring successful for ${ip}`)
    res.json({
      ip,
      ...monitoringResult,
      timestamp: new Date().toISOString(),
      status: 'monitored'
    })

  } catch (error) {
    console.error(`Web monitoring failed for ${ip}:`, error.message)
    res.status(500).json({
      error: 'Web monitoring failed',
      message: error.message,
      suggestion: 'Try different credentials or check router web interface manually'
    })
  }
})

// Web scraping function for vendor-agnostic router monitoring
async function monitorRouterWebInterface(ip, username, password) {
  try {
    console.log(`🔍 Attempting web monitoring for ${ip} with user: ${username}`)

    // First, check if the router web interface is accessible
    const testUrl = `http://${ip}/`
    let initialResponse

    try {
      initialResponse = await axios.get(testUrl, {
        timeout: 5000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        maxRedirects: 5
      })
    } catch (error) {
      throw new Error(`Router web interface not accessible: ${error.message}`)
    }

    if (initialResponse.status !== 200) {
      throw new Error(`Router returned status ${initialResponse.status}`)
    }

    const $ = cheerio.load(initialResponse.data)

    // Check if this is a login page
    const hasLoginForm = $('form').length > 0 &&
                        ($('input[type="password"]').length > 0 ||
                         $('input[name*="password"]').length > 0 ||
                         $('input[name*="user"]').length > 0 ||
                         $('input[name*="login"]').length > 0)

    console.log(`🔐 Login form detected: ${hasLoginForm}`)
    console.log(`🔍 Router interface detection - Form: ${hasLoginForm}, IP: ${ip}, User: ${username}`)

    if (hasLoginForm) {
      console.log(`🔐 Path: Login form detected - attempting authentication`)
      // Try to authenticate
      console.log(`🔑 Attempting authentication with provided credentials...`)

      const authResult = await attemptWebAuthentication(ip, username, password)
      if (!authResult.success) {
        console.log(`❌ Authentication failed: ${authResult.message}`)
        throw new Error(`Authentication failed: Invalid username or password`)
      }

      console.log(`✅ Authentication successful`)
      // Use the authenticated response data
      const authenticated$ = cheerio.load(authResult.data)

      // Verify the authenticated content is valid router interface
      const routerContent = verifyRouterContent(authenticated$)
      if (!routerContent.isValid) {
        throw new Error(`Authentication succeeded but content is not a valid router interface: ${routerContent.reason}`)
      }

      console.log(`✅ Authenticated router content verification passed`)
      return extractRouterInfo(ip, authenticated$)
    } else {
      console.log(`🔐 Path: No login form detected - attempting authentication anyway`)
      // Even if no login form is detected, try authentication
      // Some routers require authentication without showing traditional forms
      console.log(`🔐 No login form detected, but attempting authentication anyway...`)

      const authResult = await attemptWebAuthentication(ip, username, password)
      if (authResult.success) {
        console.log(`✅ Authentication successful despite no login form`)
        const authenticated$ = cheerio.load(authResult.data)

        // Verify the authenticated content is valid router interface
        const routerContent = verifyRouterContent(authenticated$)
        if (!routerContent.isValid) {
          throw new Error(`Authentication succeeded but content is not a valid router interface: ${routerContent.reason}`)
        }

        console.log(`✅ Authenticated router content verification passed`)
        return extractRouterInfo(ip, authenticated$)
      }

      // Authentication failed or wasn't needed, check if current page is a router interface
      console.log(`📄 Authentication not required or failed, checking if current page is router interface...`)

      // Check if this looks like a router admin page
      const text = $.text().toLowerCase()
      const title = $('title').text().toLowerCase()

      const isRouterPage = text.includes('status') || text.includes('system') ||
                          text.includes('administration') || text.includes('configuration') ||
                          text.includes('router') || text.includes('network') ||
                          title.includes('status') || title.includes('admin') ||
                          $('table').length > 0

      console.log(`🔍 Router page check - Text length: ${text.length}, Title: "${title}", Has tables: ${$('table').length > 0}`)
      console.log(`🔍 Router indicators found: ${isRouterPage}`)

      if (!isRouterPage) {
        throw new Error('This does not appear to be a router web interface. Please check the IP address.')
      }

      console.log(`✅ Router interface detected (no auth required)`)
      return extractRouterInfo(ip, $)
    }

    // Additional verification - check if we have meaningful router content
    const routerContent = verifyRouterContent($)
    if (!routerContent.isValid) {
      throw new Error(`Router interface detected but insufficient content: ${routerContent.reason}`)
    }

    console.log(`✅ Router content verification passed`)
    return extractRouterInfo(ip, $)

  } catch (error) {
    console.error(`❌ Web monitoring setup failed:`, error.message)
    throw error
  }
}

// Attempt web authentication
async function attemptWebAuthentication(ip, username, password) {
  try {
    console.log(`🔐 Starting authentication process for ${ip}`)

    // First, get the login page to establish baseline
    const loginPageUrl = `http://${ip}/`
    let loginPageResponse

    try {
      loginPageResponse = await axios.get(loginPageUrl, {
        timeout: 5000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        maxRedirects: 5
      })
    } catch (error) {
      throw new Error(`Cannot access login page: ${error.message}`)
    }

    const loginPageContent = loginPageResponse.data
    const loginPage$ = cheerio.load(loginPageContent)

    console.log(`📄 Login page loaded, length: ${loginPageContent.length} chars`)

    // Try different authentication methods
    const authMethods = [
      {
        url: `http://${ip}/`,
        method: 'POST',
        data: new URLSearchParams({ username, password }).toString(),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      },
      {
        url: `http://${ip}/login`,
        method: 'POST',
        data: new URLSearchParams({ username, password }).toString(),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      },
      {
        url: `http://${ip}/`,
        method: 'POST',
        data: JSON.stringify({ username, password }),
        headers: { 'Content-Type': 'application/json' }
      }
    ]

    for (const method of authMethods) {
      try {
        console.log(`🔑 Trying auth method: ${method.url} (${method.method})`)

        // Submit login credentials
        const authResponse = await axios.post(method.url, method.data, {
          timeout: 5000,
          headers: {
            ...method.headers,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Referer': loginPageUrl
          },
          maxRedirects: 5
        })

        console.log(`📨 Auth response status: ${authResponse.status}`)

        // Get the page after authentication attempt
        const postAuthUrl = authResponse.request.res.responseUrl || method.url
        const postAuthResponse = await axios.get(postAuthUrl, {
          timeout: 3000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Cookie': authResponse.headers['set-cookie']?.join('; ') || ''
          },
          maxRedirects: 3
        })

        const postAuthContent = postAuthResponse.data
        const postAuth$ = cheerio.load(postAuthContent)

        console.log(`📄 Post-auth page loaded, length: ${postAuthContent.length} chars`)

        // Check if authentication was successful
        if (isAuthenticationSuccessful(loginPageContent, postAuthContent, loginPage$, postAuth$)) {
          console.log(`✅ Authentication successful with method: ${method.url}`)
          return { success: true, data: postAuthContent, cookies: authResponse.headers['set-cookie'] }
        }

      } catch (error) {
        console.log(`❌ Auth method failed: ${error.message}`)
        continue
      }
    }

    console.log(`❌ All authentication methods failed`)
    return { success: false, message: 'All authentication attempts failed. Please check your credentials.' }

  } catch (error) {
    console.error(`❌ Authentication process failed:`, error.message)
    return { success: false, message: error.message }
  }
}

// Check if authentication was successful by comparing content
function isAuthenticationSuccessful(loginContent, postAuthContent, login$, postAuth$) {
  // If content is identical, authentication failed
  if (loginContent === postAuthContent) {
    console.log(`🔍 Content identical - authentication failed`)
    return false
  }

  // Check for common authentication success indicators
  const postAuthText = postAuth$.text().toLowerCase()
  const postAuthTitle = postAuth$('title').text().toLowerCase()

  // Success indicators
  const successIndicators = [
    postAuthText.includes('status'),
    postAuthText.includes('system'),
    postAuthText.includes('administration'),
    postAuthText.includes('configuration'),
    postAuthText.includes('dashboard'),
    postAuthText.includes('connected devices'),
    postAuthText.includes('wireless'),
    postAuthText.includes('network'),
    postAuthTitle.includes('status'),
    postAuthTitle.includes('admin'),
    postAuthTitle.includes('system'),
    !postAuthTitle.includes('login'),
    postAuth$('table').length > 0, // Router pages often have data tables
    postAuth$('input[type="password"]').length === 0 // No more password fields
  ]

  // Failure indicators
  const failureIndicators = [
    postAuthText.includes('invalid password'),
    postAuthText.includes('login failed'),
    postAuthText.includes('authentication failed'),
    postAuthText.includes('access denied'),
    postAuth$('input[name*="password"]').length > 0 && postAuth$('form').length > 0
  ]

  const successScore = successIndicators.filter(Boolean).length
  const failureScore = failureIndicators.filter(Boolean).length

  console.log(`🔍 Auth analysis - Success: ${successScore}, Failure: ${failureScore}`)

  // If we have clear failure indicators, authentication failed
  if (failureScore > 0) {
    return false
  }

  // If we have multiple success indicators, authentication likely succeeded
  if (successScore >= 3) {
    return true
  }

  // Try to access a protected page to verify
  // This is a fallback check
  return false
}

// Verify that we have meaningful router content
function verifyRouterContent($) {
  const text = $.text().toLowerCase()
  const title = $('title').text().toLowerCase()

  // Minimum content requirements for a router interface
  const hasMinimumContent = text.length > 500 && $('body').children().length > 2

  if (!hasMinimumContent) {
    return { isValid: false, reason: 'Page content too minimal' }
  }

  // Check for router-specific indicators
  const routerIndicators = [
    text.includes('ip address'),
    text.includes('gateway'),
    text.includes('subnet'),
    text.includes('dns'),
    text.includes('dhcp'),
    text.includes('wireless'),
    text.includes('wan'),
    text.includes('lan'),
    text.includes('firmware'),
    text.includes('connected devices'),
    $('table').length > 0,
    $('input[type="text"]').length > 0 || $('select').length > 0
  ]

  const indicatorCount = routerIndicators.filter(Boolean).length

  if (indicatorCount < 2) {
    return { isValid: false, reason: `Insufficient router indicators (${indicatorCount}/2 minimum)` }
  }

  return { isValid: true, reason: 'Valid router content' }
}

// Extract router information from authenticated page
function extractRouterInfo(ip, $) {
  // Extract basic router information from HTML
  const title = $('title').text().trim()
  const hostname = title || 'Router'

  // Look for common router information patterns
  const routerInfo = {
    hostname: hostname,
    model: extractRouterModel($),
    version: extractRouterVersion($),
    uptime: extractRouterUptime($),
    interfaces: extractRouterInterfaces($)
  }

  // Start log monitoring for this router immediately
  // to ensure logs appear right after connection
  startWebLogMonitoring(ip, routerInfo)

  return {
    systemInfo: {
      description: `${hostname} - Web Interface Monitoring`,
      uptime: 0, // Can't determine from web interface
      hostname: routerInfo.hostname,
      contact: 'Unknown',
      location: 'Unknown'
    },
    interfaces: routerInfo.interfaces,
    connectionType: 'web-interface',
    capabilities: ['web-monitoring']
  }
}

// Helper functions to extract router information from HTML
function extractRouterModel($) {
  // Look for common model indicators in HTML
  const modelPatterns = [
    /model[:\s]*([^\s<]+)/i,
    /hardware[:\s]*([^\s<]+)/i,
    /device[:\s]*([^\s<]+)/i
  ]

  for (const pattern of modelPatterns) {
    const text = $('body').text()
    const match = text.match(pattern)
    if (match) return match[1]
  }

  return 'Web-Monitored Router'
}

function extractRouterVersion($) {
  const versionPatterns = [
    /version[:\s]*([^\s<]+)/i,
    /firmware[:\s]*([^\s<]+)/i,
    /software[:\s]*([^\s<]+)/i
  ]

  for (const pattern of versionPatterns) {
    const text = $('body').text()
    const match = text.match(pattern)
    if (match) return match[1]
  }

  return 'Unknown'
}

function extractRouterUptime($) {
  const uptimePatterns = [
    /uptime[:\s]*([^\s<]+)/i,
    /running[:\s]*([^\s<]+)/i
  ]

  for (const pattern of uptimePatterns) {
    const text = $('body').text()
    const match = text.match(pattern)
    if (match) return match[1]
  }

  return 'Unknown'
}

function extractRouterInterfaces($) {
  // Look for interface information in tables or lists
  const interfaces = []
  
  // Try to find interface tables
  $('table').each((i, table) => {
    const $table = $(table)
    const headers = $table.find('th').map((i, th) => $(th).text().trim().toLowerCase()).get()
    
    if (headers.some(h => h.includes('interface') || h.includes('port'))) {
      $table.find('tr').each((i, row) => {
        if (i === 0) return // Skip header row
        
        const cells = $(row).find('td').map((i, td) => $(td).text().trim()).get()
        if (cells.length >= 2) {
          interfaces.push({
            name: cells[0] || `Interface ${i}`,
            status: cells[1] ? (cells[1].toLowerCase().includes('up') ? 'up' : 'down') : 'unknown',
            ipAddress: cells[2] || undefined
          })
        }
      })
    }
  })

  // If no interfaces found, return basic info
  if (interfaces.length === 0) {
    interfaces.push({
      name: 'WAN',
      status: 'up',
      ipAddress: undefined
    })
  }

  return interfaces.slice(0, 5) // Limit to 5 interfaces
}

// Web log monitoring function - periodically scrapes router data and generates logs
function startWebLogMonitoring(ip, routerInfo) {
  console.log(`🚀 Starting web log monitoring for ${ip}`)

  // Send immediate connection confirmation log
  broadcastLog(ip, 'info', 'MONITORING', `Web interface monitoring established for ${routerInfo.hostname}`)

  // Store previous connection state to detect changes
  let previousState = {
    lastResponseTime: null,
    lastResponseSize: null,
    connectionStatus: 'unknown',
    consecutiveErrors: 0,
    lastError: null
  }

  // Monitor interval - check router connection and log network events every 30 seconds
  const monitoringInterval = setInterval(async () => {
    try {
      const requestStart = Date.now()

      // Log connection attempt
      broadcastLog(ip, 'info', 'NETWORK', `Attempting connection to ${ip}:80`)

      // Fetch current router status page
      const statusUrl = `http://${ip}/`
      const response = await axios.get(statusUrl, {
        timeout: 5000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        maxRedirects: 3
      })

      const responseTime = Date.now() - requestStart
      const responseSize = response.data.length

      // Log successful connection
      broadcastLog(ip, 'info', 'NETWORK', `Connection successful - HTTP ${response.status} in ${responseTime}ms`)

      // Log response details
      if (responseSize !== previousState.lastResponseSize) {
        broadcastLog(ip, 'info', 'NETWORK', `Response size: ${responseSize} bytes (${previousState.lastResponseSize ? Math.abs(responseSize - previousState.lastResponseSize) + ' bytes ' + (responseSize > previousState.lastResponseSize ? 'increase' : 'decrease') : 'initial'})`)
      }

      // Log response time changes
      if (previousState.lastResponseTime && Math.abs(responseTime - previousState.lastResponseTime) > 1000) {
        const change = responseTime > previousState.lastResponseTime ? 'slower' : 'faster'
        broadcastLog(ip, 'info', 'NETWORK', `Response time: ${responseTime}ms (${Math.abs(responseTime - previousState.lastResponseTime)}ms ${change} than previous)`)
      }

      // Check for content changes
      const $ = cheerio.load(response.data)
      const title = $('title').text().trim()
      const bodyText = $.text()
      const tableCount = $('table').length

      broadcastLog(ip, 'info', 'CONTENT', `Page title: "${title || 'No title'}"`)
      broadcastLog(ip, 'info', 'CONTENT', `Content length: ${bodyText.length} characters, ${tableCount} tables`)

      // Analyze content for device count and metrics
      const analysis = await analyzeRouterContent(response.data, ip)
      
      // Broadcast real-time metrics if device count is found
      if (analysis.connectedDevices !== null) {
        // Track device changes and broadcast alerts
        await trackDeviceChanges(ip, analysis.connectedDevices)
        
        // Broadcast updated metrics to frontend
        broadcastMetrics(ip, {
          connectedDevices: analysis.connectedDevices,
          bandwidthUp: analysis.bandwidth.up,
          bandwidthDown: analysis.bandwidth.down,
          latency: responseTime, // Use current response time as latency
          qualityScore: Math.min(100, Math.max(0, 100 - (responseTime / 10))) // Simple quality score based on response time
        })
      }

      // Check for authentication required
      const hasLoginForm = $('form').length > 0 &&
                          ($('input[type="password"]').length > 0 ||
                           $('input[name*="password"]').length > 0)
      if (hasLoginForm) {
        broadcastLog(ip, 'warning', 'AUTH', 'Authentication required - login form detected')
      }

      // Log interface information if available
      const interfaces = extractInterfaceStatus($)
      if (interfaces.length > 0) {
        broadcastLog(ip, 'info', 'NETWORK', `Router interfaces detected: ${interfaces.length}`)
        interfaces.forEach(iface => {
          broadcastLog(ip, 'info', 'INTERFACE', `${iface.name}: ${iface.status}${iface.utilization ? ` (${iface.utilization}% utilization)` : ''}`)
        })
      }

      // Update state
      previousState.lastResponseTime = responseTime
      previousState.lastResponseSize = responseSize
      previousState.connectionStatus = 'connected'
      previousState.consecutiveErrors = 0
      previousState.lastError = null

    } catch (error) {
      console.error(`❌ Web monitoring error for ${ip}:`, error.message)

      // Log connection failures
      const errorType = error.code || 'UNKNOWN'
      const errorMessage = error.message

      broadcastLog(ip, 'error', 'NETWORK', `Connection failed: ${errorType} - ${errorMessage}`)

      // Track consecutive errors
      previousState.consecutiveErrors++

      if (previousState.consecutiveErrors > 3) {
        broadcastLog(ip, 'critical', 'NETWORK', `Multiple connection failures (${previousState.consecutiveErrors} consecutive)`)
      }

      // Check if error type changed
      if (previousState.lastError !== errorType) {
        broadcastLog(ip, 'warning', 'NETWORK', `Error type changed from ${previousState.lastError || 'none'} to ${errorType}`)
        previousState.lastError = errorType
      }

      previousState.connectionStatus = 'disconnected'

      // If we get too many consecutive errors, stop monitoring
      if (previousState.consecutiveErrors > 10) {
        console.log(`🛑 Stopping web monitoring for ${ip} due to repeated errors`)
        clearInterval(monitoringInterval)
        broadcastLog(ip, 'critical', 'MONITORING', `Web monitoring stopped due to ${previousState.consecutiveErrors} consecutive connection failures`)
        return
      }
    }
  }, 30000) // Check every 30 seconds

  // Run first check immediately with comprehensive network diagnostics
  setTimeout(async () => {
    try {
      const diagnosticsStart = Date.now()
      
      // Perform network diagnostics
      broadcastLog(ip, 'info', 'DIAGNOSTICS', `Starting comprehensive network diagnostics for ${ip}`)
      
      // 1. Basic connectivity test
      const pingResult = await performPingTest(ip)
      broadcastLog(ip, 'info', 'NETWORK', `Ping test: ${pingResult.reachable ? '✅ Reachable' : '❌ Not reachable'}${pingResult.latency ? ` (${pingResult.latency}ms avg)` : ''}`)
      
      // 2. HTTP connection test with detailed metrics
      const httpResult = await performHTTPTest(ip)
      broadcastLog(ip, 'info', 'NETWORK', `HTTP test: ${httpResult.success ? '✅ Connected' : '❌ Failed'} (${httpResult.responseTime}ms response)`)
      if (httpResult.bandwidthEstimate) {
        broadcastLog(ip, 'info', 'BANDWIDTH', `Estimated bandwidth: ${httpResult.bandwidthEstimate} Mbps`)
      }
      
      // 3. Router web interface analysis
      if (httpResult.success && httpResult.data) {
        const analysis = await analyzeRouterContent(httpResult.data, ip)
        
        // Log content analysis
        broadcastLog(ip, 'info', 'CONTENT', `Router interface: ${analysis.title || 'No title'} (${analysis.contentLength} chars, ${analysis.tableCount} tables)`)
        
        // Log connected devices if found
        if (analysis.connectedDevices !== null) {
          broadcastLog(ip, 'info', 'NETWORK', `Connected devices: ${analysis.connectedDevices}`)
          
          // Broadcast device metrics to WebSocket clients
          broadcastMetrics(ip, {
            connectedDevices: analysis.connectedDevices,
            bandwidthUp: analysis.bandwidth.up,
            bandwidthDown: analysis.bandwidth.down,
            latency: pingResult.latency,
            qualityScore: calculateNetworkQuality(pingResult, httpResult)
          })
        }
        
        // Log bandwidth information if found
        if (analysis.bandwidth && analysis.bandwidth.up) {
          broadcastLog(ip, 'info', 'BANDWIDTH', `Upload speed: ${analysis.bandwidth.up} Mbps`)
        }
        if (analysis.bandwidth && analysis.bandwidth.down) {
          broadcastLog(ip, 'info', 'BANDWIDTH', `Download speed: ${analysis.bandwidth.down} Mbps`)
        }
        
        // Log interface details
        if (analysis.interfaces.length > 0) {
          broadcastLog(ip, 'info', 'NETWORK', `Router interfaces: ${analysis.interfaces.length} detected`)
          analysis.interfaces.slice(0, 3).forEach(iface => {
            broadcastLog(ip, 'info', 'INTERFACE', `${iface.name}: ${iface.status}${iface.utilization ? ` (${iface.utilization}% util)` : ''}`)
          })
        }
        
        // Log system information if available
        if (analysis.systemInfo.uptime) {
          broadcastLog(ip, 'info', 'SYSTEM', `System uptime: ${analysis.systemInfo.uptime}`)
        }
        if (analysis.systemInfo.cpu !== null) {
          broadcastLog(ip, 'info', 'SYSTEM', `CPU usage: ${analysis.systemInfo.cpu}%`)
        }
        if (analysis.systemInfo.memory !== null) {
          broadcastLog(ip, 'info', 'SYSTEM', `Memory usage: ${analysis.systemInfo.memory}%`)
        }
      }
      
      // 4. Network quality assessment
      const qualityScore = calculateNetworkQuality(pingResult, httpResult)
      const qualityLevel = qualityScore >= 80 ? 'Excellent' : qualityScore >= 60 ? 'Good' : qualityScore >= 40 ? 'Fair' : 'Poor'
      broadcastLog(ip, 'info', 'QUALITY', `Network quality: ${qualityLevel} (${qualityScore}/100)`)
      
      const diagnosticsTime = Date.now() - diagnosticsStart
      broadcastLog(ip, 'info', 'DIAGNOSTICS', `Network diagnostics completed in ${diagnosticsTime}ms`)
      
    } catch (error) {
      broadcastLog(ip, 'error', 'DIAGNOSTICS', `Network diagnostics failed: ${error.message}`)
    }
  }, 100) // Run after 100ms to allow WebSocket subscription

  // Store the interval so we can clear it later if needed
  if (!global.monitoringIntervals) global.monitoringIntervals = {}
  global.monitoringIntervals[ip] = monitoringInterval

  console.log(`✅ Web log monitoring started for ${ip}`)
}

// Broadcast metrics function - sends metrics updates to WebSocket clients
function broadcastMetrics(routerIp, metrics) {
  const metricsUpdate = {
    type: 'metrics-update',
    routerIp: routerIp,
    metrics: {
      connectedDevices: metrics.connectedDevices || null,
      bandwidthUp: metrics.bandwidthUp || null,
      bandwidthDown: metrics.bandwidthDown || null,
      latency: metrics.latency || null,
      qualityScore: metrics.qualityScore || null,
      lastUpdated: new Date()
    },
    timestamp: new Date().toISOString()
  }

  // Send to WebSocket clients subscribed to this router
  if (global.wss && global.wss.clients) {
    global.wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN && client.routerSubscriptions?.has(routerIp)) {
        client.send(JSON.stringify(metricsUpdate))
      }
    })
  }

  console.log(`📊 Broadcasting metrics for ${routerIp}:`, metrics)
}

// Broadcast device list function - sends full device list to WebSocket clients
function broadcastDeviceList(routerIp, devices, connectedDevices, totalDevices, wifiClients, lanClients) {
  const deviceListUpdate = {
    type: 'device-list-update',
    routerIp: routerIp,
    devices: devices,
    connectedDevices: connectedDevices || devices.filter(d => d.status === 'online').length, // Online devices only
    totalDevices: totalDevices || devices.length, // All devices
    wifiClients: wifiClients || 0,
    lanClients: lanClients || 0,
    timestamp: new Date().toISOString()
  }

  // Send to WebSocket clients subscribed to this router
  let sentCount = 0
  if (global.wss && global.wss.clients) {
    global.wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        // Send to subscribed clients OR to all clients for subnet-scan
        if (client.routerSubscriptions?.has(routerIp) || routerIp === 'subnet-scan') {
          client.send(JSON.stringify(deviceListUpdate))
          sentCount++
        }
      }
    })
  }

  console.log(`📱 Broadcasting device list for ${routerIp}: ${connectedDevices} online / ${totalDevices} total devices (WiFi: ${wifiClients}, LAN: ${lanClients})`)
  console.log(`📡 Sent to ${sentCount} WebSocket client(s)`)
}

// Broadcast log function - sends logs to WebSocket clients
function broadcastLog(routerIp, level, facility, message) {
  const logEntry = {
    timestamp: new Date(),
    level: level,
    facility: facility,
    message: message,
    raw: `${new Date().toISOString()} ${level.toUpperCase()} ${facility}: ${message}`
  }

  // Send to WebSocket clients subscribed to this router
  if (global.wss && global.wss.clients) {
    global.wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN && client.routerSubscriptions?.has(routerIp)) {
        client.send(JSON.stringify({
          type: 'log-entry',
          routerIp: routerIp,
          log: logEntry
        }))
      }
    })
  }

  console.log(`📡 Broadcasting log for ${routerIp}: ${message}`)
}

// Extract CPU usage from router web interface
function extractCpuUsage($) {
  const text = $.text().toLowerCase()

  // Look for CPU usage patterns
  const cpuPatterns = [
    /cpu(?:\s+usage|\s+load|\s+utilization)[\s:]*(\d+(?:\.\d+)?)%/i,
    /cpu[\s:]*(\d+(?:\.\d+)?)%/i,
    /processor[\s:]*(\d+(?:\.\d+)?)%/i,
    /cpu\s+load[\s:]*(\d+(?:\.\d+)?)%/i
  ]

  for (const pattern of cpuPatterns) {
    const match = text.match(pattern)
    if (match) {
      const usage = parseFloat(match[1])
      return usage > 0 && usage <= 100 ? usage : null
    }
  }

  // Look in tables for CPU data
  $('table').each((i, table) => {
    const $table = $(table)
    const text = $table.text().toLowerCase()
    if (text.includes('cpu') || text.includes('processor')) {
      const match = text.match(/(\d+(?:\.\d+)?)%/)
      if (match) {
        const usage = parseFloat(match[1])
        return usage > 0 && usage <= 100 ? usage : null
      }
    }
  })

  return null
}

// Extract memory usage from router web interface
function extractMemoryUsage($) {
  const text = $.text().toLowerCase()

  // Look for memory usage patterns
  const memoryPatterns = [
    /memory(?:\s+usage|\s+utilization|\s+used)[\s:]*(\d+(?:\.\d+)?)%/i,
    /ram[\s:]*(\d+(?:\.\d+)?)%/i,
    /memory[\s:]*(\d+(?:\.\d+)?)%/i,
    /mem\s+usage[\s:]*(\d+(?:\.\d+)?)%/i
  ]

  for (const pattern of memoryPatterns) {
    const match = text.match(pattern)
    if (match) {
      const usage = parseFloat(match[1])
      return usage > 0 && usage <= 100 ? usage : null
    }
  }

  // Look in tables for memory data
  $('table').each((i, table) => {
    const $table = $(table)
    const text = $table.text().toLowerCase()
    if (text.includes('memory') || text.includes('ram')) {
      const match = text.match(/(\d+(?:\.\d+)?)%/)
      if (match) {
        const usage = parseFloat(match[1])
        return usage > 0 && usage <= 100 ? usage : null
      }
    }
  })

  return null
}

// Extract bandwidth information from router web interface
function extractBandwidth($) {
  const text = $.text().toLowerCase()
  let up = null, down = null

  // Look for upload/download speeds
  const upMatch = text.match(/upload(?:\s+speed|\s+rate)?[\s:]*(\d+(?:\.\d+)?)\s*(mbps|mb\/s|kbs|kb\/s)/i)
  const downMatch = text.match(/download(?:\s+speed|\s+rate)?[\s:]*(\d+(?:\.\d+)?)\s*(mbps|mb\/s|kbs|kb\/s)/i)

  if (upMatch) {
    up = parseFloat(upMatch[1])
    if (upMatch[2].toLowerCase().includes('kb')) up = up / 1000 // Convert to Mbps
  }

  if (downMatch) {
    down = parseFloat(downMatch[1])
    if (downMatch[2].toLowerCase().includes('kb')) down = down / 1000 // Convert to Mbps
  }

  return { up, down }
}

// Extract interface status and utilization
function extractInterfaceStatus($) {
  const interfaces = []

  $('table').each((i, table) => {
    const $table = $(table)
    const headers = $table.find('th').map((i, th) => $(th).text().trim().toLowerCase()).get()

    // Check if this looks like an interface table
    if (headers.some(h => h.includes('interface') || h.includes('port') || h.includes('status'))) {
      $table.find('tr').each((i, row) => {
        if (i === 0) return // Skip header row

        const cells = $(row).find('td').map((i, td) => $(td).text().trim()).get()
        if (cells.length >= 2) {
          const name = cells[0] || `Interface ${i}`
          const statusText = cells[1]?.toLowerCase() || ''
          const status = statusText.includes('up') || statusText.includes('connected') ? 'up' :
                        statusText.includes('down') || statusText.includes('disconnected') ? 'down' : 'unknown'

          // Try to extract utilization percentage
          let utilization = undefined
          for (const cell of cells) {
            const utilMatch = cell.match(/(\d+(?:\.\d+)?)%/)
            if (utilMatch) {
              utilization = parseFloat(utilMatch[1])
              break
            }
          }

          interfaces.push({
            name: name,
            status: status,
            utilization: utilization
          })
        }
      })
    }
  })

  // If no interfaces found in tables, create basic ones
  if (interfaces.length === 0) {
    interfaces.push(
      { name: 'WAN', status: 'up', utilization: undefined },
      { name: 'LAN', status: 'up', utilization: undefined }
    )
  }

  return interfaces
}

// Extract connected devices count
function extractConnectedDevices($) {
  const text = $.text().toLowerCase()

  // Look for device count patterns
  const devicePatterns = [
    /connected\s+devices?[\s:]*(\d+)/i,
    /clients?[\s:]*(\d+)/i,
    /devices?[\s:]*(\d+)/i,
    /active\s+connections?[\s:]*(\d+)/i,
    /(\d+)\s+devices?\s+connected/i,
    /(\d+)\s+clients?\s+connected/i
  ]

  for (const pattern of devicePatterns) {
    const match = text.match(pattern)
    if (match) {
      const count = parseInt(match[1])
      return count >= 0 ? count : null
    }
  }

  // Look in tables for device information
  $('table').each((i, table) => {
    const $table = $(table)
    const text = $table.text().toLowerCase()
    if (text.includes('device') || text.includes('client') || text.includes('connected')) {
      const match = text.match(/(\d+)\s*(?:devices?|clients?)/i)
      if (match) {
        const count = parseInt(match[1])
        return count >= 0 ? count : null
      }
    }
  })

  return null
}

// Track device connections and detect changes
async function trackDeviceChanges(routerIp, currentDeviceCount) {
  // Initialize tracker for this router if not exists
  if (!deviceTracker.has(routerIp)) {
    deviceTracker.set(routerIp, {
      deviceCount: currentDeviceCount,
      lastCheck: new Date(),
      history: []
    })
    broadcastLog(routerIp, 'info', 'DEVICES', `Initial device count: ${currentDeviceCount}`)
    return
  }

  const tracker = deviceTracker.get(routerIp)
  const previousCount = tracker.deviceCount
  const timeSinceLastCheck = Date.now() - tracker.lastCheck.getTime()

  // Update tracker
  tracker.deviceCount = currentDeviceCount
  tracker.lastCheck = new Date()

  // Detect changes
  if (currentDeviceCount !== previousCount) {
    const change = currentDeviceCount - previousCount
    const changeType = change > 0 ? 'connected' : 'disconnected'
    const absChange = Math.abs(change)

    // Log the change
    const message = `Device ${changeType}: ${absChange} device${absChange > 1 ? 's' : ''} ${changeType} (${previousCount} → ${currentDeviceCount})`
    broadcastLog(routerIp, change > 0 ? 'info' : 'warning', 'DEVICES', message)

    // Broadcast device event
    broadcastDeviceEvent(routerIp, {
      eventType: changeType,
      deviceCount: currentDeviceCount,
      previousCount: previousCount,
      change: change,
      timestamp: new Date()
    })

    // Add to history
    tracker.history.push({
      timestamp: new Date(),
      deviceCount: currentDeviceCount,
      change: change
    })

    // Keep only last 50 history entries
    if (tracker.history.length > 50) {
      tracker.history.shift()
    }
  } else {
    // No change, but log periodically (every 5 minutes)
    if (timeSinceLastCheck > 5 * 60 * 1000) {
      broadcastLog(routerIp, 'debug', 'DEVICES', `Device count stable: ${currentDeviceCount} connected`)
    }
  }
}

// Get device tracking history for a router
app.get('/api/router/:ip/device-history', (req, res) => {
  const { ip } = req.params
  const tracker = deviceTracker.get(ip)
  
  if (!tracker) {
    return res.json({
      currentCount: 0,
      history: [],
      lastCheck: null
    })
  }
  
  res.json({
    currentCount: tracker.deviceCount,
    history: tracker.history,
    lastCheck: tracker.lastCheck
  })
})

// Extract system uptime
function extractSystemUptime($) {
  const text = $.text().toLowerCase()

  // Look for uptime patterns
  const uptimePatterns = [
    /uptime[\s:]*([^\s<]+)/i,
    /running\s+(?:for|since)[\s:]*([^\s<]+)/i,
    /system\s+uptime[\s:]*([^\s<]+)/i,
    /online\s+(?:for|since)[\s:]*([^\s<]+)/i
  ]

  for (const pattern of uptimePatterns) {
    const match = text.match(pattern)
    if (match) {
      return match[1].trim()
    }
  }

  return null
}

// Extract system errors and warnings from the page content
function extractSystemErrors($) {
  const errors = []
  const text = $.text().toLowerCase()

  // Look for error patterns
  const errorPatterns = [
    { pattern: /error[\s:]([^.!?]+)/i, level: 'error' },
    { pattern: /warning[\s:]([^.!?]+)/i, level: 'warning' },
    { pattern: /critical[\s:]([^.!?]+)/i, level: 'critical' },
    { pattern: /failed[\s:]([^.!?]+)/i, level: 'error' },
    { pattern: /timeout[\s:]([^.!?]+)/i, level: 'warning' },
    { pattern: /disconnected[\s:]([^.!?]+)/i, level: 'error' }
  ]

  for (const { pattern, level } of errorPatterns) {
    const matches = text.match(new RegExp(pattern.source, 'gi'))
    if (matches) {
      for (const match of matches) {
        const message = match.trim()
        if (message.length > 10 && message.length < 200) { // Reasonable message length
          errors.push({ level, message: message.charAt(0).toUpperCase() + message.slice(1) })
        }
      }
    }
  }

  return errors
}
