# Real-Time Device Monitoring

## Overview

The system now includes comprehensive real-time device monitoring that tracks the number of connected devices to your router and provides instant alerts when devices connect or disconnect.

## Features

### 1. **Live Device Count Display**
- Real-time display of currently connected devices
- Located in a dedicated "Connected Devices Monitor" card on the dashboard
- Shows current count with live update indicator
- Visual "Live" badge when actively monitoring

### 2. **Connection/Disconnection Alerts**
- Instant notifications when devices connect or disconnect
- Visual alerts in the notification bell (top right)
- Detailed event information including:
  - Number of devices that changed
  - Previous and current device counts
  - Timestamp of the event
  - Change direction (up/down indicators)

### 3. **Recent Activity History**
- Shows the last 5 device connection events
- Color-coded indicators:
  - Green (🟢): Device connected
  - Orange (🟠): Device disconnected
- Time-relative timestamps ("2 minutes ago", etc.)
- Statistics showing peak device count and total changes

### 4. **Backend Tracking System**
- Continuous monitoring via web interface scraping
- Checks router status every 30 seconds
- Intelligent change detection with history tracking
- Broadcasts events via WebSocket for real-time updates

## How It Works

### Backend (Server)

1. **Device Tracking**: The server maintains a `deviceTracker` Map that stores:
   - Current device count per router
   - Historical changes (last 50 events)
   - Last check timestamp

2. **Change Detection**: When polling the router:
   - Compares current device count with previous count
   - Detects new connections (count increases)
   - Detects disconnections (count decreases)
   - Logs the change with detailed information

3. **Event Broadcasting**: When changes are detected:
   - Creates a `device-event` message
   - Broadcasts via WebSocket to all connected clients
   - Includes event type, counts, and change amount

### Frontend (React)

1. **Store Management** (`useStore`):
   - Tracks `deviceEvents` array (last 100 events)
   - Maintains `connectedDeviceCount` state
   - Provides actions: `addDeviceEvent`, `setConnectedDeviceCount`

2. **ConnectedDevicesMonitor Component**:
   - Displays current device count
   - Shows recent activity with animations
   - Calculates statistics (peak, changes)
   - Listens for WebSocket device events

3. **NotificationSystem Component**:
   - Shows device connection alerts in notification panel
   - Displays unread device events with distinctive icons
   - Groups with other system notifications

4. **RouterService**:
   - Manages WebSocket connection
   - Receives `device-event` messages from backend
   - Dispatches custom events to components

## Usage

### Starting Device Monitoring

1. **Connect to Your Router**:
   ```
   Go to Router Connection page
   Enter router IP (e.g., 192.168.1.1)
   Select "Web Interface" protocol
   Click "Connect"
   ```

2. **View Dashboard**:
   - Device count appears immediately in "Connected Devices Monitor" card
   - Shows "Live" badge when actively monitoring
   - "Recent Activity" section initially shows "Monitoring for device changes..."

3. **Watch for Changes**:
   - When devices connect/disconnect, you'll see:
     - Real-time count update
     - New event in Recent Activity
     - Notification bell badge increment
     - Log entry in the system logs

### Understanding the Display

**Connected Devices Monitor Card:**
- **Large Number**: Current connected device count
- **Live Badge**: Green dot = actively monitoring
- **Recent Activity**: Last 5 connection events with:
  - Icon: WiFi (connected) or WiFi-off (disconnected)
  - Description: "Device Connected" or "Device Disconnected"
  - Badge: Shows +/- change amount
  - Timestamp: Relative time

**Notification Panel:**
- Click bell icon (top right) to open
- Device events shown with WiFi icons
- Format: "X device(s) connected/disconnected (old count → new count)"
- Click any notification to mark as read

### API Endpoints

**Get Device History:**
```
GET /api/router/:ip/device-history

Response:
{
  "currentCount": 5,
  "history": [
    {
      "timestamp": "2024-01-01T10:30:00Z",
      "deviceCount": 5,
      "change": 1
    }
  ],
  "lastCheck": "2024-01-01T10:30:00Z"
}
```

## Configuration

### Monitoring Interval
The system checks for device count changes every **30 seconds** by default.

To modify, edit in `server/server.js`:
```javascript
const monitoringInterval = setInterval(async () => {
  // ... monitoring code ...
}, 30000) // Change this value (in milliseconds)
```

### History Retention
- Frontend: Stores last **100 device events**
- Backend: Stores last **50 history entries per router**

To modify, edit:
- Frontend: `src/store/useStore.ts` → `deviceEvents: [...state.deviceEvents, event].slice(-100)`
- Backend: `server/server.js` → `if (tracker.history.length > 50)`

### Event Filtering
Current implementation tracks all device count changes. For filtering minor fluctuations, add a threshold:

```javascript
// In trackDeviceChanges function
if (Math.abs(change) >= 2) { // Only track changes of 2+ devices
  // ... broadcast event ...
}
```

## Troubleshooting

### No Device Count Showing
1. **Check Router Connection**: Ensure you're connected to a router
2. **Verify Web Interface**: Router must be accessible via HTTP
3. **Check Browser Console**: Look for WebSocket connection errors
4. **Router Compatibility**: Some routers don't expose device count in web interface

### Events Not Appearing
1. **WebSocket Connection**: Check if WebSocket is connected (browser dev tools → Network → WS)
2. **Router IP Subscription**: Verify client subscribed to correct router IP
3. **Server Logs**: Check server console for "Broadcasting device event" messages

### Inaccurate Device Counts
1. **Router Reporting**: Count depends on router's internal reporting
2. **DHCP vs Connected**: Some routers show DHCP leases, not active connections
3. **Refresh Delay**: 30-second polling interval means up to 30s delay

## Advanced Features

### Custom Alerts
You can add custom alert logic by modifying `trackDeviceChanges`:

```javascript
// Alert on significant changes
if (Math.abs(change) >= 5) {
  broadcastLog(routerIp, 'critical', 'DEVICES', 
    `Large device change detected: ${change}`)
}
```

### Integration with External Systems
Use the WebSocket events to trigger external actions:

```javascript
// In your custom code
window.addEventListener('deviceEvent', (event) => {
  const { eventType, deviceCount } = event.detail.event
  
  // Send to external monitoring
  fetch('https://your-monitoring-service.com/webhook', {
    method: 'POST',
    body: JSON.stringify({ eventType, deviceCount })
  })
})
```

## Technical Details

### WebSocket Message Format

**Device Event Message:**
```json
{
  "type": "device-event",
  "routerIp": "192.168.1.1",
  "event": {
    "eventType": "connected",
    "deviceCount": 5,
    "previousCount": 4,
    "change": 1,
    "timestamp": "2024-01-01T10:30:00Z"
  },
  "timestamp": "2024-01-01T10:30:00Z"
}
```

### Data Flow
```
Router Web Interface
    ↓ (HTTP polling every 30s)
Server.js - extractConnectedDevices()
    ↓
trackDeviceChanges() - Detect changes
    ↓
broadcastDeviceEvent() - WebSocket broadcast
    ↓
RouterService.ts - Receive & dispatch
    ↓
ConnectedDevicesMonitor.tsx - Display
    ↓
useStore - State management
```

## Future Enhancements

Potential improvements to consider:
1. **Individual Device Tracking**: Track specific devices by MAC/IP
2. **Device Names**: Display device hostnames/names
3. **Historical Charts**: Graph device count over time
4. **Threshold Alerts**: Configurable alerts for specific counts
5. **Email/SMS Notifications**: External notification channels
6. **Device Groups**: Categorize devices (mobile, IoT, etc.)

## Support

For issues or questions:
1. Check server logs: `cd server && npm run dev`
2. Check browser console for frontend errors
3. Verify router web interface is accessible
4. Review WebSocket connection in browser dev tools
