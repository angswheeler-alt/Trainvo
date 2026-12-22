import ActivityKit
import Capacitor
import Foundation

/// Starts, updates and ends the lock screen / Dynamic Island workout display.
/// The web app calls update() whenever the exercise, set or rest timer changes, and end() when the workout finishes.
@objc(TrainvoLivePlugin)
public class TrainvoLivePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TrainvoLivePlugin"
    public let jsName = "TrainvoLive"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise)
    ]

    @objc func isAvailable(_ call: CAPPluginCall) {
        if #available(iOS 16.2, *) {
            call.resolve(["available": ActivityAuthorizationInfo().areActivitiesEnabled])
        } else {
            call.resolve(["available": false])
        }
    }

    /// update({ title, detail, restEnd (ms or 0), start (ms), who }): starts the display if none is running.
    @objc func update(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(["shown": false]); return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { call.resolve(["shown": false]); return }
        let restMs = call.getDouble("restEnd") ?? 0
        let state = TrainvoWorkoutAttributes.ContentState(
            exercise: call.getString("title") ?? "Workout",
            detail: call.getString("detail") ?? "",
            restEnd: restMs > 0 ? Date(timeIntervalSince1970: restMs / 1000) : nil)
        let started = Date(timeIntervalSince1970: (call.getDouble("start") ?? Date().timeIntervalSince1970 * 1000) / 1000)
        let who = call.getString("who") ?? ""
        let stale = Date().addingTimeInterval(4 * 3600)
        Task {
            if let current = Activity<TrainvoWorkoutAttributes>.activities.first(where: { $0.attributes.started == started }) {
                await current.update(ActivityContent(state: state, staleDate: stale))
            } else {
                // A different workout is showing (or a leftover one): close it first.
                for old in Activity<TrainvoWorkoutAttributes>.activities {
                    await old.end(nil, dismissalPolicy: .immediate)
                }
                do {
                    _ = try Activity.request(attributes: TrainvoWorkoutAttributes(started: started, who: who),
                                             content: ActivityContent(state: state, staleDate: stale),
                                             pushType: nil)
                } catch {
                    call.resolve(["shown": false, "error": error.localizedDescription])
                    return
                }
            }
            call.resolve(["shown": true])
        }
    }

    @objc func end(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        Task {
            for a in Activity<TrainvoWorkoutAttributes>.activities {
                await a.end(nil, dismissalPolicy: .immediate)
            }
            call.resolve()
        }
    }
}
