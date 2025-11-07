import { motion, AnimatePresence } from 'framer-motion'
import { X, Wifi, Monitor, Smartphone, Tablet, Globe, Clock, Signal, Power, Shield, ShieldOff, Activity } from 'lucide-react'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card'
import type { ConnectedDevice } from '../store/useStore'

interface DeviceDetailsModalProps {
  device: ConnectedDevice | null
  isOpen: boolean
  onClose: () => void
}

export default function DeviceDetailsModal({ device, isOpen, onClose }: DeviceDetailsModalProps) {
  if (!device) return null

  const getDeviceIcon = (hostname: string, connectionType: string) => {
    const name = hostname.toLowerCase()
    if (name.includes('desktop') || name.includes('pc')) return Monitor
    if (name.includes('phone') || name.includes('android') || name.includes('iphone')) return Smartphone
    if (name.includes('tablet') || name.includes('ipad')) return Tablet
    if (name.includes('laptop') || name.includes('macbook')) return Monitor
    return connectionType === 'WiFi' ? Wifi : Globe
  }

  const handleDisconnect = async () => {
    console.log(`Disconnecting device: ${device.hostname} (${device.mac})`)
    // TODO: Implement actual disconnect logic via API
    alert(`Disconnecting ${device.hostname}...`)
  }

  const handleBlock = async () => {
    console.log(`Blocking device: ${device.hostname} (${device.mac})`)
    // TODO: Implement actual block logic via API
    alert(`Blocking ${device.hostname}...`)
  }

  const handleUnblock = async () => {
    console.log(`Unblocking device: ${device.hostname} (${device.mac})`)
    // TODO: Implement actual unblock logic via API
    alert(`Unblocking ${device.hostname}...`)
  }

  const Icon = getDeviceIcon(device.hostname, device.connectionType)
  const isOnline = device.status === 'online'

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40"
            onClick={onClose}
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onClick={onClose}
          >
            <Card 
              className="w-full max-w-2xl max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <CardHeader className="relative">
                <Button
                  variant="ghost"
                  size="sm"
                  className="absolute top-4 right-4 h-8 w-8 p-0"
                  onClick={onClose}
                >
                  <X className="h-4 w-4" />
                </Button>

                <div className="flex items-start space-x-4">
                  <div className={`w-16 h-16 ${isOnline ? 'bg-primary/10' : 'bg-muted'} border-2 ${device.connectionType === 'WiFi' ? 'border-blue-500/60' : 'border-green-500/60'} rounded-lg flex items-center justify-center`}>
                    <Icon className={`w-8 h-8 ${isOnline ? 'text-primary' : 'text-muted-foreground'}`} />
                  </div>
                  <div className="flex-1">
                    <CardTitle className="text-2xl">{device.hostname || 'Unknown Device'}</CardTitle>
                    <CardDescription className="flex items-center space-x-2 mt-2">
                      <Badge variant={isOnline ? 'default' : 'secondary'}>
                        {isOnline ? '🟢 Online' : '⚫ Offline'}
                      </Badge>
                      <Badge variant={device.connectionType === 'WiFi' ? 'default' : 'outline'}>
                        {device.connectionType === 'WiFi' ? '📶 WiFi' : '🔌 Ethernet'}
                      </Badge>
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Device Information */}
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase">Device Information</h3>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* IP Address */}
                    <div className="flex items-center space-x-3 p-3 bg-muted/50 rounded-lg">
                      <Globe className="h-5 w-5 text-muted-foreground" />
                      <div>
                        <div className="text-xs text-muted-foreground">IP Address</div>
                        <div className="font-mono font-medium">{device.ip || 'N/A'}</div>
                      </div>
                    </div>

                    {/* MAC Address */}
                    <div className="flex items-center space-x-3 p-3 bg-muted/50 rounded-lg">
                      <Activity className="h-5 w-5 text-muted-foreground" />
                      <div>
                        <div className="text-xs text-muted-foreground">MAC Address</div>
                        <div className="font-mono font-medium text-sm">{device.mac || 'N/A'}</div>
                      </div>
                    </div>

                    {/* Connection Type */}
                    <div className="flex items-center space-x-3 p-3 bg-muted/50 rounded-lg">
                      {device.connectionType === 'WiFi' ? (
                        <Wifi className="h-5 w-5 text-muted-foreground" />
                      ) : (
                        <Globe className="h-5 w-5 text-muted-foreground" />
                      )}
                      <div>
                        <div className="text-xs text-muted-foreground">Connection Type</div>
                        <div className="font-medium">{device.connectionType}</div>
                      </div>
                    </div>

                    {/* Connected Time */}
                    {isOnline && device.connectedTime && (
                      <div className="flex items-center space-x-3 p-3 bg-muted/50 rounded-lg">
                        <Clock className="h-5 w-5 text-muted-foreground" />
                        <div>
                          <div className="text-xs text-muted-foreground">Connected For</div>
                          <div className="font-medium">{device.connectedTime}</div>
                        </div>
                      </div>
                    )}

                    {/* Signal Strength */}
                    {device.connectionType === 'WiFi' && device.signalStrength && (
                      <div className="flex items-center space-x-3 p-3 bg-muted/50 rounded-lg">
                        <Signal className="h-5 w-5 text-muted-foreground" />
                        <div>
                          <div className="text-xs text-muted-foreground">Signal Strength</div>
                          <div className="font-medium">{device.signalStrength}</div>
                        </div>
                      </div>
                    )}

                    {/* Bandwidth */}
                    {device.bandwidth && (
                      <div className="flex items-center space-x-3 p-3 bg-muted/50 rounded-lg">
                        <Activity className="h-5 w-5 text-muted-foreground" />
                        <div>
                          <div className="text-xs text-muted-foreground">Bandwidth Usage</div>
                          <div className="font-medium">{device.bandwidth}</div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="h-px bg-border w-full" />

                {/* Connection Details */}
                {isOnline && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase">Connection Details</h3>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">Status:</span>
                        <span className="ml-2 font-medium text-green-500">Connected</span>
                      </div>
                      {device.speed && (
                        <div>
                          <span className="text-muted-foreground">Speed:</span>
                          <span className="ml-2 font-medium">{device.speed}</span>
                        </div>
                      )}
                      {device.connectedSince && (
                        <div className="col-span-2">
                          <span className="text-muted-foreground">Connected Since:</span>
                          <span className="ml-2 font-medium">
                            {new Date(device.connectedSince).toLocaleString()}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="h-px bg-border w-full" />

                {/* Actions */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase">Device Actions</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {isOnline && (
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={handleDisconnect}
                      >
                        <Power className="h-4 w-4 mr-2" />
                        Disconnect
                      </Button>
                    )}
                    
                    <Button
                      variant="outline"
                      className="w-full border-red-500/50 text-red-500 hover:bg-red-500/10"
                      onClick={handleBlock}
                    >
                      <Shield className="h-4 w-4 mr-2" />
                      Block Device
                    </Button>

                    <Button
                      variant="outline"
                      className="w-full border-green-500/50 text-green-500 hover:bg-green-500/10"
                      onClick={handleUnblock}
                    >
                      <ShieldOff className="h-4 w-4 mr-2" />
                      Unblock Device
                    </Button>
                  </div>
                </div>

                {/* Info Notice */}
                <div className="bg-muted/50 rounded-lg p-3 text-xs text-muted-foreground">
                  <p>
                    <strong>Note:</strong> Disconnecting a device will remove it from the network until it reconnects. 
                    Blocking a device will prevent it from accessing the network permanently until unblocked.
                  </p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
