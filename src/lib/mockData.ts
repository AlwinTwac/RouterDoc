import { NetworkDevice, Fault } from '../store/useStore'
import { generateId } from './utils'

// MiFi Router specific devices only
const deviceNames = [
  'T-ELEK MiFi Router', 'Huawei 4G Router', 'Mobile Hotspot', 'WiFi Gateway'
]

const locations = [
  'Home Network', 'Office', 'Mobile Location', 'Local Network'
]

const vendors = ['cisco', 'juniper', 'huawei', 'nokia', 'ericsson'] as const
const deviceTypes = ['router', 'switch', 'base-station', 'transmission'] as const
const statuses = ['online', 'offline', 'warning', 'critical'] as const

function randomChoice<T>(array: readonly T[]): T {
  return array[Math.floor(Math.random() * array.length)]
}

function randomIP(): string {
  return `192.168.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`
}

export function generateMockData() {
  const devices: NetworkDevice[] = deviceNames.map((name, index) => ({
    id: generateId(),
    name,
    type: randomChoice(deviceTypes),
    vendor: randomChoice(vendors),
    status: index < 8 ? 'online' : randomChoice(statuses),
    location: randomChoice(locations),
    ipAddress: randomIP(),
    lastSeen: new Date(),
    uptime: Math.floor(Math.random() * 8760 * 3600), // Up to 1 year in seconds
    configVersion: `v${Math.floor(Math.random() * 10) + 1}.${Math.floor(Math.random() * 10)}.${Math.floor(Math.random() * 100)}`
  }))

  // Router/MiFi specific faults (bandwidth, CPU, latency, connectivity)
  const faultDescriptions = [
    // Bandwidth Issues
    { desc: 'Bandwidth degradation detected - download speed below 5 Mbps', type: 'performance', severity: 'high', autoFix: true },
    { desc: 'Upload bandwidth saturated - affecting VoIP quality', type: 'performance', severity: 'medium', autoFix: true },
    { desc: 'Total bandwidth usage exceeding data cap (90% used)', type: 'performance', severity: 'medium', autoFix: false },
    { desc: 'WiFi bandwidth saturation - QoS rules not applied', type: 'performance', severity: 'high', autoFix: true },
    { desc: 'Asymmetric bandwidth detected - upload 10x slower than download', type: 'performance', severity: 'low', autoFix: true },
    
    // CPU Usage Issues
    { desc: 'High CPU utilization (92%) - multiple connected devices', type: 'performance', severity: 'high', autoFix: true },
    { desc: 'CPU throttling active due to sustained load (>85%)', type: 'performance', severity: 'critical', autoFix: true },
    { desc: 'Router CPU spikes detected during peak hours', type: 'performance', severity: 'medium', autoFix: true },
    { desc: 'Background processes consuming excessive CPU (firewall scanning)', type: 'performance', severity: 'medium', autoFix: true },
    
    // Latency Issues
    { desc: 'High latency detected - ping times exceeding 200ms', type: 'performance', severity: 'high', autoFix: true },
    { desc: 'Packet loss causing latency spikes (15% loss rate)', type: 'connectivity', severity: 'critical', autoFix: true },
    { desc: 'DNS latency high - queries taking >500ms', type: 'connectivity', severity: 'medium', autoFix: true },
    { desc: 'Jitter affecting real-time applications (>50ms variance)', type: 'performance', severity: 'high', autoFix: true },
    { desc: 'Cellular tower handoff causing latency spikes', type: 'connectivity', severity: 'medium', autoFix: false },
    
    // Connectivity Issues
    { desc: 'Weak cellular signal strength (-95 dBm)', type: 'connectivity', severity: 'high', autoFix: true },
    { desc: 'Internet connection dropped - no WAN IP assigned', type: 'connectivity', severity: 'critical', autoFix: true },
    { desc: '4G/LTE connection unstable - frequent reconnections', type: 'connectivity', severity: 'high', autoFix: true },
    { desc: 'WiFi clients unable to connect (DHCP pool exhausted)', type: 'configuration', severity: 'critical', autoFix: true },
    { desc: 'Network congestion - bufferbloat detected', type: 'performance', severity: 'medium', autoFix: true },
    
    // Router-Specific Performance
    { desc: 'Memory usage critical (96%) - firmware memory leak suspected', type: 'performance', severity: 'critical', autoFix: true },
    { desc: 'Router overheating (78°C) - thermal throttling active', type: 'hardware', severity: 'high', autoFix: false },
    { desc: 'WiFi channel interference from neighboring networks', type: 'performance', severity: 'medium', autoFix: true },
    { desc: 'Maximum device limit reached - new connections rejected', type: 'configuration', severity: 'high', autoFix: true },
    { desc: 'Firmware outdated - performance optimizations available', type: 'configuration', severity: 'low', autoFix: false }
  ]

  // Smart remediation steps based on fault type
  const getRemediationSteps = (description: string, canAutoFix: boolean): string[] => {
    // DHCP issues
    if (description.includes('DHCP')) {
      return [
        '🔍 Checking DHCP pool configuration',
        '🔧 Expanding DHCP address range to accommodate more clients',
        '♻️ Restarting DHCP service',
        '✅ Verifying client IP assignments',
        canAutoFix ? '🤖 Auto-fix: Increase DHCP pool size and restart service' : '👤 Manual intervention required'
      ]
    }
    
    // DNS issues
    if (description.includes('DNS')) {
      return [
        '🔍 Testing connectivity to primary DNS (8.8.8.8)',
        '🔄 Switching to backup DNS server (1.1.1.1)',
        '🧹 Clearing DNS cache',
        '✅ Verifying DNS resolution',
        canAutoFix ? '🤖 Auto-fix: Configure redundant DNS servers' : '👤 Manual DNS configuration needed'
      ]
    }
    
    // Signal strength issues
    if (description.includes('signal')) {
      return [
        '📡 Analyzing current cell tower connection',
        '🔍 Scanning for better signal sources',
        '📊 Checking signal quality metrics (RSSI, SINR, RSRQ)',
        '🔧 Attempting cell tower re-selection',
        canAutoFix ? '🤖 Auto-fix: Force reconnect to strongest tower' : '👤 Consider relocating device or external antenna'
      ]
    }
    
    // CPU/Memory issues
    if (description.includes('CPU') || description.includes('Memory')) {
      return [
        '🔍 Identifying resource-intensive processes',
        '🧹 Clearing system cache and temporary files',
        '🔌 Disconnecting idle devices to reduce load',
        '♻️ Restarting non-critical services',
        canAutoFix ? '🤖 Auto-fix: Kill unnecessary processes and clear cache' : '⚠️ Firmware update or device reboot recommended'
      ]
    }
    
    // WAN/Internet connection issues
    if (description.includes('WAN') || description.includes('Internet')) {
      return [
        '🔍 Checking SIM card status and carrier registration',
        '📡 Verifying LTE/4G network availability',
        '🔄 Releasing and renewing WAN IP address',
        '♻️ Reconnecting to cellular network',
        canAutoFix ? '🤖 Auto-fix: Force network re-registration' : '👤 Contact carrier if issue persists'
      ]
    }
    
    // WiFi security issues
    if (description.includes('security') || description.includes('WEP')) {
      return [
        '🔍 Auditing current WiFi security settings',
        '🔐 Upgrading encryption to WPA3/WPA2-AES',
        '🔑 Generating strong WiFi password',
        '✅ Verifying security protocol implementation',
        canAutoFix ? '🤖 Auto-fix: Apply WPA3 encryption and rotate password' : '👤 Manual password update required'
      ]
    }
    
    // QoS/Bandwidth issues
    if (description.includes('bandwidth') || description.includes('QoS')) {
      return [
        '🔍 Analyzing traffic patterns and bandwidth usage',
        '⚡ Configuring Quality of Service (QoS) rules',
        '🎯 Prioritizing critical applications',
        '🔧 Applying bandwidth limits to heavy users',
        canAutoFix ? '🤖 Auto-fix: Enable smart QoS with traffic shaping' : '👤 Manual QoS configuration recommended'
      ]
    }
    
    // Firewall issues
    if (description.includes('Firewall')) {
      return [
        '🔍 Reviewing firewall rule configuration',
        '📋 Identifying blocked legitimate traffic',
        '🔧 Creating exception rules for required services',
        '✅ Testing connectivity after rule changes',
        canAutoFix ? '🤖 Auto-fix: Add whitelist rules for common services' : '👤 Review and update firewall rules manually'
      ]
    }
    
    // APN configuration
    if (description.includes('APN')) {
      return [
        '🔍 Detecting carrier network information',
        '📡 Retrieving correct APN settings for carrier',
        '🔧 Updating APN configuration (Name, APN, Auth Type)',
        '♻️ Reconnecting to cellular network',
        canAutoFix ? '🤖 Auto-fix: Auto-configure APN based on carrier detection' : '👤 Manual APN entry required'
      ]
    }
    
    // WiFi channel interference
    if (description.includes('channel') || description.includes('interference')) {
      return [
        '📊 Scanning WiFi channels for interference',
        '🔍 Analyzing neighboring WiFi networks',
        '📡 Selecting optimal channel (1, 6, or 11 for 2.4GHz)',
        '🔧 Switching to less congested channel',
        canAutoFix ? '🤖 Auto-fix: Enable auto-channel selection' : '👤 Consider switching to 5GHz band'
      ]
    }
    
    // Device limit
    if (description.includes('device limit') || description.includes('Maximum')) {
      return [
        '🔍 Listing all connected devices',
        '🧹 Removing inactive/unknown devices',
        '⚙️ Increasing maximum client limit if supported',
        '✅ Verifying new device can connect',
        canAutoFix ? '🤖 Auto-fix: Disconnect idle devices and increase limit' : '👤 Consider upgrading to higher-capacity router'
      ]
    }
    
    // Generic remediation
    return [
      '🔍 Running automated diagnostics',
      '📊 Analyzing system logs and metrics',
      '🔧 Applying recommended configuration changes',
      '♻️ Restarting affected services',
      canAutoFix ? '🤖 Auto-fix available: Click "Fix Now" to apply' : '👤 Manual troubleshooting required'
    ]
  }

  const faults: Fault[] = Array.from({ length: 20 }, (_, index) => {
    // All faults are for the MiFi router - use first device (T-ELEK MiFi Router)
    const device = devices[0]
    // Create faults with recent timestamps - last 3 days, with more recent ones more active
    const hoursAgo = index < 8 ? Math.random() * 2 : Math.random() * 72 // First 8 are very recent (0-2 hours)
    const detectedAt = new Date(Date.now() - hoursAgo * 60 * 60 * 1000)
    
    // More recent faults are more likely to be active
    const isResolved = hoursAgo > 24 || Math.random() > 0.6 // Old faults or 40% chance resolved
    const isActive = !isResolved && Math.random() > 0.3 // 70% of unresolved are active
    
    const faultData = randomChoice(faultDescriptions)
    const mttd = Math.floor(Math.random() * 300) + 30 // 30-330 seconds
    const mttl = Math.floor(Math.random() * 600) + 60 // 1-11 minutes
    // Auto-fixable faults resolve faster (2-15 min), manual ones take longer (10-45 min)
    const mttr = isResolved 
      ? (faultData.autoFix 
          ? Math.floor(Math.random() * 780) + 120   // 2-15 minutes for auto-fix
          : Math.floor(Math.random() * 2100) + 600) // 10-45 minutes for manual
      : undefined

    return {
      id: generateId(),
      deviceId: device.id,
      deviceName: device.name,
      type: faultData.type as any,
      severity: faultData.severity as any,
      status: isResolved ? 'resolved' : (isActive ? 'active' : 'investigating'),
      description: faultData.desc,
      detectedAt,
      resolvedAt: isResolved ? new Date(detectedAt.getTime() + (mttd + mttl + (mttr || 0)) * 1000) : undefined,
      mttd,
      mttl,
      mttr,
      remediationSteps: getRemediationSteps(faultData.desc, faultData.autoFix),
      automatedFix: faultData.autoFix
    }
  })

  return { devices, faults }
}

// Generate comprehensive router logs
export function generateMockRouterLogs(count: number = 100) {
  const logTemplates = [
    // Connection/Authentication
    { level: 'info', facility: 'AUTH', message: 'Device {mac} authenticated successfully via WPA2-PSK' },
    { level: 'info', facility: 'DHCP', message: 'Assigned IP {ip} to device {hostname} (MAC: {mac})' },
    { level: 'warning', facility: 'AUTH', message: 'Failed authentication attempt from unknown device {mac}' },
    { level: 'info', facility: 'CONN', message: 'Client {hostname} connected via WiFi (Signal: {signal}dBm)' },
    { level: 'info', facility: 'CONN', message: 'Client {hostname} disconnected after {duration} session' },
    
    // Performance
    { level: 'warning', facility: 'CPU', message: 'CPU usage high: {cpu}% - {devices} active devices' },
    { level: 'critical', facility: 'CPU', message: 'CPU throttling activated - load exceeded {threshold}%' },
    { level: 'info', facility: 'MEMORY', message: 'Memory usage: {memory}% ({used}MB / {total}MB)' },
    { level: 'warning', facility: 'MEMORY', message: 'Memory threshold exceeded: {memory}% in use' },
    { level: 'info', facility: 'TEMP', message: 'Router temperature: {temp}°C (Status: {status})' },
    { level: 'warning', facility: 'TEMP', message: 'High temperature detected: {temp}°C - enabling thermal management' },
    
    // Bandwidth
    { level: 'info', facility: 'BANDWIDTH', message: 'Current bandwidth: ↓{down}Mbps ↑{up}Mbps' },
    { level: 'warning', facility: 'BANDWIDTH', message: 'Bandwidth degradation: Download speed dropped to {speed}Mbps' },
    { level: 'info', facility: 'QOS', message: 'QoS policy applied - prioritizing {service} traffic' },
    { level: 'warning', facility: 'BANDWIDTH', message: 'Data usage warning: {percent}% of cap reached' },
    
    // Network
    { level: 'info', facility: 'LTE', message: '4G connection established - Signal: {signal}dBm, RSRQ: {rsrq}' },
    { level: 'warning', facility: 'LTE', message: 'Weak signal detected: {signal}dBm - attempting tower re-selection' },
    { level: 'critical', facility: 'WAN', message: 'WAN connection lost - attempting reconnection' },
    { level: 'info', facility: 'WAN', message: 'WAN IP renewed: {ip}' },
    { level: 'info', facility: 'DNS', message: 'DNS query resolved: {domain} → {ip} ({time}ms)' },
    { level: 'warning', facility: 'DNS', message: 'DNS timeout for {domain} - switching to backup server' },
    
    // WiFi
    { level: 'info', facility: 'WIFI', message: 'WiFi channel changed to {channel} (2.4GHz) due to interference' },
    { level: 'info', facility: 'WIFI', message: '5GHz WiFi enabled on channel {channel} - {bandwidth}MHz' },
    { level: 'warning', facility: 'WIFI', message: 'WiFi congestion detected - {clients} clients on same channel' },
    { level: 'info', facility: 'WIFI', message: 'WiFi roaming: {device} switched to optimal access point' },
    
    // Security
    { level: 'warning', facility: 'FIREWALL', message: 'Blocked incoming connection from {ip}:{port}' },
    { level: 'info', facility: 'FIREWALL', message: 'NAT translation: {internal_ip}:{internal_port} → {external_ip}:{external_port}' },
    { level: 'critical', facility: 'SECURITY', message: 'Potential DoS attack detected from {ip} - rate limiting applied' },
    { level: 'warning', facility: 'SECURITY', message: 'Multiple failed login attempts from {ip}' },
    
    // System
    { level: 'info', facility: 'SYSTEM', message: 'Router uptime: {uptime}' },
    { level: 'info', facility: 'FIRMWARE', message: 'Firmware version {version} running - {patches} security patches applied' },
    { level: 'warning', facility: 'FIRMWARE', message: 'New firmware available: {version} - {features} improvements' },
    { level: 'info', facility: 'BACKUP', message: 'Configuration backup completed successfully' }
  ]
  
  const macs = ['00:08:22:d6:27:60', 'ae:25:a7:96:de:d8', '82:45:63:e0:63:13', '08:d4:0c:05:b4:e6']
  const hostnames = ['iPhone', 'AlwinTwac', 'Redmi-Note-13-Pro-5G', 'android-device']
  const domains = ['google.com', 'facebook.com', 'youtube.com', 'netflix.com', 'amazon.com']
  
  const logs: any[] = []
  
  for (let i = 0; i < count; i++) {
    const template = randomChoice(logTemplates)
    // For initial logs, spread over last 24 hours
    const hoursAgo = Math.random() * 24
    const timestamp = new Date(Date.now() - hoursAgo * 60 * 60 * 1000)
    
    // Replace placeholders with random values
    let message = template.message
      .replace('{mac}', randomChoice(macs))
      .replace('{hostname}', randomChoice(hostnames))
      .replace('{ip}', `192.168.100.${Math.floor(Math.random() * 254) + 1}`)
      .replace('{signal}', String(-Math.floor(Math.random() * 30) - 50))
      .replace('{duration}', `${Math.floor(Math.random() * 120)}m`)
      .replace('{cpu}', String(Math.floor(Math.random() * 40) + 60))
      .replace('{devices}', String(Math.floor(Math.random() * 20) + 1))
      .replace('{threshold}', '85')
      .replace('{memory}', String(Math.floor(Math.random() * 30) + 70))
      .replace('{used}', String(Math.floor(Math.random() * 200) + 100))
      .replace('{total}', '512')
      .replace('{temp}', String(Math.floor(Math.random() * 25) + 50))
      .replace('{status}', Math.random() > 0.7 ? 'Warning' : 'Normal')
      .replace('{down}', String((Math.random() * 50 + 10).toFixed(1)))
      .replace('{up}', String((Math.random() * 10 + 2).toFixed(1)))
      .replace('{speed}', String((Math.random() * 10 + 2).toFixed(1)))
      .replace('{service}', randomChoice(['VoIP', 'Video', 'Gaming', 'Streaming']))
      .replace('{percent}', String(Math.floor(Math.random() * 30) + 70))
      .replace('{rsrq}', String(-Math.floor(Math.random() * 10) - 5))
      .replace('{domain}', randomChoice(domains))
      .replace('{time}', String(Math.floor(Math.random() * 100) + 10))
      .replace('{channel}', String(randomChoice([1, 6, 11, 36, 40, 44, 48])))
      .replace('{bandwidth}', randomChoice(['20', '40', '80']))
      .replace('{clients}', String(Math.floor(Math.random() * 15) + 5))
      .replace('{device}', randomChoice(hostnames))
      .replace('{port}', String(Math.floor(Math.random() * 60000) + 1024))
      .replace('{internal_ip}', `192.168.100.${Math.floor(Math.random() * 254) + 1}`)
      .replace('{external_ip}', `${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`)
      .replace('{internal_port}', String(Math.floor(Math.random() * 60000) + 1024))
      .replace('{external_port}', String(Math.floor(Math.random() * 60000) + 1024))
      .replace('{uptime}', `${Math.floor(Math.random() * 30)}d ${Math.floor(Math.random() * 24)}h ${Math.floor(Math.random() * 60)}m`)
      .replace('{version}', `v${Math.floor(Math.random() * 5) + 1}.${Math.floor(Math.random() * 10)}.${Math.floor(Math.random() * 100)}`)
      .replace('{patches}', String(Math.floor(Math.random() * 10) + 5))
      .replace('{features}', String(Math.floor(Math.random() * 20) + 10))
    
    logs.push({
      timestamp,
      level: template.level,
      facility: template.facility,
      message,
      raw: `[${timestamp.toISOString()}] [${template.facility}] [${template.level.toUpperCase()}] ${message}`
    })
  }
  
  // Sort by timestamp descending (newest first)
  return logs.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
}

// Generate a single streaming log entry with current timestamp
export function generateStreamingLog() {
  const logTemplates = [
    { level: 'info', facility: 'CONN', message: 'Client {hostname} connected via WiFi (Signal: {signal}dBm)' },
    { level: 'info', facility: 'DHCP', message: 'Assigned IP {ip} to device {hostname} (MAC: {mac})' },
    { level: 'info', facility: 'BANDWIDTH', message: 'Current bandwidth: ↓{down}Mbps ↑{up}Mbps' },
    { level: 'info', facility: 'CPU', message: 'CPU usage: {cpu}%' },
    { level: 'info', facility: 'MEMORY', message: 'Memory usage: {memory}%' },
    { level: 'info', facility: 'LTE', message: '4G signal: {signal}dBm, RSRQ: {rsrq}' },
    { level: 'info', facility: 'DNS', message: 'DNS query resolved: {domain} ({time}ms)' },
    { level: 'info', facility: 'WIFI', message: 'WiFi status: {clients} clients connected' },
    { level: 'warning', facility: 'CPU', message: 'CPU usage elevated: {cpu}%' },
    { level: 'info', facility: 'TEMP', message: 'Router temperature: {temp}°C' }
  ]
  
  const macs = ['00:08:22:d6:27:60', 'ae:25:a7:96:de:d8', '82:45:63:e0:63:13', '08:d4:0c:05:b4:e6']
  const hostnames = ['iPhone', 'AlwinTwac', 'Redmi-Note-13-Pro-5G', 'android-device']
  const domains = ['google.com', 'facebook.com', 'youtube.com', 'netflix.com']
  
  function randomChoice<T>(array: T[]): T {
    return array[Math.floor(Math.random() * array.length)]
  }
  
  const template = randomChoice(logTemplates)
  const timestamp = new Date() // Current time for streaming
  
  let message = template.message
    .replace('{mac}', randomChoice(macs))
    .replace('{hostname}', randomChoice(hostnames))
    .replace('{ip}', `192.168.100.${Math.floor(Math.random() * 254) + 1}`)
    .replace('{signal}', String(-Math.floor(Math.random() * 30) - 50))
    .replace('{cpu}', String(Math.floor(Math.random() * 40) + 50))
    .replace('{memory}', String(Math.floor(Math.random() * 30) + 60))
    .replace('{down}', String((Math.random() * 30 + 10).toFixed(1)))
    .replace('{up}', String((Math.random() * 8 + 2).toFixed(1)))
    .replace('{rsrq}', String(-Math.floor(Math.random() * 10) - 5))
    .replace('{domain}', randomChoice(domains))
    .replace('{time}', String(Math.floor(Math.random() * 100) + 10))
    .replace('{clients}', String(Math.floor(Math.random() * 8) + 1))
    .replace('{temp}', String(Math.floor(Math.random() * 20) + 50))
  
  return {
    timestamp,
    level: template.level as 'debug' | 'info' | 'warning' | 'error' | 'critical',
    facility: template.facility,
    message,
    raw: `[${timestamp.toISOString()}] [${template.facility}] [${template.level.toUpperCase()}] ${message}`
  }
}
