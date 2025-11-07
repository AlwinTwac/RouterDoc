import { motion } from 'framer-motion'
import { Clock, AlertTriangle, CheckCircle, Wrench } from 'lucide-react'
import { useStore } from '../store/useStore'
import { Badge } from './ui/badge'
import { formatDistanceToNow } from 'date-fns'

export default function RecentFaults() {
  const { faults } = useStore()
  
  const recentFaults = faults
    .sort((a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime())
    .slice(0, 5)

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

  return (
    <div className="space-y-3">
      {recentFaults.map((fault, index) => {
        const StatusIcon = getStatusIcon(fault.status)
        
        return (
          <motion.div
            key={fault.id}
            className="flex items-start space-x-3 p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.1 }}
            whileHover={{ scale: 1.02 }}
          >
            <div className={`p-1 rounded-full ${
              fault.status === 'resolved' ? 'bg-green-100 text-green-600' :
              fault.status === 'investigating' ? 'bg-blue-100 text-blue-600' :
              'bg-red-100 text-red-600'
            }`}>
              <StatusIcon className="w-3 h-3" />
            </div>
            
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium truncate">
                  {fault.deviceName}
                </p>
                <Badge variant={getSeverityColor(fault.severity)} className="text-xs">
                  {fault.severity}
                </Badge>
              </div>
              
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                {fault.description}
              </p>
              
              <div className="flex items-center justify-between mt-2">
                <div className="flex items-center space-x-1 text-xs text-muted-foreground">
                  <Clock className="w-3 h-3" />
                  <span>{formatDistanceToNow(new Date(fault.detectedAt), { addSuffix: true })}</span>
                </div>
                
                {fault.automatedFix && (
                  <Badge variant="outline" className="text-xs">
                    Auto-fix
                  </Badge>
                )}
              </div>
            </div>
          </motion.div>
        )
      })}
      
      {recentFaults.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          <CheckCircle className="w-8 h-8 mx-auto mb-2 text-green-500" />
          <p className="text-sm">No recent faults</p>
          <p className="text-xs">System running smoothly</p>
        </div>
      )}
    </div>
  )
}
