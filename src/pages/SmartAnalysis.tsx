import { motion } from 'framer-motion'
import { Activity } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card'
import SmartAnalysisPanel from '../components/SmartAnalysisPanel'

export default function SmartAnalysis() {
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
      {/* Page Header */}
      <motion.div variants={itemVariants}>
        <div className="flex items-center space-x-3">
          <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
            <Activity className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Smart Analysis</h1>
            <p className="text-muted-foreground">
              Automated network diagnostics and health monitoring
            </p>
          </div>
        </div>
      </motion.div>

      {/* Smart Analysis Panel */}
      <motion.div variants={itemVariants}>
        <Card>
          <CardHeader>
            <CardTitle>Network Diagnostics</CardTitle>
            <CardDescription>
              Run comprehensive tests and get AI-powered insights about your network health
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SmartAnalysisPanel />
          </CardContent>
        </Card>
      </motion.div>

      {/* Additional Info Cards */}
      <motion.div 
        className="grid gap-6 md:grid-cols-2"
        variants={itemVariants}
      >
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">What is Smart Analysis?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Smart Analysis is an automated diagnostic tool that continuously monitors your network infrastructure
              and provides actionable insights.
            </p>
            <ul className="space-y-2 list-disc list-inside">
              <li>Real-time device monitoring and status tracking</li>
              <li>Automated latency and speed testing</li>
              <li>Network congestion detection</li>
              <li>Connection quality analysis</li>
              <li>Performance optimization recommendations</li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Use the quick action buttons to perform common diagnostic tasks:
            </p>
            <ul className="space-y-2 list-disc list-inside">
              <li><strong>Full Diagnostics:</strong> Complete network health check</li>
              <li><strong>Quick Ping Test:</strong> Fast latency verification</li>
              <li><strong>Refresh Devices:</strong> Update device list</li>
            </ul>
            <p className="mt-3 text-xs">
              All tests are non-intrusive and won't affect your network performance.
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  )
}
