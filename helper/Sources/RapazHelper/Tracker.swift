import CoreBluetooth
import Foundation

/// Tipos de mensaje Continuity que Apple mete en sus anuncios BLE.
/// No llevan identidad: es lo que sabemos del dispositivo sin nombre.
let continuityKinds: [UInt8: String] = [
  0x04: "AirPods",
  0x05: "AirPods",
  0x0C: "Handoff",
  0x0D: "Hotspot",
  0x0E: "Hotspot",
  0x0F: "Nearby",
  0x10: "Nearby",
]

private let appleCompanyID: UInt16 = 0x004C
private let advertiserTTL: TimeInterval = 20
private let liveWindow: TimeInterval = 4

struct Advertiser {
  var id: UUID
  var name: String?
  var kinds: Set<String> = []
  var rssi: Int?
  var smoothed: Double?
  var peak: Int?
  var last: Date = Date()
  var lastEmit: Date = .distantPast
  var lastEmittedName: String?

  var kind: String {
    kinds.sorted().joined(separator: ",")
  }
}

enum LinkState: String {
  case live, classic, down
}

/// Escanea BLE, mantiene la lista de dispositivos y, en modo caza,
/// engancha un enlace GATT para leer RSSI ~3 veces por segundo.
final class Tracker: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
  static let shared = Tracker()

  private var central: CBCentralManager!
  private var advertisers: [UUID: Advertiser] = [:]
  private var classicSeen: [String: (device: ClassicDevice, lastEmit: Date)] = [:]
  private var recentReadings: [(rssi: Int, at: Date)] = []

  // objetivo de caza
  private var targetUUID: UUID?
  private var targetName: String?
  private var targetClassicAddress: String?
  private var targetPeripheral: CBPeripheral?
  private var linkTimer: Timer?
  private var linkState: LinkState = .down

  private let clicker = Clicker()
  private var soundOn = false
  private var scanning = false

  private var classicPollLastValue: Int?
  private var classicThreadStarted = false

  // MARK: - arranque

  func start(id: String?, name: String?) {
    central = CBCentralManager(delegate: self, queue: nil)
    if let id { resolveTarget(id: id, name: name) }
    else if let name { targetName = name }
    Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
      self?.prune()
    }
    Timer.scheduledTimer(withTimeInterval: 2.0, repeats: true) { [weak self] _ in
      self?.mergeClassic()
    }
  }

  private func resolveTarget(id: String, name: String?) {
    if id.hasPrefix("classic:") {
      targetClassicAddress = String(id.dropFirst("classic:".count))
      targetName = name
      startClassicPolling()
    } else if let uuid = UUID(uuidString: id) {
      targetUUID = uuid
      targetName = name
      // sin radio encendida aún; connect() se intenta al encender
    } else if let name {
      targetName = name
      if let cached = DeviceCache.peripheralID(for: name) { targetUUID = cached }
      startClassicPolling()
    }
  }

  // MARK: - comandos desde la UI

  func handleCommand(_ cmd: [String: Any]) {
    guard let type = cmd["cmd"] as? String else { return }
    switch type {
    case "track":
      let id = cmd["id"] as? String
      let name = cmd["name"] as? String
      releaseTarget()
      recentReadings.removeAll()
      resolveTarget(id: id ?? "", name: name)
      Emit.event(["type": "target", "id": id ?? "", "name": name ?? NSNull()])
      tryConnectCached()
      if targetClassicAddress != nil || (name != nil && targetUUID == nil) {
        startClassicPolling()
      }
    case "release":
      releaseTarget()
    case "sound":
      let on = cmd["on"] as? Bool ?? false
      soundOn = on
      clicker?.setOn(on)
      Emit.event(["type": "sound", "on": on])
    default:
      break
    }
  }

  private func releaseTarget() {
    if let p = targetPeripheral {
      central.cancelPeripheralConnection(p)
    }
    targetPeripheral = nil
    targetUUID = nil
    targetName = nil
    targetClassicAddress = nil
    classicPollLastValue = nil
    setLink(.down)
    clicker?.update(rssi: nil)
  }

  // MARK: - estado de la radio

  func centralManagerDidUpdateState(_ c: CBCentralManager) {
    let name: String
    switch c.state {
    case .poweredOn: name = "poweredOn"
    case .poweredOff: name = "poweredOff"
    case .unauthorized: name = "unauthorized"
    case .unsupported: name = "unsupported"
    case .resetting: name = "resetting"
    default: name = "unknown"
    }
    Emit.event(["type": "state", "bluetooth": name])

    switch c.state {
    case .poweredOn:
      scan()
      tryConnectCached()
    case .poweredOff, .unauthorized:
      setLink(.down)
      if c.state == .unauthorized {
        Emit.event([
          "type": "error",
          "message": "Bluetooth permission denied. System Settings > Privacy & Security > Bluetooth",
        ])
      }
    default:
      break
    }
  }

  private func scan() {
    guard !scanning else { return }
    scanning = true
    central.scanForPeripherals(
      withServices: nil,
      options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
  }

  /// Un objetivo recordado puede conectarse antes de ver un anuncio:
  /// la diferencia entre un arranque de 2s y uno de 30s.
  private func tryConnectCached() {
    guard central.state == .poweredOn, targetPeripheral == nil, let id = targetUUID
    else { return }
    if let p = central.retrievePeripherals(withIdentifiers: [id]).first {
      adopt(p)
    }
  }

  private func adopt(_ p: CBPeripheral) {
    targetPeripheral = p
    p.delegate = self
    central.connect(p, options: nil)
  }

  // MARK: - descubrimiento

  func centralManager(
    _ c: CBCentralManager, didDiscover p: CBPeripheral,
    advertisementData d: [String: Any], rssi RSSI: NSNumber
  ) {
    let r = RSSI.intValue
    guard r < 0, r > -127 else { return }

    var a = advertisers[p.identifier] ?? Advertiser(id: p.identifier)
    let advName = d[CBAdvertisementDataLocalNameKey] as? String ?? p.name
    if let advName, !advName.isEmpty { a.name = advName }
    a.kinds.formUnion(continuityTypes(d))
    a.rssi = r
    a.smoothed = (a.smoothed ?? Double(r)) * 0.7 + Double(r) * 0.3
    a.peak = max(a.peak ?? r, r)
    a.last = Date()
    advertisers[p.identifier] = a

    // ¿es el objetivo? (los anuncios con nombre son escasos: rótalo cada 15 min)
    if let n = a.name, let want = targetName,
       n.localizedCaseInsensitiveContains(want) {
      if targetUUID == nil {
        targetUUID = p.identifier
        DeviceCache.store(p.identifier, for: want)
      }
      noteReading(r, source: "advert")
      if targetPeripheral?.identifier != p.identifier, targetClassicAddress == nil {
        adopt(p)
      }
    } else if p.identifier == targetUUID {
      noteReading(r, source: "advert")
      if targetPeripheral == nil { adopt(p) }
    }
  }

  func centralManager(_ c: CBCentralManager, didConnect p: CBPeripheral) {
    setLink(.live)
    linkTimer?.invalidate()
    linkTimer = Timer.scheduledTimer(withTimeInterval: 0.3, repeats: true) { _ in
      p.readRSSI()
    }
  }

  /// CoreBluetooth deja un connect insatisfecho pendiente indefinidamente:
  /// reemitirlo es, completo, la estrategia de reconexión.
  func centralManager(
    _ c: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?
  ) {
    linkTimer?.invalidate()
    linkTimer = nil
    if p.identifier == targetUUID {
      setLink(.classic)
      c.connect(p, options: nil)
    }
  }

  func centralManager(
    _ c: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?
  ) {
    if p.identifier == targetUUID {
      setLink(.classic)
      c.connect(p, options: nil)
    }
  }

  func peripheral(_ p: CBPeripheral, didReadRSSI RSSI: NSNumber, error: Error?) {
    guard error == nil, p.identifier == targetUUID else { return }
    noteReading(RSSI.intValue, source: "link")
  }

  private func setLink(_ s: LinkState) {
    guard s != linkState else { return }
    linkState = s
    Emit.event(["type": "link", "state": s.rawValue])
  }

  // MARK: - lecturas

  private func noteReading(_ rssi: Int, source: String) {
    let now = Date()
    recentReadings.append((rssi, now))
    while let first = recentReadings.first, now.timeIntervalSince(first.at) > liveWindow {
      recentReadings.removeFirst()
    }
    Emit.event([
      "type": "reading", "rssi": rssi, "source": source, "at": now.timeIntervalSince1970,
    ])
    // clics desde la mediana de la ventana viva
    let sorted = recentReadings.map(\.rssi).sorted()
    clicker?.update(rssi: sorted[sorted.count / 2])
  }

  // MARK: - clásico (system_profiler)

  /// macOS sirve un RSSI cacheado entre sus propias actualizaciones
  /// (3-12 s): solo un valor distinto del anterior es una medición.
  private func startClassicPolling() {
    guard !classicThreadStarted else { return }
    classicThreadStarted = true
    Thread.detachNewThread { [weak self] in
      while true {
        guard let self else { return }
        let wantsClassic = self.targetClassicAddress != nil
          || (self.targetName != nil && self.linkState != .live)
        if wantsClassic {
          let device: ClassicDevice?
          if let addr = self.targetClassicAddress {
            device = Classic.find(address: addr)
          } else if let name = self.targetName {
            device = Classic.find(nameContains: name)
          } else {
            device = nil
          }
          DispatchQueue.main.async {
            if let device {
              if self.targetName == nil, !device.name.isEmpty {
                self.targetName = device.name
              }
              if let rssi = device.rssi, rssi != self.classicPollLastValue {
                self.classicPollLastValue = rssi
                self.setLink(.classic)
                self.noteReading(rssi, source: "classic")
              } else {
                self.setLink(.classic)
              }
            } else {
              self.setLink(.down)
            }
          }
        }
        Thread.sleep(forTimeInterval: 0.4)
      }
    }
  }

  /// Los emparejados entran en la lista aunque no emitan anuncios.
  private func mergeClassic() {
    for d in Classic.devices() {
      let id = "classic:" + d.address
      classicSeen[id] = (d, Date())
      Emit.event(devicePayload(
        id: id, name: d.name, kind: kindForName(d.name), rssi: d.rssi,
        smoothed: d.rssi.map(Double.init), peak: d.rssi, source: "classic",
        address: d.address, connected: d.connected, isClassic: true))
    }
  }

  // MARK: - poda y emisión de la lista

  private func prune() {
    let now = Date()
    for (id, a) in advertisers where now.timeIntervalSince(a.last) > advertiserTTL {
      advertisers.removeValue(forKey: id)
      if id != targetUUID {
        Emit.event(["type": "devicegone", "id": id.uuidString])
      }
    }
    // reemitir dispositivos vivos a ritmo contenido
    for a in advertisers.values {
      emitAdvertiserThrottled(a)
    }
  }

  /// Como mucho un evento por dispositivo y segundo: la EMA apenas cambia
  /// en menos, y la lista no necesita más para ordenarse bien.
  private func emitAdvertiserThrottled(_ a: Advertiser) {
    guard Date().timeIntervalSince(a.lastEmit) > 1.0 else { return }
    var copy = a
    copy.lastEmit = Date()
    copy.lastEmittedName = a.name
    advertisers[a.id] = copy
    Emit.event(devicePayload(
      id: a.id.uuidString, name: a.name,
      kind: a.kind.isEmpty ? kindForName(a.name ?? "") : a.kind,
      rssi: a.rssi, smoothed: a.smoothed, peak: a.peak, source: "advert",
      address: nil, connected: false, isClassic: false))
  }

  private func devicePayload(
    id: String, name: String?, kind: String, rssi: Int?, smoothed: Double?,
    peak: Int?, source: String, address: String?, connected: Bool, isClassic: Bool
  ) -> [String: Any] {
    [
      "type": "device",
      "device": [
        "id": id,
        "name": name ?? NSNull(),
        "kind": kind,
        "rssi": rssi ?? NSNull(),
        "smoothed": smoothed.map { ($0 * 10).rounded() / 10 } ?? NSNull(),
        "peak": peak ?? NSNull(),
        "source": source,
        "lastSeen": Date().timeIntervalSince1970,
        "address": address ?? NSNull(),
        "connected": connected,
        "isClassic": isClassic,
      ] as [String: Any],
    ]
  }

  // MARK: - anuncios Apple

  private func continuityTypes(_ d: [String: Any]) -> Set<String> {
    guard let mfg = d[CBAdvertisementDataManufacturerDataKey] as? Data else { return [] }
    let bytes = [UInt8](mfg)
    guard bytes.count >= 3,
          UInt16(bytes[0]) | (UInt16(bytes[1]) << 8) == appleCompanyID
    else { return [] }
    var kinds = Set<String>()
    var i = 2
    while i + 1 < bytes.count {
      if let k = continuityKinds[bytes[i]] { kinds.insert(k) }
      let len = Int(bytes[i + 1])
      if len == 0 { break }
      i += 2 + len
    }
    return kinds
  }
}

/// Aproxima el tipo de dispositivo a partir del nombre emparejado.
func kindForName(_ name: String) -> String {
  let n = name.lowercased()
  if n.contains("airpods") || n.contains("buds") || n.contains("headphone") { return "auriculares" }
  if n.contains("watch") { return "reloj" }
  if n.contains("keyboard") || n.contains("teclado") { return "teclado" }
  if n.contains("mouse") || n.contains("ratón") || n.contains("trackpad") { return "ratón" }
  if n.contains("iphone") { return "teléfono" }
  if n.contains("ipad") { return "tablet" }
  if n.contains("band") { return "pulsera" }
  return ""
}
