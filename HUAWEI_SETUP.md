# Huawei EchoLife HG8145V5 Setup Guide

## 🚀 Quick Start

Your system now supports **Puppeteer-based scraping** for your Huawei EchoLife HG8145V5 router, providing accurate device counts even in enterprise networks!

## ✨ What's New

- **🚀 Huawei Puppeteer Protocol**: Automated browser-based scraping with full authentication support
- **🔐 Secure Login**: Handles your router's login credentials securely
- **📊 Accurate Counts**: Gets real device counts from the router's web interface
- **🔄 Real-time Updates**: Monitors every 60 seconds automatically
- **🔔 Smart Alerts**: Notifies you when devices connect/disconnect

## 📝 Setup Instructions

### 1. **Start the Backend Server**

```bash
cd server
npm install   # If you haven't installed dependencies
npm run dev
```

The server will start on `http://localhost:3001`

### 2. **Start the Frontend**

In a new terminal:

```bash
npm run dev
```

The app will open at `http://localhost:5173`

### 3. **Connect to Your Huawei Router**

1. Click **"Connect Router"** button (top right)
2. Select **"🚀 Huawei Puppeteer (Recommended)"** from the Protocol dropdown
3. Enter your router details:
   - **Router IP**: Your router's IP address (e.g., `192.168.1.1`)
   - **Username**: Your router admin username (default: `admin`)
   - **Password**: Your router admin password (required)
   - **Port**: Leave as `80` (default HTTP port)

4. Click **"Connect"**

### 4. **View Device Monitoring**

Once connected:
- Navigate to the **Dashboard**
- Look for the **"Connected Devices Monitor"** card
- You'll see:
  - Current device count
  - Recent connection/disconnection events
  - Live monitoring badge
  - Real-time notifications

## 🔍 How It Works

### Puppeteer Scraping Process

1. **Launch Browser**: Puppeteer opens a headless Chrome browser
2. **Navigate**: Goes to your router's web interface (`http://[your-router-ip]`)
3. **Login**: Automatically fills in username and password
4. **Authenticate**: Submits login form and waits for success
5. **Navigate to Devices**: Finds the connected devices page
6. **Extract Data**: Scrapes device count and device list
7. **Monitor**: Repeats every 60 seconds to detect changes

### Data Extraction

The scraper uses multiple methods to find device count:
- **Table Counting**: Counts rows in device tables
- **Text Parsing**: Looks for patterns like "Connected devices: 5"
- **Element Detection**: Finds device-related HTML elements
- **WiFi/LAN Split**: Separately counts WiFi and LAN clients

### Device Change Detection

When device count changes:
- **Compare**: Checks against previous count
- **Detect**: Identifies if devices connected or disconnected
- **Alert**: Creates notification with details
- **Broadcast**: Sends WebSocket message to frontend
- **Display**: Updates dashboard and notifications in real-time

## 🎯 Features

### Real-Time Monitoring

- ✅ **Accurate Device Count**: Gets actual count from router (not just ARP scan)
- ✅ **WiFi + LAN Breakdown**: Shows separate counts for wireless and wired devices
- ✅ **Connection Events**: Detects when devices join or leave the network
- ✅ **Historical Data**: Tracks last 50 device changes
- ✅ **Live Updates**: Dashboard updates every 60 seconds automatically

### Smart Alerts

- 🔔 **Connection Alerts**: Notification when devices connect
- 🔔 **Disconnection Alerts**: Notification when devices disconnect
- 🔔 **Visual Indicators**: Green for connections, orange for disconnections
- 🔔 **Notification Bell**: Badge shows unread events
- 🔔 **Recent Activity**: Shows last 5 events with timestamps

### Enterprise Network Support

Unlike ARP scanning (which only sees devices on your local subnet), Puppeteer scraping:
- ✅ Sees **all devices** connected to the router
- ✅ Works in **enterprise networks** with VLANs
- ✅ Counts devices **behind NAT**
- ✅ Includes **wireless and wired** devices
- ✅ Shows **router's actual device list**

## ⚙️ Configuration

### Monitoring Interval

Default: **60 seconds**

To change, edit `server/huaweiScraper.js`:
```javascript
export async function startHuaweiMonitoring(ip, username, password, onUpdate, interval = 60000) {
  // Change 60000 to your desired interval (in milliseconds)
  // Example: 30000 = 30 seconds, 120000 = 2 minutes
}
```

### Headless Mode

By default, Puppeteer runs in headless mode (no visible browser window).

To **see the browser** (for debugging), edit `server/huaweiScraper.js`:
```javascript
browser = await puppeteerExtra.launch({
  headless: false,  // Change from 'new' to false
  // ... rest of config
})
```

### Screenshot Debugging

To capture screenshots during scraping, uncomment these lines in `server/huaweiScraper.js`:
```javascript
// await page.screenshot({ path: 'login-page.png' })
// await page.screenshot({ path: 'after-login.png' })
// await page.screenshot({ path: 'device-page.png', fullPage: true })
```

Screenshots will be saved in the `server/` directory.

## 🛠️ Troubleshooting

### Issue: "Connection failed"

**Solution:**
1. Verify router IP is correct (try opening `http://[router-ip]` in your browser)
2. Check username and password are correct
3. Ensure router web interface is accessible (port 80)
4. Check server console for detailed error messages

### Issue: "Device count is 0"

**Solution:**
1. Wait 60 seconds for first monitoring cycle
2. Check if router actually has connected devices
3. Enable screenshot debugging (see Configuration section)
4. Check server console for scraping logs

### Issue: "Authentication failed"

**Solution:**
1. Double-check router admin password
2. Try logging into router manually to verify credentials
3. Some routers have CAPTCHA - this won't work with Puppeteer
4. Check if router has special characters in password

### Issue: "Puppeteer launch failed"

**Solution:**
1. Ensure Chrome/Chromium is installed
2. Install Puppeteer dependencies:
   ```bash
   cd server
   npm install puppeteer --force
   ```
3. On Linux, install required packages:
   ```bash
   sudo apt-get install -y libgbm-dev libasound2
   ```

### Issue: "Device count changes not detected"

**Solution:**
1. Check WebSocket connection in browser console (F12 → Network → WS)
2. Verify router IP subscription matches connected router
3. Check server console for "Broadcasting device event" messages
4. Ensure frontend is subscribed to WebSocket events

## 📊 API Endpoints

### Connect to Huawei Router
```http
POST /api/router/huawei-monitor
Content-Type: application/json

{
  "ip": "192.168.1.1",
  "username": "admin",
  "password": "your-password"
}
```

**Response:**
```json
{
  "ip": "192.168.1.1",
  "systemInfo": {
    "hostname": "Huawei-192.168.1.1",
    "description": "Huawei EchoLife HG8145V5 - Puppeteer Monitoring"
  },
  "metrics": {
    "connectedDevices": 12,
    "wifiClients": 8,
    "lanClients": 4,
    "bandwidthUp": null,
    "bandwidthDown": null,
    "qualityScore": 90
  },
  "devices": [
    {
      "mac": "AA:BB:CC:DD:EE:FF",
      "ip": "192.168.1.100",
      "hostname": "Device-Name"
    }
  ],
  "connectionType": "puppeteer-scraping",
  "status": "monitored"
}
```

### Get Device History
```http
GET /api/router/:ip/device-history
```

**Response:**
```json
{
  "currentCount": 12,
  "history": [
    {
      "timestamp": "2024-01-01T10:30:00Z",
      "deviceCount": 12,
      "change": 1
    }
  ],
  "lastCheck": "2024-01-01T10:30:00Z"
}
```

## 🔐 Security Notes

1. **Credentials**: Your router password is sent over HTTP to the backend server only
2. **Local Network**: Backend server should run on your local network
3. **HTTPS**: Consider using HTTPS if deploying to production
4. **Password Storage**: Passwords are not stored, only used during Puppeteer session
5. **Browser Security**: Puppeteer runs in sandboxed environment

## 🎓 Technical Details

### Technology Stack

- **Backend**: Node.js, Express, Puppeteer
- **Frontend**: React, TypeScript, Zustand
- **Communication**: WebSocket (ws library)
- **Scraping**: Puppeteer with Stealth Plugin

### Data Flow

```
1. User enters credentials → Frontend
2. Frontend calls /api/router/huawei-monitor → Backend
3. Backend launches Puppeteer → Chrome Browser
4. Chrome logs into router → Router Web UI
5. Chrome scrapes device page → HTML Content
6. Backend extracts device count → Device Data
7. Backend tracks changes → Device Tracker
8. Backend broadcasts via WebSocket → Frontend
9. Frontend updates dashboard → User sees count
10. Repeat every 60 seconds
```

### Performance

- **Memory**: ~150-200 MB per Puppeteer instance
- **CPU**: Low (only active during 5-10 second scraping window)
- **Network**: ~100 KB per scraping cycle
- **Latency**: 5-15 seconds per scrape
- **Update Frequency**: Every 60 seconds

## 📚 Additional Resources

- [Puppeteer Documentation](https://pptr.dev/)
- [Huawei Router Manual](https://consumer.huawei.com/en/support/home-networking/)
- [WebSocket Protocol](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)

## 🆘 Support

If you encounter issues:

1. **Check Server Logs**: Look for error messages in terminal where `npm run dev` is running
2. **Browser Console**: Open F12 in browser and check Console tab for errors
3. **Network Tab**: Check if WebSocket connection is established (Network → WS)
4. **Screenshots**: Enable screenshot debugging to see what Puppeteer sees
5. **Test Manually**: Try logging into router web interface manually first

## 🚀 Next Steps

After successful setup:

1. ✅ Monitor device connections in real-time
2. ✅ View notifications when devices connect/disconnect
3. ✅ Check historical device count changes
4. ✅ Integrate with other monitoring tools
5. ✅ Set up alerts for specific device counts

Enjoy your real-time device monitoring! 🎉
