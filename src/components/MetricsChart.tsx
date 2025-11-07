import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { useStore } from '../store/useStore'

export default function MetricsChart() {
  const { metrics } = useStore()

  const data = metrics.mttd.trend.map((_, index) => ({
    period: `Week ${index + 1}`,
    MTTD: metrics.mttd.trend[index],
    MTTL: Math.floor(metrics.mttl.trend[index] / 60), // Convert to minutes
    MTTR: Math.floor(metrics.mttr.trend[index] / 60), // Convert to minutes
  }))

  return (
    <div className="h-80">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
          <XAxis 
            dataKey="period" 
            className="text-xs fill-muted-foreground"
          />
          <YAxis className="text-xs fill-muted-foreground" />
          <Tooltip 
            contentStyle={{
              backgroundColor: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              borderRadius: '6px',
              color: 'hsl(var(--card-foreground))'
            }}
          />
          <Legend />
          <Line 
            type="monotone" 
            dataKey="MTTD" 
            stroke="hsl(var(--primary))" 
            strokeWidth={2}
            dot={{ fill: 'hsl(var(--primary))', strokeWidth: 2, r: 4 }}
            name="MTTD (seconds)"
          />
          <Line 
            type="monotone" 
            dataKey="MTTL" 
            stroke="#10b981" 
            strokeWidth={2}
            dot={{ fill: '#10b981', strokeWidth: 2, r: 4 }}
            name="MTTL (minutes)"
          />
          <Line 
            type="monotone" 
            dataKey="MTTR" 
            stroke="#f59e0b" 
            strokeWidth={2}
            dot={{ fill: '#f59e0b', strokeWidth: 2, r: 4 }}
            name="MTTR (minutes)"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
