package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import kotlin.math.hypot
import kotlin.math.max

data class HandMotionReading(
    val travelSpeed: Double,
    val fingerSpeed: Double,
)

/**
 * Decomposes inter-frame hand motion into hand travel and finger articulation by fitting a
 * 2-D similarity transform to palm landmarks `[0, 1, 5, 9, 13, 17]` (BR-MON-20 c).
 */
object HandMotionAnalyzer {

    private const val MIN_DENOM = 1e-12
    private const val MIN_VALID_SCALE = 0.25
    private const val MAX_VALID_SCALE = 4.0

    fun compute(
        previous: HandLandmarks,
        current: HandLandmarks,
        dtSeconds: Double,
    ): HandMotionReading {
        if (dtSeconds <= 0.0) return HandMotionReading(0.0, 0.0)

        val palmWidth = 0.5 * (previous.palmWidth + current.palmWidth)
        val pMean = previous.palmCentroid
        val qMean = current.palmCentroid

        val travelSpeed = pMean.distanceTo(qMean) / (palmWidth * dtSeconds)

        var denom = 0.0
        var numA = 0.0
        var numB = 0.0
        for (idx in HandLandmarks.PALM_INDICES) {
            val dpx = previous.points[idx].x - pMean.x
            val dpy = previous.points[idx].y - pMean.y
            val dqx = current.points[idx].x - qMean.x
            val dqy = current.points[idx].y - qMean.y
            denom += dpx * dpx + dpy * dpy
            numA += dpx * dqx + dpy * dqy
            numB += dpx * dqy - dpy * dqx
        }

        val a: Double
        val b: Double
        if (denom < MIN_DENOM) {
            a = 1.0
            b = 0.0
        } else {
            val candidateA = numA / denom
            val candidateB = numB / denom
            val scale = hypot(candidateA, candidateB)
            if (scale in MIN_VALID_SCALE..MAX_VALID_SCALE) {
                a = candidateA
                b = candidateB
            } else {
                a = 1.0
                b = 0.0
            }
        }

        var maxFingerResidualSum = 0.0
        for (finger in HandLandmarks.FINGER_CHAINS) {
            var sum = 0.0
            var maxResidual = 0.0
            for (idx in finger) {
                val prevPt = previous.points[idx]
                val currPt = current.points[idx]
                val dx = prevPt.x - pMean.x
                val dy = prevPt.y - pMean.y
                val predX = qMean.x + a * dx - b * dy
                val predY = qMean.y + b * dx + a * dy
                val residual = hypot(currPt.x - predX, currPt.y - predY) / (palmWidth * dtSeconds)
                sum += residual
                if (residual > maxResidual) maxResidual = residual
            }
            // Drop each finger's largest residual for outlier immunity (BR-MON-20 c).
            val trimmed = sum - maxResidual
            maxFingerResidualSum = max(maxFingerResidualSum, trimmed)
        }

        return HandMotionReading(
            travelSpeed = travelSpeed,
            fingerSpeed = maxFingerResidualSum,
        )
    }
}
