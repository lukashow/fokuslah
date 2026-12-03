package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class HandMotionAndTrackerTest {

    @Test
    fun oneEuroFilterSignificantlyReducesStillJitterWhilePreservingWaveSeparation() {
        val rngRaw = Random(42)
        val rngFiltered = Random(42)
        val dt = 1.0 / 30.0
        val jitter = 0.0045 // ~1.1 palm widths/s raw jitter at 30 fps

        // Raw still vs filtered still
        var prevRaw = SyntheticHandFixtures.neutralHand(jitter = jitter, rng = rngRaw)
        val rawStill = mutableListOf<Double>()
        for (i in 1..90) {
            val curr = SyntheticHandFixtures.neutralHand(jitter = jitter, rng = rngRaw)
            rawStill += HandMotionAnalyzer.compute(prevRaw, curr, dt).travelSpeed
            prevRaw = curr
        }

        val tracker = HandTracker()
        val filteredStill = mutableListOf<Double>()
        for (i in 0..90) {
            val curr = SyntheticHandFixtures.neutralHand(jitter = jitter, rng = rngFiltered)
            val m = tracker.update(listOf(curr), (i * 1000L) / 30L)
            if (i >= 15) filteredStill += m.travelSpeed
        }

        val waveTracker = HandTracker()
        val filteredWave = mutableListOf<Double>()
        for (i in 0..90) {
            val tSec = i * dt
            val curr = SyntheticHandFixtures.wavingHand(tSec)
            val m = waveTracker.update(listOf(curr), (i * 1000L) / 30L)
            if (i >= 15) filteredWave += m.travelSpeed
        }

        val rawStillMean = rawStill.average()
        val filteredStillMean = filteredStill.average()
        val filteredWaveMean = filteredWave.average()

        assertTrue(
            "Filtered still ($filteredStillMean) should be well below raw still ($rawStillMean)",
            filteredStillMean < rawStillMean * 0.5,
        )
        assertTrue(
            "Wave separation (${filteredWaveMean / filteredStillMean}x) should exceed 6x",
            filteredWaveMean / filteredStillMean > 6.0,
        )
    }

    @Test
    fun motionDecompositionResistsOutlierLandmarksAndDetectsThumbScrolling() {
        val dt = 1.0 / 30.0
        val base = SyntheticHandFixtures.neutralHand()
        // Corrupt one landmark on three different fingers simultaneously (3 bad landmarks).
        val corrupted = SyntheticHandFixtures.neutralHand(
            corruptedIndices = mapOf(
                4 to Point2D(0.95, 0.95), // thumb tip jump
                8 to Point2D(0.05, 0.05), // index tip jump
                12 to Point2D(0.95, 0.05), // middle tip jump
            ),
        )
        val corruptedReading = HandMotionAnalyzer.compute(base, corrupted, dt)
        assertEquals(0.0, corruptedReading.travelSpeed, 1e-6)
        assertEquals(0.0, corruptedReading.fingerSpeed, 1e-6)

        // Thumb-only scrolling (palm completely still) produces high finger speed and ~0 travel speed.
        val t0 = SyntheticHandFixtures.thumbScrollingHand(0.0)
        val t1 = SyntheticHandFixtures.thumbScrollingHand(dt)
        val thumbReading = HandMotionAnalyzer.compute(t0, t1, dt)
        assertEquals(0.0, thumbReading.travelSpeed, 1e-6)
        assertTrue("Expected thumb scroll finger speed > 1.0, got ${thumbReading.fingerSpeed}", thumbReading.fingerSpeed > 1.0)
    }

    @Test
    fun acAtt14AdjacentMotionlessHandsSwappingOrderAt17FpsReadAsIdleWithZeroGlitches() {
        val engine = HandActivityEngine()
        assertTrue(engine.loadCalibration(SyntheticHandFixtures.goodCalibration()))

        val leftHand = SyntheticHandFixtures.neutralHand(cx = 0.35, cy = 0.55)
        val rightHand = SyntheticHandFixtures.neutralHand(cx = 0.65, cy = 0.55)

        // Step at 17 fps (59 ms per frame) as required by SPIKE-0002 §3.4 & AC-ATT-14.
        var lastResult: HandFrameResult? = null
        for (frame in 0 until 60) {
            val timestampMs = (frame * 1000L) / 17L
            // Swap list order every single frame (simulating MediaPipe handedness label swaps).
            val hands = if (frame % 2 == 0) listOf(leftHand, rightHand) else listOf(rightHand, leftHand)
            lastResult = engine.processFrame(hands, timestampMs)
            assertEquals("Expected zero tracking glitches on frame $frame", 0, lastResult.glitchCount)
            assertTrue(
                "Swapped motionless hands must not spike travel speed (got ${lastResult.travelSpeed})",
                lastResult.travelSpeed < 0.05,
            )
        }

        assertEquals(HandActivityState.IDLE, lastResult!!.state)
        assertEquals(0, lastResult.glitchCount)
    }

    @Test
    fun teleportJumpAboveMaxTrackSpeedCountsAsGlitchWithZeroMotion() {
        val tracker = HandTracker()
        val h1 = SyntheticHandFixtures.neutralHand(cx = 0.15, cy = 0.5, scale = 0.10)
        // Jump 0.70 across screen in 50 ms => 0.70 / (0.10 * 0.05) = 140 palm widths/s (> 25).
        val h2 = SyntheticHandFixtures.neutralHand(cx = 0.85, cy = 0.5, scale = 0.10)

        tracker.update(listOf(h1), 0L)
        val motion = tracker.update(listOf(h2), 50L)

        assertEquals(1, motion.glitchesInFrame)
        assertEquals(1, tracker.totalGlitches)
        assertEquals(0.0, motion.travelSpeed, 1e-9)
        assertEquals(0.0, motion.fingerSpeed, 1e-9)
    }
}
