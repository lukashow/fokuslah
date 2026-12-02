package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import kotlin.math.max

enum class CalibrationPhase {
    IDLE,
    STILL,
    WORKING,
    COMPLETED,
}

data class HandCalibrationResult(
    val calibration: HandCalibration,
    val failureCause: CalibrationFailureCause?,
    val lowFpsWarning: Boolean,
    val stillSampleCount: Int,
    val workingSampleCount: Int,
) {
    val isBad: Boolean get() = calibration.quality == HandCalibrationQuality.BAD
}

data class HandCalibrationProgress(
    val phase: CalibrationPhase,
    val remainingPhaseSeconds: Double,
    val handsVisible: Boolean,
    val stillSampleCount: Int,
    val workingSampleCount: Int,
    val result: HandCalibrationResult? = null,
)

/**
 * Two-phase on-phone hand calibrator: hold still, then work normally (BR-MON-21, AC-ATT-13).
 *
 * The countdown advances only while a hand is visible; the first
 * [HandConstants.HAND_CALIBRATION_SETTLE_SECONDS] of each phase are excluded from sampling.
 */
class HandCalibrator(
    private val phaseSeconds: Double = HandConstants.HAND_CALIBRATION_PHASE_SECONDS,
    private val settleSeconds: Double = HandConstants.HAND_CALIBRATION_SETTLE_SECONDS,
    private val minSamples: Int = HandConstants.HAND_CALIBRATION_MIN_SAMPLES,
    private val minSeparation: Double = HandConstants.HAND_CALIBRATION_MIN_SEPARATION,
    private val goodSeparation: Double = HandConstants.HAND_CALIBRATION_GOOD_SEPARATION,
    private val minGap: Double = HandConstants.HAND_CALIBRATION_MIN_GAP,
    private val lowFpsThreshold: Double = HandConstants.HAND_CALIBRATION_LOW_FPS,
) {
    var phase: CalibrationPhase = CalibrationPhase.IDLE
        private set

    private var phaseElapsedSec: Double = 0.0
    private val stillTravel = mutableListOf<Double>()
    private val stillFinger = mutableListOf<Double>()
    private val workTravel = mutableListOf<Double>()
    private val workFinger = mutableListOf<Double>()
    private val fpsSamples = mutableListOf<Double>()
    private var lastResult: HandCalibrationResult? = null

    fun start(): HandCalibrationProgress {
        phase = CalibrationPhase.STILL
        phaseElapsedSec = 0.0
        stillTravel.clear()
        stillFinger.clear()
        workTravel.clear()
        workFinger.clear()
        fpsSamples.clear()
        lastResult = null
        return snapshot(handsVisible = false)
    }

    fun cancel() {
        phase = CalibrationPhase.IDLE
        phaseElapsedSec = 0.0
        stillTravel.clear()
        stillFinger.clear()
        workTravel.clear()
        workFinger.clear()
        fpsSamples.clear()
        lastResult = null
    }

    fun onFrame(
        travelSpeed: Double,
        fingerSpeed: Double,
        handsPresent: Boolean,
        dtSeconds: Double,
        fps: Double,
    ): HandCalibrationProgress {
        if (phase == CalibrationPhase.IDLE || phase == CalibrationPhase.COMPLETED) {
            return snapshot(handsVisible = handsPresent)
        }
        if (!handsPresent || dtSeconds <= 0.0) {
            return snapshot(handsVisible = false)
        }

        phaseElapsedSec += dtSeconds
        if (fps > 0.0) fpsSamples += fps

        if (phaseElapsedSec + EPSILON >= settleSeconds) {
            when (phase) {
                CalibrationPhase.STILL -> {
                    stillTravel += travelSpeed
                    stillFinger += fingerSpeed
                }
                CalibrationPhase.WORKING -> {
                    workTravel += travelSpeed
                    workFinger += fingerSpeed
                }
                else -> Unit
            }
        }

        if (phaseElapsedSec + EPSILON >= phaseSeconds) {
            when (phase) {
                CalibrationPhase.STILL -> {
                    phase = CalibrationPhase.WORKING
                    phaseElapsedSec = 0.0
                }
                CalibrationPhase.WORKING -> {
                    val avgFps = if (fpsSamples.isNotEmpty()) fpsSamples.average() else 0.0
                    lastResult = evaluateSamples(
                        stillTravel = stillTravel,
                        stillFinger = stillFinger,
                        workTravel = workTravel,
                        workFinger = workFinger,
                        averageFps = avgFps,
                    )
                    phase = CalibrationPhase.COMPLETED
                    phaseElapsedSec = 0.0
                }
                else -> Unit
            }
        }

        return snapshot(handsVisible = true)
    }

    fun evaluateSamples(
        stillTravel: List<Double>,
        stillFinger: List<Double>,
        workTravel: List<Double>,
        workFinger: List<Double>,
        averageFps: Double,
    ): HandCalibrationResult {
        val translation = HandChannelCalibration(
            noise = percentile(stillTravel, 0.90),
            noiseHigh = percentile(stillTravel, 0.99),
            work = percentile(workTravel, 0.50),
        )
        val articulation = HandChannelCalibration(
            noise = percentile(stillFinger, 0.90),
            noiseHigh = percentile(stillFinger, 0.99),
            work = percentile(workFinger, 0.50),
        )
        val safeFps = max(averageFps, 0.1)
        val lowFpsWarning = averageFps < lowFpsThreshold

        val stillCount = minOf(stillTravel.size, stillFinger.size)
        val workCount = minOf(workTravel.size, workFinger.size)

        if (stillCount < minSamples || workCount < minSamples) {
            return HandCalibrationResult(
                calibration = HandCalibration(
                    translation = translation,
                    articulation = articulation,
                    quality = HandCalibrationQuality.BAD,
                    fps = safeFps,
                ),
                failureCause = CalibrationFailureCause.INSUFFICIENT_SAMPLES,
                lowFpsWarning = lowFpsWarning,
                stillSampleCount = stillCount,
                workingSampleCount = workCount,
            )
        }

        val channels = listOf(translation, articulation)
        val positiveChannels = channels.filter { it.work > it.noise }
        if (positiveChannels.isEmpty()) {
            return HandCalibrationResult(
                calibration = HandCalibration(
                    translation = translation,
                    articulation = articulation,
                    quality = HandCalibrationQuality.BAD,
                    fps = safeFps,
                ),
                failureCause = CalibrationFailureCause.HAND_MOVED_DURING_STILL,
                lowFpsWarning = lowFpsWarning,
                stillSampleCount = stillCount,
                workingSampleCount = workCount,
            )
        }

        val gapPassing = positiveChannels.filter { (it.work - it.noise) >= minGap }
        if (gapPassing.isEmpty()) {
            return HandCalibrationResult(
                calibration = HandCalibration(
                    translation = translation,
                    articulation = articulation,
                    quality = HandCalibrationQuality.BAD,
                    fps = safeFps,
                ),
                failureCause = CalibrationFailureCause.LOW_GAP,
                lowFpsWarning = lowFpsWarning,
                stillSampleCount = stillCount,
                workingSampleCount = workCount,
            )
        }

        val bestSeparation = gapPassing.maxOf { ch ->
            if (ch.noise <= 1e-6) Double.POSITIVE_INFINITY else ch.work / ch.noise
        }

        val (quality, cause) = when {
            bestSeparation < minSeparation -> HandCalibrationQuality.BAD to CalibrationFailureCause.LOW_SEPARATION
            bestSeparation < goodSeparation -> HandCalibrationQuality.WEAK to null
            else -> HandCalibrationQuality.GOOD to null
        }

        return HandCalibrationResult(
            calibration = HandCalibration(
                translation = translation,
                articulation = articulation,
                quality = quality,
                fps = safeFps,
            ),
            failureCause = cause,
            lowFpsWarning = lowFpsWarning,
            stillSampleCount = stillCount,
            workingSampleCount = workCount,
        )
    }

    private fun snapshot(handsVisible: Boolean): HandCalibrationProgress =
        HandCalibrationProgress(
            phase = phase,
            remainingPhaseSeconds = when (phase) {
                CalibrationPhase.STILL, CalibrationPhase.WORKING ->
                    max(0.0, phaseSeconds - phaseElapsedSec)
                else -> 0.0
            },
            handsVisible = handsVisible,
            stillSampleCount = stillTravel.size,
            workingSampleCount = workTravel.size,
            result = lastResult,
        )

    companion object {
        private const val EPSILON = 1e-6
    }
}
