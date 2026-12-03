package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HandCalibratorTest {

    @Test
    fun acAtt13StillNoisierThanWorkingOnEveryChannelIsBadAndNamesCause() {
        val calibrator = HandCalibrator()
        val result = calibrator.evaluateSamples(
            stillTravel = List(40) { 1.48 },
            stillFinger = List(40) { 1.00 },
            workTravel = List(40) { 0.33 },
            workFinger = List(40) { 0.78 },
            averageFps = 30.0,
        )

        assertTrue(result.isBad)
        assertFalse(result.calibration.isUsable)
        assertEquals(HandCalibrationQuality.BAD, result.calibration.quality)
        assertEquals(CalibrationFailureCause.HAND_MOVED_DURING_STILL, result.failureCause)
        assertFalse(result.lowFpsWarning)
    }

    @Test
    fun classifiesInsufficientSamplesLowSeparationWeakGoodAndLowFpsWarning() {
        val calibrator = HandCalibrator()

        val tooFew = calibrator.evaluateSamples(
            stillTravel = List(10) { 0.2 },
            stillFinger = List(10) { 0.2 },
            workTravel = List(30) { 1.5 },
            workFinger = List(30) { 1.5 },
            averageFps = 30.0,
        )
        assertEquals(HandCalibrationQuality.BAD, tooFew.calibration.quality)
        assertEquals(CalibrationFailureCause.INSUFFICIENT_SAMPLES, tooFew.failureCause)

        val lowSep = calibrator.evaluateSamples(
            stillTravel = List(30) { 0.50 },
            stillFinger = List(30) { 0.50 },
            workTravel = List(30) { 0.65 }, // 1.3x < 1.5x
            workFinger = List(30) { 0.60 },
            averageFps = 25.0,
        )
        assertEquals(HandCalibrationQuality.BAD, lowSep.calibration.quality)
        assertEquals(CalibrationFailureCause.LOW_SEPARATION, lowSep.failureCause)

        val weak = calibrator.evaluateSamples(
            stillTravel = List(30) { 0.40 },
            stillFinger = List(30) { 0.40 },
            workTravel = List(30) { 0.80 }, // 2.0x -> WEAK (< 2.5x)
            workFinger = List(30) { 0.70 },
            averageFps = 25.0,
        )
        assertEquals(HandCalibrationQuality.WEAK, weak.calibration.quality)
        assertNull(weak.failureCause)
        assertTrue(weak.calibration.isUsable)

        // Low fps (< 20) sets lowFpsWarning without failing a GOOD calibration (BR-MON-21).
        val goodLowFps = calibrator.evaluateSamples(
            stillTravel = List(30) { 0.20 },
            stillFinger = List(30) { 0.30 },
            workTravel = List(30) { 1.20 }, // 6.0x -> GOOD
            workFinger = List(30) { 1.50 },
            averageFps = 16.0,
        )
        assertEquals(HandCalibrationQuality.GOOD, goodLowFps.calibration.quality)
        assertNull(goodLowFps.failureCause)
        assertTrue(goodLowFps.lowFpsWarning)
        assertTrue(goodLowFps.calibration.isUsable)
    }

    @Test
    fun countdownAdvancesOnlyWhenHandsVisibleAndExcludesSettlePeriod() {
        val calibrator = HandCalibrator()
        calibrator.start()
        assertEquals(CalibrationPhase.STILL, calibrator.phase)

        // Hands hidden for 5 seconds -> countdown does not move and 0 samples collected.
        var progress = calibrator.onFrame(0.2, 0.2, handsPresent = false, dtSeconds = 5.0, fps = 20.0)
        assertEquals(6.0, progress.remainingPhaseSeconds, 1e-6)
        assertEquals(0, progress.stillSampleCount)

        // 1.4 s of still hands (inside 1.5 s settle) -> still 0 samples.
        for (i in 0 until 14) {
            progress = calibrator.onFrame(5.0, 5.0, handsPresent = true, dtSeconds = 0.1, fps = 25.0)
        }
        assertEquals(0, progress.stillSampleCount)

        // Remaining 4.6 s of still phase at 10 Hz -> 46 samples of quiet still readings.
        for (i in 0 until 46) {
            progress = calibrator.onFrame(0.2, 0.3, handsPresent = true, dtSeconds = 0.1, fps = 25.0)
        }
        assertEquals(CalibrationPhase.WORKING, progress.phase)
        assertTrue(progress.stillSampleCount >= HandConstants.HAND_CALIBRATION_MIN_SAMPLES)

        // Complete 6.0 s of working phase (first 1.5 s settle ignored).
        for (i in 0 until 60) {
            val speed = if (i < 15) 0.0 else 1.5
            progress = calibrator.onFrame(speed, speed * 1.2, handsPresent = true, dtSeconds = 0.1, fps = 25.0)
        }
        assertEquals(CalibrationPhase.COMPLETED, progress.phase)
        val result = progress.result
        assertNotNull(result)
        assertEquals(HandCalibrationQuality.GOOD, result!!.calibration.quality)
    }
}
