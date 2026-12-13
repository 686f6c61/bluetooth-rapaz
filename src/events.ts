import type { BluetoothState, DeviceInfo, HelperEvent, RssiSource } from "./protocol"
import { cleanText } from "./text"

const states: BluetoothState[] = [
  "unknown",
  "resetting",
  "unsupported",
  "unauthorized",
  "poweredOff",
  "poweredOn",
]
const isSource = (v: unknown): v is RssiSource => v === "link" || v === "advert" || v === "classic"
const isId = (v: unknown): v is string => typeof v === "string" && /^[\w:.-]{1,128}$/.test(v)
const isText = (v: unknown): v is string | null => v === null || typeof v === "string"
const isRssi = (v: unknown): v is number => typeof v === "number" && v > -127 && v < 0
const isTime = (v: unknown): v is number =>
  typeof v === "number" && v > 0 && v <= Date.now() / 1000 + 5

function isDevice(d: unknown): d is DeviceInfo {
  if (!d || typeof d !== "object") return false
  const obj = d as Record<string, unknown>
  return (
    isId(obj.id) &&
    isText(obj.name) &&
    typeof obj.kind === "string" &&
    [obj.rssi, obj.peak, obj.smoothed].every(v => v === null || isRssi(v)) &&
    isTime(obj.lastSeen) &&
    isSource(obj.source) &&
    isText(obj.address) &&
    typeof obj.connected === "boolean" &&
    typeof obj.isClassic === "boolean"
  )
}

/** Frontera NDJSON. No reproducir líneas de diagnóstico ni datos sin validar. */
export function parseEvent(line: string): HelperEvent | null {
  let obj: Record<string, unknown>
  try {
    obj = JSON.parse(line)
  } catch {
    return null
  }
  if (!obj || typeof obj !== "object") return null
  const { type, id, name, device, bluetooth, rssi, source, at, state, on } = obj
  switch (type) {
    case "state":
      if (states.includes(bluetooth as BluetoothState))
        return { type, bluetooth: bluetooth as BluetoothState }
      break
    case "device":
      if (isDevice(device))
        return {
          type,
          device: {
            ...device,
            name: cleanText(device.name ?? "") || null,
            kind: cleanText(device.kind, 40),
          },
        }
      break
    case "devicegone":
      if (isId(id)) return { type, id }
      break
    case "target":
      if ((id === null || isId(id)) && isText(name))
        return { type, id, name: cleanText(name ?? "") || null }
      break
    case "reading":
      if (isRssi(rssi) && Number.isInteger(rssi) && isSource(source) && isTime(at))
        return { type, rssi, source, at }
      break
    case "link":
      if (state === "live" || state === "classic" || state === "down") return { type, state }
      break
    case "sound":
      if (typeof on === "boolean") return { type, on }
      break
    case "error":
      if (typeof obj.message === "string") return { type, message: cleanText(obj.message) }
  }
  return null
}

/** Descarta una línea excesiva entera, incluso si su final parece JSON válido. */
export function eventDecoder(onEvent: (ev: HelperEvent) => void) {
  const decoder = new TextDecoder()
  let buffer = ""
  let skipping = false
  return (chunk: Uint8Array) => {
    const text = decoder.decode(chunk, { stream: true })
    let start = 0
    while (start < text.length) {
      const end = text.indexOf("\n", start)
      const part = text.slice(start, end === -1 ? text.length : end)
      if (buffer.length + part.length > 16384) skipping = true
      if (!skipping) buffer += part
      if (end === -1) return
      const event = skipping ? null : parseEvent(buffer)
      buffer = ""
      skipping = false
      if (event) onEvent(event)
      start = end + 1
    }
  }
}
