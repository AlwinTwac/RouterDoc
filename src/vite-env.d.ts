/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_OPENAI_API_KEY: string
  readonly VITE_APP_TITLE: string
  readonly VITE_API_BASE_URL: string
  readonly VITE_WS_URL: string
  readonly VITE_DEFAULT_SSH_PORT: string
  readonly VITE_DEFAULT_TELNET_PORT: string
  readonly VITE_CONNECTION_TIMEOUT: string
  readonly VITE_AI_ANALYSIS_ENABLED: string
  readonly VITE_LOG_RETENTION_DAYS: string
  readonly VITE_MAX_LOGS_DISPLAY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
