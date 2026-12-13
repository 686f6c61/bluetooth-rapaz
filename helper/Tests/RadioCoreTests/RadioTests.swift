import Foundation
import XCTest
import RadioCore

final class RadioTests: XCTestCase {
  private let snapshot = Data("""
    {"SPBluetoothDataType":[{
      "device_connected":[
        {"Buds":{"device_address":"aa:bb:cc:dd:ee:f1","device_rssi":"-56"}},
        {"Buds":{"device_address":"AA:BB:CC:DD:EE:F2","device_rssi":-71}},
        {"X":{"device_address":"AA:BB:CC:DD:EE:F3","device_rssi":127}}],
      "device_not_connected":[{"Old":{"device_address":"AA-BB-CC-DD-EE-F4","device_rssi":-50}}],
      "controller_properties":[{"Mac":{"device_address":"AA:BB:CC:DD:EE:F5"}}]}]}
    """.utf8)

  func testIdentifiers() {
    let id = UUID()
    XCTAssertEqual(Target(id: id.uuidString), .ble(id))
    XCTAssertEqual(Target(id: "classic:aa:bb:cc:dd:ee:ff"), .classic("AA:BB:CC:DD:EE:FF"))
    XCTAssertNil(Target(id: "Buds"))
    XCTAssertNil(Target(id: "classic:"))
    XCTAssertNil(Target(id: "classic:not-an-address"))
  }

  func testPassiveModeCannotConnect() {
    let id = UUID()
    var passive = Search(passive: true)
    passive.select(.ble(id))
    XCTAssertFalse(passive.canConnect(id))
    var normal = Search()
    normal.select(.ble(id))
    XCTAssertTrue(normal.canConnect(id))
    XCTAssertFalse(normal.canConnect(UUID()))
    normal.select(nil)
    XCTAssertFalse(normal.canConnect(id))
  }

  func testSnapshot() throws {
    let devices = try XCTUnwrap(ClassicDevice.parse(snapshot))
    XCTAssertEqual(devices.count, 4)
    XCTAssertEqual(devices.map(\.rssi), [-56, -71, nil, nil])
    XCTAssertFalse(devices.last!.connected)
    XCTAssertNil(ClassicDevice.parse(Data("{}".utf8)))
    XCTAssertFalse(validRSSI(0))
    XCTAssertFalse(validRSSI(-127))
  }

  func testSelectionAndLateReadings() throws {
    let devices = try XCTUnwrap(ClassicDevice.parse(snapshot))
    var search = Search()
    search.select(Target(id: devices[0].id))
    let first = search.generation
    XCTAssertEqual(search.sample(devices[0], generation: first), -56)
    XCTAssertNil(search.sample(devices[0], generation: first))
    search.select(Target(id: devices[1].id))
    let second = search.generation
    XCTAssertNil(search.sample(devices[1], generation: first))
    XCTAssertNil(search.sample(devices[0], generation: second))
    XCTAssertEqual(search.sample(devices[1], generation: second), -71)
    search.select(nil)
    XCTAssertNil(search.sample(devices[1], generation: second))
  }

  func testCommandFraming() {
    var reader = CommandReader()
    var commands: [String] = []
    let pieces = [String(repeating: " ", count: 4200), "{\"cmd\":\"track\"}\nno\n{\"cm",
                  "d\":\"release\"}\n{\"cmd\":\"sound\"}\n"]
    for part in pieces {
      reader.consume(Data(part.utf8)) { commands.append($0["cmd"] as! String) }
    }
    XCTAssertEqual(commands, ["release", "sound"])
  }
}
