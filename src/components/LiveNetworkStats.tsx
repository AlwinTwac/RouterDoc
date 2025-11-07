import { motion } from 'framer-motion'
import { Activity, Wifi, TrendingUp, Server, Users, Zap } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Progress } from '../components/ui/progress'
import { useStore } from '../store/useStore'
import RouterService from '../services/RouterService'
import { useState, useEffect } from 'react'

export default function LiveNetworkStats() {
  const { faults, isRouterConnected, connectionStartTime, setConnectionStartTime } = useStore()
  const [realMetrics, setRealMetrics] = useState(RouterService.getDashboardMetrics())
  const [uptime, setUptime] = useState(0)
  const [networkData, setNetworkData] = useState<any>(null)

  // Listen for router metrics updates
  useEffect(() => {
    const handleMetricsUpdate = (event: CustomEvent) => {
      const { metrics: updatedMetrics } = event.detail
      setRealMetrics(updatedMetrics)
    }

    window.addEventListener('routerMetricsUpdate', handleMetricsUpdate as EventListener)

    return () => {
      window.removeEventListener('routerMetricsUpdate', handleMetricsUpdate as EventListener)
    }
  }, [])

  // Initialize connection start time when router connects - RESET on each connection
  useEffect(() => {
    if (isRouterConnected && !connectionStartTime) {
      console.log('🕐 Router connected - Starting NEW session timer')
      setConnectionStartTime(Date.now())
    } else if (!isRouterConnected) {
      console.log('🕐 Router disconnected - Resetting session timer')
      setConnectionStartTime(null)
      setUptime(0)
    }
  }, [isRouterConnected, setConnectionStartTime])

  // Update uptime counter every second
  useEffect(() => {
    if (isRouterConnected && connectionStartTime) {
      const interval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - connectionStartTime) / 1000)
        setUptime(elapsed)
      }, 1000)
      return () => clearInterval(interval)
    }
  }, [isRouterConnected, connectionStartTime])

  // Comprehensive network discovery every 60 seconds when not connected to router
  useEffect(() => {
    if (!isRouterConnected) {
      const discoverNetwork = async () => {
        try {
          console.log('🔍 LiveStats: Starting network discovery...')
          const discoveryResult = await RouterService.discoverNetwork()
          console.log(`📊 LiveStats: Network discovery result - ${discoveryResult.activeConnections} active devices`)
          setNetworkData(discoveryResult)
        } catch (error) {
          console.warn('⚠️ LiveStats: Network discovery failed:', error)
        }
      }

      // Initial discovery
      console.log('🚀 LiveStats: Initializing network discovery (router not connected)...')
      discoverNetwork()

      // Set up interval for periodic discovery (every 60 seconds)
      const interval = setInterval(discoverNetwork, 60000) // 60 seconds

      return () => {
        console.log('🛑 LiveStats: Stopping network discovery...')
        clearInterval(interval)
      }
    } else {
      console.log('📡 LiveStats: Router connected, using router metrics instead of network discovery')
      setNetworkData(null) // Reset network data when router is connected
    }
  }, [isRouterConnected])

  const formatUptime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  const activeFaults = faults.filter((f: any) => f.status === 'active').length
  const criticalFaults = faults.filter((f: any) => f.status === 'active' && f.severity === 'critical').length

  const networkHealth = realMetrics.qualityScore || 75
  const getHealthColor = (score: number) => {
    if (score >= 90) return 'text-green-500'
    if (score >= 70) return 'text-blue-500'
    if (score >= 50) return 'text-yellow-500'
    return 'text-red-500'
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  }

  return (
    <motion.div
      className="grid gap-4 md:grid-cols-2"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ staggerChildren: 0.1 }}
    >
      <motion.div
        className="grid gap-6 lg:grid-cols-2"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        {/* Live Network Health - Only show when connected */}
        {isRouterConnected && (
          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center space-x-2">
                <Activity className="h-4 w-4" />
                <span>Live Network Health</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold">Live</span>
                <Badge variant={networkHealth >= 80 ? "default" : "destructive"}>
                  {networkHealth >= 90 ? 'Excellent' : networkHealth >= 80 ? 'Good' : networkHealth >= 60 ? 'Fair' : 'Poor'}
                </Badge>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Overall Score</span>
                  <span className={`font-medium ${getHealthColor(networkHealth)}`}>
                    {networkHealth}/100
                  </span>
                </div>
                <Progress value={networkHealth} className="h-2" />
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="text-center">
                  <div className="text-lg font-semibold text-green-500">
                    {realMetrics.connectedDevices || '--'}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {realMetrics.connectedDevices ? 'Devices' : 
                     isRouterConnected ? 'Monitoring unavailable' : 
                     'Devices'}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-semibold text-blue-500">
                    {realMetrics.latency ? `${realMetrics.latency}ms` : '--'}
                  </div>
                  <div className="text-xs text-muted-foreground">Latency</div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Real-time Statistics */}
        <Card className="hover:shadow-lg transition-shadow">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center space-x-2">
              <TrendingUp className="h-4 w-4" />
              <span>Real-time Stats</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Uptime */}
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Server className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm">Session Uptime</span>
              </div>
              <span className="font-mono text-sm font-medium">
                {formatUptime(uptime)}
              </span>
            </div>

            {/* Bandwidth - Only show when connected */}
            {isRouterConnected && (realMetrics.bandwidthUp || realMetrics.bandwidthDown) && (
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Wifi className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">Bandwidth</span>
                {realMetrics.bandwidthUp && (
                  <div className="text-xs text-green-600">↑ {realMetrics.bandwidthUp} Mbps</div>
                )}
                {realMetrics.bandwidthDown && (
                  <div className="text-xs text-blue-600">↓ {realMetrics.bandwidthDown} Mbps</div>
                )}
              </div>
            </div>
          )}

          {/* Device Status */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">Devices</span>
            </div>
            <div className="text-right">
              <div className="text-sm font-medium text-green-500">
                {isRouterConnected ? 
                  (realMetrics.connectedDevices || 0) : 
                  (networkData?.activeConnections || 0)} online
              </div>
              {!isRouterConnected && !networkData?.activeConnections && (
                <div className="text-xs text-muted-foreground">
                  Discovering network devices...
                </div>
              )}
              {networkData?.devices && networkData.devices.length > 0 && (
                <div className="text-xs text-muted-foreground">
                  {networkData.devices.filter((d: any) => d.deviceType === 'mobile').length} mobile, {' '}
                  {networkData.devices.filter((d: any) => d.deviceType === 'computer').length} computers, {' '}
                  {networkData.devices.filter((d: any) => d.deviceType === 'iot').length} IoT devices
                </div>
              )}
            </div>
          </div>

          {/* Active Faults */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Zap className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">Active Faults</span>
            </div>
            <div className="text-right">
              <div className="text-sm font-medium">
                {activeFaults}
                {criticalFaults > 0 && (
                  <Badge variant="destructive" className="ml-2 text-xs">
                    {criticalFaults} critical
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
      </motion.div>
    </motion.div>
  )
}
