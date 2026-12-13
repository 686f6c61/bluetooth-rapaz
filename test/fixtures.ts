import type { DeviceInfo } from "../src/protocol"

export function device(id: string, name: string | null, rssi: number): DeviceInfo {
  return {
    id,
    name,
    kind: "Buds",
    rssi,
    smoothed: rssi,
    peak: rssi,
    source: "advert",
    lastSeen: 1000,
    address: null,
    connected: false,
    isClassic: false,
  }
}
