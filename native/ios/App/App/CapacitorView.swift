import SwiftUI
import Capacitor
import HealthKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        TrainvoBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Registers Trainvo's own native plugins with the Capacitor bridge.
class TrainvoBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(TrainvoHealthPlugin())
    }
}

/// Saves a person's own finished Trainvo workouts to Apple Health as Strength Training.
/// Trainvo only writes workouts. It never reads anything from Health.
@objc(TrainvoHealthPlugin)
public class TrainvoHealthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TrainvoHealthPlugin"
    public let jsName = "TrainvoHealth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAccess", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveWorkout", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": HKHealthStore.isHealthDataAvailable()])
    }

    @objc func requestAccess(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.resolve(["granted": false])
            return
        }
        let workout = HKObjectType.workoutType()
        store.requestAuthorization(toShare: [workout], read: nil) { [weak self] _, _ in
            let status = self?.store.authorizationStatus(for: workout)
            call.resolve(["granted": status == .sharingAuthorized])
        }
    }

    @objc func saveWorkout(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.reject("Health is not available")
            return
        }
        guard let startMs = call.getDouble("start"), let endMs = call.getDouble("end"), endMs > startMs else {
            call.reject("Missing or invalid start and end times")
            return
        }
        guard store.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized else {
            call.reject("Not allowed to save workouts")
            return
        }
        let start = Date(timeIntervalSince1970: startMs / 1000)
        let end = Date(timeIntervalSince1970: endMs / 1000)
        let name = call.getString("name") ?? "Trainvo workout"

        let config = HKWorkoutConfiguration()
        config.activityType = .traditionalStrengthTraining
        config.locationType = .indoor
        let builder = HKWorkoutBuilder(healthStore: store, configuration: config, device: .local())

        builder.beginCollection(withStart: start) { began, error in
            guard began else {
                call.reject(error?.localizedDescription ?? "Could not start the workout")
                return
            }
            let metadata: [String: Any] = [HKMetadataKeyWorkoutBrandName: "Trainvo", "TrainvoWorkoutName": name]
            builder.addMetadata(metadata) { _, _ in
                builder.endCollection(withEnd: end) { ended, error in
                    guard ended else {
                        call.reject(error?.localizedDescription ?? "Could not end the workout")
                        return
                    }
                    builder.finishWorkout { workout, error in
                        if workout != nil {
                            call.resolve(["saved": true])
                        } else {
                            call.reject(error?.localizedDescription ?? "Could not save the workout")
                        }
                    }
                }
            }
        }
    }
}
