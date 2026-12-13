import Foundation
import RadioCore

enum Classic {
  /// Se ejecuta fuera del hilo de CoreBluetooth. Un fallo no borra el inventario.
  static func devices() -> [ClassicDevice]? {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: "/usr/sbin/system_profiler")
    process.arguments = ["SPBluetoothDataType", "-json", "-timeout", "8"]
    let pipe = Pipe()
    process.standardInput = FileHandle.nullDevice
    process.standardOutput = pipe
    process.standardError = FileHandle.nullDevice
    guard (try? process.run()) != nil else { return nil }
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    process.waitUntilExit()
    guard process.terminationStatus == 0 else { return nil }
    return ClassicDevice.parse(data)
  }
}
