import { motion } from 'framer-motion'
import {
  Activity,
  AlertTriangle,
  TrendingDown,
  Users,
  Wifi
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Progress } from '../components/ui/progress'
import { useStore } from '../store/useStore'
import MetricsChart from '../components/MetricsChart'
import NetworkTopology from '../components/NetworkTopology'
import RecentFaults from '../components/RecentFaults'
import LogViewer from '../components/LogViewer'
import SmartAnalysisPanel from '../components/SmartAnalysisPanel'
import LiveNetworkStats from '../components/LiveNetworkStats'
import ConnectedDevicesMonitor from '../components/ConnectedDevicesMonitor'
import RouterService from '../services/RouterService'
import { useState, useEffect } from 'react'

export default function Dashboard() {
  const { devices, faults, logs, aiAnalyses, isRouterConnected, connectedDevices, wifiDevices, lanDevices, connectedDeviceCount } = useStore()
  const [realMetrics, setRealMetrics] = useState(RouterService.getDashboardMetrics())

  const onlineDevices = devices.filter((d: any) => d.status === 'online').length
  const activeFaults = faults.filter((f: any) => f.status === 'active').length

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

  const [networkData, setNetworkData] = useState<any>(null)

  // Comprehensive network discovery every 60 seconds
  useEffect(() => {
    const discoverNetwork = async () => {
      try {
        console.log('🔍 Dashboard: Starting network discovery...')
        const discoveryResult = await RouterService.discoverNetwork()
        console.log(`📊 Dashboard: Network discovery result - ${discoveryResult.activeConnections} active devices`)
        setNetworkData(discoveryResult)
        
        if (discoveryResult.devices && discoveryResult.devices.length > 0) {
          console.log('📱 Dashboard: Sample devices:', discoveryResult.devices.slice(0, 3).map((d: any) => `${d.ipAddress} (${d.vendor})`))
        }
      } catch (error) {
        console.warn('⚠️ Dashboard: Network discovery failed:', error)
        // Keep existing data if discovery fails
      }
    }

    // Initial discovery
    console.log('🚀 Dashboard: Initializing network discovery...')
    discoverNetwork()

    // Set up interval for periodic discovery (every 60 seconds)
    const interval = setInterval(discoverNetwork, 60000) // 60 seconds

    return () => {
      console.log('🛑 Dashboard: Stopping network discovery...')
      clearInterval(interval)
    }
  }, [])

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  }

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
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
        <h1 className="text-3xl font-bold tracking-tight">Network Dashboard</h1>
        <p className="text-muted-foreground">
          Real-time monitoring and self-healing telecommunications system overview
        </p>
      </motion.div>

      {/* Key Metrics Cards */}
      <motion.div
        className="grid gap-4 md:grid-cols-2 lg:grid-cols-4"
        variants={itemVariants}
      >
        {isRouterConnected && (
          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Network Health</CardTitle>
              <Activity className="h-4 w-4 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-500">
                {realMetrics.qualityScore || 90.0}%
              </div>
              <p className="text-xs text-muted-foreground">
                {realMetrics.connectedDevices ? `${realMetrics.connectedDevices} connected devices` :
                 isRouterConnected ? 'Device count unavailable (router interface not accessible)' :
                 `${onlineDevices} of ${devices.length} devices online`}
              </p>
              <Progress value={realMetrics.qualityScore || 90} className="mt-2" />
            </CardContent>
          </Card>
        )}

        <Card className="hover:shadow-lg transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Connected Devices</CardTitle>
            <Users className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-500">
              {realMetrics.connectedDevices || connectedDeviceCount || networkData?.activeConnections || '--'}
            </div>
            <p className="text-xs text-muted-foreground">
              {realMetrics.connectedDevices ? `${realMetrics.connectedDevices} devices online` :
               connectedDeviceCount > 0 ? `${connectedDeviceCount} online devices` :
               networkData?.activeConnections ? `Network discovery: ${networkData.activeConnections} active` :
               'Scanning network devices...'}
            </p>
            {connectedDevices.length > 0 && (
              <p className="text-xs text-muted-foreground mt-1">
                Total: {connectedDevices.length} devices (WiFi: {wifiDevices}, LAN: {lanDevices})
              </p>
            )}
            {realMetrics.bandwidthUp && realMetrics.bandwidthDown && (
              <div className="mt-2 text-xs text-muted-foreground">
                ↑ {realMetrics.bandwidthUp} Mbps ↓ {realMetrics.bandwidthDown} Mbps
              </div>
            )}
          </CardContent>
        </Card>

        {isRouterConnected && (
          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Network Latency</CardTitle>
              <Wifi className="h-4 w-4 text-yellow-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-yellow-500">
                {realMetrics.latency ? `${realMetrics.latency}ms` : 'N/A'}
              </div>
              <p className="text-xs text-muted-foreground">
                {realMetrics.latency ? 'Average response time' : 'Latency data not available'}
              </p>
              {realMetrics.latency && (
                <div className="flex items-center mt-2">
                  <TrendingDown className="h-3 w-3 text-green-500 mr-1" />
                  <span className="text-xs text-green-500">
                    {realMetrics.latency < 100 ? 'Excellent' : 'Monitoring'}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card className="hover:shadow-lg transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Faults</CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-500">{activeFaults}</div>
            <p className="text-xs text-muted-foreground">
              Requiring immediate attention
            </p>
            <div className="flex space-x-1 mt-2">
              {activeFaults > 0 && (
                <Badge variant="destructive" className="animate-pulse">
                  Critical: {faults.filter(f => f.status === 'active' && f.severity === 'critical').length}
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Live Network Statistics */}
      <LiveNetworkStats />

      {/* Performance Metrics */}
      <motion.div 
        className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
        variants={itemVariants}
      >
        <Card className="col-span-2">
          <CardHeader>
            <CardTitle>Performance Trends</CardTitle>
            <CardDescription>
              MTTD, MTTL, and MTTR improvements over time
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MetricsChart />
          </CardContent>
        </Card>

        <div className="space-y-6">
          <ConnectedDevicesMonitor />
          <SmartAnalysisPanel />
        </div>
      </motion.div>

      {/* Network Overview */}
      <motion.div 
        className="grid gap-6 lg:grid-cols-3"
        variants={itemVariants}
      >
        <Card className="col-span-2">
          <CardHeader>
            <CardTitle>Network Topology</CardTitle>
            <CardDescription>
              Real-time network status and device health
            </CardDescription>
          </CardHeader>
          <CardContent>
            <NetworkTopology />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Faults</CardTitle>
            <CardDescription>Latest network incidents</CardDescription>
          </CardHeader>
          <CardContent>
            <RecentFaults />
          </CardContent>
        </Card>
      </motion.div>

      {/* Real-time Logs */}
      <motion.div 
        className="h-96"
        variants={itemVariants}
      >
        <LogViewer 
          logs={logs}
          aiAnalyses={aiAnalyses}
          isConnected={isRouterConnected}
        />
      </motion.div>
    </motion.div>
  )
}
