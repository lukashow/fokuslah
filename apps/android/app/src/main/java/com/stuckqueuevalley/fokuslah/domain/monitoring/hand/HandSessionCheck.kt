package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

/**
 * Companion-side hand session check window evaluator (BR-MON-23 a, AC-ATT-20).
 *
 * Runs only once a usable hand calibration is loaded and only on explicit start/reset events
 * (calibration load, reconnect, or host `companion:check-reset`). If a window fails with
 * `NO_HANDS` or `NOISY`, consecutive non-overlapping windows keep running until the first
 * passing window lifts suspension.
 */
class HandSessionCheck(
    private val windowSeconds: Double = HandConstants.HAND_SESSION_CHECK_SECONDS,
    private val maxAbsentShare: Double = HandConstants.HAND_SESSION_CHECK_MAX_ABSENT_SHARE,
    private val noisePercentile: Double = HandConstants.HAND_SESSION_CHECK_NOISE_PERCENTILE,
    private val maxNoiseRatio: Double = HandConstants.HAND_SESSION_CHECK_MAX_NOISE_RATIO,
) {
    var result: HandCheckResult = HandCheckResult.PENDING
        private set

    var isWindowActive: Boolean = false
        private set

    private var calibration: HandCalibration? = null
    private var windowElapsedSec: Double = 0.0
    private var absentElapsedSec: Double = 0.0
    private val travelReadings = mutableListOf<Double>()
    private val fingerReadings = mutableListOf<Double>()

    fun startWindow(usableCalibration: HandCalibration?) {
        if (usableCalibration == null || !usableCalibration.isUsable) {
            clear()
            return
        }
        calibration = usableCalibration
        result = HandCheckResult.PENDING
        isWindowActive = true
        resetWindowCounters()
    }

    fun restart() {
        val current = calibration
        if (current == null || !current.isUsable) {
            clear()
            return
        }
        result = HandCheckResult.PENDING
        isWindowActive = true
        resetWindowCounters()
    }

    fun clear() {
        calibration = null
        result = HandCheckResult.PENDING
        isWindowActive = false
        resetWindowCounters()
    }

    fun onFrame(
        state: HandActivityState,
        handsPresent: Boolean,
        travelSpeed: Double,
        fingerSpeed: Double,
        dtSeconds: Double,
    ): HandCheckResult {
        val cal = calibration
        if (!isWindowActive || cal == null || !cal.isUsable || dtSeconds <= 0.0) {
            return result
        }

        windowElapsedSec += dtSeconds
        if (state == HandActivityState.NO_HANDS) {
            absentElapsedSec += dtSeconds
        } else if (handsPresent && state != HandActivityState.PHONE && state != HandActivityState.UNCALIBRATED) {
            travelReadings += travelSpeed
            fingerReadings += fingerSpeed
        }

        if (windowElapsedSec + EPSILON >= windowSeconds) {
            val absentShare = absentElapsedSec / windowElapsedSec
            if (absentShare > maxAbsentShare) {
                result = HandCheckResult.NO_HANDS
                // Consecutive non-overlapping window until the first passing window lifts suspension.
                resetWindowCounters()
                isWindowActive = true
            } else {
                val pTravel = percentile(travelReadings, noisePercentile)
                val pFinger = percentile(fingerReadings, noisePercentile)
                val travelCeiling = maxNoiseRatio * cal.translation.noiseHigh
                val fingerCeiling = maxNoiseRatio * cal.articulation.noiseHigh
                val isNoisy = travelReadings.isNotEmpty() &&
                    (pTravel > travelCeiling || pFinger > fingerCeiling)
                if (isNoisy) {
                    result = HandCheckResult.NOISY
                    resetWindowCounters()
                    isWindowActive = true
                } else {
                    result = HandCheckResult.PASS
                    resetWindowCounters()
                    isWindowActive = false
                }
            }
        }

        return result
    }

    private fun resetWindowCounters() {
        windowElapsedSec = 0.0
        absentElapsedSec = 0.0
        travelReadings.clear()
        fingerReadings.clear()
    }

    companion object {
        private const val EPSILON = 1e-6
    }
}
