package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random

/**
 * Deterministic synthetic 21-landmark hand generator for JVM tests (AC-AND-08, SPIKE-0002).
 */
object SyntheticHandFixtures {

    /** Canonical neutral hand centred around `(cx, cy)` with palm width = `scale` (wrist 0 -> MCP 9). */
    fun neutralHand(
        cx: Double = 0.5,
        cy: Double = 0.5,
        scale: Double = 0.12,
        thumbOffsetX: Double = 0.0,
        thumbOffsetY: Double = 0.0,
        corruptedIndices: Map<Int, Point2D> = emptyMap(),
        jitter: Double = 0.0,
        rng: Random? = null,
    ): HandLandmarks {
        val rel = listOf(
            // 0: wrist
            Point2D(0.0, 0.5),
            // 1..4: thumb CMC, MCP, IP, TIP
            Point2D(-0.35, 0.35),
            Point2D(-0.55 + thumbOffsetX, 0.15 + thumbOffsetY),
            Point2D(-0.68 + thumbOffsetX, -0.05 + thumbOffsetY),
            Point2D(-0.75 + thumbOffsetX, -0.25 + thumbOffsetY),
            // 5..8: index MCP, PIP, DIP, TIP
            Point2D(-0.30, -0.45),
            Point2D(-0.32, -0.80),
            Point2D(-0.33, -1.05),
            Point2D(-0.34, -1.25),
            // 9..12: middle MCP (distance 1.0 from wrist 0), PIP, DIP, TIP
            Point2D(0.0, -0.50),
            Point2D(0.0, -0.90),
            Point2D(0.0, -1.18),
            Point2D(0.0, -1.40),
            // 13..16: ring MCP, PIP, DIP, TIP
            Point2D(0.28, -0.45),
            Point2D(0.30, -0.82),
            Point2D(0.31, -1.08),
            Point2D(0.32, -1.28),
            // 17..20: pinky MCP, PIP, DIP, TIP
            Point2D(0.52, -0.32),
            Point2D(0.56, -0.62),
            Point2D(0.58, -0.82),
            Point2D(0.60, -1.00),
        )

        val points = rel.mapIndexed { idx, p ->
            val override = corruptedIndices[idx]
            if (override != null) {
                override
            } else {
                val jx = if (jitter > 0.0 && rng != null) (rng.nextDouble() * 2.0 - 1.0) * jitter else 0.0
                val jy = if (jitter > 0.0 && rng != null) (rng.nextDouble() * 2.0 - 1.0) * jitter else 0.0
                Point2D(cx + p.x * scale + jx, cy + p.y * scale + jy)
            }
        }
        return HandLandmarks(points)
    }

    fun wavingHand(tSec: Double, amplitudePalmWidths: Double = 0.45, freqHz: Double = 2.0): HandLandmarks {
        val scale = 0.12
        val dx = amplitudePalmWidths * scale * sin(2.0 * PI * freqHz * tSec)
        return neutralHand(cx = 0.5 + dx, cy = 0.5, scale = scale)
    }

    fun thumbScrollingHand(tSec: Double, amplitude: Double = 0.30, freqHz: Double = 2.5): HandLandmarks {
        val offset = amplitude * sin(2.0 * PI * freqHz * tSec)
        return neutralHand(cx = 0.5, cy = 0.5, scale = 0.12, thumbOffsetX = offset, thumbOffsetY = offset)
    }

    fun goodCalibration(
        travelNoise: Double = 0.20,
        travelNoiseHigh: Double = 0.30,
        travelWork: Double = 1.60,
        fingerNoise: Double = 0.30,
        fingerNoiseHigh: Double = 0.45,
        fingerWork: Double = 2.10,
        fps: Double = 30.0,
    ): HandCalibration = HandCalibration(
        translation = HandChannelCalibration(noise = travelNoise, noiseHigh = travelNoiseHigh, work = travelWork),
        articulation = HandChannelCalibration(noise = fingerNoise, noiseHigh = fingerNoiseHigh, work = fingerWork),
        quality = HandCalibrationQuality.GOOD,
        fps = fps,
    )
}
