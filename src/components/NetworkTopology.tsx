import { motion, AnimatePresence } from 'framer-motion'
import { Router, Wifi, Monitor, Smartphone, Tablet, ZoomIn, ZoomOut, Maximize2, Minimize2, X } from 'lucide-react'
import { useStore, ConnectedDevice } from '../store/useStore'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import DeviceDetailsModal from './DeviceDetailsModal'
import { useState, useRef, useEffect } from 'react'

export default function NetworkTopology() {
  const { devices, setSelectedDevice, connectedDevices } = useStore()
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [selectedDeviceDetails, setSelectedDeviceDetails] = useState<ConnectedDevice | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const getConnectedDeviceIcon = (hostname: string) => {
    const name = hostname.toLowerCase()
    if (name.includes('desktop') || name.includes('pc')) return Monitor
    if (name.includes('phone') || name.includes('android') || name.includes('iphone')) return Smartphone
    if (name.includes('tablet') || name.includes('ipad')) return Tablet
    if (name.includes('laptop') || name.includes('macbook')) return Monitor
    return Wifi // Default icon
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'online':
        return 'bg-green-500'
      case 'warning':
        return 'bg-yellow-500'
      case 'critical':
        return 'bg-red-500'
      case 'offline':
        return 'bg-gray-500'
      default:
        return 'bg-gray-500'
    }
  }

  // Get router device (first online router)
  const routerDevice = devices.find(d => d.type === 'router' && d.status === 'online')
  
  // Show ALL devices - pan/zoom allows navigation of large networks
  const onlineDevices = connectedDevices.filter(d => d.status === 'online')
  const offlineDevices = connectedDevices.filter(d => d.status === 'offline')
  
  // Display ALL devices - online first, then offline
  const displayedDevices = [...onlineDevices, ...offlineDevices]
  
  // Calculate accurate online count from all connected devices
  const totalOnline = connectedDevices.filter(d => d.status === 'online').length
  const totalDevices = connectedDevices.length

  // Pan and zoom handlers
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? -0.1 : 0.1
    setZoom(prev => Math.max(0.5, Math.min(3, prev + delta)))
  }

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) { // Left mouse button
      setIsDragging(true)
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y })
    }
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      })
    }
  }

  const handleMouseUp = () => {
    setIsDragging(false)
  }

  const handleZoomIn = () => {
    setZoom(prev => Math.min(3, prev + 0.2))
  }

  const handleZoomOut = () => {
    setZoom(prev => Math.max(0.5, prev - 0.2))
  }

  const handleReset = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  const handleDeviceClick = (device: ConnectedDevice) => {
    setSelectedDeviceDetails(device)
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setTimeout(() => setSelectedDeviceDetails(null), 300)
  }

  const handleToggleFullscreen = () => {
    setIsFullscreen(!isFullscreen)
    // Reset zoom and pan when entering fullscreen
    if (!isFullscreen) {
      setZoom(1)
      setPan({ x: 0, y: 0 })
    }
  }

  // Handle ESC key to exit fullscreen
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false)
      }
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [isFullscreen])

  const TopologyContent = () => (
    <div className={`relative bg-muted/20 rounded-lg p-4 overflow-hidden ${isFullscreen ? 'h-screen' : 'h-80'}`}>
      {/* Background grid */}
      <div className="absolute inset-0 opacity-10">
        <svg width="100%" height="100%">
          <defs>
            <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="currentColor" strokeWidth="1"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
      </div>

      {/* Zoom and Fullscreen controls */}
      <div className="absolute top-2 right-2 z-30 flex flex-col space-y-1">
        <Button
          size="sm"
          variant="outline"
          className="h-8 w-8 p-0 bg-card/90 backdrop-blur-sm"
          onClick={handleToggleFullscreen}
          title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 w-8 p-0 bg-card/90 backdrop-blur-sm"
          onClick={handleZoomIn}
          title="Zoom In"
        >
          <ZoomIn className="h-4 w-4" />
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 w-8 p-0 bg-card/90 backdrop-blur-sm"
          onClick={handleZoomOut}
          title="Zoom Out"
        >
          <ZoomOut className="h-4 w-4" />
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 w-8 p-0 bg-card/90 backdrop-blur-sm"
          onClick={handleReset}
          title="Reset View"
        >
          <ZoomOut className="h-3 w-3" />
        </Button>
      </div>

      {/* Zoom level indicator */}
      <div className="absolute top-2 left-2 z-30 bg-card/90 backdrop-blur-sm rounded-md px-2 py-1 text-xs font-medium">
        {Math.round(zoom * 100)}%
      </div>

      {/* Pannable and zoomable container */}
      <div
        ref={containerRef}
        className={`relative h-full ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <div
          className="relative h-full transition-transform"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center'
          }}
        >
          {/* Connection lines from router to devices */}
          <svg className="absolute inset-0 pointer-events-none" style={{ width: '100%', height: '100%' }}>
            <defs>
              <linearGradient id="connectionGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.3" />
                <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.1" />
              </linearGradient>
            </defs>
            {/* Draw lines from router (center) to each connected device */}
            {displayedDevices.map((device, index) => {
              const angle = (index / displayedDevices.length) * 2 * Math.PI - Math.PI / 2
              const radius = 38 // percentage
              
              // Calculate positions in percentage then convert to actual coordinates
              const centerX = 50 // center at 50%
              const centerY = 50
              const deviceXPercent = centerX + radius * Math.cos(angle)
              const deviceYPercent = centerY + radius * Math.sin(angle)
              
              // Get container dimensions for proper coordinate calculation
              const containerWidth = containerRef.current?.offsetWidth || 320
              const containerHeight = containerRef.current?.offsetHeight || 320
              
              const routerX = (centerX / 100) * containerWidth
              const routerY = (centerY / 100) * containerHeight
              const deviceX = (deviceXPercent / 100) * containerWidth
              const deviceY = (deviceYPercent / 100) * containerHeight
              
              // Different stroke styles for WiFi vs Ethernet
              const isWiFi = device.connectionType === 'WiFi'
              const strokeDasharray = isWiFi ? '4,4' : '0' // Dashed for WiFi, solid for Ethernet
              const strokeColor = device.status === 'online' ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))'
              const strokeOpacity = device.status === 'online' ? 0.5 : 0.2
              
              return (
                <line
                  key={device.mac}
                  x1={routerX}
                  y1={routerY}
                  x2={deviceX}
                  y2={deviceY}
                  stroke={strokeColor}
                  strokeOpacity={strokeOpacity}
                  strokeWidth="1.5"
                  strokeDasharray={strokeDasharray}
                />
              )
            })}
          </svg>

          {/* Device nodes */}
          <div className="relative h-full pointer-events-none">
        {/* Router in the center */}
        {routerDevice && (
          <motion.div
            className="absolute cursor-pointer group z-20 pointer-events-auto"
            style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
            whileHover={{ scale: 1.1 }}
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            onClick={() => {
              setSelectedDevice(routerDevice.id)
            }}
          >
            <div className="relative">
              <div className={`absolute -top-1 -right-1 w-3 h-3 rounded-full ${getStatusColor(routerDevice.status)} border-2 border-background z-10`} />
              <div className="w-16 h-16 bg-primary/10 border-2 border-primary rounded-lg flex items-center justify-center shadow-xl group-hover:shadow-2xl transition-shadow">
                <Router className="w-8 h-8 text-primary" />
              </div>
              {/* Router label and count */}
              <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 text-xs font-semibold text-primary whitespace-nowrap">
                Router
              </div>
              {totalDevices > 0 && (
                <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 text-xs font-medium whitespace-nowrap">
                  <span className="text-green-500 font-semibold">{totalOnline}</span>
                  <span className="text-muted-foreground mx-1">/</span>
                  <span className="text-muted-foreground">{totalDevices}</span>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* Connected devices arranged in a circle */}
        {displayedDevices.map((device, index) => {
          const Icon = getConnectedDeviceIcon(device.hostname)
          const angle = (index / displayedDevices.length) * 2 * Math.PI - Math.PI / 2
          const radius = 38
          const x = 50 + radius * Math.cos(angle)
          const y = 50 + radius * Math.sin(angle)
          
          // Truncate long device names
          const displayName = device.hostname.length > 12 ? device.hostname.substring(0, 12) + '...' : device.hostname

          return (
            <motion.div
              key={device.mac}
              className="absolute cursor-pointer group z-10 pointer-events-auto"
              style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }}
              whileHover={{ scale: 1.15 }}
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.05 }}
              onClick={(e) => {
                e.stopPropagation()
                handleDeviceClick(device)
              }}
            >
              <div className="relative flex flex-col items-center">
                {/* Device name - always visible */}
                <div className="absolute -top-7 left-1/2 transform -translate-x-1/2 text-[10px] font-medium whitespace-nowrap text-center">
                  <div className={device.status === 'online' ? 'text-foreground' : 'text-muted-foreground'}>
                    {displayName}
                  </div>
                </div>
                
                {/* Status indicator */}
                <div className={`absolute -top-1 -right-1 w-3 h-3 rounded-full ${device.status === 'online' ? 'bg-green-500 shadow-lg shadow-green-500/50' : 'bg-gray-400'} border-2 border-background z-10`}>
                  {device.status === 'online' && (
                    <motion.div
                      className="absolute inset-0 bg-green-500 rounded-full"
                      animate={{ scale: [1, 1.5, 1], opacity: [0.7, 0, 0.7] }}
                      transition={{ repeat: Infinity, duration: 2 }}
                    />
                  )}
                </div>
                
                {/* Device icon */}
                <div className={`w-12 h-12 ${device.status === 'online' ? 'bg-card shadow-lg' : 'bg-muted shadow-md'} border-2 ${device.connectionType === 'WiFi' ? 'border-blue-500/60' : 'border-green-500/60'} rounded-lg flex items-center justify-center group-hover:shadow-xl transition-all`}>
                  <Icon className={`w-6 h-6 ${device.status === 'online' ? 'text-foreground' : 'text-muted-foreground'}`} />
                </div>
                
                {/* Connection type badge */}
                <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 text-[9px] whitespace-nowrap">
                  <Badge variant={device.connectionType === 'WiFi' ? 'default' : 'outline'} className="text-[9px] px-1 py-0 h-4">
                    {device.connectionType === 'WiFi' ? '📶' : '🔌'}
                  </Badge>
                </div>
                
                {/* Enhanced Tooltip on hover */}
                <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-10 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                  <div className="bg-popover text-popover-foreground text-xs rounded-md px-3 py-2 shadow-xl border-2 whitespace-nowrap">
                    <div className="font-semibold text-sm">{device.hostname}</div>
                    <div className="text-muted-foreground text-[10px] mt-0.5">{device.ip || 'No IP'}</div>
                    <div className="flex items-center space-x-1 mt-1">
                      <Badge variant={device.status === 'online' ? 'default' : 'secondary'} className="text-[10px] px-1.5 py-0.5">
                        {device.status === 'online' ? '🟢 Online' : '⚫ Offline'}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0.5">
                        {device.connectionType}
                      </Badge>
                    </div>
                    {device.connectedTime && device.status === 'online' && (
                      <div className="text-[10px] text-muted-foreground mt-1">
                        ⏱️ {device.connectedTime}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )
        })}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="absolute bottom-2 right-2 bg-card/80 backdrop-blur-sm rounded-md p-2 text-xs">
        <div className="flex flex-col space-y-1">
          <div className="flex items-center space-x-2">
            <div className="flex items-center space-x-1">
              <div className="w-2 h-2 bg-green-500 rounded-full" />
              <span>Online</span>
            </div>
            <div className="flex items-center space-x-1">
              <div className="w-2 h-2 bg-gray-400 rounded-full" />
              <span>Offline</span>
            </div>
          </div>
          <div className="flex items-center space-x-2 text-[10px]">
            <div className="flex items-center space-x-1">
              <svg width="16" height="2" className="inline">
                <line x1="0" y1="1" x2="16" y2="1" stroke="currentColor" strokeWidth="2" strokeDasharray="3,3" />
              </svg>
              <span>WiFi</span>
            </div>
            <div className="flex items-center space-x-1">
              <svg width="16" height="2" className="inline">
                <line x1="0" y1="1" x2="16" y2="1" stroke="currentColor" strokeWidth="2" />
              </svg>
              <span>LAN</span>
            </div>
          </div>
        </div>
      </div>

      {/* Device Details Modal */}
      <DeviceDetailsModal
        device={selectedDeviceDetails}
        isOpen={isModalOpen}
        onClose={handleCloseModal}
      />
    </div>
  )

  return (
    <>
      {!isFullscreen ? (
        <TopologyContent />
      ) : (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background"
          >
            {/* Close button for fullscreen */}
            <Button
              variant="outline"
              size="sm"
              className="absolute top-4 left-4 z-50"
              onClick={handleToggleFullscreen}
            >
              <X className="h-4 w-4 mr-2" />
              Exit Fullscreen (ESC)
            </Button>
            <TopologyContent />
          </motion.div>
        </AnimatePresence>
      )}
    </>
  )
}
