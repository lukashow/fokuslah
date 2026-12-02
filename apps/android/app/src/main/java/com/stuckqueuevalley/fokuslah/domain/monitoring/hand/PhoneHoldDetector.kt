package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import kotlin.math.min

/**
 * Held-phone confirmation engine (BR-MON-10, FR-ATT-13, AC-ATT-12).
 *
 * A `cell phone` detection with score >= [HandConstants.PHONE_MIN_SCORE] counts as held when
 * either:
 * - intersection over the smaller of the phone box and a detected hand box >= [HandConstants.PHONE_HELD_MIN_OVERLAP], or
 * - a detected hand's palm centre (landmark 9) lies inside the phone box padded by [HandConstants.PHONE_HELD_PALM_PAD].
 *
 * Confirmation requires two consecutive held detections at least [HandConstants.PHONE_CONFIRM_SECONDS]
 * apart; release occurs after [HandConstants.PHONE_RELEASE_SECONDS] without a held detection.
 */
class PhoneHoldDetector(
    private val scorePrefilter: Double = HandConstants.PHONE_SCORE_PREFILTER.toDouble(),
    private val minScore: Double = HandConstants.PHONE_MIN_SCORE,
    private val minOverlap: Double = HandConstants.PHONE_HELD_MIN_OVERLAP,
    private val palmPad: Double = HandConstants.PHONE_HELD_PALM_PAD,
    private val confirmMs: Long = (HandConstants.PHONE_CONFIRM_SECONDS * 1000.0).toLong(),
    private val releaseMs: Long = (HandConstants.PHONE_RELEASE_SECONDS * 1000.0).toLong(),
) {
    var isHeld: Boolean = false
        private set

    /** Raw detector result for display/debugging (FR-ATT-09); null while detector is not running. */
    var rawPhoneDetected: Boolean? = null
        private set

    private var pendingFirstHeldAtMs: Long? = null
    private var lastHeldAtMs: Long? = null

    fun onDetections(
        detections: List<PhoneDetection>,
        hands: List<HandLandmarks>,
        timestampMs: Long,
    ): Boolean {
        val prefiltered = detections.filter {
            it.label.equals(PhoneDetection.CELL_PHONE_LABEL, ignoreCase = true) &&
                it.score >= scorePrefilter
        }
        val qualified = prefiltered.filter { it.score >= minScore }
        rawPhoneDetected = qualified.isNotEmpty()

        val heldInFrame = hands.isNotEmpty() && qualified.any { det ->
            hands.any { hand -> isPhoneHeldByHand(det.box, hand) }
        }

        if (heldInFrame) {
            lastHeldAtMs = timestampMs
            if (!isHeld) {
                val first = pendingFirstHeldAtMs
                if (first == null) {
                    pendingFirstHeldAtMs = timestampMs
                } else if (timestampMs - first >= confirmMs) {
                    isHeld = true
                    pendingFirstHeldAtMs = null
                }
            }
        } else {
            pendingFirstHeldAtMs = null
            val last = lastHeldAtMs
            if (isHeld && last != null && timestampMs - last >= releaseMs) {
                isHeld = false
                lastHeldAtMs = null
            }
        }
        return isHeld
    }

    fun advanceTime(timestampMs: Long, handsPresent: Boolean): Boolean {
        if (!handsPresent) {
            rawPhoneDetected = null
            pendingFirstHeldAtMs = null
        }
        val pending = pendingFirstHeldAtMs
        if (pending != null && timestampMs - pending >= releaseMs) {
            pendingFirstHeldAtMs = null
        }
        val last = lastHeldAtMs
        if (isHeld && last != null && timestampMs - last >= releaseMs) {
            isHeld = false
            lastHeldAtMs = null
            pendingFirstHeldAtMs = null
        }
        return isHeld
    }

    fun reset() {
        isHeld = false
        rawPhoneDetected = null
        pendingFirstHeldAtMs = null
        lastHeldAtMs = null
    }

    fun isPhoneHeldByHand(phoneBox: NormalizedBox, hand: HandLandmarks): Boolean {
        val handBox = hand.boundingBox
        val minArea = min(phoneBox.area, handBox.area)
        if (minArea > 0.0) {
            val overlap = phoneBox.intersectionArea(handBox) / minArea
            if (overlap >= minOverlap) return true
        }
        return phoneBox.padded(palmPad).contains(hand.palmCentre)
    }
}
