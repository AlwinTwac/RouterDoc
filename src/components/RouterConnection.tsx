import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Wifi, 
  WifiOff, 
  Search, 
  Eye, 
  EyeOff, 
  AlertCircle,
  CheckCircle,
  Loader2,
  Router as RouterIcon,
  Zap
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { useStore } from '../store/useStore'
import RouterService, { RouterCredentials, RouterInfo, LogEntry } from '../services/RouterService'

interface RouterConnectionProps {
  onConnectionSuccess?: (routerInfo: RouterInfo) => void
  onLogReceived?: (log: LogEntry) => void
}

export default function RouterConnection({ onConnectionSuccess, onLogReceived }: RouterConnectionProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [isScanning, setIsScanning] = useState(false)
  const [isConnecting, setIsConnecting] = useState(false)
  const [detectedRouters, setDetectedRouters] = useState<string[]>([])
  const [showPassword, setShowPassword] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [isTestingConnectivity, setIsTestingConnectivity] = useState(false)
  const [connectivityResult, setConnectivityResult] = useState<any>(null)
  const [connectedRouter, setConnectedRouter] = useState<RouterInfo | null>(null)
  const [credentials, setCredentials] = useState<RouterCredentials>({
    ip: '',
    username: 'root',
    password: '',
    enablePassword: '',
    port: 80,
    protocol: 'web' // Changed to web since it's the most universal
  })
  const [isHuaweiProtocol, setIsHuaweiProtocol] = useState(false)

  const { addFault, addRouterDevice, updateDevice, addLog, setIsRouterConnected } = useStore()

  useEffect(() => {
    // Listen for router alerts
    const handleRouterAlert = (event: CustomEvent) => {
      const { routerIp, logEntry, analysis } = event.detail
      
      // Create fault entry from AI analysis
      if (analysis.severity === 'high' || analysis.severity === 'critical') {
        const fault = {
          id: `fault-${Date.now()}`,
          deviceId: routerIp,
          deviceName: connectedRouter?.hostname || routerIp,
          type: analysis.category as any,
          severity: analysis.severity as any,
          status: 'active' as const,
          description: analysis.summary,
          detectedAt: new Date(),
          mttd: 30, // Real-time detection
          mttl: 60, // AI analysis time
          remediationSteps: analysis.recommendations,
          automatedFix: false
        }
        
        addFault(fault)
      }

      // Call callback if provided
      if (onLogReceived) {
        onLogReceived(logEntry)
      }
    }

    window.addEventListener('routerAlert', handleRouterAlert as EventListener)
    return () => {
      window.removeEventListener('routerAlert', handleRouterAlert as EventListener)
    }
  }, [addFault, connectedRouter, onLogReceived])

  const scanForRouters = async () => {
    console.log('Starting router scan...')
    setIsScanning(true)
    try {
      const apiUrl = `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001'}/api/network-scan`
      console.log('Fetching from:', apiUrl)

      const response = await fetch(apiUrl)
      console.log('Response status:', response.status)

      const data = await response.json()
      console.log('Raw response data:', data)
      console.log('Routers found:', data.routers)

      setDetectedRouters(data.routers || [])
      console.log('Set detected routers to:', data.routers || [])

      if (data.routers && data.routers.length > 0) {
        setCredentials(prev => ({ ...prev, ip: data.routers[0] }))
        console.log('Set default IP to:', data.routers[0])
      }

    } catch (error) {
      console.error('Router scan failed:', error)
      // Fallback to common IPs if scan fails
      setDetectedRouters(['192.168.1.1', '192.168.0.1', '10.0.0.1'])
    } finally {
      setIsScanning(false)
    }
  }

  const connectToRouter = async () => {
    // Subnet scan doesn't require IP address validation
    if (credentials.protocol !== 'subnet-scan' && !credentials.ip) {
      setErrorMessage('Please enter a router IP address')
      return
    }

    if (credentials.protocol !== 'snmp' && credentials.protocol !== 'web' && credentials.protocol !== 'subnet-scan' && (!credentials.username || !credentials.password)) {
      setErrorMessage('Please fill in all required fields')
      return
    }

    if (credentials.protocol === 'snmp' && !credentials.password) {
      setErrorMessage('Please enter a community string for SNMP')
      return
    }

    setIsConnecting(true)
    setConnectionStatus('connecting')
    setErrorMessage('')

    try {
      let routerInfo: RouterInfo
      
      // Handle subnet scan
      if (credentials.protocol === 'subnet-scan') {
        console.log('🔍 Starting subnet scan...')
        
        // IMPORTANT: Set up WebSocket BEFORE starting the scan
        console.log('🔌 Establishing WebSocket connection for subnet scan...')
        RouterService.setupWebSocketForSubnetScan()
        
        // Wait a moment for WebSocket to connect
        await new Promise(resolve => setTimeout(resolve, 1000))
        
        const apiUrl = `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001'}/api/network/subnet-scan`
        const response = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        })
        
        if (!response.ok) {
          throw new Error('Subnet scan failed')
        }
        
        const scanResult = await response.json()
        console.log('✅ Subnet scan completed:', scanResult)
        
        // Create a router info object from scan results
        routerInfo = {
          ip: scanResult.localIP,
          hostname: 'Subnet Scan',
          systemInfo: {
            hostname: `Subnet ${scanResult.subnet}`,
            description: `Found ${scanResult.devicesFound} devices via ping scan`,
            uptime: 'N/A',
            contact: 'Subnet Scan',
            location: scanResult.subnet
          },
          interfaces: [],
          metrics: {
            connectedDevices: scanResult.devicesFound,
            bandwidthUp: null,
            bandwidthDown: null,
            latency: null,
            qualityScore: 100
          },
          connectionType: 'subnet-scan',
          capabilities: scanResult.capabilities || ['ping-detection', 'device-discovery'],
          timestamp: scanResult.timestamp
        }
        
        setErrorMessage('')
        
        // Show success message
        alert(`Subnet Scan Complete!\n\nSubnet: ${scanResult.subnet}\nDevices Found: ${scanResult.devicesFound}\n\nDevices have been added to the Connected Devices list.`)
      }
      // Use Huawei Puppeteer scraper if selected
      else if (isHuaweiProtocol) {
        console.log('🔍 Using Huawei Puppeteer scraper')
        routerInfo = await RouterService.monitorHuaweiRouter(credentials.ip, credentials.username, credentials.password)
      } else {
        routerInfo = await RouterService.connectToRouter(credentials)
      }
      setConnectedRouter(routerInfo)
      setConnectionStatus('connected')
      
      // Set up log monitoring (skip for subnet-scan)
      if (credentials.protocol === 'subnet-scan') {
        console.log('✅ Subnet scan complete - no log monitoring needed')
      } else if (credentials.protocol === 'snmp') {
        console.log('SNMP monitoring established - log monitoring simulated')
        // For SNMP, we can simulate some basic logs
        setTimeout(() => {
          const snmpLog = {
            timestamp: new Date(),
            level: 'info' as const,
            facility: 'MONITOR',
            message: 'SNMP monitoring established - interfaces and system stats available',
            raw: `*${new Date().toISOString()}: MONITOR: SNMP monitoring established`
          }
          addLog(snmpLog)
          if (onLogReceived) {
            onLogReceived(snmpLog)
          }
        }, 1000)
      } else {
        // SSH/Telnet and Web monitoring - set up WebSocket log listeners
        console.log(`🎧 Setting up WebSocket log listener for ${credentials.ip}`)
        console.log(`🎧 onLogReceived prop available:`, !!onLogReceived)
        RouterService.onLogUpdate(credentials.ip, (log) => {
          console.log('📨 RouterConnection received log:', log.message)
          console.log('📨 Log details:', {
            level: log.level,
            facility: log.facility,
            message: log.message,
            timestamp: log.timestamp
          })
          // Add to global store
          addLog(log)
          if (onLogReceived) {
            console.log('📤 Calling onLogReceived prop')
            onLogReceived(log)
            console.log('✅ onLogReceived called successfully')
          } else {
            console.log('⚠️ onLogReceived prop is not available')
          }
        })
        console.log(`✅ WebSocket log listener setup complete for ${credentials.ip}`)
      }

      // Set router as connected in store (skip for subnet-scan as it's not a router connection)
      if (credentials.protocol !== 'subnet-scan') {
        setIsRouterConnected(true)
      }

      // Add router device to store
      addRouterDevice(credentials.ip, routerInfo)

      if (onConnectionSuccess) {
        onConnectionSuccess(routerInfo)
      }

      setIsOpen(false)
    } catch (error) {
      setConnectionStatus('error')
      setErrorMessage(error instanceof Error ? error.message : 'Connection failed')
    } finally {
      setIsConnecting(false)
    }
  }

  const disconnect = () => {
    if (connectedRouter && credentials.ip) {
      RouterService.disconnect(credentials.ip)
      RouterService.resetDashboardMetrics()
      setConnectedRouter(null)
      setConnectionStatus('idle')
      
      // Update device status
      updateDevice(credentials.ip, {
        status: 'offline',
        lastSeen: new Date()
      })
    }
  }

  const testConnectivity = async () => {
    setIsTestingConnectivity(true)
    try {
      const result = await RouterService.testConnectivity(credentials.ip)
      setConnectivityResult(result)
    } catch (error) {
      console.error('Connectivity test failed:', error)
    } finally {
      setIsTestingConnectivity(false)
    }
  }

  const getStatusIcon = () => {
    switch (connectionStatus) {
      case 'connected':
        return <Wifi className="h-5 w-5 text-green-500" />
      case 'connecting':
        return <Loader2 className="h-5 w-5 text-blue-500 animate-spin" />
      case 'error':
        return <WifiOff className="h-5 w-5 text-red-500" />
      default:
        return <WifiOff className="h-5 w-5 text-gray-500" />
    }
  }

  return (
    <>
      {/* Connection Status Button */}
      <div className="flex items-center space-x-2">
        <Button
          variant={connectionStatus === 'connected' ? 'default' : 'outline'}
          onClick={() => setIsOpen(true)}
          className="flex items-center space-x-2"
        >
          {getStatusIcon()}
          <span className="hidden sm:inline">
            {connectionStatus === 'connected' 
              ? `Connected to ${connectedRouter?.hostname}` 
              : 'Connect Router'
            }
          </span>
        </Button>
        
        {connectionStatus === 'connected' && (
          <Button variant="outline" size="sm" onClick={disconnect}>
            Disconnect
          </Button>
        )}
      </div>

      {/* Connection Modal */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="bg-background rounded-lg shadow-xl w-full max-w-md"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
            >
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <RouterIcon className="h-5 w-5" />
                    <span>Connect to Router</span>
                  </CardTitle>
                </CardHeader>
                
                <CardContent className="space-y-4">
                  {/* Auto-detect section */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-medium">Auto-detect Routers</label>
                      <div className="flex space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            try {
                              const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001'}/api/health`)
                              const data = await response.json()
                              alert(`Backend connection successful!\nStatus: ${data.status}\nConnections: ${data.connections}`)
                            } catch (error) {
                              alert(`Backend connection failed: ${error}`)
                            }
                          }}
                        >
                          Test API
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={scanForRouters}
                          disabled={isScanning}
                          className="flex items-center space-x-1"
                        >
                          {isScanning ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Search className="h-4 w-4" />
                          )}
                          <span>{isScanning ? 'Scanning...' : 'Scan'}</span>
                        </Button>
                      </div>
                    </div>
                    
                    {detectedRouters.length > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        {detectedRouters.map((ip) => (
                          <Button
                            key={ip}
                            variant={credentials.ip === ip ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setCredentials(prev => ({ ...prev, ip }))}
                            className="text-xs"
                          >
                            {ip}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Manual IP entry section */}
                  <div className="space-y-3 pt-4 border-t">
                    {credentials.protocol !== 'subnet-scan' && (
                      <div>
                        <label className="text-sm font-medium">Router IP Address</label>
                        <div className="flex space-x-2 mt-1">
                          <input
                            type="text"
                            value={credentials.ip}
                            onChange={(e) => setCredentials(prev => ({ ...prev, ip: e.target.value }))}
                            placeholder="192.168.1.1"
                            className="flex-1 px-3 py-2 border border-input rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={testConnectivity}
                            disabled={isTestingConnectivity || !credentials.ip}
                            className="flex items-center space-x-1"
                          >
                            {isTestingConnectivity ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Wifi className="h-4 w-4" />
                            )}
                            <span>Test</span>
                          </Button>
                        </div>
                      </div>
                    )}
                    
                    {credentials.protocol === 'subnet-scan' && (
                      <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-md p-4">
                        <div className="flex items-start space-x-3">
                          <Search className="h-5 w-5 text-blue-500 mt-0.5" />
                          <div className="flex-1">
                            <h4 className="text-sm font-semibold text-blue-900 dark:text-blue-100 mb-1">
                              Subnet Ping Scan
                            </h4>
                            <p className="text-xs text-blue-700 dark:text-blue-300">
                              This will ping all devices (1-254) on your local subnet and add responding devices to the device list. 
                              No credentials required. The scan will automatically detect your subnet and gateway.
                            </p>
                            <div className="mt-2 text-xs text-blue-600 dark:text-blue-400">
                              <div>• Fast and simple device discovery</div>
                              <div>• Works with any network device</div>
                              <div>• No authentication needed</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Connectivity test results */}
                    {connectivityResult && (
                      <div className="p-3 bg-muted rounded-md">
                        <div className="text-sm font-medium mb-2">Connectivity Test Results:</div>
                        <div className="space-y-1 text-xs">
                          <div className={`flex items-center space-x-2 ${connectivityResult.reachable ? 'text-green-600' : 'text-red-600'}`}>
                            <div className={`h-2 w-2 rounded-full ${connectivityResult.reachable ? 'bg-green-500' : 'bg-red-500'}`} />
                            <span>Ping: {connectivityResult.reachable ? 'Reachable' : 'Not reachable'}</span>
                          </div>
                          {connectivityResult.openPorts && connectivityResult.openPorts.length > 0 ? (
                            <div className="text-green-600">
                              Open ports: {connectivityResult.openPorts.join(', ')}
                            </div>
                          ) : (
                            <div className="text-red-600">
                              No open ports found
                            </div>
                          )}
                          {connectivityResult.suggestion && (
                            <div className="text-blue-600 mt-2">
                              💡 {connectivityResult.suggestion}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div className={credentials.protocol === 'subnet-scan' ? 'col-span-2' : ''}>
                        <label className="text-sm font-medium">Protocol</label>
                        <select
                          value={isHuaweiProtocol ? 'huawei' : credentials.protocol}
                          onChange={(e) => {
                            const value = e.target.value
                            if (value === 'huawei') {
                              setIsHuaweiProtocol(true)
                              setCredentials(prev => ({ ...prev, protocol: 'web', port: 80 }))
                            } else {
                              setIsHuaweiProtocol(false)
                              setCredentials(prev => ({ 
                                ...prev, 
                                protocol: value as 'ssh' | 'telnet' | 'snmp' | 'web' | 'subnet-scan',
                                port: value === 'ssh' ? 22 : value === 'telnet' ? 23 : value === 'snmp' ? 161 : 80
                              }))
                            }
                          }}
                          className="w-full mt-1 px-3 py-2 border border-input rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        >
                          <option value="subnet-scan">⚡ Subnet Ping Scan (Simple & Fast)</option>
                          <option value="huawei">🚀 Huawei Puppeteer (Recommended)</option>
                          <option value="web">Web Interface (Universal)</option>
                          <option value="snmp">SNMP</option>
                          <option value="ssh">SSH</option>
                          <option value="telnet">Telnet</option>
                        </select>
                      </div>
                      
                      {credentials.protocol !== 'subnet-scan' && (
                        <div>
                          <label className="text-sm font-medium">Port</label>
                          <input
                            type="number"
                            value={credentials.port}
                            onChange={(e) => setCredentials(prev => ({ ...prev, port: parseInt(e.target.value) }))}
                            className="w-full mt-1 px-3 py-2 border border-input rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                          />
                        </div>
                      )}
                    </div>

                    {!isHuaweiProtocol && credentials.protocol !== 'subnet-scan' && (
                      <div>
                        <label className="text-sm font-medium">{credentials.protocol === 'snmp' ? 'Community String' : 'Username'}</label>
                        <input
                          type="text"
                          value={credentials.username}
                          onChange={(e) => setCredentials(prev => ({ ...prev, username: e.target.value }))}
                          placeholder={credentials.protocol === 'snmp' ? 'public' : 'admin'}
                          className="w-full mt-1 px-3 py-2 border border-input rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                      </div>
                    )}

                    {isHuaweiProtocol && credentials.protocol !== 'subnet-scan' && (
                      <div>
                        <label className="text-sm font-medium">Username</label>
                        <input
                          type="text"
                          value={credentials.username}
                          onChange={(e) => setCredentials(prev => ({ ...prev, username: e.target.value }))}
                          placeholder="admin"
                          className="w-full mt-1 px-3 py-2 border border-input rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                        <p className="text-xs text-muted-foreground mt-1">Default: admin</p>
                      </div>
                    )}

                    {credentials.protocol !== 'subnet-scan' && (
                      <div>
                        <label className="text-sm font-medium">
                          {isHuaweiProtocol ? 'Password (Required)' : credentials.protocol === 'snmp' ? 'Community String' : 'Password'}
                        </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={credentials.password}
                          onChange={(e) => setCredentials(prev => ({ ...prev, password: e.target.value }))}
                          placeholder={credentials.protocol === 'snmp' ? 'public' : 'password'}
                          className="w-full mt-1 px-3 py-2 pr-10 border border-input rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                        {(credentials.protocol !== 'snmp' || isHuaweiProtocol) && (
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-2 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground"
                          >
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        )}
                      </div>
                        {isHuaweiProtocol && (
                          <p className="text-xs text-muted-foreground mt-1">Your Huawei router admin password</p>
                        )}
                      </div>
                    )}

                    {credentials.protocol !== 'snmp' && credentials.protocol !== 'web' && (
                      <div>
                        <label className="text-sm font-medium">Enable Password (Optional)</label>
                        <input
                          type="password"
                          value={credentials.enablePassword}
                          onChange={(e) => setCredentials(prev => ({ ...prev, enablePassword: e.target.value }))}
                          placeholder="For privileged mode"
                          className="w-full mt-1 px-3 py-2 border border-input rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                      </div>
                    )}
                  </div>

                  {/* Error message */}
                  {errorMessage && (
                    <div className="flex items-center space-x-2 text-red-500 text-sm">
                      <AlertCircle className="h-4 w-4" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  {/* Information badges */}
                  <div className="flex flex-col items-center space-y-2">
                    {isHuaweiProtocol && (
                      <Badge variant="default" className="flex items-center space-x-1 bg-blue-500">
                        <RouterIcon className="h-3 w-3" />
                        <span>Huawei EchoLife HG8145V5 - Puppeteer Scraping</span>
                      </Badge>
                    )}
                    <Badge variant="outline" className="flex items-center space-x-1">
                      <Zap className="h-3 w-3" />
                      <span>AI-Powered Log Analysis Enabled</span>
                    </Badge>
                  </div>

                  {/* Action buttons */}
                  <div className="flex space-x-2 pt-4">
                    <Button
                      variant="outline"
                      onClick={() => setIsOpen(false)}
                      className="flex-1"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={connectToRouter}
                      disabled={isConnecting || 
                        (credentials.protocol !== 'subnet-scan' && !credentials.ip) || 
                        (isHuaweiProtocol && !credentials.password) ||
                        (!isHuaweiProtocol && credentials.protocol !== 'snmp' && credentials.protocol !== 'web' && credentials.protocol !== 'subnet-scan' && (!credentials.username || !credentials.password)) ||
                        (!isHuaweiProtocol && credentials.protocol === 'snmp' && !credentials.password)}
                      className="flex-1 flex items-center space-x-2"
                    >
                      {isConnecting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle className="h-4 w-4" />
                      )}
                      <span>{isConnecting ? 'Connecting...' : 'Connect'}</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
