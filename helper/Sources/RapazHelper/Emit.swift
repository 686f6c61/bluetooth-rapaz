import Foundation

/// Un evento hacia la UI: una línea JSON por stdout, serializada para
/// que dos hilos nunca entrelacen líneas.
enum Emit {
  private static let queue = DispatchQueue(label: "rapaz.emit")
  static func event(_ payload: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: payload) else { return }
    queue.async {
      var line = data
      line.append(10)
      FileHandle.standardOutput.write(line)
    }
  }
}
