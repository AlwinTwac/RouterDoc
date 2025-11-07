import { motion } from 'framer-motion'
import { 
  TrendingDown, 
  BarChart3, 
  Target,
  MapPin,
  Clock,
  Zap
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Progress } from '../components/ui/progress'
import { useStore } from '../store/useStore'
import { formatDuration } from '../lib/utils'
import { 
  LineChart, 
  Line, 
  AreaChart, 
  Area, 
  BarChart, 
  Bar, 
  PieChart, 
  Pie, 
  Cell,
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Legend 
} from 'recharts'

export default function Analytics() {
  const { metrics } = useStore()

  // Performance improvement data
  const performanceData = [
    { metric: 'MTTD', baseline: 1800, current: 45, improvement: 97.5, target: 60 },
    { metric: 'MTTL', baseline: 7200, current: 180, improvement: 97.5, target: 240 },
    { metric: 'MTTR', baseline: 5400, current: 480, improvement: 91.1, target: 480 },
  ]

  // Fault distribution data
  const faultTypeData = [
    { name: 'Configuration', value: 35, color: '#3b82f6' },
    { name: 'Hardware', value: 25, color: '#ef4444' },
    { name: 'Protocol', value: 25, color: '#f59e0b' },
    { name: 'External', value: 15, color: '#10b981' },
  ]

  // Monthly trends
  const monthlyTrends = [
    { month: 'Jan', faults: 45, resolved: 42, automated: 28 },
    { month: 'Feb', faults: 38, resolved: 36, automated: 25 },
    { month: 'Mar', faults: 42, resolved: 40, automated: 30 },
    { month: 'Apr', faults: 35, resolved: 34, automated: 26 },
    { month: 'May', faults: 28, resolved: 27, automated: 20 },
    { month: 'Jun', faults: 32, resolved: 31, automated: 24 },
  ]

  // Site visit reduction data
  const siteVisitData = [
    { month: 'Jan', baseline: 45, actual: 35, reduction: 22 },
    { month: 'Feb', baseline: 45, actual: 32, reduction: 29 },
    { month: 'Mar', baseline: 45, actual: 30, reduction: 33 },
    { month: 'Apr', baseline: 45, actual: 28, reduction: 38 },
    { month: 'May', baseline: 45, actual: 25, reduction: 44 },
    { month: 'Jun', baseline: 45, actual: 22, reduction: 51 },
  ]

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
      {/* Header */}
      <motion.div variants={itemVariants}>
        <h1 className="text-3xl font-bold tracking-tight">Performance Analytics</h1>
        <p className="text-muted-foreground">
          Comprehensive analysis of system performance improvements and operational metrics
        </p>
      </motion.div>

      {/* Key Performance Indicators */}
      <motion.div 
        className="grid gap-4 md:grid-cols-2 lg:grid-cols-4"
        variants={itemVariants}
      >
        <Card className="border-l-4 border-l-green-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center">
              <TrendingDown className="w-4 h-4 mr-2 text-green-500" />
              OPEX Reduction
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-500">42.3%</div>
            <p className="text-xs text-muted-foreground">Annual operational savings</p>
            <div className="mt-2">
              <Progress value={42.3} className="h-2" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-blue-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center">
              <Clock className="w-4 h-4 mr-2 text-blue-500" />
              Avg Resolution Time
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-500">8m 15s</div>
            <p className="text-xs text-muted-foreground">91% improvement from baseline</p>
            <div className="flex items-center mt-2">
              <TrendingDown className="w-3 h-3 text-green-500 mr-1" />
              <span className="text-xs text-green-500">-82m 45s</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-yellow-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center">
              <Zap className="w-4 h-4 mr-2 text-yellow-500" />
              Automation Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-500">{metrics.automationRate}%</div>
            <p className="text-xs text-muted-foreground">Faults resolved automatically</p>
            <div className="mt-2">
              <Progress value={metrics.automationRate} className="h-2" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-purple-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center">
              <MapPin className="w-4 h-4 mr-2 text-purple-500" />
              Site Visits Reduced
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-500">{metrics.siteVisits.reduction}%</div>
            <p className="text-xs text-muted-foreground">Fewer field technician dispatches</p>
            <div className="flex items-center mt-2">
              <TrendingDown className="w-3 h-3 text-green-500 mr-1" />
              <span className="text-xs text-green-500">-13 visits/month</span>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Performance Improvement Metrics */}
      <motion.div variants={itemVariants}>
        <Card>
          <CardHeader>
            <CardTitle>Performance Improvement Summary</CardTitle>
            <CardDescription>
              Comparison of current performance against baseline measurements
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {performanceData.map((item) => (
                <div key={item.metric} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Target className="w-4 h-4 text-muted-foreground" />
                      <span className="font-medium">{item.metric}</span>
                      <Badge variant="outline">{item.improvement}% improvement</Badge>
                    </div>
                    <div className="text-sm text-muted-foreground">
                      Target: {formatDuration(item.target)}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground">Baseline:</span>
                      <p className="font-medium">{formatDuration(item.baseline)}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Current:</span>
                      <p className="font-medium text-green-600">{formatDuration(item.current)}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Savings:</span>
                      <p className="font-medium text-blue-600">{formatDuration(item.baseline - item.current)}</p>
                    </div>
                  </div>
                  <Progress value={item.improvement} className="h-2" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Charts Grid */}
      <motion.div 
        className="grid gap-6 lg:grid-cols-2"
        variants={itemVariants}
      >
        {/* Monthly Fault Trends */}
        <Card>
          <CardHeader>
            <CardTitle>Monthly Fault Trends</CardTitle>
            <CardDescription>Fault detection, resolution, and automation rates</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyTrends}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis dataKey="month" className="text-xs fill-muted-foreground" />
                  <YAxis className="text-xs fill-muted-foreground" />
                  <Tooltip 
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '6px'
                    }}
                  />
                  <Legend />
                  <Area 
                    type="monotone" 
                    dataKey="faults" 
                    stackId="1" 
                    stroke="#ef4444" 
                    fill="#ef4444" 
                    fillOpacity={0.3}
                    name="Total Faults"
                  />
                  <Area 
                    type="monotone" 
                    dataKey="resolved" 
                    stackId="2" 
                    stroke="#10b981" 
                    fill="#10b981" 
                    fillOpacity={0.3}
                    name="Resolved"
                  />
                  <Area 
                    type="monotone" 
                    dataKey="automated" 
                    stackId="3" 
                    stroke="#f59e0b" 
                    fill="#f59e0b" 
                    fillOpacity={0.3}
                    name="Auto-Resolved"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Fault Type Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Fault Type Distribution</CardTitle>
            <CardDescription>Breakdown of fault categories</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={faultTypeData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={120}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {faultTypeData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '6px'
                    }}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Site Visit Reduction */}
        <Card>
          <CardHeader>
            <CardTitle>Site Visit Reduction</CardTitle>
            <CardDescription>Monthly comparison of baseline vs actual site visits</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={siteVisitData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis dataKey="month" className="text-xs fill-muted-foreground" />
                  <YAxis className="text-xs fill-muted-foreground" />
                  <Tooltip 
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '6px'
                    }}
                  />
                  <Legend />
                  <Bar dataKey="baseline" fill="#94a3b8" name="Baseline" />
                  <Bar dataKey="actual" fill="#3b82f6" name="Actual" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Performance Metrics Trend */}
        <Card>
          <CardHeader>
            <CardTitle>Performance Metrics Trend</CardTitle>
            <CardDescription>MTTD, MTTL, and MTTR improvements over time</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={metrics.mttd.trend.map((_, index) => ({
                  week: `W${index + 1}`,
                  MTTD: metrics.mttd.trend[index],
                  MTTL: Math.floor(metrics.mttl.trend[index] / 60),
                  MTTR: Math.floor(metrics.mttr.trend[index] / 60),
                }))}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis dataKey="week" className="text-xs fill-muted-foreground" />
                  <YAxis className="text-xs fill-muted-foreground" />
                  <Tooltip 
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '6px'
                    }}
                  />
                  <Legend />
                  <Line 
                    type="monotone" 
                    dataKey="MTTD" 
                    stroke="#3b82f6" 
                    strokeWidth={3}
                    dot={{ fill: '#3b82f6', strokeWidth: 2, r: 4 }}
                    name="MTTD (seconds)"
                  />
                  <Line 
                    type="monotone" 
                    dataKey="MTTL" 
                    stroke="#10b981" 
                    strokeWidth={3}
                    dot={{ fill: '#10b981', strokeWidth: 2, r: 4 }}
                    name="MTTL (minutes)"
                  />
                  <Line 
                    type="monotone" 
                    dataKey="MTTR" 
                    stroke="#f59e0b" 
                    strokeWidth={3}
                    dot={{ fill: '#f59e0b', strokeWidth: 2, r: 4 }}
                    name="MTTR (minutes)"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* ROI Summary */}
      <motion.div variants={itemVariants}>
        <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/20 dark:to-indigo-950/20">
          <CardHeader>
            <CardTitle className="flex items-center">
              <BarChart3 className="w-5 h-5 mr-2" />
              Return on Investment Summary
            </CardTitle>
            <CardDescription>
              Quantified benefits and cost savings from the self-healing system implementation
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-6 md:grid-cols-3">
              <div className="text-center">
                <div className="text-3xl font-bold text-green-600 mb-2">$2.4M</div>
                <p className="text-sm text-muted-foreground">Annual Cost Savings</p>
                <div className="text-xs text-green-600 mt-1">↓ 42% OPEX reduction</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-blue-600 mb-2">232h</div>
                <p className="text-sm text-muted-foreground">Time Saved Annually</p>
                <div className="text-xs text-blue-600 mt-1">↓ 91% faster resolution</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-purple-600 mb-2">156</div>
                <p className="text-sm text-muted-foreground">Site Visits Avoided</p>
                <div className="text-xs text-purple-600 mt-1">↓ 33% reduction</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  )
}
