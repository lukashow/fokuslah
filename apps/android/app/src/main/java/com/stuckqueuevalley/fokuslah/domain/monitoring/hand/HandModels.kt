package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

data class Point2D(
    val x: Double,
    val y: Double,
) {
    fun distanceTo(other: Point2D): Double = hypot(x - other.x, y - other.y)
}

data class NormalizedBox(
    val left: Double,
    val top: Double,
    val right: Double,
    val bottom: Double,
) {
    val width: Double get() = max(0.0, right - left)
    val height: Double get() = max(0.0, bottom - top)
    val area: Double get() = width * height

    fun intersectionArea(other: NormalizedBox): Double {
        val xOverlap = max(0.0, min(right, other.right) - max(left, other.left))
        val yOverlap = max(0.0, min(bottom, other.bottom) - max(top, other.top))
        return xOverlap * yOverlap
    }

    fun padded(padRatio: Double): NormalizedBox {
        val padX = width * padRatio
        val padY = height * padRatio
        return NormalizedBox(
            left = left - padX,
            top = top - padY,
            right = right + padX,
            bottom = bottom + padY,
        )
    }

    fun contains(point: Point2D): Boolean =
        point.x in left..right && point.y in top..bottom
}

/**
 * 21 normalized hand landmarks matching MediaPipe Hand Landmarker ordering.
 * Palm indices: 0 (wrist), 1, 5, 9 (middle MCP / palm centre), 13, 17.
 */
data class HandLandmarks(
    val points: List<Point2D>,
) {
    init {
        require(points.size == LANDMARK_COUNT) {
            "Expected $LANDMARK_COUNT hand landmarks, got ${points.size}"
        }
    }

    val palmCentroid: Point2D
        get() {
            var sx = 0.0
            var sy = 0.0
            for (idx in PALM_INDICES) {
                sx += points[idx].x
                sy += points[idx].y
            }
            return Point2D(sx / PALM_INDICES.size, sy / PALM_INDICES.size)
        }

    val palmCentre: Point2D get() = points[PALM_CENTRE_INDEX]

    val palmWidth: Double
        get() = max(points[WRIST_INDEX].distanceTo(points[PALM_CENTRE_INDEX]), MIN_PALM_WIDTH)

    val boundingBox: NormalizedBox
        get() {
            var minX = Double.POSITIVE_INFINITY
            var minY = Double.POSITIVE_INFINITY
            var maxX = Double.NEGATIVE_INFINITY
            var maxY = Double.NEGATIVE_INFINITY
            for (pt in points) {
                if (pt.x < minX) minX = pt.x
                if (pt.y < minY) minY = pt.y
                if (pt.x > maxX) maxX = pt.x
                if (pt.y > maxY) maxY = pt.y
            }
            return NormalizedBox(minX, minY, maxX, maxY)
        }

    companion object {
        const val LANDMARK_COUNT: Int = 21
        const val WRIST_INDEX: Int = 0
        const val PALM_CENTRE_INDEX: Int = 9
        private const val MIN_PALM_WIDTH: Double = 1e-3

        val PALM_INDICES: IntArray = intArrayOf(0, 1, 5, 9, 13, 17)
        val FINGER_CHAINS: Array<IntArray> = arrayOf(
            intArrayOf(2, 3, 4), // thumb
            intArrayOf(6, 7, 8), // index
            intArrayOf(10, 11, 12), // middle
            intArrayOf(14, 15, 16), // ring
            intArrayOf(18, 19, 20), // pinky
        )
    }
}

data class PhoneDetection(
    val box: NormalizedBox,
    val score: Double,
    val label: String = CELL_PHONE_LABEL,
) {
    companion object {
        const val CELL_PHONE_LABEL: String = "cell phone"
    }
}

data class HandChannelCalibration(
    val noise: Double,
    val noiseHigh: Double,
    val work: Double,
) {
    fun threshold(): Double {
        val proportional = noise + HandConstants.HAND_THRESHOLD_FACTOR * (work - noise)
        val floor = HandConstants.HAND_THRESHOLD_FLOOR * noiseHigh
        return max(proportional, floor)
    }
}

enum class HandCalibrationQuality {
    GOOD,
    WEAK,
    BAD,
}

enum class CalibrationFailureCause {
    INSUFFICIENT_SAMPLES,
    HAND_MOVED_DURING_STILL,
    LOW_SEPARATION,
    LOW_GAP,
}

data class HandCalibration(
    val translation: HandChannelCalibration,
    val articulation: HandChannelCalibration,
    val quality: HandCalibrationQuality,
    val fps: Double,
    val algorithmVersion: Int = HandConstants.MONITORING_ENGINE_VERSION,
) {
    val isUsable: Boolean
        get() = quality != HandCalibrationQuality.BAD &&
            algorithmVersion == HandConstants.MONITORING_ENGINE_VERSION
}

enum class HandActivityState {
    WORKING,
    IDLE,
    NO_HANDS,
    PHONE,
    UNCALIBRATED,
}

enum class HandCheckResult {
    PENDING,
    PASS,
    NO_HANDS,
    NOISY,
}

data class HandFrameResult(
    val state: HandActivityState,
    val phoneDetected: Boolean?,
    val handCheck: HandCheckResult,
    val travelSpeed: Double,
    val fingerSpeed: Double,
    val fps: Double,
    val glitchCount: Int,
    val handsDetected: Int,
)

internal fun percentile(values: List<Double>, p: Double): Double {
    if (values.isEmpty()) return 0.0
    val sorted = values.sorted()
    val clampedP = p.coerceIn(0.0, 1.0)
    val index = clampedP * (sorted.size - 1)
    val lower = floor(index).toInt()
    val upper = ceil(index).toInt()
    if (lower == upper) return sorted[lower]
    val weight = index - lower
    return sorted[lower] * (1.0 - weight) + sorted[upper] * weight
}
