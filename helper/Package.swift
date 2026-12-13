// swift-tools-version:5.9
import Foundation
import PackageDescription

var targets: [Target] = [
  .target(name: "RadioCore"),
  .testTarget(name: "RadioCoreTests", dependencies: ["RadioCore"]),
]

#if os(macOS)
let plist = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
  .appendingPathComponent("Info.plist").path
targets.append(.executableTarget(
  name: "rapaz-helper", dependencies: ["RadioCore"], path: "Sources/RapazHelper",
  linkerSettings: [.unsafeFlags([
    "-Xlinker", "-sectcreate", "-Xlinker", "__TEXT",
    "-Xlinker", "__info_plist", "-Xlinker", plist,
  ])]))
#endif

let package = Package(name: "bluetooth-rapaz", platforms: [.macOS(.v13)], targets: targets)
