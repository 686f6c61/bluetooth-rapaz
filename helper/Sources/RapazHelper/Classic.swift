import Foundation

struct ClassicDevice {
  let name: String
  let address: String
  let rssi: Int?
  let connected: Bool
}

/// Los dispositivos emparejados, según system_profiler. A diferencia de
/// las direcciones BLE (que Apple rota cada ~15 min), estas públicas son
/// estables: identifican un dispositivo entre ejecuciones.
enum Classic {
  static func devices() -> [ClassicDevice] {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/usr/sbin/system_profiler")
    p.arguments = ["SPBluetoothDataType", "-json"]
    let pipe = Pipe()
    p.standardOutput = pipe
    p.standardError = FileHandle.nullDevice
    guard (try? p.run()) != nil else { return [] }
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    p.waitUntilExit()

    guard let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let bt = (root["SPBluetoothDataType"] as? [[String: Any]])?.first
    else { return [] }

    return bt.flatMap { section, value -> [ClassicDevice] in
      guard let items = value as? [[String: Any]] else { return [] }
      return items.flatMap { item in
        item.compactMap { name, raw -> ClassicDevice? in
          guard let info = raw as? [String: Any],
                let address = info["device_address"] as? String
          else { return nil }
          let rssi = (info["device_rssi"] as? String).flatMap(Int.init)
            ?? info["device_rssi"] as? Int
          return ClassicDevice(
            name: name, address: address, rssi: rssi,
            connected: section == "device_connected")
        }
      }
    }
  }

  static func find(address: String) -> ClassicDevice? {
    devices().first { $0.address.caseInsensitiveCompare(address) == .orderedSame }
  }

  static func find(nameContains name: String) -> ClassicDevice? {
    devices().first { $0.name.localizedCaseInsensitiveContains(name) }
  }
}

/// Recuerda qué peripheral CoreBluetooth casó con cada nombre, para que
/// la siguiente corrida conecte sin esperar el anuncio que trae nombre.
enum DeviceCache {
  private static let url = FileManager.default
    .homeDirectoryForCurrentUser
    .appendingPathComponent(".config/bluetooth-rapaz/devices.json")

  private static func load() -> [String: String] {
    guard let data = try? Data(contentsOf: url) else { return [:] }
    return (try? JSONDecoder().decode([String: String].self, from: data)) ?? [:]
  }

  static func peripheralID(for name: String) -> UUID? {
    load()[name.lowercased()].flatMap(UUID.init(uuidString:))
  }

  static func store(_ id: UUID, for name: String) {
    var map = load()
    map[name.lowercased()] = id.uuidString
    try? FileManager.default.createDirectory(
      at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try? JSONEncoder().encode(map).write(to: url)
  }
}
