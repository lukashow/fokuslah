package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HandSessionCheckTest {

    @Test
    fun acAtt20HighAbsentShareReturnsNoHandsAndNextPassingWindowLiftsSuspension() {
        val check = HandSessionCheck()
        val cal = SyntheticHandFixtures.goodCalibration(travelNoiseHigh = 0.30, fingerNoiseHigh = 0.45)
        check.startWindow(cal)
        assertEquals(HandCheckResult.PENDING, check.result)

        // Window 1 (15 s): 4 s NO_HANDS (26.7% > 20%) -> NO_HANDS, window stays active.
        for (i in 0 until 40) {
            check.onFrame(HandActivityState.NO_HANDS, handsPresent = false, travelSpeed = 0.0, fingerSpeed = 0.0, dtSeconds = 0.1)
        }
        for (i in 0 until 110) {
            check.onFrame(HandActivityState.IDLE, handsPresent = true, travelSpeed = 0.2, fingerSpeed = 0.25, dtSeconds = 0.1)
        }
        assertEquals(HandCheckResult.NO_HANDS, check.result)
        assertTrue("Failed window must start consecutive non-overlapping window", check.isWindowActive)

        // Window 2 (15 s): hands visible and idle near noise floor -> PASS lifts suspension.
        for (i in 0 until 150) {
            check.onFrame(HandActivityState.IDLE, handsPresent = true, travelSpeed = 0.22, fingerSpeed = 0.30, dtSeconds = 0.1)
        }
        assertEquals(HandCheckResult.PASS, check.result)
        assertFalse("Passing window stops until explicit reset", check.isWindowActive)
    }

    @Test
    fun acAtt20NoisyReadingsAboveTwiceNoiseHighReturnNoisyWhileIdlePassesAndRestartWorks() {
        val check = HandSessionCheck()
        val cal = SyntheticHandFixtures.goodCalibration(travelNoiseHigh = 0.30, fingerNoiseHigh = 0.45)
        check.startWindow(cal)

        // p10 of travel readings = 0.75 > 2.0 * 0.30 (0.60) -> NOISY.
        for (i in 0 until 150) {
            check.onFrame(HandActivityState.WORKING, handsPresent = true, travelSpeed = 0.75, fingerSpeed = 0.40, dtSeconds = 0.1)
        }
        assertEquals(HandCheckResult.NOISY, check.result)
        assertTrue(check.isWindowActive)

        // Next window: idle user near noise floor passes.
        for (i in 0 until 150) {
            check.onFrame(HandActivityState.IDLE, handsPresent = true, travelSpeed = 0.20, fingerSpeed = 0.30, dtSeconds = 0.1)
        }
        assertEquals(HandCheckResult.PASS, check.result)
        assertFalse(check.isWindowActive)

        // Explicit restart (e.g. companion:check-reset after break or reconnect) returns to PENDING.
        check.restart()
        assertEquals(HandCheckResult.PENDING, check.result)
        assertTrue(check.isWindowActive)
    }
}
