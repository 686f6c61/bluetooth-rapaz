import type { Feeder, HelperEvent } from "./protocol"
import { eventDecoder } from "./events"

export interface HelperOptions {
  bin: string
  mode?: "survey" | "passive"
  onEvent: (ev: HelperEvent) => void
  onExit: (code: number | null) => void
}

export function spawnHelper(opts: HelperOptions): Feeder {
  const proc = Bun.spawn([opts.bin, opts.mode ?? "survey"], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "ignore",
  })
  let closed = false

  function stop() {
    if (closed) return
    closed = true
    if (proc.exitCode === null) proc.kill()
  }

  function finish(code: number | null) {
    if (closed) return
    stop()
    opts.onExit(code)
  }

  const decode = eventDecoder(opts.onEvent)
  void (async () => {
    try {
      for await (const chunk of proc.stdout) {
        if (closed) return
        decode(chunk)
      }
      finish(await proc.exited)
    } catch {
      finish(null)
    }
  })()

  return {
    start() {},
    send(cmd) {
      if (closed) return
      try {
        // Un helper antiguo desconoce "observe" y nunca recibe "track" en modo pasivo.
        const payload =
          opts.mode === "passive" && cmd.cmd === "track" ? { cmd: "observe", id: cmd.id } : cmd
        proc.stdin.write(JSON.stringify(payload) + "\n")
        void Promise.resolve(proc.stdin.flush()).catch(() => finish(null))
      } catch {
        finish(null)
      }
    },
    stop,
  }
}
