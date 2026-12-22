import ActivityKit
import SwiftUI
import WidgetKit

/// The TrainvoLive widget extension: only the workout Live Activity, no Home Screen widgets.
@main
struct TrainvoLiveBundle: WidgetBundle {
    var body: some Widget {
        TrainvoLiveActivity()
    }
}

private let brand = Color(red: 0.14, green: 0.27, blue: 0.85)

/// Rest countdown while resting, otherwise the workout clock counting up.
private struct Clock: View {
    let state: TrainvoWorkoutAttributes.ContentState
    let started: Date
    var body: some View {
        if let end = state.restEnd, end > Date() {
            Text(timerInterval: Date()...end, countsDown: true)
                .monospacedDigit()
        } else {
            Text(started, style: .timer)
                .monospacedDigit()
        }
    }
}

private func resting(_ s: TrainvoWorkoutAttributes.ContentState) -> Bool {
    if let end = s.restEnd { return end > Date() }
    return false
}

struct TrainvoLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TrainvoWorkoutAttributes.self) { context in
            // Lock screen and notification banner
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(context.attributes.who.isEmpty ? "TRAINVO" : "TRAINVO · \(context.attributes.who.uppercased())")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Text(context.state.exercise)
                        .font(.headline)
                        .lineLimit(1)
                    if !context.state.detail.isEmpty {
                        Text(context.state.detail)
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }
                Spacer(minLength: 8)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(resting(context.state) ? "Rest" : "Time")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Clock(state: context.state, started: context.attributes.started)
                        .font(.title2.weight(.bold))
                        .foregroundStyle(resting(context.state) ? brand : .primary)
                        .frame(minWidth: 70, alignment: .trailing)
                }
            }
            .padding(16)
            .activityBackgroundTint(Color(.systemBackground))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Text(context.state.exercise)
                        .font(.headline)
                        .lineLimit(1)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Clock(state: context.state, started: context.attributes.started)
                        .font(.headline)
                        .foregroundStyle(resting(context.state) ? brand : .primary)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text(context.state.detail)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            } compactLeading: {
                Image(systemName: resting(context.state) ? "timer" : "dumbbell.fill")
                    .foregroundStyle(brand)
            } compactTrailing: {
                Clock(state: context.state, started: context.attributes.started)
                    .frame(maxWidth: 52)
            } minimal: {
                Image(systemName: resting(context.state) ? "timer" : "dumbbell.fill")
                    .foregroundStyle(brand)
            }
        }
    }
}
