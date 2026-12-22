import ActivityKit
import Foundation

/// What the lock screen and Dynamic Island show during a Trainvo workout.
/// This file belongs to BOTH targets: the App and the TrainvoLive widget extension.
public struct TrainvoWorkoutAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        /// The exercise being worked on, e.g. "Barbell Bench Press".
        public var exercise: String
        /// A short line under it, e.g. "Set 2 of 4 · 6 of 17 sets done".
        public var detail: String
        /// When the current rest ends, or nil when not resting.
        public var restEnd: Date?
    }

    /// When the workout started (the lock screen counts up from here when not resting).
    public var started: Date
    /// Client's name when a trainer runs the session, empty for your own workout.
    public var who: String
}
