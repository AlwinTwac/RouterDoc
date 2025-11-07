import OpenAI from 'openai'

export interface RouterCredentials {
  ip: string
  username: string
  password: string
  enablePassword?: string
  port?: number
  protocol: 'ssh' | 'telnet' | 'snmp' | 'web' | 'subnet-scan'
}

export interface RouterInfo {
  ip?: string
  hostname: string
  model?: string
  version?: string
  uptime?: string
  interfaces: RouterInterface[]
  status?: 'connected' | 'disconnected' | 'error'
  systemInfo?: {
    hostname: string
    description: string
    uptime: string
    contact: string
    location: string
  }
  metrics?: {
    connectedDevices: number | null
    bandwidthUp: number | null
    bandwidthDown: number | null
    latency: number | null
    qualityScore: number
  }
  connectionType?: string
  capabilities?: string[]
  timestamp?: string
}

export interface RouterInterface {
  name: string
  status: 'up' | 'down'
  ipAddress?: string
  description?: string
  utilization?: number
}

export interface LogEntry {
  timestamp: Date
  level: 'debug' | 'info' | 'warning' | 'error' | 'critical'
  facility: string
  message: string
  raw: string
}

export interface AIAnalysis {
  severity: 'low' | 'medium' | 'high' | 'critical'
  category: 'configuration' | 'hardware' | 'protocol' | 'security' | 'performance'
  summary: string
  recommendations: string[]
  confidence: number
}

class RouterService {
  private openai: OpenAI
  private apiBaseUrl: string
  private logCallbacks: Map<string, (log: LogEntry) => void> = new Map()
  private wsConnection: WebSocket | null = null

  constructor() {
    this.apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001'
    this.openai = new OpenAI({
      apiKey: import.meta.env.VITE_OPENAI_API_KEY,
      dangerouslyAllowBrowser: true // Note: In production, API calls should go through your backend
    })
  }

  // Auto-detect router IPs on the network
  async detectRouters(): Promise<string[]> {
    try {
      const response = await fetch(`${this.apiBaseUrl}/api/network-scan`)
      if (response.ok) {
        const data = await response.json()
        return data.routers || []
      }
    } catch (error) {
      console.warn('Network scan API not available:', error)
    }

    // Fallback: return common router IPs
    return ['192.168.1.1', '192.168.0.1', '10.0.0.1']
  }

  // Test connectivity to a specific router IP
  async testConnectivity(ip: string): Promise<any> {
    try {
      const response = await fetch(`${this.apiBaseUrl}/api/test-connectivity`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ip })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || 'Connectivity test failed')
      }

      return await response.json()
    } catch (error) {
      console.error('Connectivity test failed:', error)
      throw error
    }
  }

  // Monitor Huawei router with Puppeteer
  async monitorHuaweiRouter(ip: string, username: string, password: string): Promise<RouterInfo> {
    try {
      console.log('🔍 Connecting to Huawei router with Puppeteer...')
      const response = await fetch(`${this.apiBaseUrl}/api/router/huawei-monitor`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ip, username, password })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || 'Huawei monitoring failed')
      }

      const data = await response.json()
      
      // Convert to RouterInfo format
      const routerInfo: RouterInfo = {
        hostname: data.systemInfo.hostname || `Huawei-${ip}`,
        model: 'Huawei EchoLife HG8145V5',
        version: 'Puppeteer Monitored',
        uptime: data.systemInfo.uptime || 'Unknown',
        interfaces: data.interfaces || [],
        status: 'connected'
      }

      // Save router IP for later use
      localStorage.setItem('connectedRouterIp', ip)
      
      // Start WebSocket connection for real-time updates
      this.connectWebSocket(ip)
      
      // Fetch and load device data from storage
      await this.fetchDeviceData(ip)
      
      // Update metrics immediately
      if (data.metrics?.connectedDevices !== null) {
        this.networkMetrics.connectedDevices = data.metrics.connectedDevices
        this.networkMetrics.bandwidthUp = data.metrics.bandwidthUp
        this.networkMetrics.bandwidthDown = data.metrics.bandwidthDown
        this.networkMetrics.latency = data.metrics.latency
        this.networkMetrics.qualityScore = data.metrics.qualityScore || 90
        this.networkMetrics.lastUpdated = new Date()

        // Dispatch metrics event
        const metricsEvent = new CustomEvent('routerMetricsUpdate', {
          detail: {
            routerIp: ip,
            metrics: { ...this.networkMetrics }
          }
        })
        window.dispatchEvent(metricsEvent)
      }

      console.log('✅ Huawei router connected successfully with', data.metrics?.connectedDevices, 'devices')
      return routerInfo
    } catch (error) {
      console.error('Huawei router monitoring failed:', error)
      throw error
    }
  }

  // Fetch device data from backend storage
  async fetchDeviceData(ip: string): Promise<void> {
    try {
      console.log(`📱 Fetching device data for ${ip} from backend storage...`)
      const response = await fetch(`${this.apiBaseUrl}/api/router/${ip}/devices`)

      if (!response.ok) {
        if (response.status === 404) {
          console.log('⚠️ No device data available yet')
          return
        }
        throw new Error('Failed to fetch device data')
      }

      const deviceData = await response.json()
      console.log(`✅ Fetched ${deviceData.devices.length} devices from backend storage`)

      // Dispatch event to update frontend store
      const deviceListEvent = new CustomEvent('deviceListUpdate', {
        detail: {
          devices: deviceData.devices || [],
          wifiClients: deviceData.wifiCount || 0,
          lanClients: deviceData.lanCount || 0,
          routerIp: ip
        }
      })
      window.dispatchEvent(deviceListEvent)
      
      console.log(`✅ Device data loaded into frontend: ${deviceData.devices.length} devices`)
    } catch (error) {
      console.error('Failed to fetch device data:', error)
    }
  }

  // Connect to router via backend API
  async connectToRouter(credentials: RouterCredentials): Promise<RouterInfo> {
    try {
      if (credentials.protocol === 'snmp') {
        // Handle SNMP monitoring
        const snmpResult = await this.monitorViaSNMP(credentials.ip, credentials.password || 'public')
        
        // Convert SNMP data to RouterInfo format
        const routerInfo: RouterInfo = {
          hostname: snmpResult.systemInfo.hostname || snmpResult.ip,
          model: 'SNMP Monitored Router',
          version: 'SNMP v2c',
          uptime: `${Math.floor(snmpResult.systemInfo.uptime / 8640000)} days`, // Convert centiseconds to days
          interfaces: snmpResult.interfaces || [],
          status: 'connected'
        }

        // Start WebSocket connection for real-time logs (simulated for SNMP)
        this.connectWebSocket(credentials.ip)
        
        return routerInfo
      } else if (credentials.protocol === 'web') {
        console.log('🌐 Attempting web interface connection...')
        try {
          const webResult = await this.monitorViaWeb(credentials.ip, credentials.username || 'admin', credentials.password || 'admin')

          // Convert web monitoring data to RouterInfo format
          const routerInfo: RouterInfo = {
            hostname: webResult.systemInfo.hostname || `Router-${credentials.ip}`,
            model: 'Web-Monitored Router',
            version: webResult.systemInfo.description || 'Web Interface',
            uptime: 'Unknown (Web monitoring)',
            interfaces: webResult.interfaces || [],
            status: 'connected'
          }

          // Start WebSocket connection for real-time logs (simulated for web monitoring)
          this.connectWebSocket(credentials.ip)

          return routerInfo
        } catch (webError) {
          console.warn('⚠️ Web interface not accessible, falling back to network diagnostics only...')
          console.warn(`📊 Router will still provide ping, latency, and connectivity monitoring`)

          // Create a fallback router info for network-only monitoring
          const routerInfo: RouterInfo = {
            hostname: `Router-${credentials.ip}`,
            model: 'Network Diagnostics Only',
            version: 'Network Monitoring',
            uptime: 'Unknown',
            interfaces: [{
              name: 'Network Interface',
              status: 'up',
              description: 'Basic network connectivity monitoring'
            }],
            status: 'connected'
          }

          // Still start WebSocket for diagnostics
          this.connectWebSocket(credentials.ip)

          return routerInfo
        }
      } else {
        // Handle SSH/Telnet connections
        const response = await fetch(`${this.apiBaseUrl}/api/router/connect`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(credentials)
        })

        if (!response.ok) {
          const error = await response.json()
          throw new Error(error.message || 'Connection failed')
        }

        const routerInfo = await response.json()
        
        // Start WebSocket connection for real-time logs
        this.connectWebSocket(credentials.ip)
        
        return routerInfo
      }
    } catch (error) {
      console.error('Router connection failed:', error)
      throw error
    }
  }

  // Setup WebSocket for subnet scan updates
  setupWebSocketForSubnetScan() {
    console.log('🔌 Setting up WebSocket for subnet-scan')
    this.connectWebSocket('subnet-scan')
  }

  // Connect WebSocket for real-time log streaming
  private connectWebSocket(routerIp: string) {
    try {
      // Close existing connection if any
      if (this.wsConnection && this.wsConnection.readyState === WebSocket.OPEN) {
        console.log('📴 Closing existing WebSocket connection')
        this.wsConnection.close()
      }
      
      const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:3001'
      this.wsConnection = new WebSocket(wsUrl)

      this.wsConnection.onopen = () => {
        console.log('WebSocket connected for:', routerIp)
        // Subscribe to logs for this router
        this.wsConnection?.send(JSON.stringify({
          type: 'subscribe-logs',
          routerIp
        }))
        console.log(`✅ Subscribed to updates for: ${routerIp}`)
      }

      this.wsConnection.onmessage = (event) => {
        console.log('🔌 Raw WebSocket message received:', event.data)
        try {
          const data = JSON.parse(event.data)
          console.log('📨 WebSocket received parsed:', data.type, data)
          
          if (data.type === 'device-event') {
            console.log(`🔔 Device ${data.eventType}: ${data.device.hostname}`)
            
            // Dispatch custom event for device connect/disconnect
            const deviceEvent = new CustomEvent('deviceEvent', {
              detail: {
                eventType: data.eventType, // 'connected' or 'disconnected'
                device: data.device,
                routerIp: data.routerIp,
                timestamp: data.timestamp
              }
            })
            window.dispatchEvent(deviceEvent)
            
            // Show browser notification
            if (Notification.permission === 'granted') {
              new Notification(`Device ${data.eventType}`, {
                body: `${data.device.hostname} (${data.device.mac}) ${data.eventType === 'connected' ? 'connected to' : 'disconnected from'} the network`,
                icon: '/router-icon.png'
              })
            }
            
            console.log('✅ Device event dispatched to UI')
          } else if (data.type === 'device-list-update') {
            console.log('📱 Device list update received:', data)
            console.log('📊 Device data:', {
              routerIp: data.routerIp,
              devices: data.devices?.length,
              connectedDevices: data.connectedDevices,
              totalDevices: data.totalDevices,
              wifiClients: data.wifiClients,
              lanClients: data.lanClients
            })
            
            // Update network metrics for Dashboard
            if (data.connectedDevices !== undefined) {
              this.networkMetrics.connectedDevices = data.connectedDevices
              this.networkMetrics.lastUpdated = new Date()
              
              // Calculate quality score for MiFi router
              // Base score when connected: 85-95%
              // Having devices connected is good (not a percentage of max)
              let qualityScore = 85 // Base score for active connection
              
              if (data.connectedDevices > 0) {
                // Add bonus for having active devices (up to +10%)
                qualityScore += Math.min(10, data.connectedDevices * 2)
              }
              
              // Cap at 95% (100% is unrealistic for wireless networks)
              this.networkMetrics.qualityScore = Math.min(95, qualityScore)
              
              console.log('📊 Updated network metrics:', {
                connectedDevices: this.networkMetrics.connectedDevices,
                qualityScore: this.networkMetrics.qualityScore
              })
              
              // Dispatch metrics update event for Dashboard
              const metricsEvent = new CustomEvent('routerMetricsUpdate', {
                detail: {
                  routerIp: data.routerIp,
                  metrics: { ...this.networkMetrics }
                }
              })
              window.dispatchEvent(metricsEvent)
            }
            
            // Dispatch custom event with device list
            const deviceListEvent = new CustomEvent('deviceListUpdate', {
              detail: {
                devices: data.devices || [],
                connectedDevices: data.connectedDevices || data.devices?.length || 0,
                totalDevices: data.totalDevices || data.devices?.length || 0,
                wifiClients: data.wifiClients || 0,
                lanClients: data.lanClients || 0,
                routerIp: data.routerIp
              }
            })
            window.dispatchEvent(deviceListEvent)
            
            console.log('✅ Device list dispatched to UI:', data.devices?.length, 'devices')
            console.log('✅ Event detail:', {
              devices: data.devices?.length,
              connectedDevices: data.connectedDevices,
              totalDevices: data.totalDevices
            })
          } else if (data.type === 'log-entry') {
            const logEntry: LogEntry = {
              ...data.log,
              timestamp: new Date(data.log.timestamp)
            }
            
            console.log('📝 Processing log entry:', logEntry.message)
            console.log('📝 Log entry details:', {
              level: logEntry.level,
              facility: logEntry.facility,
              message: logEntry.message,
              timestamp: logEntry.timestamp
            })
            
            // Update dashboard metrics from log
            this.updateDashboardMetrics(logEntry, routerIp)
            
            // Trigger callback for real-time processing
            const callback = this.logCallbacks.get(routerIp)
            console.log('🔍 Looking for callback for router:', routerIp, 'Found:', !!callback)
            if (callback) {
              console.log('📞 Calling log callback for router:', routerIp)
              callback(logEntry)
              console.log('✅ Callback called successfully')
            } else {
              console.log('⚠️ No callback registered for router:', routerIp)
              console.log('📋 Available callbacks:', Array.from(this.logCallbacks.keys()))
            }
            
            // Analyze with AI
            this.analyzeLogWithAI(logEntry, routerIp)
          } else if (data.type === 'metrics-update') {
            console.log('📊 Received metrics update:', data.metrics)
            
            // Update network metrics with real router data
            if (data.metrics.connectedDevices !== null) {
              this.networkMetrics.connectedDevices = data.metrics.connectedDevices
            }
            if (data.metrics.bandwidthUp !== null) {
              this.networkMetrics.bandwidthUp = data.metrics.bandwidthUp
            }
            if (data.metrics.bandwidthDown !== null) {
              this.networkMetrics.bandwidthDown = data.metrics.bandwidthDown
            }
            if (data.metrics.latency !== null) {
              this.networkMetrics.latency = data.metrics.latency
            }
            if (data.metrics.qualityScore !== null) {
              this.networkMetrics.qualityScore = data.metrics.qualityScore
            }
            
            this.networkMetrics.lastUpdated = new Date()
            
            // Dispatch custom event for dashboard update
            const metricsEvent = new CustomEvent('routerMetricsUpdate', {
              detail: {
                routerIp,
                metrics: { ...this.networkMetrics }
              }
            })
            window.dispatchEvent(metricsEvent)
            
            console.log('✅ Dashboard metrics updated with real router data:', this.networkMetrics)
          } else {
            console.log('📨 Non-log message received:', data.type)
          }
        } catch (error) {
          console.error('❌ Failed to parse WebSocket message:', error)
          console.error('❌ Raw message data:', event.data)
        }
      }

      this.wsConnection.onclose = () => {
        console.log('WebSocket disconnected')
        // Attempt to reconnect after 5 seconds
        setTimeout(async () => {
          const connected = await this.isConnected(routerIp)
          if (connected) {
            this.connectWebSocket(routerIp)
          }
        }, 5000)
      }

      this.wsConnection.onerror = (error) => {
        console.error('WebSocket error:', error)
      }
    } catch (error) {
      console.error('Failed to connect WebSocket:', error)
    }
  }

  // AI analysis of log entries
  async analyzeLogWithAI(logEntry: LogEntry, routerIp: string): Promise<AIAnalysis | null> {
    try {
      const prompt = `
Analyze this network router log entry and provide insights:

Log Entry:
- Level: ${logEntry.level}
- Facility: ${logEntry.facility}
- Message: ${logEntry.message}
- Raw: ${logEntry.raw}

Please analyze this log entry and respond with a JSON object containing:
1. severity: "low" | "medium" | "high" | "critical"
2. category: "configuration" | "hardware" | "protocol" | "security" | "performance"
3. summary: Brief description of the issue
4. recommendations: Array of recommended actions
5. confidence: Number between 0-100 indicating analysis confidence

Focus on network operations, security implications, and potential service impacts.
`

      const response = await this.openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [
          {
            role: "system",
            content: "You are a network operations expert analyzing router logs. Provide concise, actionable insights in JSON format."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.3,
        max_tokens: 500
      })

      const content = response.choices[0]?.message?.content
      if (!content) return null

      try {
        const analysis: AIAnalysis = JSON.parse(content)
        
        // Trigger notification if severity is high or critical
        if (analysis.severity === 'high' || analysis.severity === 'critical') {
          this.triggerAlert(logEntry, analysis, routerIp)
        }
        
        return analysis
      } catch (parseError) {
        // Try to extract JSON from markdown code blocks
        console.warn('Failed to parse AI response directly, trying to extract from markdown...')
        const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/)
        if (jsonMatch) {
          try {
            const analysis: AIAnalysis = JSON.parse(jsonMatch[1])
            
            // Trigger notification if severity is high or critical
            if (analysis.severity === 'high' || analysis.severity === 'critical') {
              this.triggerAlert(logEntry, analysis, routerIp)
            }
            
            return analysis
          } catch (extractError) {
            console.error('Failed to parse extracted JSON:', extractError)
          }
        }
        
        console.error('Failed to parse AI response:', parseError)
        console.error('Raw content:', content)
        return null
      }
    } catch (error) {
      console.error('AI analysis failed:', error)
      return null
    }
  }

  private triggerAlert(logEntry: LogEntry, analysis: AIAnalysis, routerIp: string) {
    // Dispatch custom event for the UI to handle
    const alertEvent = new CustomEvent('routerAlert', {
      detail: {
        routerIp,
        logEntry,
        analysis,
        timestamp: new Date()
      }
    })
    
    window.dispatchEvent(alertEvent)
  }

  // Subscribe to log updates
  onLogUpdate(routerIp: string, callback: (log: LogEntry) => void) {
    this.logCallbacks.set(routerIp, callback)
  }

  // Get connection status
  async isConnected(routerIp: string): Promise<boolean> {
    try {
      const response = await fetch(`${this.apiBaseUrl}/api/router/${routerIp}/status`)
      if (response.ok) {
        const data = await response.json()
        return data.connected
      }
    } catch (error) {
      console.error('Failed to check connection status:', error)
    }
    
    return false
  }

  // Disconnect from router
  async disconnect(routerIp: string) {
    try {
      await fetch(`${this.apiBaseUrl}/api/router/${routerIp}/disconnect`, {
        method: 'POST'
      })
      
      // Close WebSocket connection
      if (this.wsConnection) {
        this.wsConnection.close()
        this.wsConnection = null
      }
      
      this.logCallbacks.delete(routerIp)
    } catch (error) {
      console.error('Failed to disconnect:', error)
    }
  }

  // SNMP monitoring
  async monitorViaSNMP(ip: string, community: string = 'public'): Promise<any> {
    try {
      const response = await fetch(`${this.apiBaseUrl}/api/router/snmp-monitor`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ip, community })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || 'SNMP monitoring failed')
      }

      return await response.json()
    } catch (error) {
      console.error('SNMP monitoring failed:', error)
      throw error
    }
  }

  // Web interface monitoring
  async monitorViaWeb(ip: string, username: string = 'admin', password: string = 'admin'): Promise<any> {
    try {
      const response = await fetch(`${this.apiBaseUrl}/api/router/web-monitor`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ip, username, password })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || 'Web monitoring failed')
      }

      return await response.json()
    } catch (error) {
      console.error('Web monitoring failed:', error)
      throw error
    }
  }

  // Real-time metrics aggregation for dashboard
  private networkMetrics = {
    connectedDevices: 0,
    bandwidthUp: null as number | null,
    bandwidthDown: null as number | null,
    latency: null as number | null,
    qualityScore: 0,
    lastUpdated: new Date()
  }

  // Update dashboard metrics from router logs
  updateDashboardMetrics(logEntry: LogEntry, routerIp: string) {
    const message = logEntry.message.toLowerCase()
    
    // Extract connected devices count
    const deviceMatch = message.match(/connected devices: (\d+)/i) ||
                       message.match(/clients?:\s*(\d+)/i) ||
                       message.match(/active users?:\s*(\d+)/i)
    if (deviceMatch) {
      this.networkMetrics.connectedDevices = parseInt(deviceMatch[1])
    }
    
    // Extract bandwidth information
    const upMatch = message.match(/upload speed:\s*(\d+(?:\.\d+)?)\s*mbps/i)
    if (upMatch) {
      this.networkMetrics.bandwidthUp = parseFloat(upMatch[1])
    }
    
    const downMatch = message.match(/download speed:\s*(\d+(?:\.\d+)?)\s*mbps/i)
    if (downMatch) {
      this.networkMetrics.bandwidthDown = parseFloat(downMatch[1])
    }
    
    // Extract latency
    const latencyMatch = message.match(/ping test:\s*.*?\((\d+)ms avg\)/i) ||
                        message.match(/latency.*?(\d+)ms/i)
    if (latencyMatch) {
      this.networkMetrics.latency = parseInt(latencyMatch[1])
    }
    
    // Extract network quality score
    const qualityMatch = message.match(/network quality:\s*\w+\s*\((\d+)\/100\)/i)
    if (qualityMatch) {
      this.networkMetrics.qualityScore = parseInt(qualityMatch[1])
    }
    
    this.networkMetrics.lastUpdated = new Date()
    
    // Dispatch custom event for dashboard update
    const metricsEvent = new CustomEvent('routerMetricsUpdate', {
      detail: {
        routerIp,
        metrics: { ...this.networkMetrics }
      }
    })
    window.dispatchEvent(metricsEvent)
  }

  // Get current dashboard metrics
  getDashboardMetrics() {
    return { ...this.networkMetrics }
  }

  // ARP scanning to get connected device count
  async scanARPDevices(): Promise<{ deviceCount: number; devices: any[] }> {
    try {
      console.log('🔍 Starting ARP scan request...')
      const response = await fetch(`${this.apiBaseUrl}/api/network/arp-scan`)
      if (!response.ok) {
        const error = await response.json()
        console.error('❌ ARP scan API error:', error)
        throw new Error(error.error || 'ARP scan failed')
      }

      const data = await response.json()
      console.log('✅ ARP scan successful:', data)
      return {
        deviceCount: data.deviceCount || 0,
        devices: data.devices || []
      }
    } catch (error) {
      console.warn('⚠️ ARP scan failed, using fallback:', error)
      // Return 0 instead of random fallback to show real state
      return {
        deviceCount: 0,
        devices: []
      }
    }
  }

  // Comprehensive network discovery
  async discoverNetwork(): Promise<any> {
    try {
      console.log('🔍 Starting comprehensive network discovery...')
      const response = await fetch(`${this.apiBaseUrl}/api/network/discover`)
      if (!response.ok) {
        const error = await response.json()
        console.error('❌ Network discovery API error:', error)
        throw new Error(error.error || 'Network discovery failed')
      }

      const data = await response.json()
      console.log('✅ Network discovery successful:', data)
      
      // Update network metrics with real data
      // Calculate quality score based on discovered devices
      let qualityScore = 85 // Base score
      if (data.activeConnections > 0) {
        qualityScore += Math.min(10, data.activeConnections * 2)
      }
      
      this.networkMetrics = {
        connectedDevices: data.activeConnections || 0,
        bandwidthUp: data.bandwidth?.up || null,
        bandwidthDown: data.bandwidth?.down || null,
        latency: data.latency || null,
        qualityScore: Math.min(95, qualityScore),
        lastUpdated: new Date()
      }

      // Dispatch metrics update event
      const metricsEvent = new CustomEvent('routerMetricsUpdate', {
        detail: {
          routerIp: 'network-discovery',
          metrics: { ...this.networkMetrics }
        }
      })
      window.dispatchEvent(metricsEvent)

      return data
    } catch (error) {
      console.warn('⚠️ Network discovery failed, using fallback:', error)
      return {
        devices: [],
        networkHealth: 0,
        latency: null,
        bandwidth: { up: null, down: null },
        activeConnections: 0,
        networkInterfaces: [],
        gatewayInfo: null
      }
    }
  }

  // Reset metrics when disconnecting
  resetDashboardMetrics() {
    this.networkMetrics = {
      connectedDevices: 0,
      bandwidthUp: null,
      bandwidthDown: null,
      latency: null,
      qualityScore: 0,
      lastUpdated: new Date()
    }
  }
}

export default new RouterService()
