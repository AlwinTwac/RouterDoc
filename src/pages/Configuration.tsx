import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Download,
  Upload,
  RefreshCw,
  Search,
  FileText,
  AlertCircle,
  Eye,
  GitBranch
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { useStore } from '../store/useStore'
import { formatDistanceToNow } from 'date-fns'

interface ConfigurationEntry {
  id: string
  deviceId: string
  deviceName: string
  version: string
  timestamp: Date
  size: number
  changes: number
  status: 'current' | 'backup' | 'drift-detected'
  checksum: string
}

export default function Configuration() {
  const { devices } = useStore()
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('all')

  // Mock configuration data
  const configurations: ConfigurationEntry[] = devices.map((device, index) => ({
    id: `config-${device.id}`,
    deviceId: device.id,
    deviceName: device.name,
    version: device.configVersion,
    timestamp: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
    size: Math.floor(Math.random() * 50000) + 10000,
    changes: Math.floor(Math.random() * 10),
    status: index % 5 === 0 ? 'drift-detected' : index % 3 === 0 ? 'backup' : 'current',
    checksum: Math.random().toString(36).substring(2, 10).toUpperCase()
  }))

  const filteredConfigurations = configurations.filter(config => {
    const matchesSearch = config.deviceName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         config.version.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesFilter = filterStatus === 'all' || config.status === filterStatus
    return matchesSearch && matchesFilter
  })

  const getStatusVariant = (status: string) => {
    switch (status) {
      case 'current':
        return 'success'
      case 'backup':
        return 'secondary'
      case 'drift-detected':
        return 'destructive'
      default:
        return 'outline'
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'current':
        return 'Current'
      case 'backup':
        return 'Backup'
      case 'drift-detected':
        return 'Drift Detected'
      default:
        return status
    }
  }

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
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
        <h1 className="text-3xl font-bold tracking-tight">Configuration Management</h1>
        <p className="text-muted-foreground">
          Centralized configuration database with version control and drift detection
        </p>
      </motion.div>

      {/* Summary Cards */}
      <motion.div 
        className="grid gap-4 md:grid-cols-4"
        variants={itemVariants}
      >
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Configs</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{configurations.length}</div>
            <p className="text-xs text-muted-foreground">Across all devices</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Current Versions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-500">
              {configurations.filter(c => c.status === 'current').length}
            </div>
            <p className="text-xs text-muted-foreground">Up to date</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Drift Detected</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-500">
              {configurations.filter(c => c.status === 'drift-detected').length}
            </div>
            <p className="text-xs text-muted-foreground">Require attention</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Backup Configs</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-500">
              {configurations.filter(c => c.status === 'backup').length}
            </div>
            <p className="text-xs text-muted-foreground">Archived versions</p>
          </CardContent>
        </Card>
      </motion.div>

      {/* Actions Bar */}
      <motion.div 
        className="flex flex-col sm:flex-row gap-4 justify-between"
        variants={itemVariants}
      >
        <div className="flex gap-2">
          <Button>
            <RefreshCw className="w-4 h-4 mr-2" />
            Sync All Configs
          </Button>
          <Button variant="outline">
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>
          <Button variant="outline">
            <Upload className="w-4 h-4 mr-2" />
            Import
          </Button>
        </div>

        <div className="flex gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search configurations..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2 w-64 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
            />
          </div>
        </div>
      </motion.div>

      {/* Filters */}
      <motion.div 
        className="flex gap-2"
        variants={itemVariants}
      >
        <Button
          variant={filterStatus === 'all' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setFilterStatus('all')}
        >
          All Status
        </Button>
        <Button
          variant={filterStatus === 'current' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setFilterStatus('current')}
        >
          Current
        </Button>
        <Button
          variant={filterStatus === 'drift-detected' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setFilterStatus('drift-detected')}
        >
          Drift Detected
        </Button>
        <Button
          variant={filterStatus === 'backup' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setFilterStatus('backup')}
        >
          Backup
        </Button>
      </motion.div>

      {/* Configuration List */}
      <motion.div 
        className="space-y-4"
        variants={containerVariants}
      >
        {filteredConfigurations.map((config, _index) => (
          <motion.div
            key={config.id}
            variants={itemVariants}
            whileHover={{ scale: 1.01 }}
          >
            <Card className="hover:shadow-lg transition-all duration-200">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4 flex-1">
                    <div className="p-2 bg-muted rounded-lg">
                      <FileText className="h-5 w-5" />
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2 mb-2">
                        <h3 className="text-lg font-semibold">{config.deviceName}</h3>
                        <Badge variant={getStatusVariant(config.status)}>
                          {getStatusLabel(config.status)}
                        </Badge>
                        {config.status === 'drift-detected' && (
                          <AlertCircle className="w-4 h-4 text-red-500" />
                        )}
                      </div>
                      
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Version:</span>
                          <p className="font-mono">{config.version}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Size:</span>
                          <p className="font-medium">{formatBytes(config.size)}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Changes:</span>
                          <p className="font-medium">{config.changes}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Checksum:</span>
                          <p className="font-mono text-xs">{config.checksum}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Last Updated:</span>
                          <p className="font-medium">
                            {formatDistanceToNow(config.timestamp, { addSuffix: true })}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Button variant="outline" size="sm">
                      <Eye className="w-4 h-4 mr-1" />
                      View
                    </Button>
                    <Button variant="outline" size="sm">
                      <GitBranch className="w-4 h-4 mr-1" />
                      Compare
                    </Button>
                    <Button variant="outline" size="sm">
                      <Download className="w-4 h-4 mr-1" />
                      Download
                    </Button>
                    {config.status === 'drift-detected' && (
                      <Button variant="default" size="sm">
                        <RefreshCw className="w-4 h-4 mr-1" />
                        Restore
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </motion.div>

      {filteredConfigurations.length === 0 && (
        <motion.div 
          className="text-center py-12"
          variants={itemVariants}
        >
          <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
          <p className="text-lg font-medium text-muted-foreground">No configurations found</p>
          <p className="text-sm text-muted-foreground">Try adjusting your search or filter criteria</p>
        </motion.div>
      )}
    </motion.div>
  )
}
