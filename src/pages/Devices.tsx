import { useState } from 'react'
import { motion } from 'framer-motion'
import { Search, Filter, Router, Wifi, Server, MoreHorizontal } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { useStore } from '../store/useStore'
import { formatDistanceToNow } from 'date-fns'
import { formatDuration } from '../lib/utils'

export default function Devices() {
  const { devices, setSelectedDevice } = useStore()
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('all')

  const filteredDevices = devices.filter(device => {
    const matchesSearch = device.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         device.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         device.ipAddress.includes(searchTerm)
    const matchesFilter = filterStatus === 'all' || device.status === filterStatus
    return matchesSearch && matchesFilter
  })

  const getDeviceIcon = (type: string) => {
    switch (type) {
      case 'router':
        return Router
      case 'switch':
        return Server
      case 'base-station':
        return Wifi
      default:
        return Server
    }
  }

  const getStatusVariant = (status: string) => {
    switch (status) {
      case 'online':
        return 'success'
      case 'warning':
        return 'warning'
      case 'critical':
        return 'destructive'
      case 'offline':
        return 'secondary'
      default:
        return 'outline'
    }
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.05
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
        <h1 className="text-3xl font-bold tracking-tight">Network Devices</h1>
        <p className="text-muted-foreground">
          Monitor and manage all network infrastructure devices
        </p>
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
            placeholder="Search devices..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 pr-4 py-2 w-full rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
          />
        </div>
        
        <div className="flex gap-2">
          <Button
            variant={filterStatus === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('all')}
          >
            All ({devices.length})
          </Button>
          <Button
            variant={filterStatus === 'online' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('online')}
          >
            Online ({devices.filter(d => d.status === 'online').length})
          </Button>
          <Button
            variant={filterStatus === 'warning' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('warning')}
          >
            Warning ({devices.filter(d => d.status === 'warning').length})
          </Button>
          <Button
            variant={filterStatus === 'critical' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('critical')}
          >
            Critical ({devices.filter(d => d.status === 'critical').length})
          </Button>
        </div>
      </motion.div>

      {/* Device Grid */}
      <motion.div 
        className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
        variants={containerVariants}
      >
        {filteredDevices.map((device, _index) => {
          const Icon = getDeviceIcon(device.type)
          
          return (
            <motion.div
              key={device.id}
              variants={itemVariants}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <Card 
                className="cursor-pointer hover:shadow-lg transition-all duration-200 border-l-4"
                style={{
                  borderLeftColor: device.status === 'online' ? '#10b981' :
                                  device.status === 'warning' ? '#f59e0b' :
                                  device.status === 'critical' ? '#ef4444' : '#6b7280'
                }}
                onClick={() => setSelectedDevice(device.id)}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-muted rounded-lg">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <CardTitle className="text-lg">{device.name}</CardTitle>
                        <p className="text-sm text-muted-foreground capitalize">
                          {device.type.replace('-', ' ')} • {device.vendor}
                        </p>
                      </div>
                    </div>
                    <Button variant="ghost" size="icon">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </div>
                </CardHeader>
                
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Status</span>
                    <Badge variant={getStatusVariant(device.status)} className="capitalize">
                      {device.status}
                    </Badge>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Location</span>
                    <span className="text-sm font-medium">{device.location}</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">IP Address</span>
                    <span className="text-sm font-mono">{device.ipAddress}</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Uptime</span>
                    <span className="text-sm font-medium">{formatDuration(device.uptime)}</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Config Version</span>
                    <span className="text-sm font-mono">{device.configVersion}</span>
                  </div>
                  
                  <div className="pt-2 border-t">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Last seen</span>
                      <span>{formatDistanceToNow(device.lastSeen, { addSuffix: true })}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )
        })}
      </motion.div>

      {filteredDevices.length === 0 && (
        <motion.div 
          className="text-center py-12"
          variants={itemVariants}
        >
          <div className="text-muted-foreground">
            <Filter className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p className="text-lg font-medium">No devices found</p>
            <p className="text-sm">Try adjusting your search or filter criteria</p>
          </div>
        </motion.div>
      )}
    </motion.div>
  )
}
