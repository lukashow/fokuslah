package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

/**
 * Pure Kotlin hand-engine thresholds matching `packages/shared/src/constants/limits.ts`
 * (FR-AND-11, feature-rules.md §13). Verified against `limits.generated.json` by JVM test.
 */
object HandConstants {
    const val MONITORING_ENGINE_VERSION: Int = 1

    const val HAND_THRESHOLD_FACTOR: Double = 0.35
    const val HAND_THRESHOLD_FLOOR: Double = 1.05
    const val HAND_HYSTERESIS: Double = 0.15
    const val HAND_MIN_DWELL_SECONDS: Double = 0.5
    const val HAND_ABSENT_GRACE_SECONDS: Double = 0.3
    const val HAND_ABSENT_ALERT_SECONDS: Int = 15
    const val HAND_MAX_TRACK_SPEED: Double = 25.0
    const val HAND_SMOOTHING: Double = 0.75

    const val HAND_FILTER_MIN_CUTOFF: Double = 1.0
    const val HAND_FILTER_BETA: Double = 4.0
    const val HAND_FILTER_D_CUTOFF: Double = 1.0

    const val HAND_NUM_HANDS: Int = 2
    const val HAND_MIN_DETECTION_CONFIDENCE: Float = 0.6f
    const val HAND_MIN_PRESENCE_CONFIDENCE: Float = 0.5f
    const val HAND_MIN_TRACKING_CONFIDENCE: Float = 0.5f

    const val HAND_CALIBRATION_PHASE_SECONDS: Double = 6.0
    const val HAND_CALIBRATION_SETTLE_SECONDS: Double = 1.5
    const val HAND_CALIBRATION_MIN_SAMPLES: Int = 20
    const val HAND_CALIBRATION_MIN_SEPARATION: Double = 1.5
    const val HAND_CALIBRATION_GOOD_SEPARATION: Double = 2.5
    const val HAND_CALIBRATION_MIN_GAP: Double = 0.02
    const val HAND_CALIBRATION_LOW_FPS: Double = 20.0

    const val HAND_SESSION_CHECK_SECONDS: Double = 15.0
    const val HAND_SESSION_CHECK_MAX_ABSENT_SHARE: Double = 0.2
    const val HAND_SESSION_CHECK_NOISE_PERCENTILE: Double = 0.1
    const val HAND_SESSION_CHECK_MAX_NOISE_RATIO: Double = 2.0

    const val PHONE_SCORE_PREFILTER: Float = 0.15f
    const val PHONE_MIN_SCORE: Double = 0.3
    const val PHONE_HELD_MIN_OVERLAP: Double = 0.12
    const val PHONE_HELD_PALM_PAD: Double = 0.25
    const val PHONE_CONFIRM_SECONDS: Double = 0.4
    const val PHONE_RELEASE_SECONDS: Double = 1.5
    const val PHONE_DETECT_INTERVAL_MS: Long = 500L

    const val COMPANION_HEARTBEAT_SECONDS: Int = 5
    const val COMPANION_DISCONNECT_SECONDS: Int = 15
    const val MONITORING_MIN_FPS: Double = 1.0
    const val MONITORING_LOW_FPS_SECONDS: Int = 10
}
