declare module 'telnet-client' {
  export interface TelnetOptions {
    host: string
    port?: number
    shellPrompt?: RegExp | string
    timeout?: number
    username?: string
    password?: string
    loginPrompt?: RegExp | string
    passwordPrompt?: RegExp | string
    failedLoginMatch?: RegExp | string
    initialLFCR?: boolean
    echoLines?: number
    stripShellPrompt?: boolean
    pageSeparator?: RegExp | string
    negotiationMandatory?: boolean
    ors?: string
    waitfor?: string
    maxBufferLength?: number
    debug?: boolean
  }

  export class Telnet {
    constructor()
    connect(options: TelnetOptions): Promise<string>
    exec(command: string, options?: { timeout?: number }): Promise<string>
    send(data: string): Promise<void>
    nextAvailable(): Promise<string>
    destroy(): void
    end(): Promise<void>
    getSocket(): any
  }
}
