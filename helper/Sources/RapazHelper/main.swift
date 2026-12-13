import Foundation
import RadioCore

let args = Array(CommandLine.arguments.dropFirst())
var target: Target?
if args.count == 3, args[0] == "track", args[1] == "--id" {
  target = Target(id: args[2])
}
let passive = args == ["passive"]
guard args.isEmpty || passive || args == ["survey"] || target != nil else {
  FileHandle.standardError.write(Data("Uso: rapaz-helper survey | passive | track --id UUID|classic:MAC\n".utf8))
  exit(2)
}

Tracker.shared.start(target, passive: passive)
var reader = CommandReader()
FileHandle.standardInput.readabilityHandler = { handle in
  let chunk = handle.availableData
  if chunk.isEmpty {
    handle.readabilityHandler = nil
    exit(0)
  }
  reader.consume(chunk) { command in
    DispatchQueue.main.async {
      Tracker.shared.handleCommand(command)
    }
  }
}
RunLoop.main.run()
