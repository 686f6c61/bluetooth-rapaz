import AudioToolbox
import Foundation

/// Clics de proximidad al modo de un sensor de aparcamiento: cuanto más
/// cerca el dispositivo, más rápidos. La cadencia sale de la señal
/// suavizada, no de la llegada de paquetes (que llega a ritmo casi fijo
/// por el temporizador de readRSSI y dronearía en vez de guiar).
/// Ritmo propio y no del render: la UI pinta a 6-7 Hz y nos limitaría.
final class Clicker {
  /// Calibrado a lo que entrega la radio: un portátil encima del teléfono
  /// lee unos -50 dBm; la cadencia se satura ahí, no en un -30 inalcanzable.
  private let touching: Double = -50
  private let distant: Double = -95
  private let fastest: TimeInterval = 0.07
  private let slowest: TimeInterval = 1.0

  private var sound: SystemSoundID = 0
  private var rssi: Int?
  private var on = false
  private var timer: Timer?

  init?() {
    let path = "/System/Library/Sounds/Tink.aiff"
    guard FileManager.default.fileExists(atPath: path),
          AudioServicesCreateSystemSoundID(URL(fileURLWithPath: path) as CFURL, &sound)
            == kAudioServicesNoError
    else { return nil }
  }

  deinit {
    AudioServicesDisposeSystemSoundID(sound)
  }

  func setOn(_ value: Bool) {
    guard value != on else { return }
    timer?.invalidate()
    on = value
    if value { schedule() }
  }

  /// Pasar nil cuando la señal está vieja: el silencio significa "sin señal".
  func update(rssi: Int?) {
    self.rssi = rssi
  }

  private func interval(for rssi: Int) -> TimeInterval {
    let ramp = (Double(rssi) - distant) / (touching - distant)
    return slowest - min(1, max(0, ramp)) * (slowest - fastest)
  }

  private func schedule() {
    let wait = rssi.map(interval) ?? slowest
    timer = Timer.scheduledTimer(withTimeInterval: wait, repeats: false) { [weak self] _ in
      guard let self else { return }
      if self.on, self.rssi != nil {
        AudioServicesPlaySystemSound(self.sound)
      }
      if self.on { self.schedule() }
    }
  }
}
