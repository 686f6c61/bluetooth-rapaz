/**
 * Cliente del helper Swift: lo arranca, decodifica sus eventos NDJSON
 * de stdout y le escribe comandos en stdin. Su stderr acaba como evento log.
 * El proyecto se llama Bluetooth Rapaz; el binario del helper es rapaz-helper.
 */

import type { Feeder, HelperCommand, HelperEvent } from "./protocol"

export interface HelperOptions {
  /** Ruta al binario rapaz-helper. */
  bin: string
  /** Modo inicial del helper: "survey" o "track". */
  mode?: "survey" | "track"
  onEvent: (ev: HelperEvent) => void
  onExit: (code: number | null) => void
}

export function spawnHelper(opts: HelperOptions): Feeder {
  const args = [opts.mode ?? "survey"]
  const proc = Bun.spawn([opts.bin, ...args], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
  })

  let closed = false

  // stdout: una línea JSON por evento.
  void (async () => {
    const reader = proc.stdout.getReader()
    const decoder = new TextDecoder()
    let buffer = ""
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let nl: number
      while ((nl = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, nl).trim()
        buffer = buffer.slice(nl + 1)
        if (line.length === 0) continue
        try {
          opts.onEvent(JSON.parse(line) as HelperEvent)
        } catch {
          opts.onEvent({ type: "log", message: `unparseable: ${line.slice(0, 200)}` })
        }
      }
    }
  })()

  // stderr: el helper solo debería escribir aquí para depurar.
  void (async () => {
    const reader = proc.stderr.getReader()
    const decoder = new TextDecoder()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const text = decoder.decode(value, { stream: true }).trim()
      if (text.length > 0) opts.onEvent({ type: "log", message: text })
    }
  })()

  void proc.exited.then(code => {
    if (!closed) opts.onExit(code)
  })

  return {
    start() {},
    send(cmd: HelperCommand) {
      if (closed) return
      proc.stdin.write(JSON.stringify(cmd) + "\n")
      proc.stdin.flush()
    },
    stop() {
      closed = true
      proc.kill()
    },
  }
}
