package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HandActivityEngineTest {

    @Test
    fun acAtt18UncalibratedSendsUncalibratedStillReportsPhoneAndNoHandsAndStartsNoCheck() {
        val engine = HandActivityEngine()
        val hand = SyntheticHandFixtures.neutralHand()

        // No hands initially -> NO_HANDS.
        val r0 = engine.processFrame(emptyList(), timestampMs = 0L)
        assertEquals(HandActivityState.NO_HANDS, r0.state)
        assertEquals(HandCheckResult.PENDING, r0.handCheck)

        // Hands appear without calibration -> UNCALIBRATED, check stays PENDING even after 20 s.
        for (i in 1..200) {
            val r = engine.processFrame(listOf(hand), timestampMs = i * 100L)
            assertEquals(HandActivityState.UNCALIBRATED, r.state)
            assertEquals(HandCheckResult.PENDING, r.handCheck)
        }

        // Held phone overrides UNCALIBRATED (BR-MON-15, BR-MON-20).
        val heldBox = NormalizedBox(left = 0.44, top = 0.40, right = 0.56, bottom = 0.60)
        engine.onPhoneDetections(listOf(PhoneDetection(heldBox, 0.70)), listOf(hand), 20_100L)
        engine.onPhoneDetections(listOf(PhoneDetection(heldBox, 0.70)), listOf(hand), 20_600L)
        val phoneResult = engine.processFrame(listOf(hand), timestampMs = 20_600L)
        assertEquals(HandActivityState.PHONE, phoneResult.state)

        // Outdated algorithmVersion calibration is rejected (FR-ATT-15).
        val outdated = SyntheticHandFixtures.goodCalibration().copy(algorithmVersion = 999)
        assertFalse(engine.loadCalibration(outdated))
        assertEquals(null, engine.calibration)

        // Loading a valid calibration enables WORKING/IDLE and starts the session check.
        assertTrue(engine.loadCalibration(SyntheticHandFixtures.goodCalibration()))
        val afterRelease = engine.processFrame(listOf(hand), timestampMs = 22_500L)
        assertEquals(HandActivityState.IDLE, afterRelease.state)
    }

    @Test
    fun acAtt15NoHandsGraceWithoutDwellAndContinuousAbsenceNeverBecomesIdle() {
        val engine = HandActivityEngine()
        assertTrue(engine.loadCalibration(SyntheticHandFixtures.goodCalibration()))
        val hand = SyntheticHandFixtures.neutralHand()

        engine.processFrame(listOf(hand), timestampMs = 0L)
        // Brief dropout (200 ms <= 300 ms grace) does not flicker to NO_HANDS.
        val briefDropout = engine.processFrame(emptyList(), timestampMs = 200L)
        assertEquals(HandActivityState.IDLE, briefDropout.state)

        // Longer absence (> 300 ms) immediately switches to NO_HANDS without 0.5 s dwell.
        val absent = engine.processFrame(emptyList(), timestampMs = 550L)
        assertEquals(HandActivityState.NO_HANDS, absent.state)

        // Continuous NO_HANDS stays NO_HANDS (never becomes IDLE).
        for (s in 1..20) {
            val r = engine.processFrame(emptyList(), timestampMs = 550L + s * 1_000L)
            assertEquals(HandActivityState.NO_HANDS, r.state)
        }
    }

    @Test
    fun hysteresisAndDwellPreventFlickerWhileSustainedMotionSwitchesToWorking() {
        val engine = HandActivityEngine()
        assertTrue(engine.loadCalibration(SyntheticHandFixtures.goodCalibration()))

        // Start still -> IDLE.
        for (i in 0 until 20) {
            val r = engine.processFrame(listOf(SyntheticHandFixtures.neutralHand()), i * 33L)
            assertEquals(HandActivityState.IDLE, r.state)
        }

        // Sustained wave switches to WORKING after ~0.5 s dwell.
        var becameWorkingAtMs: Long? = null
        val startMs = 20 * 33L
        for (i in 1..60) {
            val ts = startMs + i * 33L
            val r = engine.processFrame(listOf(SyntheticHandFixtures.wavingHand(i * 0.033)), ts)
            if (r.state == HandActivityState.WORKING && becameWorkingAtMs == null) {
                becameWorkingAtMs = ts - startMs
            }
        }
        assertTrue("Expected switch to WORKING within 1 s, got $becameWorkingAtMs ms", becameWorkingAtMs != null && becameWorkingAtMs in 450L..1_000L)
    }

    @Test
    fun acAtt16SignalEmissionFiresOnStateChangeAndHeartbeatOnly() {
        val engine = HandActivityEngine()
        assertTrue(engine.loadCalibration(SyntheticHandFixtures.goodCalibration()))
        val hand = SyntheticHandFixtures.neutralHand()

        val r0 = engine.processFrame(listOf(hand), timestampMs = 1_000L)
        assertTrue(engine.shouldEmitSignal(r0, 1_000L))

        // Steady IDLE within 5 s heartbeat interval -> no emission.
        val r1 = engine.processFrame(listOf(hand), timestampMs = 3_000L)
        assertFalse(engine.shouldEmitSignal(r1, 3_000L))

        // At 5 s heartbeat -> emits.
        val r2 = engine.processFrame(listOf(hand), timestampMs = 6_000L)
        assertTrue(engine.shouldEmitSignal(r2, 6_000L))

        // State change to NO_HANDS after 0.4 s emits immediately.
        engine.processFrame(emptyList(), timestampMs = 6_100L)
        val r3 = engine.processFrame(emptyList(), timestampMs = 6_450L)
        assertEquals(HandActivityState.NO_HANDS, r3.state)
        assertTrue(engine.shouldEmitSignal(r3, 6_450L))
    }
}
