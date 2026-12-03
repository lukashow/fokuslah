package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import java.util.ArrayDeque

/**
 * Pure Kotlin on-device hand activity engine (BR-MON-10, BR-MON-20, BR-MON-21, BR-MON-23,
 * FR-ATT-09, FR-AND-11). Zero Android or MediaPipe imports.
 */
class HandActivityEngine(
    private val smoothing: Double = HandConstants.HAND_SMOOTHING,
    private val hysteresis: Double = HandConstants.HAND_HYSTERESIS,
    private val minDwellMs: Long = (HandConstants.HAND_MIN_DWELL_SECONDS * 1000.0).toLong(),
    private val absentGraceMs: Long = (HandConstants.HAND_ABSENT_GRACE_SECONDS * 1000.0).toLong(),
    private val heartbeatMs: Long = HandConstants.COMPANION_HEARTBEAT_SECONDS * 1000L,
    private val tracker: HandTracker = HandTracker(),
    private val phoneHoldDetector: PhoneHoldDetector = PhoneHoldDetector(),
    private val sessionCheck: HandSessionCheck = HandSessionCheck(),
) {
    var calibration: HandCalibration? = null
        private set

    private var smoothedTravel: Double = 0.0
    private var smoothedFinger: Double = 0.0
    private var hasSmoothedSample: Boolean = false

    private var travelMoving: Boolean = false
    private var fingerMoving: Boolean = false
    private var committedMotionState: HandActivityState = HandActivityState.IDLE
    private var pendingMotionState: HandActivityState? = null
    private var pendingMotionSinceMs: Long? = null

    private var hasEverSeenHands: Boolean = false
    private var noHandsSinceMs: Long? = null

    private var lastFrameTimestampMs: Long? = null
    private val frameTimestamps = ArrayDeque<Long>()

    private var lastEmittedState: HandActivityState? = null
    private var lastEmittedCheck: HandCheckResult? = null
    private var lastEmittedAtMs: Long? = null

    /**
     * Loads a usable hand calibration (quality GOOD/WEAK, current [HandConstants.MONITORING_ENGINE_VERSION]).
     * Returns `false` and ignores outdated or `BAD` calibrations (FR-ATT-15, BR-MON-15).
     */
    fun loadCalibration(candidate: HandCalibration): Boolean {
        if (!candidate.isUsable) return false
        calibration = candidate
        travelMoving = false
        fingerMoving = false
        committedMotionState = HandActivityState.IDLE
        pendingMotionState = null
        pendingMotionSinceMs = null
        sessionCheck.startWindow(candidate)
        return true
    }

    fun clearCalibration() {
        calibration = null
        travelMoving = false
        fingerMoving = false
        committedMotionState = HandActivityState.IDLE
        pendingMotionState = null
        pendingMotionSinceMs = null
        sessionCheck.clear()
    }

    /** Restarts the BR-MON-23 hand session check window (on `companion:check-reset` or reconnect). */
    fun resetSessionCheck() {
        sessionCheck.restart()
    }

    /** Feeds object detector results from the asynchronous CPU EfficientDet-Lite0 worker (FR-ATT-13). */
    fun onPhoneDetections(
        detections: List<PhoneDetection>,
        hands: List<HandLandmarks>,
        timestampMs: Long,
    ): Boolean = phoneHoldDetector.onDetections(detections, hands, timestampMs)

    fun processFrame(
        rawHands: List<HandLandmarks>,
        timestampMs: Long,
    ): HandFrameResult {
        val prevTs = lastFrameTimestampMs
        val dtSeconds = if (prevTs != null && timestampMs > prevTs) {
            (timestampMs - prevTs) / 1000.0
        } else {
            0.0
        }
        lastFrameTimestampMs = timestampMs
        val fps = recordFps(timestampMs)

        val handsPresent = rawHands.isNotEmpty()
        val motion = tracker.update(rawHands, timestampMs)

        if (handsPresent) {
            hasEverSeenHands = true
            noHandsSinceMs = null
            if (!hasSmoothedSample) {
                smoothedTravel = motion.travelSpeed
                smoothedFinger = motion.fingerSpeed
                hasSmoothedSample = true
            } else {
                smoothedTravel = smoothing * smoothedTravel + (1.0 - smoothing) * motion.travelSpeed
                smoothedFinger = smoothing * smoothedFinger + (1.0 - smoothing) * motion.fingerSpeed
            }
        } else {
            if (noHandsSinceMs == null) {
                noHandsSinceMs = timestampMs
            }
            hasSmoothedSample = false
            smoothedTravel = 0.0
            smoothedFinger = 0.0
        }

        val isHeldPhone = phoneHoldDetector.advanceTime(timestampMs, handsPresent)

        val isAbsent = if (!hasEverSeenHands && !handsPresent) {
            true
        } else {
            val absentStart = noHandsSinceMs
            absentStart != null && (timestampMs - absentStart) > absentGraceMs
        }

        val currentCal = calibration
        val state = when {
            isAbsent -> {
                pendingMotionState = null
                pendingMotionSinceMs = null
                HandActivityState.NO_HANDS
            }
            isHeldPhone -> {
                pendingMotionState = null
                pendingMotionSinceMs = null
                HandActivityState.PHONE
            }
            currentCal == null || !currentCal.isUsable -> {
                HandActivityState.UNCALIBRATED
            }
            else -> {
                if (handsPresent) {
                    evaluateMotionWithHysteresisAndDwell(currentCal, timestampMs)
                } else {
                    // Within absent dropout grace window: keep current motion state without flickering.
                    committedMotionState
                }
            }
        }

        val checkResult = sessionCheck.onFrame(
            state = state,
            handsPresent = handsPresent,
            travelSpeed = smoothedTravel,
            fingerSpeed = smoothedFinger,
            dtSeconds = dtSeconds,
        )

        return HandFrameResult(
            state = state,
            phoneDetected = phoneHoldDetector.rawPhoneDetected,
            handCheck = checkResult,
            travelSpeed = smoothedTravel,
            fingerSpeed = smoothedFinger,
            fps = fps,
            glitchCount = tracker.totalGlitches,
            handsDetected = motion.filteredHands.size,
        )
    }

    /**
     * FR-ATT-09: emit `companion:signal` on every `handState` or `handCheck` change,
     * plus a heartbeat every [HandConstants.COMPANION_HEARTBEAT_SECONDS].
     */
    fun shouldEmitSignal(result: HandFrameResult, timestampMs: Long): Boolean {
        val lastAt = lastEmittedAtMs
        val changed = lastAt == null ||
            result.state != lastEmittedState ||
            result.handCheck != lastEmittedCheck
        val heartbeatDue = lastAt != null && (timestampMs - lastAt) >= heartbeatMs
        if (changed || heartbeatDue) {
            lastEmittedState = result.state
            lastEmittedCheck = result.handCheck
            lastEmittedAtMs = timestampMs
            return true
        }
        return false
    }

    fun resetEmissionHistory() {
        lastEmittedState = null
        lastEmittedCheck = null
        lastEmittedAtMs = null
    }

    fun resetAll() {
        tracker.reset()
        phoneHoldDetector.reset()
        sessionCheck.clear()
        calibration = null
        smoothedTravel = 0.0
        smoothedFinger = 0.0
        hasSmoothedSample = false
        travelMoving = false
        fingerMoving = false
        committedMotionState = HandActivityState.IDLE
        pendingMotionState = null
        pendingMotionSinceMs = null
        hasEverSeenHands = false
        noHandsSinceMs = null
        lastFrameTimestampMs = null
        frameTimestamps.clear()
        resetEmissionHistory()
    }

    private fun evaluateMotionWithHysteresisAndDwell(
        cal: HandCalibration,
        timestampMs: Long,
    ): HandActivityState {
        val travelThreshold = cal.translation.threshold()
        val fingerThreshold = cal.articulation.threshold()

        travelMoving = if (travelMoving) {
            smoothedTravel >= travelThreshold * (1.0 - hysteresis)
        } else {
            smoothedTravel > travelThreshold * (1.0 + hysteresis)
        }

        fingerMoving = if (fingerMoving) {
            smoothedFinger >= fingerThreshold * (1.0 - hysteresis)
        } else {
            smoothedFinger > fingerThreshold * (1.0 + hysteresis)
        }

        val candidate = if (travelMoving || fingerMoving) {
            HandActivityState.WORKING
        } else {
            HandActivityState.IDLE
        }

        if (candidate == committedMotionState) {
            pendingMotionState = null
            pendingMotionSinceMs = null
            return committedMotionState
        }

        if (pendingMotionState != candidate) {
            pendingMotionState = candidate
            pendingMotionSinceMs = timestampMs
            return committedMotionState
        }

        val pendingSince = pendingMotionSinceMs ?: timestampMs
        if (timestampMs - pendingSince >= minDwellMs) {
            committedMotionState = candidate
            pendingMotionState = null
            pendingMotionSinceMs = null
        }
        return committedMotionState
    }

    private fun recordFps(timestampMs: Long): Double {
        frameTimestamps.addLast(timestampMs)
        val windowStart = timestampMs - 1_000L
        while (frameTimestamps.isNotEmpty() && frameTimestamps.first() < windowStart) {
            frameTimestamps.removeFirst()
        }
        if (frameTimestamps.size <= 1) return 0.0
        val spanMs = (frameTimestamps.last() - frameTimestamps.first()).coerceAtLeast(1L)
        val estimated = ((frameTimestamps.size - 1) * 1000.0) / spanMs.toDouble()
        return estimated.coerceIn(0.0, 120.0)
    }
}
