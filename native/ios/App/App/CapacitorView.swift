import SwiftUI
import Capacitor
import HealthKit
import StoreKit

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
        bridge?.registerPluginInstance(TrainvoLivePlugin())
    }
}

/// Saves a person's own finished Trainvo workouts to Apple Health as Strength Training,
/// and, only when the person turns it on, reads their daily steps and body weight.
/// Also asks iOS to show the App Store rating prompt (iOS decides if and when it appears).
@objc(TrainvoHealthPlugin)
public class TrainvoHealthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TrainvoHealthPlugin"
    public let jsName = "TrainvoHealth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAccess", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveWorkout", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestReadAccess", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readSteps", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readWeights", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestReview", returnType: CAPPluginReturnPromise)
    ]

    private let stepType = HKQuantityType.quantityType(forIdentifier: .stepCount)!
    private let weightType = HKQuantityType.quantityType(forIdentifier: .bodyMass)!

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

    /// Asks to read steps and body weight. iOS never says whether reading was allowed,
    /// so this only reports that the prompt finished.
    @objc func requestReadAccess(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.resolve(["done": false])
            return
        }
        store.requestAuthorization(toShare: nil, read: [stepType, weightType]) { ok, _ in
            call.resolve(["done": ok])
        }
    }

    /// Daily step totals for the last `days` days (default 7), as [{day: "YYYY-MM-DD", steps: n}].
    @objc func readSteps(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { call.resolve(["days": []]); return }
        let days = max(1, min(60, call.getInt("days") ?? 7))
        let cal = Calendar.current
        let end = Date()
        let start = cal.date(byAdding: .day, value: -(days - 1), to: cal.startOfDay(for: end))!
        let pred = HKQuery.predicateForSamples(withStart: start, end: end, options: .strictStartDate)
        let q = HKStatisticsCollectionQuery(quantityType: stepType, quantitySamplePredicate: pred,
                                            options: .cumulativeSum, anchorDate: start,
                                            intervalComponents: DateComponents(day: 1))
        q.initialResultsHandler = { _, results, error in
            guard let results = results else {
                call.resolve(["days": []])
                return
            }
            let f = DateFormatter()
            f.calendar = cal
            f.locale = Locale(identifier: "en_US_POSIX")
            f.dateFormat = "yyyy-MM-dd"
            var out: [[String: Any]] = []
            results.enumerateStatistics(from: start, to: end) { stat, _ in
                let n = stat.sumQuantity()?.doubleValue(for: .count()) ?? 0
                if n > 0 { out.append(["day": f.string(from: stat.startDate), "steps": Int(n.rounded())]) }
            }
            call.resolve(["days": out])
        }
        store.execute(q)
    }

    /// Body weight readings from the last `days` days (default 30), newest first,
    /// as [{at: ms, kg: n, lb: n}].
    @objc func readWeights(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { call.resolve(["weights": []]); return }
        let days = max(1, min(365, call.getInt("days") ?? 30))
        let start = Date().addingTimeInterval(-Double(days) * 86400)
        let pred = HKQuery.predicateForSamples(withStart: start, end: Date(), options: [])
        let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)
        let q = HKSampleQuery(sampleType: weightType, predicate: pred, limit: 60, sortDescriptors: [sort]) { _, samples, _ in
            let out: [[String: Any]] = (samples as? [HKQuantitySample] ?? []).map { s in
                ["at": s.startDate.timeIntervalSince1970 * 1000,
                 "kg": s.quantity.doubleValue(for: .gramUnit(with: .kilo)),
                 "lb": s.quantity.doubleValue(for: .pound())]
            }
            call.resolve(["weights": out])
        }
        store.execute(q)
    }

    @objc func requestReview(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let scene = UIApplication.shared.connectedScenes
                .first(where: { $0.activationState == .foregroundActive }) as? UIWindowScene {
                SKStoreReviewController.requestReview(in: scene)
            }
            call.resolve()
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
        // One Health entry per Trainvo session: the session id is the sync identifier, so saving the
        // same session again (a resync, editing it later) replaces the old entry instead of adding a second.
        let syncId = "trainvo-" + (call.getString("id") ?? String(Int(startMs)))
        let version = Int(Date().timeIntervalSince1970)

        // Skip if this session is already in Health with the same start and end.
        let pred = HKQuery.predicateForObjects(withMetadataKey: HKMetadataKeySyncIdentifier, allowedValues: [syncId])
        let q = HKSampleQuery(sampleType: HKObjectType.workoutType(), predicate: pred, limit: 1, sortDescriptors: nil) { [weak self] _, samples, _ in
            if let w = samples?.first, abs(w.startDate.timeIntervalSince(start)) < 1, abs(w.endDate.timeIntervalSince(end)) < 1 {
                call.resolve(["saved": true, "duplicate": true])
                return
            }
            self?.writeWorkout(call, start: start, end: end, name: name, syncId: syncId, version: version)
        }
        store.execute(q)
    }

    private func writeWorkout(_ call: CAPPluginCall, start: Date, end: Date, name: String, syncId: String, version: Int) {

        let config = HKWorkoutConfiguration()
        config.activityType = .traditionalStrengthTraining
        config.locationType = .indoor
        let builder = HKWorkoutBuilder(healthStore: store, configuration: config, device: .local())

        builder.beginCollection(withStart: start) { began, error in
            guard began else {
                call.reject(error?.localizedDescription ?? "Could not start the workout")
                return
            }
            let metadata: [String: Any] = [HKMetadataKeyWorkoutBrandName: "Trainvo", "TrainvoWorkoutName": name,
                                           HKMetadataKeySyncIdentifier: syncId, HKMetadataKeySyncVersion: version]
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
