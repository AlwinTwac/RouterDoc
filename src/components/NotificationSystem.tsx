import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { AlertTriangle, CheckCircle, Info, X, Bell, Wifi, WifiOff } from 'lucide-react'
import { Card } from './ui/card'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { useStore } from '../store/useStore'
import { formatDistanceToNow } from 'date-fns'

interface Notification {
  id: string
  type: 'success' | 'warning' | 'error' | 'info'
  title: string
  message: string
  timestamp: Date
  read: boolean
  actionable?: boolean
}

export default function NotificationSystem() {
  const { faults, deviceEvents } = useStore()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [showPanel, setShowPanel] = useState(false)

  useEffect(() => {
    // Generate notifications based on faults and device events
    const newNotifications: Notification[] = []

    // Device connection events (most recent 5 unread)
    const recentDeviceEvents = deviceEvents
      .filter(e => !e.read)
      .slice(-5)
      .reverse()
    
    recentDeviceEvents.forEach(event => {
      const isConnection = event.eventType === 'connected'
      newNotifications.push({
        id: event.id,
        type: isConnection ? 'success' : 'warning',
        title: isConnection ? 'Device Connected' : 'Device Disconnected',
        message: `${Math.abs(event.change)} device${Math.abs(event.change) > 1 ? 's' : ''} ${event.eventType} (${event.previousCount} → ${event.deviceCount})`,
        timestamp: new Date(event.timestamp),
        read: event.read,
        actionable: false
      })
    })

    // Critical faults
    const criticalFaults = faults.filter(f => f.severity === 'critical' && f.status === 'active')
    criticalFaults.forEach(fault => {
      newNotifications.push({
        id: `critical-${fault.id}`,
        type: 'error',
        title: 'Critical Fault Detected',
        message: `${fault.deviceName}: ${fault.description}`,
        timestamp: new Date(fault.detectedAt),
        read: false,
        actionable: true
      })
    })

    // Auto-resolved faults
    const autoResolved = faults.filter(f => f.automatedFix && f.status === 'resolved')
      .slice(0, 3) // Latest 3
    autoResolved.forEach(fault => {
      newNotifications.push({
        id: `resolved-${fault.id}`,
        type: 'success',
        title: 'Fault Auto-Resolved',
        message: `${fault.deviceName} issue resolved automatically`,
        timestamp: fault.resolvedAt || new Date(),
        read: false
      })
    })

    // System status updates
    if (faults.filter(f => f.status === 'active').length === 0 && deviceEvents.length === 0) {
      newNotifications.push({
        id: 'system-status',
        type: 'info',
        title: 'System Health Check',
        message: 'All monitoring systems operational',
        timestamp: new Date(Date.now() - 5 * 60 * 1000), // 5 minutes ago
        read: false
      })
    }

    setNotifications(newNotifications.sort((a, b) => 
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    ))
  }, [faults, deviceEvents])

  const getIcon = (type: string, title?: string) => {
    // Special icons for device events
    if (title?.includes('Device Connected')) return Wifi
    if (title?.includes('Device Disconnected')) return WifiOff
    
    switch (type) {
      case 'success':
        return CheckCircle
      case 'warning':
        return AlertTriangle
      case 'error':
        return AlertTriangle
      default:
        return Info
    }
  }

  const getColor = (type: string) => {
    switch (type) {
      case 'success':
        return 'text-green-500'
      case 'warning':
        return 'text-yellow-500'
      case 'error':
        return 'text-red-500'
      default:
        return 'text-blue-500'
    }
  }

  const markAsRead = (id: string) => {
    setNotifications(prev => 
      prev.map(n => n.id === id ? { ...n, read: true } : n)
    )
  }

  const unreadCount = notifications.filter(n => !n.read).length

  return (
    <>
      {/* Notification Bell */}
      <div className="relative">
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={() => setShowPanel(!showPanel)}
          className="relative"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-5 w-5 rounded-full p-0 flex items-center justify-center text-xs"
            >
              {unreadCount}
            </Badge>
          )}
        </Button>
      </div>

      {/* Notification Panel */}
      <AnimatePresence>
        {showPanel && (
          <motion.div
            className="absolute top-16 right-0 z-50 w-96 max-h-96 overflow-hidden"
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.2 }}
          >
            <Card className="shadow-lg border">
              <div className="p-4 border-b">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">Notifications</h3>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowPanel(false)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              
              <div className="max-h-80 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="p-4 text-center text-muted-foreground">
                    <Bell className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>No notifications</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {notifications.map((notification, index) => {
                      const Icon = getIcon(notification.type, notification.title)
                      return (
                        <motion.div
                          key={notification.id}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 20 }}
                          transition={{ duration: 0.2, delay: index * 0.05 }}
                          className={`p-3 border-b last:border-b-0 cursor-pointer hover:bg-accent/50 transition-colors ${
                            !notification.read ? 'bg-accent/20' : ''
                          }`}
                          onClick={() => markAsRead(notification.id)}
                          whileHover={{ x: 2 }}
                        >
                          <div className="flex items-start space-x-3">
                            <Icon className={`h-4 w-4 mt-0.5 ${getColor(notification.type)}`} />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between">
                                <p className="text-sm font-medium truncate">
                                  {notification.title}
                                </p>
                                {!notification.read && (
                                  <div className="h-2 w-2 bg-blue-500 rounded-full ml-2 animate-pulse" />
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                {notification.message}
                              </p>
                              <p className="text-xs text-muted-foreground mt-1">
                                {formatDistanceToNow(notification.timestamp, { addSuffix: true })}
                              </p>
                            </div>
                          </div>
                        </motion.div>
                      )
                    })}
                  </div>
                )}
              </div>
              
              {notifications.length > 0 && (
                <div className="p-3 border-t bg-muted/20">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="w-full"
                    onClick={() => setNotifications(prev => 
                      prev.map(n => ({ ...n, read: true }))
                    )}
                  >
                    Mark all as read
                  </Button>
                </div>
              )}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Click outside to close */}
      {showPanel && (
        <div 
          className="fixed inset-0 z-40" 
          onClick={() => setShowPanel(false)}
        />
      )}
    </>
  )
}
