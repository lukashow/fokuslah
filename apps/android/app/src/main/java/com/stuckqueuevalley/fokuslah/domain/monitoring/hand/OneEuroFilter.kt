package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import kotlin.math.PI
import kotlin.math.abs

/**
 * One Euro Filter (Casiez et al., CHI 2012) for jitter attenuation on normalized hand landmarks
 * while preserving responsive motion (BR-MON-20 a).
 */
class OneEuroFilter(
    private val minCutoff: Double = HandConstants.HAND_FILTER_MIN_CUTOFF,
    private val beta: Double = HandConstants.HAND_FILTER_BETA,
    private val dCutoff: Double = HandConstants.HAND_FILTER_D_CUTOFF,
) {
    private var lastValue: Double = 0.0
    private var lastDerivative: Double = 0.0
    private var initialized: Boolean = false

    fun filter(value: Double, dtSeconds: Double): Double {
        if (!initialized || dtSeconds <= 0.0) {
            initialized = true
            lastValue = value
            lastDerivative = 0.0
            return value
        }

        val derivative = (value - lastValue) / dtSeconds
        val alphaD = smoothingFactor(dtSeconds, dCutoff)
        val filteredDerivative = exponentialSmooth(alphaD, derivative, lastDerivative)
        lastDerivative = filteredDerivative

        val cutoff = minCutoff + beta * abs(filteredDerivative)
        val alpha = smoothingFactor(dtSeconds, cutoff)
        val filteredValue = exponentialSmooth(alpha, value, lastValue)
        lastValue = filteredValue
        return filteredValue
    }

    fun reset() {
        initialized = false
        lastValue = 0.0
        lastDerivative = 0.0
    }

    private fun smoothingFactor(dt: Double, cutoff: Double): Double {
        val r = 2.0 * PI * cutoff * dt
        return r / (r + 1.0)
    }

    private fun exponentialSmooth(alpha: Double, current: Double, previous: Double): Double =
        alpha * current + (1.0 - alpha) * previous
}

/**
 * Independent One Euro filter bank for all 21 (x, y) landmarks of one tracked hand.
 */
class HandLandmarkFilterBank(
    minCutoff: Double = HandConstants.HAND_FILTER_MIN_CUTOFF,
    beta: Double = HandConstants.HAND_FILTER_BETA,
    dCutoff: Double = HandConstants.HAND_FILTER_D_CUTOFF,
) {
    private val xFilters = Array(HandLandmarks.LANDMARK_COUNT) {
        OneEuroFilter(minCutoff, beta, dCutoff)
    }
    private val yFilters = Array(HandLandmarks.LANDMARK_COUNT) {
        OneEuroFilter(minCutoff, beta, dCutoff)
    }

    fun filter(raw: HandLandmarks, dtSeconds: Double): HandLandmarks {
        val smoothed = List(HandLandmarks.LANDMARK_COUNT) { idx ->
            val pt = raw.points[idx]
            Point2D(
                x = xFilters[idx].filter(pt.x, dtSeconds),
                y = yFilters[idx].filter(pt.y, dtSeconds),
            )
        }
        return HandLandmarks(smoothed)
    }
}
