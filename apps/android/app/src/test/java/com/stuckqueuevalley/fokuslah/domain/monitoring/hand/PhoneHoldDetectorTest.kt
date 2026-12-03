package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PhoneHoldDetectorTest {

    @Test
    fun acAtt12HeldPhoneConfirmedAfterTwoConsecutiveDetectionsAtLeast400MsApart() {
        val detector = PhoneHoldDetector()
        val hand = SyntheticHandFixtures.neutralHand(cx = 0.5, cy = 0.5, scale = 0.12)
        val heldBox = NormalizedBox(left = 0.44, top = 0.40, right = 0.56, bottom = 0.60)
        val detection = PhoneDetection(box = heldBox, score = 0.32) // white phone score >= 0.3

        // First sighting: not yet confirmed.
        assertFalse(detector.onDetections(listOf(detection), listOf(hand), timestampMs = 1_000L))
        assertEquals(true, detector.rawPhoneDetected)

        // Second sighting too soon (200 ms < 400 ms): still not confirmed.
        assertFalse(detector.onDetections(listOf(detection), listOf(hand), timestampMs = 1_200L))

        // Consecutive sighting >= 400 ms after first: confirmed held!
        assertTrue(detector.onDetections(listOf(detection), listOf(hand), timestampMs = 1_500L))

        // Still held during release window (< 1.5 s without sighting).
        assertTrue(detector.onDetections(emptyList(), listOf(hand), timestampMs = 2_500L))
        assertEquals(false, detector.rawPhoneDetected)

        // Released once 1.5 s elapses without a held sighting.
        assertFalse(detector.onDetections(emptyList(), listOf(hand), timestampMs = 3_000L))
    }

    @Test
    fun phoneOnDeskAwayFromHandOrSingleSightingNeverConfirmsHeld() {
        val detector = PhoneHoldDetector()
        val hand = SyntheticHandFixtures.neutralHand(cx = 0.25, cy = 0.5, scale = 0.10)
        val deskPhoneBox = NormalizedBox(left = 0.72, top = 0.70, right = 0.85, bottom = 0.90)
        val deskPhone = PhoneDetection(box = deskPhoneBox, score = 0.85)

        assertFalse(detector.onDetections(listOf(deskPhone), listOf(hand), timestampMs = 1_000L))
        assertFalse(detector.onDetections(listOf(deskPhone), listOf(hand), timestampMs = 1_500L))
        assertFalse(detector.onDetections(listOf(deskPhone), listOf(hand), timestampMs = 2_000L))
        assertEquals(true, detector.rawPhoneDetected)

        // Single held sighting followed by miss resets pending confirmation.
        val heldBox = NormalizedBox(left = 0.20, top = 0.42, right = 0.30, bottom = 0.58)
        val heldPhone = PhoneDetection(box = heldBox, score = 0.60)
        assertFalse(detector.onDetections(listOf(heldPhone), listOf(hand), timestampMs = 3_000L))
        assertFalse(detector.onDetections(emptyList(), listOf(hand), timestampMs = 3_500L))
        // Next sighting starts fresh and does not immediately confirm.
        assertFalse(detector.onDetections(listOf(heldPhone), listOf(hand), timestampMs = 4_000L))
    }

    @Test
    fun palmCentreInsidePaddedBoxQualifiesAndLowScoresAreFiltered() {
        val detector = PhoneHoldDetector()
        val hand = SyntheticHandFixtures.neutralHand(cx = 0.50, cy = 0.50, scale = 0.10)
        // Palm centre (landmark 9) is at (0.50, 0.45). Place a phone box just above it so
        // 25% padding captures landmark 9 even with minimal overlap.
        val nearPalmBox = NormalizedBox(left = 0.46, top = 0.36, right = 0.54, bottom = 0.44)
        assertTrue(detector.isPhoneHeldByHand(nearPalmBox, hand))

        // Score below PHONE_MIN_SCORE (0.3) never confirms.
        val weakPhone = PhoneDetection(box = nearPalmBox, score = 0.25)
        assertFalse(detector.onDetections(listOf(weakPhone), listOf(hand), timestampMs = 1_000L))
        assertFalse(detector.onDetections(listOf(weakPhone), listOf(hand), timestampMs = 1_600L))
        assertEquals(false, detector.rawPhoneDetected)

        // When no hands are present, advanceTime clears rawPhoneDetected to null (FR-ATT-09).
        detector.advanceTime(timestampMs = 2_000L, handsPresent = false)
        assertNull(detector.rawPhoneDetected)
    }

    @Test
    fun stalePendingTimestampClearedAfterReleaseAndAfterHandAbsenceGap() {
        val detector = PhoneHoldDetector()
        val hand = SyntheticHandFixtures.neutralHand(cx = 0.5, cy = 0.5, scale = 0.12)
        val heldBox = NormalizedBox(left = 0.44, top = 0.40, right = 0.56, bottom = 0.60)
        val det = PhoneDetection(box = heldBox, score = 0.65)

        // Scenario 1: confirm held -> hands vanish -> release after 1.5 s -> single sighting must NOT confirm.
        assertFalse(detector.onDetections(listOf(det), listOf(hand), timestampMs = 1_000L))
        assertTrue(detector.onDetections(listOf(det), listOf(hand), timestampMs = 1_500L))
        assertFalse(detector.advanceTime(timestampMs = 3_500L, handsPresent = false))
        assertFalse(detector.onDetections(listOf(det), listOf(hand), timestampMs = 5_000L))

        // Scenario 2: single sighting -> hand-absence gap -> isolated sighting later must NOT confirm.
        val detector2 = PhoneHoldDetector()
        assertFalse(detector2.onDetections(listOf(det), listOf(hand), timestampMs = 1_000L))
        detector2.advanceTime(timestampMs = 1_300L, handsPresent = false)
        assertFalse(detector2.onDetections(listOf(det), listOf(hand), timestampMs = 2_000L))
        // Second consecutive sighting >= 400 ms after 2_000L now confirms cleanly.
        assertTrue(detector2.onDetections(listOf(det), listOf(hand), timestampMs = 2_500L))
    }
}
