import Foundation

/// Un evento hacia la UI: una línea JSON por stdout, serializada para
/// que dos hilos nunca entrelacen líneas.
enum Emit {
  private static let queue = DispatchQueue(label: "rapaz.emit")
  private static var encoder: JSONEncoder {
    let e = JSONEncoder()
    e.outputFormatting = [.sortedKeys]
    return e
  }

  static func event(_ payload: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: payload) else { return }
    queue.async {
      var line = String(data: data, encoding: .utf8)!
      line.append("\n")
      FileHandle.standardOutput.write(line.data(using: .utf8)!)
    }
  }
}
