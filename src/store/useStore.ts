import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

export interface NetworkDevice {
  id: string
  name: string
  type: 'router' | 'switch' | 'base-station' | 'transmission'
  vendor: 'cisco' | 'juniper' | 'huawei' | 'nokia' | 'ericsson' | 'unknown'
  status: 'online' | 'offline' | 'warning' | 'critical'
  location: string
  ipAddress: string
  lastSeen: Date
  uptime: number
  configVersion: string
}

export interface Fault {
  id: string
  deviceId: string
  deviceName: string
  type: 'configuration' | 'hardware' | 'protocol' | 'external' | 'connectivity' | 'performance'
  severity: 'low' | 'medium' | 'high' | 'critical'
  status: 'active' | 'investigating' | 'resolved'
  description: string
  detectedAt: Date
  resolvedAt?: Date
  mttd: number // seconds
  mttl: number // seconds
  mttr?: number // seconds
  remediationSteps?: string[]
  automatedFix: boolean
}

export interface LogEntry {
  timestamp: Date
  level: 'debug' | 'info' | 'warning' | 'error' | 'critical'
  facility: string
  message: string
  raw: string
}

export interface AIAnalysis {
  severity: 'low' | 'medium' | 'high' | 'critical'
  category: 'configuration' | 'hardware' | 'protocol' | 'security' | 'performance'
  summary: string
  recommendations: string[]
  confidence: number
}

export interface DeviceEvent {
  id: string
  eventType: 'connected' | 'disconnected'
  deviceCount: number
  previousCount: number
  change: number
  timestamp: Date
  routerIp?: string
  read: boolean
}

export interface ConnectedDevice {
  hostname: string
  ip: string | null
  mac: string | null
  connectionType: 'WiFi' | 'Ethernet' | 'LAN' | 'Gateway'
  signalStrength: string | null
  connectedTime: string | null
  connectedSince: number | null // Timestamp for dynamic calculations
  bandwidth: string | null
  speed: string | null
  status: 'online' | 'offline'
  deviceType?: string // Optional: mobile, computer, tablet, router, etc.
  vendor?: string // Optional: device manufacturer
  latency?: number | null // Optional: ping latency in ms
}

export interface PerformanceMetrics {
  mttd: {
    current: number
    target: number
    trend: number[]
  }
  mttl: {
    current: number
    target: number
    trend: number[]
  }
  mttr: {
    current: number
    target: number
    trend: number[]
  }
  siteVisits: {
    current: number
    baseline: number
    reduction: number
  }
  automationRate: number
  faultResolutionRate: number
}

interface AppState {
  // Theme
  isDarkMode: boolean
  toggleTheme: () => void

  // Network devices
  devices: NetworkDevice[]
  setDevices: (devices: NetworkDevice[]) => void
  updateDevice: (id: string, updates: Partial<NetworkDevice>) => void
  addRouterDevice: (ip: string, routerInfo: any) => void

  // Faults
  faults: Fault[]
  setFaults: (faults: Fault[]) => void
  addFault: (fault: Fault) => void
  updateFault: (id: string, updates: Partial<Fault>) => void
  resolveFault: (id: string) => void

  // Logs
  logs: LogEntry[]
  aiAnalyses: Map<string, AIAnalysis>
  setLogs: (logs: LogEntry[]) => void
  addLog: (log: LogEntry) => void
  addAIAnalysis: (logId: string, analysis: AIAnalysis) => void
  clearLogs: () => void

  // Router connection status
  isRouterConnected: boolean
  setIsRouterConnected: (connected: boolean) => void
  connectionStartTime: number | null
  setConnectionStartTime: (time: number | null) => void

  // Device events
  deviceEvents: DeviceEvent[]
  connectedDeviceCount: number
  addDeviceEvent: (event: DeviceEvent) => void
  setConnectedDeviceCount: (count: number) => void
  markDeviceEventRead: (id: string) => void
  clearDeviceEvents: () => void

  // Connected devices from router
  connectedDevices: ConnectedDevice[]
  setConnectedDevices: (devices: ConnectedDevice[]) => void
  wifiDevices: number
  lanDevices: number
  setWifiDevices: (count: number) => void
  setLanDevices: (count: number) => void

  // Performance metrics
  metrics: PerformanceMetrics
  setMetrics: (metrics: PerformanceMetrics) => void

  // UI state
  selectedDevice: string | null
  setSelectedDevice: (deviceId: string | null) => void
  sidebarCollapsed: boolean
  setSidebarCollapsed: (collapsed: boolean) => void
}

export const useStore = create<AppState>()(
  persist(
    (set, _get) => ({
      // Theme
      isDarkMode: false,
      toggleTheme: () => set((state: AppState) => ({ isDarkMode: !state.isDarkMode })),

  // Network devices - start with empty array, will be populated by real router connections
  devices: [],
  setDevices: (devices: NetworkDevice[]) => set({ devices }),
  updateDevice: (id: string, updates: Partial<NetworkDevice>) =>
    set((state: AppState) => ({
      devices: state.devices.map((device: NetworkDevice) =>
        device.id === id ? { ...device, ...updates } : device
      ),
    })),

  // Add router device when connecting
  addRouterDevice: (ip: string, routerInfo: any) =>
    set((state: AppState) => {
      const existingDevice = state.devices.find((d: NetworkDevice) => d.id === ip)
      if (existingDevice) {
        // Update existing device
        return {
          devices: state.devices.map((d: NetworkDevice) =>
            d.id === ip
              ? {
                  ...d,
                  name: routerInfo.hostname || `Router-${ip}`,
                  status: 'online',
                  lastSeen: new Date(),
                  ipAddress: ip,
                  uptime: routerInfo.uptime || 0,
                  configVersion: routerInfo.version || 'Unknown'
                }
              : d
          )
        }
      } else {
        // Add new device
        const newDevice: NetworkDevice = {
          id: ip,
          name: routerInfo.hostname || `Router-${ip}`,
          type: 'router',
          vendor: 'unknown',
          status: 'online',
          location: 'Network',
          ipAddress: ip,
          lastSeen: new Date(),
          uptime: routerInfo.uptime || 0,
          configVersion: routerInfo.version || 'Unknown'
        }
        return { devices: [...state.devices, newDevice] }
      }
    }),

  // Faults
  faults: [],
  setFaults: (faults: Fault[]) => set({ faults }),
  addFault: (fault: Fault) =>
    set((state: AppState) => ({ faults: [...state.faults, fault] })),
  updateFault: (id: string, updates: Partial<Fault>) =>
    set((state: AppState) => ({
      faults: state.faults.map((fault: Fault) =>
        fault.id === id ? { ...fault, ...updates } : fault
      ),
    })),
  resolveFault: (id: string) =>
    set((state: AppState) => ({
      faults: state.faults.map((fault: Fault) =>
        fault.id === id
          ? { ...fault, status: 'resolved' as const, resolvedAt: new Date() }
          : fault
      ),
    })),

  // Logs
  logs: [],
  aiAnalyses: new Map(),
  setLogs: (logs: LogEntry[]) => set({ logs }),
  addLog: (log: LogEntry) =>
    set((state: AppState) => ({
      logs: [...state.logs.slice(-999), log] // Keep last 1000 logs
    })),
  addAIAnalysis: (logId: string, analysis: AIAnalysis) =>
    set((state: AppState) => ({
      aiAnalyses: new Map(state.aiAnalyses.set(logId, analysis))
    })),
  clearLogs: () => set({ logs: [], aiAnalyses: new Map() }),

  // Router connection status
  isRouterConnected: false,
  setIsRouterConnected: (connected: boolean) => set({ isRouterConnected: connected }),
  connectionStartTime: null,
  setConnectionStartTime: (time: number | null) => set({ connectionStartTime: time }),

  // Device events
  deviceEvents: [],
  connectedDeviceCount: 0,
  addDeviceEvent: (event: DeviceEvent) =>
    set((state: AppState) => ({
      deviceEvents: [...state.deviceEvents, event].slice(-100), // Keep last 100 events
      connectedDeviceCount: event.deviceCount
    })),
  setConnectedDeviceCount: (count: number) => set({ connectedDeviceCount: count }),
  markDeviceEventRead: (id: string) =>
    set((state: AppState) => ({
      deviceEvents: state.deviceEvents.map((e: DeviceEvent) =>
        e.id === id ? { ...e, read: true } : e
      )
    })),
  clearDeviceEvents: () => set({ deviceEvents: [] }),

      // Connected devices from router
      connectedDevices: [],
      setConnectedDevices: (devices: ConnectedDevice[]) => {
        console.log(`💾 Storing ${devices.length} devices in Zustand store (will persist to localStorage)`)
        set({ connectedDevices: devices })
      },
      wifiDevices: 0,
      lanDevices: 0,
      setWifiDevices: (count: number) => {
        console.log(`💾 Storing WiFi count: ${count}`)
        set({ wifiDevices: count })
      },
      setLanDevices: (count: number) => {
        console.log(`💾 Storing LAN count: ${count}`)
        set({ lanDevices: count })
      },

  // Performance metrics
  metrics: {
    mttd: { current: 45, target: 60, trend: [65, 58, 52, 48, 45] },
    mttl: { current: 180, target: 240, trend: [280, 250, 220, 200, 180] },
    mttr: { current: 480, target: 5400, trend: [6200, 5800, 5400, 5000, 480] },
    siteVisits: { current: 32, baseline: 45, reduction: 28.9 },
    automationRate: 68.5,
    faultResolutionRate: 94.2,
  },
  setMetrics: (metrics: PerformanceMetrics) => set({ metrics }),

      // UI state
      selectedDevice: null,
      setSelectedDevice: (deviceId: string | null) => set({ selectedDevice: deviceId }),
      sidebarCollapsed: false,
      setSidebarCollapsed: (collapsed: boolean) => set({ sidebarCollapsed: collapsed }),
    }),
    {
      name: 'router-monitor-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        // Persist only critical device data - DO NOT persist connectionStartTime (should reset on reload)
        connectedDevices: state.connectedDevices,
        wifiDevices: state.wifiDevices,
        lanDevices: state.lanDevices,
        connectedDeviceCount: state.connectedDeviceCount,
        isRouterConnected: false, // Always reset on reload
        isDarkMode: state.isDarkMode,
      }),
      merge: (persistedState: any, currentState: any) => {
        console.log('🔄 Restoring persisted state from localStorage...')
        console.log(`📊 Persisted: ${persistedState?.connectedDevices?.length || 0} devices, WiFi: ${persistedState?.wifiDevices || 0}, LAN: ${persistedState?.lanDevices || 0}`)
        return {
          ...currentState,
          ...persistedState,
        }
      },
    }
  )
)
