import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Search, Wifi, Cable, Circle, Clock, Activity, RefreshCw } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { useStore } from '../store/useStore'
import RouterService from '../services/RouterService'

// Format elapsed time dynamically
function formatElapsedTime(connectedSince: number | null): string {
  if (!connectedSince) return '--'
  
  const now = Date.now()
  const elapsed = now - connectedSince
  const seconds = Math.floor(elapsed / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)
  
  if (days > 0) return `${days}d ${hours % 24}h`
  if (hours > 0) return `${hours}h ${minutes % 60}m`
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`
  return `${seconds}s`
}

export default function ConnectedDevices() {
  const { connectedDevices, wifiDevices, lanDevices } = useStore()
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState<'all' | 'WiFi' | 'Ethernet'>('all')
  const [filterStatus, setFilterStatus] = useState<'all' | 'online' | 'offline'>('all')
  const [isRefreshing, setIsRefreshing] = useState(false)

  // Update component every second for dynamic connected time
  const [, setUpdateTrigger] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => {
      setUpdateTrigger(prev => prev + 1)
    }, 1000)
    
    return () => clearInterval(timer)
  }, [])

  // Debug: Log store state changes
  useEffect(() => {
    console.log('🔍 ConnectedDevices Store State:', {
      connectedDevicesCount: connectedDevices.length,
      connectedDevices,
      wifiDevices,
      lanDevices
    })
  }, [connectedDevices, wifiDevices, lanDevices])

  // Refresh device data from backend
  const handleRefresh = async () => {
    setIsRefreshing(true)
    try {
      // Get router IP from local storage or state
      const routerIp = localStorage.getItem('connectedRouterIp')
      if (routerIp) {
        await RouterService.fetchDeviceData(routerIp)
        console.log('✅ Device data refreshed')
      }
    } catch (error) {
      console.error('Failed to refresh device data:', error)
    } finally {
      setIsRefreshing(false)
    }
  }

  const filteredDevices = connectedDevices.filter(device => {
    const matchesSearch = 
      device.hostname.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (device.ip && device.ip.includes(searchTerm)) ||
      (device.mac && device.mac.toLowerCase().includes(searchTerm.toLowerCase()))
    
    const matchesType = filterType === 'all' || device.connectionType === filterType
    const matchesStatus = filterStatus === 'all' || device.status === filterStatus
    
    return matchesSearch && matchesType && matchesStatus
  })

  const onlineDevices = connectedDevices.filter(d => d.status === 'online').length
  const offlineDevices = connectedDevices.filter(d => d.status === 'offline').length

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.03
      }
    }
  }

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0 }
  }

  return (
    <motion.div
      className="space-y-6"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* Header */}
      <motion.div variants={itemVariants}>
        <h1 className="text-3xl font-bold tracking-tight">Connected Devices</h1>
        <p className="text-muted-foreground">
          Monitor all devices connected to your router
        </p>
      </motion.div>

      {/* Stats Cards */}
      <motion.div className="grid gap-4 md:grid-cols-4" variants={containerVariants}>
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Devices</CardDescription>
              <CardTitle className="text-3xl">{connectedDevices.length}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs text-muted-foreground">
                {onlineDevices} online, {offlineDevices} offline
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>WiFi Devices</CardDescription>
              <CardTitle className="text-3xl flex items-center gap-2">
                <Wifi className="h-6 w-6 text-blue-500" />
                {wifiDevices}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs text-muted-foreground">
                Wireless connections
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>LAN Devices</CardDescription>
              <CardTitle className="text-3xl flex items-center gap-2">
                <Cable className="h-6 w-6 text-green-500" />
                {lanDevices}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs text-muted-foreground">
                Wired connections
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Active Now</CardDescription>
              <CardTitle className="text-3xl flex items-center gap-2">
                <Activity className="h-6 w-6 text-emerald-500" />
                {onlineDevices}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs text-muted-foreground">
                Currently connected
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>

      {/* Filters */}
      <motion.div 
        className="flex flex-col sm:flex-row gap-4"
        variants={itemVariants}
      >
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by hostname, IP, or MAC address..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 pr-4 py-2 w-full rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
          />
        </div>
        
        <div className="flex gap-2 flex-wrap">
          <Button
            variant={filterType === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterType('all')}
          >
            All
          </Button>
          <Button
            variant={filterType === 'WiFi' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterType('WiFi')}
          >
            <Wifi className="h-4 w-4 mr-1" />
            WiFi
          </Button>
          <Button
            variant={filterType === 'Ethernet' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterType('Ethernet')}
          >
            <Cable className="h-4 w-4 mr-1" />
            LAN
          </Button>
          <div className="w-px bg-border mx-1" />
          <Button
            variant={filterStatus === 'online' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus(filterStatus === 'online' ? 'all' : 'online')}
          >
            Online ({onlineDevices})
          </Button>
          <Button
            variant={filterStatus === 'offline' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus(filterStatus === 'offline' ? 'all' : 'offline')}
          >
            Offline ({offlineDevices})
          </Button>
        </div>
      </motion.div>

      {/* Device Table */}
      <motion.div variants={itemVariants}>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Device List</CardTitle>
              <CardDescription>
                Showing {filteredDevices.length} of {connectedDevices.length} devices
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="ml-auto"
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border text-left text-sm font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 pr-4">Device Name</th>
                    <th className="pb-3 pr-4">IP Address</th>
                    <th className="pb-3 pr-4">MAC Address</th>
                    <th className="pb-3 pr-4">Type</th>
                    <th className="pb-3 pr-4">Connected Time</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {filteredDevices.map((device, index) => (
                    <motion.tr
                      key={`${device.mac}-${index}`}
                      className="border-b border-border hover:bg-muted/50 transition-colors"
                      variants={itemVariants}
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <Circle 
                            className={`h-2 w-2 ${
                              device.status === 'online' 
                                ? 'fill-emerald-500 text-emerald-500' 
                                : 'fill-gray-400 text-gray-400'
                            }`} 
                          />
                          <Badge 
                            variant={device.status === 'online' ? 'success' : 'secondary'}
                            className="text-xs"
                          >
                            {device.status}
                          </Badge>
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-medium">
                        {device.hostname || 'Unknown Device'}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">
                        {device.ip || '-'}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">
                        {device.mac || '-'}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge 
                          variant="outline" 
                          className={device.connectionType === 'WiFi' ? 'text-blue-600' : 'text-green-600'}
                        >
                          {device.connectionType === 'WiFi' ? (
                            <><Wifi className="h-3 w-3 mr-1" /> WiFi</>
                          ) : (
                            <><Cable className="h-3 w-3 mr-1" /> Ethernet</>
                          )}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-1 text-muted-foreground">
                          {device.connectedSince && device.status === 'online' ? (
                            <>
                              <Clock className="h-3 w-3" />
                              <span>{formatElapsedTime(device.connectedSince)}</span>
                            </>
                          ) : device.connectedTime && device.connectedTime !== '--' ? (
                            <>
                              <Clock className="h-3 w-3" />
                              <span>{device.connectedTime}</span>
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">Not Available</span>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>

              {filteredDevices.length === 0 && (
                <div className="text-center py-12 text-muted-foreground">
                  <Activity className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="text-lg font-medium">No devices found</p>
                  <p className="text-sm">Try adjusting your search or filter criteria</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  )
}
