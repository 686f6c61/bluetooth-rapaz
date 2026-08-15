import Foundation

/// rapaz-helper — la radio de Bluetooth Rapaz.
/// Modos:
///   rapaz-helper survey            escanea y emite la lista de dispositivos
///   rapaz-helper track --id X      caza un dispositivo (UUID o classic:MAC)
///           --name N               caza por nombre (case-insensitive)
/// Protocolo: eventos NDJSON por stdout, comandos NDJSON por stdin.

let args = Array(CommandLine.arguments.dropFirst())

var mode = "survey"
var trackId: String?
var trackName: String?

var i = 0
while i < args.count {
  let a = args[i]
  switch a {
  case "survey", "track":
    mode = a
  case "--id":
    i += 1
    trackId = i < args.count ? args[i] : nil
  case "--name":
    i += 1
    trackName = i < args.count ? args[i] : nil
  default:
    break
  }
  i += 1
}

if mode == "track" && trackId == nil && trackName == nil {
  FileHandle.standardError.write(Data(
    "rapaz-helper: track necesita --id o --name\n".utf8))
  exit(2)
}

let tracker = Tracker.shared
tracker.start(id: trackId, name: trackName)

// comandos de la UI por stdin, aplicados en el hilo principal
var buffer = Data()
FileHandle.standardInput.readabilityHandler = { handle in
  let chunk = handle.availableData
  if chunk.isEmpty {
    FileHandle.standardInput.readabilityHandler = nil
    exit(0)
  }
  buffer.append(chunk)
  while let nl = buffer.firstIndex(of: 0x0A) {
    let line = buffer[buffer.startIndex..<nl]
    buffer = Data(buffer[buffer.index(after: nl)...])
    guard !line.isEmpty,
          let obj = try? JSONSerialization.jsonObject(with: line) as? [String: Any]
    else { continue }
    DispatchQueue.main.async {
      Tracker.shared.handleCommand(obj)
    }
  }
}

RunLoop.main.run()
