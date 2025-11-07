import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Users, TrendingUp, TrendingDown, Activity, Wifi, WifiOff } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card'
import { Badge } from './ui/badge'
import { useStore } from '../store/useStore'
import RouterService from '../services/RouterService'
import { formatDistanceToNow } from 'date-fns'

interface DeviceEventData {
  eventType: 'connected' | 'disconnected'
  deviceCount: number
  previousCount: number
  change: number
  timestamp: Date
  routerIp?: string
}

export default function ConnectedDevicesMonitor() {
  const { 
    connectedDeviceCount, 
    addDeviceEvent, 
    deviceEvents,
    isRouterConnected,
    setConnectedDeviceCount
  } = useStore()
  
  const [recentEvents, setRecentEvents] = useState<DeviceEventData[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Listen for device events from WebSocket
    const handleDeviceEvent = (event: CustomEvent) => {
      const { event: deviceEvent, routerIp } = event.detail
      
      const eventData: DeviceEventData = {
        eventType: deviceEvent.eventType,
        deviceCount: deviceEvent.deviceCount,
        previousCount: deviceEvent.previousCount,
        change: deviceEvent.change,
        timestamp: new Date(deviceEvent.timestamp),
        routerIp
      }

      // Add to store
      addDeviceEvent({
        id: `${Date.now()}-${Math.random()}`,
        ...eventData,
        read: false
      })

      // Add to recent events
      setRecentEvents(prev => [eventData, ...prev].slice(0, 5))
      setIsLoading(false)
    }

    // Listen for metrics updates (includes device count)
    const handleMetricsUpdate = (event: CustomEvent) => {
      const { metrics } = event.detail
      if (metrics?.connectedDevices !== undefined && metrics.connectedDevices !== null) {
        console.log('📊 ConnectedDevicesMonitor received metrics update:', metrics.connectedDevices)
        setConnectedDeviceCount(metrics.connectedDevices)
        setIsLoading(false)
      }
    }

    // Listen for WebSocket device events
    window.addEventListener('deviceEvent' as any, handleDeviceEvent as EventListener)
    window.addEventListener('routerMetricsUpdate' as any, handleMetricsUpdate as EventListener)

    // Set initial loading state based on router connection
    if (isRouterConnected) {
      setIsLoading(false)
    }

    return () => {
      window.removeEventListener('deviceEvent' as any, handleDeviceEvent as EventListener)
      window.removeEventListener('routerMetricsUpdate' as any, handleMetricsUpdate as EventListener)
    }
  }, [addDeviceEvent, isRouterConnected, setConnectedDeviceCount])

  // Listen for device-event messages from RouterService WebSocket
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data)
        if (data.type === 'device-event') {
          const customEvent = new CustomEvent('deviceEvent', {
            detail: {
              event: data.event,
              routerIp: data.routerIp
            }
          })
          window.dispatchEvent(customEvent)
        }
      } catch (error) {
        // Ignore parse errors
      }
    }

    // Note: WebSocket is managed by RouterService, we just listen to messages
    // This is a backup listener in case the RouterService doesn't dispatch custom events
    return () => {}
  }, [])

  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.3 }
    }
  }

  const getEventIcon = (eventType: string) => {
    return eventType === 'connected' ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />
  }

  const getEventColor = (eventType: string) => {
    return eventType === 'connected' ? 'text-green-500' : 'text-orange-500'
  }

  const getTrendIcon = (change: number) => {
    return change > 0 ? 
      <TrendingUp className="h-4 w-4 text-green-500" /> : 
      <TrendingDown className="h-4 w-4 text-orange-500" />
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <Card className="hover:shadow-lg transition-shadow">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <div>
            <CardTitle className="text-base font-medium">Connected Devices</CardTitle>
            <CardDescription className="text-xs mt-1">
              Real-time device monitoring
            </CardDescription>
          </div>
          <Activity className="h-5 w-5 text-blue-500 animate-pulse" />
        </CardHeader>
        <CardContent>
          {/* Current Device Count */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-3">
              <Users className="h-8 w-8 text-blue-500" />
              <div>
                <div className="text-3xl font-bold text-blue-500">
                  {isLoading ? (
                    <span className="animate-pulse">--</span>
                  ) : (
                    connectedDeviceCount || 0
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {isRouterConnected ? 'Currently online' : 'Waiting for connection...'}
                </p>
              </div>
            </div>
            {isRouterConnected && (
              <Badge variant="outline" className="bg-green-500/10 text-green-500 border-green-500/20">
                <div className="h-2 w-2 bg-green-500 rounded-full animate-pulse mr-1" />
                Live
              </Badge>
            )}
          </div>

          {/* Recent Events */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium">Recent Activity</h4>
              {recentEvents.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  Last {recentEvents.length} events
                </span>
              )}
            </div>

            <AnimatePresence mode="popLayout">
              {recentEvents.length === 0 ? (
                <motion.div
                  key="no-events"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-center py-4 text-sm text-muted-foreground"
                >
                  {isRouterConnected ? (
                    <>
                      <Activity className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p>Monitoring for device changes...</p>
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p>Connect to a router to start monitoring</p>
                    </>
                  )}
                </motion.div>
              ) : (
                recentEvents.map((event, index) => (
                  <motion.div
                    key={`${event.timestamp.getTime()}-${index}`}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ duration: 0.2, delay: index * 0.05 }}
                    className="flex items-center justify-between p-2 rounded-lg bg-accent/50 hover:bg-accent transition-colors"
                  >
                    <div className="flex items-center space-x-2">
                      <div className={getEventColor(event.eventType)}>
                        {getEventIcon(event.eventType)}
                      </div>
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">
                          {event.eventType === 'connected' ? 'Device Connected' : 'Device Disconnected'}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatDistanceToNow(event.timestamp, { addSuffix: true })}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      {getTrendIcon(event.change)}
                      <Badge 
                        variant="outline" 
                        className={event.change > 0 ? 'border-green-500/30 text-green-500' : 'border-orange-500/30 text-orange-500'}
                      >
                        {event.change > 0 ? '+' : ''}{event.change}
                      </Badge>
                    </div>
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>

          {/* Statistics */}
          {recentEvents.length > 0 && (
            <div className="mt-4 pt-4 border-t grid grid-cols-2 gap-4">
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Peak</p>
                <p className="text-lg font-semibold text-green-500">
                  {Math.max(...recentEvents.map(e => e.deviceCount))}
                </p>
              </div>
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Changes</p>
                <p className="text-lg font-semibold text-blue-500">
                  {recentEvents.length}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  )
}
