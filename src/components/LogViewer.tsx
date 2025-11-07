import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Terminal, 
  Pause, 
  Play, 
  Download, 
  Search,
  AlertTriangle,
  Info,
  AlertCircle,
  Zap,
  Brain
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { LogEntry, AIAnalysis } from '../services/RouterService'
import { formatDistanceToNow } from 'date-fns'

interface LogViewerProps {
  logs: LogEntry[]
  aiAnalyses: Map<string, AIAnalysis>
  isConnected: boolean
}

export default function LogViewer({ logs, aiAnalyses, isConnected }: LogViewerProps) {
  const [isPaused, setIsPaused] = useState(false)
  const [filterLevel, setFilterLevel] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [autoScroll, setAutoScroll] = useState(true)
  const logContainerRef = useRef<HTMLDivElement>(null)

  const filteredLogs = logs.filter(log => {
    const matchesLevel = filterLevel === 'all' || log.level === filterLevel
    const matchesSearch = searchTerm === '' || 
      log.message.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.facility.toLowerCase().includes(searchTerm.toLowerCase())
    return matchesLevel && matchesSearch
  })

  useEffect(() => {
    if (autoScroll && logContainerRef.current && !isPaused) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight
    }
  }, [logs, autoScroll, isPaused])

  const getLevelIcon = (level: string) => {
    switch (level) {
      case 'critical':
        return <AlertTriangle className="h-4 w-4 text-red-500" />
      case 'error':
        return <AlertCircle className="h-4 w-4 text-red-400" />
      case 'warning':
        return <AlertTriangle className="h-4 w-4 text-yellow-500" />
      default:
        return <Info className="h-4 w-4 text-blue-500" />
    }
  }

  const getLevelColor = (level: string) => {
    switch (level) {
      case 'critical':
        return 'border-l-red-500 bg-red-50 dark:bg-red-950/20'
      case 'error':
        return 'border-l-red-400 bg-red-50 dark:bg-red-950/20'
      case 'warning':
        return 'border-l-yellow-500 bg-yellow-50 dark:bg-yellow-950/20'
      default:
        return 'border-l-blue-500 bg-blue-50 dark:bg-blue-950/20'
    }
  }

  const exportLogs = () => {
    const logData = filteredLogs.map(log => ({
      timestamp: log.timestamp.toISOString(),
      level: log.level,
      facility: log.facility,
      message: log.message,
      raw: log.raw
    }))

    const blob = new Blob([JSON.stringify(logData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `router-logs-${new Date().toISOString().split('T')[0]}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center space-x-2">
            <Terminal className="h-5 w-5" />
            <span>Real-time Logs</span>
            {isConnected && (
              <Badge variant="success" className="ml-2">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse mr-1" />
                Live
              </Badge>
            )}
          </CardTitle>
          
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsPaused(!isPaused)}
              className="flex items-center space-x-1"
            >
              {isPaused ? (
                <Play className="h-4 w-4" />
              ) : (
                <Pause className="h-4 w-4" />
              )}
              <span>{isPaused ? 'Resume' : 'Pause'}</span>
            </Button>
            
            <Button
              variant="outline"
              size="sm"
              onClick={exportLogs}
              className="flex items-center space-x-1"
            >
              <Download className="h-4 w-4" />
              <span>Export</span>
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex items-center space-x-4 mt-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search logs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2 w-full rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          
          <select
            value={filterLevel}
            onChange={(e) => setFilterLevel(e.target.value)}
            className="px-3 py-2 border border-input rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">All Levels</option>
            <option value="critical">Critical</option>
            <option value="error">Error</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>
          
          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="autoScroll"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="rounded"
            />
            <label htmlFor="autoScroll" className="text-sm">Auto-scroll</label>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 overflow-hidden p-0">
        <div
          ref={logContainerRef}
          className="h-full overflow-y-auto p-4 space-y-2 font-mono text-sm"
        >
          {!isConnected && (
            <div className="text-center py-8 text-muted-foreground">
              <Terminal className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="text-lg font-medium">No Router Connected</p>
              <p className="text-sm">Connect to a router to view real-time logs</p>
            </div>
          )}

          {isConnected && filteredLogs.length === 0 && (
            <div className="text-center py-8 text-muted-foreground">
              <Info className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p>No logs match your filters</p>
            </div>
          )}

          <AnimatePresence>
            {filteredLogs.map((log, index) => {
              const logKey = `${log.timestamp.getTime()}-${index}`
              const analysis = aiAnalyses.get(logKey)
              
              return (
                <motion.div
                  key={logKey}
                  className={`border-l-4 p-3 rounded-r-md ${getLevelColor(log.level)}`}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.3 }}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-2 flex-1">
                      {getLevelIcon(log.level)}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2 mb-1">
                          <span className="text-xs text-muted-foreground">
                            {formatDistanceToNow(log.timestamp, { addSuffix: true })}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {log.facility}
                          </Badge>
                          <Badge variant={log.level === 'critical' ? 'destructive' : 'secondary'} className="text-xs uppercase">
                            {log.level}
                          </Badge>
                        </div>
                        
                        <p className="text-sm break-words">{log.message}</p>
                        
                        {analysis && (
                          <motion.div
                            className="mt-2 p-2 bg-background/50 rounded border"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            transition={{ duration: 0.3 }}
                          >
                            <div className="flex items-center space-x-2 mb-2">
                              <Brain className="h-4 w-4 text-purple-500" />
                              <span className="text-xs font-medium">AI Analysis</span>
                              <Badge 
                                variant={analysis.severity === 'critical' ? 'destructive' : 'secondary'}
                                className="text-xs"
                              >
                                {analysis.severity}
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                {analysis.confidence}% confidence
                              </span>
                            </div>
                            
                            <p className="text-xs text-muted-foreground mb-2">
                              {analysis.summary}
                            </p>
                            
                            {analysis.recommendations.length > 0 && (
                              <div className="space-y-1">
                                <span className="text-xs font-medium">Recommendations:</span>
                                <ul className="text-xs text-muted-foreground space-y-1">
                                  {analysis.recommendations.map((rec, idx) => (
                                    <li key={idx} className="flex items-start space-x-1">
                                      <span>•</span>
                                      <span>{rec}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </motion.div>
                        )}
                      </div>
                    </div>
                    
                    {analysis && (analysis.severity === 'high' || analysis.severity === 'critical') && (
                      <Zap className="h-4 w-4 text-yellow-500 animate-pulse" />
                    )}
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      </CardContent>
    </Card>
  )
}
