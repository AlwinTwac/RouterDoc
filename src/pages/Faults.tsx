import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  Wrench, 
  Zap, 
  Sparkles,
  ChevronDown,
  ChevronUp,
  Loader2,
  CheckCheck
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { useStore } from '../store/useStore'
import { formatDistanceToNow } from 'date-fns'
import { formatDuration } from '../lib/utils'

export default function Faults() {
  const { faults, resolveFault } = useStore()
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [filterSeverity, setFilterSeverity] = useState<string>('all')
  const [expandedFaults, setExpandedFaults] = useState<Set<string>>(new Set())
  const [fixingFaults, setFixingFaults] = useState<Set<string>>(new Set())
  const [analyzingFaults, setAnalyzingFaults] = useState<Set<string>>(new Set())
  const [fixingAll, setFixingAll] = useState(false)
  const [showSummary, setShowSummary] = useState(false)
  const [fixSummary, setFixSummary] = useState<{fixed: number, summary: string[]}|null>(null)

  const filteredFaults = faults.filter(fault => {
    const matchesStatus = filterStatus === 'all' || fault.status === filterStatus
    const matchesSeverity = filterSeverity === 'all' || fault.severity === filterSeverity
    return matchesStatus && matchesSeverity
  })

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'destructive'
      case 'high':
        return 'warning'
      case 'medium':
        return 'secondary'
      case 'low':
        return 'outline'
      default:
        return 'outline'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'resolved':
        return CheckCircle
      case 'investigating':
        return Wrench
      default:
        return AlertTriangle
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'resolved':
        return 'text-green-500'
      case 'investigating':
        return 'text-blue-500'
      default:
        return 'text-red-500'
    }
  }

  const toggleExpanded = (faultId: string) => {
    const newExpanded = new Set(expandedFaults)
    if (newExpanded.has(faultId)) {
      newExpanded.delete(faultId)
    } else {
      newExpanded.add(faultId)
    }
    setExpandedFaults(newExpanded)
  }

  const handleAutoFix = async (faultId: string) => {
    setFixingFaults(prev => new Set(prev).add(faultId))
    
    // Simulate auto-fix process
    await new Promise(resolve => setTimeout(resolve, 2500))
    
    setFixingFaults(prev => {
      const newSet = new Set(prev)
      newSet.delete(faultId)
      return newSet
    })
    
    // Resolve the fault
    resolveFault(faultId)
  }

  const handleAIAnalysis = async (faultId: string) => {
    setAnalyzingFaults(prev => new Set(prev).add(faultId))
    setExpandedFaults(prev => new Set(prev).add(faultId))
    
    // Simulate AI analysis
    await new Promise(resolve => setTimeout(resolve, 1500))
    
    setAnalyzingFaults(prev => {
      const newSet = new Set(prev)
      newSet.delete(faultId)
      return newSet
    })
  }

  const handleFixAll = async () => {
    const activeFaults = faults.filter(f => f.status === 'active' || f.status === 'investigating')
    if (activeFaults.length === 0) return

    setFixingAll(true)
    setShowSummary(false)

    // Simulate smart diagnostics process
    await new Promise(resolve => setTimeout(resolve, 3000))

    // Generate fix summary
    const summary = [
      `✅ Analyzed ${activeFaults.length} active faults`,
      `🔧 Bandwidth issues resolved - QoS policies applied`,
      `🔧 CPU usage optimized - background processes adjusted`,
      `🔧 Latency improved - network routes optimized`,
      `🔧 Connectivity stabilized - signal optimization complete`,
      `📊 Router performance restored to optimal levels`,
      `🔐 Security policies verified and updated`,
      `✅ All ${activeFaults.length} faults successfully resolved`
    ]

    // Resolve all active faults
    activeFaults.forEach(fault => {
      resolveFault(fault.id)
    })

    setFixSummary({ fixed: activeFaults.length, summary })
    setFixingAll(false)
    setShowSummary(true)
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
      <motion.div variants={itemVariants} className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Fault Management</h1>
          <p className="text-muted-foreground">
            Monitor, investigate, and resolve network faults with intelligent automation
          </p>
        </div>
        {faults.filter(f => f.status === 'active' || f.status === 'investigating').length > 0 && (
          <Button
            size="lg"
            onClick={handleFixAll}
            disabled={fixingAll}
            className="bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white shadow-lg"
          >
            {fixingAll ? (
              <>
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                Running Diagnostics...
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5 mr-2" />
                Fix All with Smart Diagnostics
              </>
            )}
          </Button>
        )}
      </motion.div>

      {/* Summary Cards */}
      <motion.div 
        className="grid gap-4 md:grid-cols-4"
        variants={itemVariants}
      >
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-red-500">Active Faults</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-500">
              {faults.filter(f => f.status === 'active').length}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-blue-500">Investigating</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-500">
              {faults.filter(f => f.status === 'investigating').length}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-green-500">Resolved Today</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-500">
              {faults.filter(f => 
                f.status === 'resolved' && 
                f.resolvedAt && 
                new Date(f.resolvedAt).toDateString() === new Date().toDateString()
              ).length}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-yellow-500">Auto-Resolved</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-500">
              {faults.filter(f => f.automatedFix && f.status === 'resolved').length}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Filters */}
      <motion.div 
        className="flex flex-wrap gap-2"
        variants={itemVariants}
      >
        <div className="flex gap-2">
          <Button
            variant={filterStatus === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('all')}
          >
            All Status
          </Button>
          <Button
            variant={filterStatus === 'active' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('active')}
          >
            Active
          </Button>
          <Button
            variant={filterStatus === 'investigating' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('investigating')}
          >
            Investigating
          </Button>
          <Button
            variant={filterStatus === 'resolved' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus('resolved')}
          >
            Resolved
          </Button>
        </div>

        <div className="flex gap-2">
          <Button
            variant={filterSeverity === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterSeverity('all')}
          >
            All Severity
          </Button>
          <Button
            variant={filterSeverity === 'critical' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterSeverity('critical')}
          >
            Critical
          </Button>
          <Button
            variant={filterSeverity === 'high' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterSeverity('high')}
          >
            High
          </Button>
          <Button
            variant={filterSeverity === 'medium' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterSeverity('medium')}
          >
            Medium
          </Button>
        </div>
      </motion.div>

      {/* Fix Summary */}
      <AnimatePresence>
        {showSummary && fixSummary && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ duration: 0.3 }}
          >
            <Card className="border-2 border-green-500 bg-green-50 dark:bg-green-950/20">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xl text-green-700 dark:text-green-400 flex items-center">
                    <CheckCheck className="w-6 h-6 mr-2" />
                    Smart Diagnostics Complete
                  </CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => setShowSummary(false)}>
                    ✕
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <p className="text-lg font-semibold text-green-800 dark:text-green-300">
                    Successfully resolved {fixSummary.fixed} faults
                  </p>
                  <ul className="space-y-1 mt-4">
                    {fixSummary.summary.map((item, idx) => (
                      <motion.li
                        key={idx}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.1 }}
                        className="text-sm text-green-700 dark:text-green-400"
                      >
                        {item}
                      </motion.li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Faults List */}
      <motion.div 
        className="space-y-4"
        variants={containerVariants}
      >
        {filteredFaults.map((fault, _index) => {
          const StatusIcon = getStatusIcon(fault.status)
          
          return (
            <motion.div
              key={fault.id}
              variants={itemVariants}
              whileHover={{ scale: 1.01 }}
            >
              <Card className="hover:shadow-lg transition-all duration-200">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-4 flex-1">
                      <div className={`p-2 rounded-lg ${getStatusColor(fault.status)} bg-opacity-10`}>
                        <StatusIcon className={`h-5 w-5 ${getStatusColor(fault.status)}`} />
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2 mb-2">
                          <h3 className="text-lg font-semibold">{fault.deviceName}</h3>
                          <Badge variant={getSeverityColor(fault.severity)} className="capitalize">
                            {fault.severity}
                          </Badge>
                          {fault.automatedFix && (
                            <Badge variant="outline" className="text-xs">
                              <Zap className="w-3 h-3 mr-1" />
                              Auto-fix
                            </Badge>
                          )}
                        </div>
                        
                        <p className="text-muted-foreground mb-3">{fault.description}</p>
                        
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                          <div>
                            <span className="text-muted-foreground">Type:</span>
                            <p className="font-medium capitalize">{fault.type}</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">MTTD:</span>
                            <p className="font-medium">{formatDuration(fault.mttd)}</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">MTTL:</span>
                            <p className="font-medium">{formatDuration(fault.mttl)}</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">MTTR:</span>
                            <p className="font-medium">
                              {fault.mttr ? formatDuration(fault.mttr) : 'In progress'}
                            </p>
                          </div>
                        </div>
                        
                        <div className="mt-4 pt-4 border-t space-y-3">
                          {/* Timestamp row */}
                          <div className="flex items-center space-x-4 text-sm text-muted-foreground">
                            <div className="flex items-center space-x-1">
                              <Clock className="w-4 h-4" />
                              <span>Detected {formatDistanceToNow(new Date(fault.detectedAt), { addSuffix: true })}</span>
                            </div>
                            {fault.resolvedAt && (
                              <div className="flex items-center space-x-1">
                                <CheckCircle className="w-4 h-4 text-green-500" />
                                <span>Resolved {formatDistanceToNow(new Date(fault.resolvedAt), { addSuffix: true })}</span>
                              </div>
                            )}
                          </div>
                          
                          {/* Action buttons row */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              <Button 
                                variant="outline" 
                                size="sm"
                                onClick={() => toggleExpanded(fault.id)}
                              >
                                {expandedFaults.has(fault.id) ? (
                                  <ChevronUp className="w-4 h-4 mr-1" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 mr-1" />
                                )}
                                Remediation Steps
                              </Button>
                              {fault.status !== 'resolved' && (
                                <Button 
                                  variant="secondary" 
                                  size="sm"
                                  onClick={() => handleAIAnalysis(fault.id)}
                                  disabled={analyzingFaults.has(fault.id)}
                                >
                                  {analyzingFaults.has(fault.id) ? (
                                    <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                                  ) : (
                                    <Sparkles className="w-4 h-4 mr-1" />
                                  )}
                                  AI Analysis
                                </Button>
                              )}
                            </div>
                            
                            <div className="flex items-center space-x-2">
                              {fault.status === 'active' && (
                                <>
                                  {fault.automatedFix && (
                                    <Button 
                                      variant="default" 
                                      size="sm"
                                      className="bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700"
                                      onClick={() => handleAutoFix(fault.id)}
                                      disabled={fixingFaults.has(fault.id)}
                                    >
                                      {fixingFaults.has(fault.id) ? (
                                        <>
                                          <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                                          Fixing...
                                        </>
                                      ) : (
                                        <>
                                          <Zap className="w-4 h-4 mr-1" />
                                          Fix Now
                                        </>
                                      )}
                                    </Button>
                                  )}
                                  <Button 
                                    variant="outline" 
                                    size="sm"
                                    onClick={() => resolveFault(fault.id)}
                                  >
                                    <CheckCircle className="w-4 h-4 mr-1" />
                                    Mark Resolved
                                  </Button>
                                </>
                              )}
                              {fault.status === 'resolved' && (
                                <Badge variant="outline" className="text-green-600 border-green-600">
                                  <CheckCheck className="w-3 h-3 mr-1" />
                                  Resolved
                                </Badge>
                              )}
                            </div>
                          </div>
                          
                          {/* Expandable remediation steps */}
                          <AnimatePresence>
                            {expandedFaults.has(fault.id) && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.2 }}
                                className="pt-3 border-t"
                              >
                                <h4 className="text-sm font-semibold mb-2 flex items-center">
                                  <Wrench className="w-4 h-4 mr-2" />
                                  Recommended Actions
                                </h4>
                                <ul className="space-y-2">
                                  {fault.remediationSteps?.map((step, idx) => (
                                    <motion.li
                                      key={idx}
                                      initial={{ opacity: 0, x: -10 }}
                                      animate={{ opacity: 1, x: 0 }}
                                      transition={{ delay: idx * 0.1 }}
                                      className="flex items-start space-x-2 text-sm"
                                    >
                                      <span className="text-muted-foreground mt-0.5">{idx + 1}.</span>
                                      <span>{step}</span>
                                    </motion.li>
                                  ))}
                                </ul>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )
        })}
      </motion.div>

      {filteredFaults.length === 0 && (
        <motion.div 
          className="text-center py-12"
          variants={itemVariants}
        >
          <CheckCircle className="h-12 w-12 mx-auto mb-4 text-green-500 opacity-50" />
          <p className="text-lg font-medium text-muted-foreground">No faults found</p>
          <p className="text-sm text-muted-foreground">All systems are running smoothly</p>
        </motion.div>
      )}
    </motion.div>
  )
}
