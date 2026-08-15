// swift-tools-version:5.9
import PackageDescription

let package = Package(
  name: "bluetooth-rapaz",
  targets: [
    .executableTarget(name: "rapaz-helper", path: "Sources/RapazHelper")
  ]
)
