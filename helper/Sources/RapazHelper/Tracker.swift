import CoreBluetooth
import Foundation
import RadioCore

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
  private var classicSeen = Set<String>()
  private var polling = false
  private var recentReadings: [(rssi: Int, at: Date)] = []
  private var search = Search()
  private var targetPeripheral: CBPeripheral?
  private var linkTimer: Timer?
  private var retryTimer: Timer?
  private var retryDelay: TimeInterval = 1
  private var lastLinkReading = Date.distantPast
  private var linkState: LinkState = .down
  private let clicker = Clicker()

  func start(_ target: Target?, passive: Bool) {
    search = Search(passive: passive)
    search.select(target)
    central = CBCentralManager(delegate: self, queue: nil)
    Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
      self?.prune()
    }
    Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in
      self?.pollClassic()
    }
  }

  func handleCommand(_ cmd: [String: Any]) {
    switch cmd["cmd"] as? String {
    case "track", "observe":
      releaseTarget()
      guard cmd["cmd"] as? String == (search.passive ? "observe" : "track"),
            central.state == .poweredOn, let id = cmd["id"] as? String,
            let target = Target(id: id) else {
        Emit.event(["type": "target", "id": NSNull(), "name": NSNull()])
        return
      }
      search.select(target)
      Emit.event(["type": "target", "id": id, "name": NSNull()])
      if case .classic = target { pollClassic() }
      else { connectSelected() }
    case "release":
      releaseTarget()
    case "sound":
      let on = cmd["on"] as? Bool == true && clicker != nil
      clicker?.setOn(on)
      Emit.event(["type": "sound", "on": on])
    default:
      break
    }
  }

  private func releaseTarget() {
    search.select(nil)
    linkTimer?.invalidate()
    linkTimer = nil
    retryTimer?.invalidate()
    retryTimer = nil
    retryDelay = 1
    if let p = targetPeripheral {
      p.delegate = nil
      if central.state == .poweredOn { central.cancelPeripheralConnection(p) }
    }
    targetPeripheral = nil
    lastLinkReading = .distantPast
    recentReadings.removeAll()
    setLink(.down)
    clicker?.update(rssi: nil)
  }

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
    guard c.state == .poweredOn else {
      releaseTarget()
      advertisers.removeAll()
      classicSeen.removeAll()
      return
    }

    c.scanForPeripherals(
      withServices: nil, options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
    connectSelected()
    pollClassic()
  }

  private func connectSelected() {
    guard central.state == .poweredOn, targetPeripheral == nil,
          case .ble(let id) = search.target, search.canConnect(id),
          let p = central.retrievePeripherals(withIdentifiers: [id]).first else { return }
    adopt(p)
  }

  private func adopt(_ p: CBPeripheral) {
    guard retryTimer == nil, targetPeripheral == nil, search.canConnect(p.identifier)
    else { return }
    targetPeripheral = p
    p.delegate = self
    central.connect(p, options: nil)
  }

  func centralManager(
    _ c: CBCentralManager, didDiscover p: CBPeripheral,
    advertisementData d: [String: Any], rssi RSSI: NSNumber
  ) {
    let r = RSSI.intValue
    guard c.state == .poweredOn, validRSSI(r) else { return }
    let selected = search.target == .ble(p.identifier)
    guard selected || advertisers.count < 1024 || advertisers[p.identifier] != nil else { return }
    var a = advertisers[p.identifier] ?? Advertiser(id: p.identifier)
    let advName = d[CBAdvertisementDataLocalNameKey] as? String ?? p.name
    if let advName, !advName.isEmpty { a.name = advName }
    a.kinds.formUnion(continuityTypes(d))
    a.rssi = r
    a.smoothed = (a.smoothed ?? Double(r)) * 0.7 + Double(r) * 0.3
    a.peak = max(a.peak ?? r, r)
    a.last = Date()
    advertisers[p.identifier] = a

    if selected {
      if linkState != .live || a.last.timeIntervalSince(lastLinkReading) > liveWindow {
        noteReading(r, source: "advert")
      }
      adopt(p)
    }
  }

  func centralManager(_ c: CBCentralManager, didConnect p: CBPeripheral) {
    guard c.state == .poweredOn, p === targetPeripheral, search.target == .ble(p.identifier)
    else {
      if c.state == .poweredOn { c.cancelPeripheralConnection(p) }
      return
    }
    retryDelay = 1
    setLink(.live)
    linkTimer?.invalidate()
    linkTimer = Timer.scheduledTimer(withTimeInterval: 0.3, repeats: true) { [weak self] _ in
      guard let self, self.targetPeripheral === p, p.state == .connected else { return }
      p.readRSSI()
    }
  }

  func centralManager(
    _ c: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?
  ) {
    retry(p)
  }

  func centralManager(
    _ c: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?
  ) {
    retry(p)
  }

  private func retry(_ p: CBPeripheral) {
    guard targetPeripheral === p, search.target == .ble(p.identifier) else { return }
    linkTimer?.invalidate()
    linkTimer = nil
    p.delegate = nil
    targetPeripheral = nil
    setLink(.down)
    guard central.state == .poweredOn else { return }
    retryTimer = Timer.scheduledTimer(withTimeInterval: retryDelay, repeats: false) { [weak self] _ in
      self?.retryTimer = nil
      self?.connectSelected()
    }
    retryDelay = min(16, retryDelay * 2)
  }

  func peripheral(_ p: CBPeripheral, didReadRSSI RSSI: NSNumber, error: Error?) {
    guard error == nil, targetPeripheral === p, linkState == .live,
          search.target == .ble(p.identifier) else { return }
    noteReading(RSSI.intValue, source: "link")
  }

  private func setLink(_ state: LinkState) {
    guard state != linkState else { return }
    linkState = state
    Emit.event(["type": "link", "state": state.rawValue])
  }

  private func noteReading(_ rssi: Int, source: String) {
    guard search.target != nil, validRSSI(rssi) else { return }
    let now = Date()
    if source == "link" { lastLinkReading = now }
    recentReadings.append((rssi, now))
    while let first = recentReadings.first,
          now.timeIntervalSince(first.at) > liveWindow || recentReadings.count > 256 {
      recentReadings.removeFirst()
    }
    Emit.event([
      "type": "reading", "rssi": rssi, "source": source, "at": now.timeIntervalSince1970,
    ])
    let sorted = recentReadings.map(\.rssi).sorted()
    clicker?.update(rssi: sorted[sorted.count / 2])
  }

  /// Un único sondeo en curso. Solo la consulta externa se ejecuta en segundo plano.
  private func pollClassic() {
    guard central.state == .poweredOn, !polling else { return }
    polling = true
    let generation = search.generation
    DispatchQueue.global(qos: .utility).async { [weak self] in
      let snapshot = Classic.devices()
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        self.polling = false
        guard self.central.state == .poweredOn, self.search.generation == generation,
              let snapshot else { return }
        self.mergeClassic(snapshot, generation: generation)
      }
    }
  }

  private func mergeClassic(_ devices: [ClassicDevice], generation: Int) {
    let current = Set(devices.map(\.id))
    for id in classicSeen.subtracting(current) {
      Emit.event(["type": "devicegone", "id": id])
    }
    classicSeen = current
    for d in devices {
      Emit.event(devicePayload(
        id: d.id, name: d.name, kind: kindForName(d.name), rssi: d.rssi,
        smoothed: d.rssi.map(Double.init), peak: d.rssi, source: "classic",
        address: d.address, connected: d.connected, isClassic: true, lastSeen: Date()))
    }
    guard case .classic(let address) = search.target else { return }
    let device = devices.first { $0.address == address }
    setLink(device?.connected == true ? .classic : .down)
    if let rssi = search.sample(device, generation: generation) {
      noteReading(rssi, source: "classic")
    }
  }

  private func prune() {
    let now = Date()
    if let last = recentReadings.last, now.timeIntervalSince(last.at) > liveWindow {
      recentReadings.removeAll()
      clicker?.update(rssi: nil)
    }
    for (id, var a) in advertisers {
      if now.timeIntervalSince(a.last) > advertiserTTL {
        advertisers.removeValue(forKey: id)
        Emit.event(["type": "devicegone", "id": id.uuidString])
      } else if a.last > a.lastEmit {
        a.lastEmit = now
        advertisers[id] = a
        Emit.event(devicePayload(
          id: id.uuidString, name: a.name,
          kind: a.kind.isEmpty ? kindForName(a.name ?? "") : a.kind,
          rssi: a.rssi, smoothed: a.smoothed, peak: a.peak, source: "advert",
          address: nil, connected: false, isClassic: false, lastSeen: a.last))
      }
    }
  }

  private func devicePayload(
    id: String, name: String?, kind: String, rssi: Int?, smoothed: Double?,
    peak: Int?, source: String, address: String?, connected: Bool, isClassic: Bool, lastSeen: Date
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
        "lastSeen": lastSeen.timeIntervalSince1970,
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
