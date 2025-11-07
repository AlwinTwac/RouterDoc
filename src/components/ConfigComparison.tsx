import { useState } from 'react'
import { motion } from 'framer-motion'
import { GitBranch, Download, Copy, Eye, AlertCircle } from 'lucide-react'
import { Button } from './ui/button'
import { Badge } from './ui/badge'

interface ConfigDiff {
  lineNumber: number
  type: 'added' | 'removed' | 'modified'
  oldContent?: string
  newContent?: string
}

interface ConfigComparisonProps {
  deviceName: string
  currentVersion: string
  previousVersion: string
  onClose?: () => void
}

export default function ConfigComparison({ 
  deviceName, 
  currentVersion, 
  previousVersion, 
  onClose 
}: ConfigComparisonProps) {
  const [viewMode, setViewMode] = useState<'side-by-side' | 'unified'>('side-by-side')

  // Mock configuration differences
  const configDiffs: ConfigDiff[] = [
    {
      lineNumber: 15,
      type: 'modified',
      oldContent: 'interface GigabitEthernet0/1',
      newContent: 'interface GigabitEthernet0/1'
    },
    {
      lineNumber: 16,
      type: 'removed',
      oldContent: ' shutdown'
    },
    {
      lineNumber: 17,
      type: 'added',
      newContent: ' no shutdown'
    },
    {
      lineNumber: 18,
      type: 'added',
      newContent: ' description Link to Core Router'
    },
    {
      lineNumber: 45,
      type: 'modified',
      oldContent: 'router ospf 1',
      newContent: 'router ospf 100'
    },
    {
      lineNumber: 46,
      type: 'added',
      newContent: ' area 0.0.0.1 authentication'
    }
  ]

  const mockCurrentConfig = `version 15.2
service timestamps debug datetime msec
service timestamps log datetime msec
no service password-encryption
!
hostname ${deviceName}
!
boot-start-marker
boot-end-marker
!
!
no aaa new-model
ethernet lmi ce
!
!
!
mmi polling-interval 60
no mmi auto-configure
no mmi pvc
mmi snmp-timeout 180
!
!
!
!
!
!
!
!
ip cef
no ipv6 cef
!
multilink bundle-name authenticated
!
!
!
!
interface GigabitEthernet0/1
 no shutdown
 description Link to Core Router
 ip address 192.168.1.1 255.255.255.0
 duplex auto
 speed auto
 media-type rj45
!
interface GigabitEthernet0/2
 shutdown
 no ip address
 duplex auto
 speed auto
 media-type rj45
!
router ospf 100
 area 0.0.0.1 authentication
 network 192.168.1.0 0.0.0.255 area 0
!
ip forward-protocol nd
!
no ip http server
no ip http secure-server
!
!
!
!
control-plane
!
banner exec ^C
**************************************************************************
* IOSv is strictly limited to use for evaluation, demonstration and IOS  *
* education. IOSv is provided as-is and is not supported by Cisco's      *
* Technical Advisory Center. Any use or disclosure, in whole or in part,   *
* of the IOSv Software or Documentation to any third party for any       *
* purposes is expressly prohibited except as otherwise authorized by      *
* Cisco in writing.                                                      *
**************************************************************************^C
banner incoming ^C
**************************************************************************
* IOSv is strictly limited to use for evaluation, demonstration and IOS  *
* education. IOSv is provided as-is and is not supported by Cisco's      *
* Technical Advisory Center. Any use or disclosure, in whole or in part,   *
* of the IOSv Software or Documentation to any third party for any       *
* purposes is expressly prohibited except as otherwise authorized by      *
* Cisco in writing.                                                      *
**************************************************************************^C
banner login ^C
**************************************************************************
* IOSv is strictly limited to use for evaluation, demonstration and IOS  *
* education. IOSv is provided as-is and is not supported by Cisco's      *
* Technical Advisory Center. Any use or disclosure, in whole or in part,   *
* of the IOSv Software or Documentation to any third party for any       *
* purposes is expressly prohibited except as otherwise authorized by      *
* Cisco in writing.                                                      *
**************************************************************************^C
!
line con 0
line aux 0
line vty 0 4
 login
 transport input none
!
no scheduler allocate
!
end`

  const getDiffColor = (type: string) => {
    switch (type) {
      case 'added':
        return 'bg-green-100 dark:bg-green-900/20 border-l-4 border-l-green-500'
      case 'removed':
        return 'bg-red-100 dark:bg-red-900/20 border-l-4 border-l-red-500'
      case 'modified':
        return 'bg-yellow-100 dark:bg-yellow-900/20 border-l-4 border-l-yellow-500'
      default:
        return ''
    }
  }

  const getDiffIcon = (type: string) => {
    switch (type) {
      case 'added':
        return '+'
      case 'removed':
        return '-'
      case 'modified':
        return '~'
      default:
        return ''
    }
  }

  return (
    <motion.div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="bg-background rounded-lg shadow-xl w-full max-w-6xl h-full max-h-[90vh] flex flex-col"
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
      >
        {/* Header */}
        <div className="p-6 border-b">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold flex items-center">
                <GitBranch className="w-6 h-6 mr-2" />
                Configuration Comparison
              </h2>
              <p className="text-muted-foreground mt-1">
                {deviceName} - {previousVersion} → {currentVersion}
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant={viewMode === 'side-by-side' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setViewMode('side-by-side')}
              >
                Side by Side
              </Button>
              <Button
                variant={viewMode === 'unified' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setViewMode('unified')}
              >
                Unified
              </Button>
              <Button variant="outline" size="sm">
                <Download className="w-4 h-4 mr-1" />
                Export
              </Button>
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        </div>

        {/* Summary */}
        <div className="p-4 bg-muted/20 border-b">
          <div className="flex items-center space-x-6">
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 bg-green-500 rounded-full"></div>
              <span className="text-sm">
                {configDiffs.filter(d => d.type === 'added').length} additions
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 bg-red-500 rounded-full"></div>
              <span className="text-sm">
                {configDiffs.filter(d => d.type === 'removed').length} deletions
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
              <span className="text-sm">
                {configDiffs.filter(d => d.type === 'modified').length} modifications
              </span>
            </div>
            <Badge variant="outline" className="ml-auto">
              <AlertCircle className="w-3 h-3 mr-1" />
              Configuration Drift Detected
            </Badge>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden">
          {viewMode === 'side-by-side' ? (
            <div className="grid grid-cols-2 h-full">
              {/* Previous Version */}
              <div className="border-r">
                <div className="p-3 bg-muted/50 border-b">
                  <h3 className="font-medium text-sm">Previous ({previousVersion})</h3>
                </div>
                <div className="p-4 overflow-auto h-full font-mono text-sm">
                  <pre className="whitespace-pre-wrap">
                    {mockCurrentConfig.replace('no shutdown', 'shutdown').replace('router ospf 100', 'router ospf 1')}
                  </pre>
                </div>
              </div>

              {/* Current Version */}
              <div>
                <div className="p-3 bg-muted/50 border-b">
                  <h3 className="font-medium text-sm">Current ({currentVersion})</h3>
                </div>
                <div className="p-4 overflow-auto h-full font-mono text-sm">
                  <pre className="whitespace-pre-wrap">{mockCurrentConfig}</pre>
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full overflow-auto">
              <div className="p-4 font-mono text-sm space-y-1">
                {configDiffs.map((diff, index) => (
                  <div key={index} className={`p-2 rounded ${getDiffColor(diff.type)}`}>
                    <div className="flex items-center space-x-2">
                      <span className="w-6 text-center font-bold">
                        {getDiffIcon(diff.type)}
                      </span>
                      <span className="text-xs text-muted-foreground w-12">
                        {diff.lineNumber}
                      </span>
                      <span className="flex-1">
                        {diff.type === 'removed' && diff.oldContent}
                        {diff.type === 'added' && diff.newContent}
                        {diff.type === 'modified' && (
                          <div>
                            <div className="line-through opacity-60">{diff.oldContent}</div>
                            <div>{diff.newContent}</div>
                          </div>
                        )}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="p-4 border-t bg-muted/20">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Button variant="outline" size="sm">
                <Copy className="w-4 h-4 mr-1" />
                Copy Changes
              </Button>
              <Button variant="outline" size="sm">
                <Eye className="w-4 h-4 mr-1" />
                View Raw
              </Button>
            </div>
            <div className="flex items-center space-x-2">
              <Button variant="outline">
                Restore Previous
              </Button>
              <Button>
                Accept Changes
              </Button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}
