import Foundation

/// Un nombre anunciado puede repetirse o cambiar. Solo el ID decide el destino.
public enum Target: Equatable {
  case ble(UUID)
  case classic(String)

  public init?(id: String) {
    if let uuid = UUID(uuidString: id) {
      self = .ble(uuid)
    } else if id.hasPrefix("classic:") {
      let address = String(id.dropFirst("classic:".count))
      guard address.range(of: #"^[a-fA-F0-9]{2}([:-][a-fA-F0-9]{2}){5}$"#,
                          options: .regularExpression) != nil else { return nil }
      self = .classic(address.uppercased())
    } else {
      return nil
    }
  }
}

public func validRSSI(_ value: Int) -> Bool {
  (-126 ... -1).contains(value)
}

public struct ClassicDevice {
  public let name: String
  public let address: String
  public let rssi: Int?
  public let connected: Bool

  public var id: String { "classic:" + address }

  public static func parse(_ data: Data) -> [ClassicDevice]? {
    guard let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let bt = (root["SPBluetoothDataType"] as? [[String: Any]])?.first
    else { return nil }

    var devices: [ClassicDevice] = []
    for section in ["device_connected", "device_not_connected"] {
      guard let items = bt[section] as? [[String: Any]] else { continue }
      let connected = section == "device_connected"
      for item in items {
        for (name, raw) in item {
          guard let info = raw as? [String: Any],
                let address = info["device_address"] as? String,
                case .classic(let normalized) = Target(id: "classic:" + address)
          else { continue }
          let value = (info["device_rssi"] as? String).flatMap(Int.init)
            ?? info["device_rssi"] as? Int
          let rssi = value.flatMap { connected && validRSSI($0) ? $0 : nil }
          devices.append(ClassicDevice(name: name, address: normalized, rssi: rssi,
                                       connected: connected))
        }
      }
    }
    return devices
  }
}

/// Contexto de una búsqueda. Las tareas anteriores no pueden aportar lecturas.
public struct Search {
  public private(set) var target: Target?
  public private(set) var generation = 0
  private var lastClassic: Int?

  public let passive: Bool

  public init(passive: Bool = false) { self.passive = passive }

  public func canConnect(_ id: UUID) -> Bool {
    !passive && target == .ble(id)
  }

  public mutating func select(_ target: Target?) {
    self.target = target
    generation &+= 1
    lastClassic = nil
  }

  public mutating func sample(_ device: ClassicDevice?, generation: Int) -> Int? {
    guard self.generation == generation, case .classic(let address) = target else { return nil }
    guard let device, address == device.address, let value = device.rssi else {
      lastClassic = nil
      return nil
    }
    guard value != lastClassic else { return nil }
    lastClassic = value
    return value
  }
}

/// Límite por línea, con recuperación tras mensajes incompletos o excesivos.
public struct CommandReader {
  private var buffer = Data()
  private var skipping = false
  public init() {}

  public mutating func consume(_ data: Data, handle: ([String: Any]) -> Void) {
    for byte in data {
      if byte == 10 {
        if !skipping, !buffer.isEmpty,
           let command = try? JSONSerialization.jsonObject(with: buffer) as? [String: Any] {
          handle(command)
        }
        buffer.removeAll(keepingCapacity: true)
        skipping = false
      } else if buffer.count < 4096 {
        buffer.append(byte)
      } else {
        skipping = true
      }
    }
  }
}
