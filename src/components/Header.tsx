import { Moon, Sun, Search, User } from 'lucide-react'
import { motion } from 'framer-motion'
import { useStore } from '../store/useStore'
import { Button } from './ui/button'
import NotificationSystem from './NotificationSystem'
import RouterConnection from './RouterConnection'

export default function Header() {
  const { isDarkMode, toggleTheme } = useStore()

  return (
    <motion.header
      className="h-16 border-b border-border bg-card px-6 flex items-center justify-between relative"
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="flex items-center space-x-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search devices, faults..."
            className="pl-10 pr-4 py-2 w-80 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
          />
        </div>
      </div>

      <div className="flex items-center space-x-4 relative">
        {/* Router Connection */}
        <RouterConnection />

        {/* Notifications */}
        <NotificationSystem />

        {/* Theme toggle */}
        <Button variant="ghost" size="icon" onClick={toggleTheme}>
          {isDarkMode ? (
            <Sun className="h-5 w-5" />
          ) : (
            <Moon className="h-5 w-5" />
          )}
        </Button>

        {/* User menu */}
        <Button variant="ghost" size="icon">
          <User className="h-5 w-5" />
        </Button>
      </div>
    </motion.header>
  )
}
