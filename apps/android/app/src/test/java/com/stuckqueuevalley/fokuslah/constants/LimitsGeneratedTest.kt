package com.stuckqueuevalley.fokuslah.constants

import com.stuckqueuevalley.fokuslah.domain.enforcement.EnforcementConstants
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandConstants
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.double
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LimitsGeneratedTest {
    @Test
    fun loadsLimitsGeneratedJsonAndMatchesHandConstants() {
        val stream = requireNotNull(
            javaClass.classLoader?.getResourceAsStream("limits.generated.json"),
        ) { "limits.generated.json must be packaged in Gradle unit test resources" }

        val limits = Json.parseToJsonElement(stream.bufferedReader().use { it.readText() }).jsonObject

        assertTrue(limits.isNotEmpty())
        assertTrue(limits["AUTH_ACCESS_TOKEN_SECONDS"]!!.jsonPrimitive.int > 0)
        assertTrue(limits["COMPANION_OFFER_TTL_SECONDS"]!!.jsonPrimitive.int > 0)

        // FR-AND-11: Every HandConstants threshold must equal packages/shared/src/constants/limits.ts.
        assertEquals(limits["MONITORING_ENGINE_VERSION"]!!.jsonPrimitive.int, HandConstants.MONITORING_ENGINE_VERSION)
        assertEquals(limits["HAND_THRESHOLD_FACTOR"]!!.jsonPrimitive.double, HandConstants.HAND_THRESHOLD_FACTOR, 1e-9)
        assertEquals(limits["HAND_THRESHOLD_FLOOR"]!!.jsonPrimitive.double, HandConstants.HAND_THRESHOLD_FLOOR, 1e-9)
        assertEquals(limits["HAND_HYSTERESIS"]!!.jsonPrimitive.double, HandConstants.HAND_HYSTERESIS, 1e-9)
        assertEquals(limits["HAND_MIN_DWELL_SECONDS"]!!.jsonPrimitive.double, HandConstants.HAND_MIN_DWELL_SECONDS, 1e-9)
        assertEquals(limits["HAND_ABSENT_GRACE_SECONDS"]!!.jsonPrimitive.double, HandConstants.HAND_ABSENT_GRACE_SECONDS, 1e-9)
        assertEquals(limits["HAND_ABSENT_ALERT_SECONDS"]!!.jsonPrimitive.int, HandConstants.HAND_ABSENT_ALERT_SECONDS)
        assertEquals(limits["HAND_MAX_TRACK_SPEED"]!!.jsonPrimitive.double, HandConstants.HAND_MAX_TRACK_SPEED, 1e-9)
        assertEquals(limits["HAND_SMOOTHING"]!!.jsonPrimitive.double, HandConstants.HAND_SMOOTHING, 1e-9)
        assertEquals(limits["HAND_FILTER_MIN_CUTOFF"]!!.jsonPrimitive.double, HandConstants.HAND_FILTER_MIN_CUTOFF, 1e-9)
        assertEquals(limits["HAND_FILTER_BETA"]!!.jsonPrimitive.double, HandConstants.HAND_FILTER_BETA, 1e-9)
        assertEquals(limits["HAND_FILTER_D_CUTOFF"]!!.jsonPrimitive.double, HandConstants.HAND_FILTER_D_CUTOFF, 1e-9)
        assertEquals(limits["HAND_NUM_HANDS"]!!.jsonPrimitive.int, HandConstants.HAND_NUM_HANDS)
        assertEquals(limits["HAND_MIN_DETECTION_CONFIDENCE"]!!.jsonPrimitive.double, HandConstants.HAND_MIN_DETECTION_CONFIDENCE.toDouble(), 1e-6)
        assertEquals(limits["HAND_MIN_PRESENCE_CONFIDENCE"]!!.jsonPrimitive.double, HandConstants.HAND_MIN_PRESENCE_CONFIDENCE.toDouble(), 1e-6)
        assertEquals(limits["HAND_MIN_TRACKING_CONFIDENCE"]!!.jsonPrimitive.double, HandConstants.HAND_MIN_TRACKING_CONFIDENCE.toDouble(), 1e-6)
        assertEquals(limits["HAND_CALIBRATION_PHASE_SECONDS"]!!.jsonPrimitive.double, HandConstants.HAND_CALIBRATION_PHASE_SECONDS, 1e-9)
        assertEquals(limits["HAND_CALIBRATION_SETTLE_SECONDS"]!!.jsonPrimitive.double, HandConstants.HAND_CALIBRATION_SETTLE_SECONDS, 1e-9)
        assertEquals(limits["HAND_CALIBRATION_MIN_SAMPLES"]!!.jsonPrimitive.int, HandConstants.HAND_CALIBRATION_MIN_SAMPLES)
        assertEquals(limits["HAND_CALIBRATION_MIN_SEPARATION"]!!.jsonPrimitive.double, HandConstants.HAND_CALIBRATION_MIN_SEPARATION, 1e-9)
        assertEquals(limits["HAND_CALIBRATION_GOOD_SEPARATION"]!!.jsonPrimitive.double, HandConstants.HAND_CALIBRATION_GOOD_SEPARATION, 1e-9)
        assertEquals(limits["HAND_CALIBRATION_MIN_GAP"]!!.jsonPrimitive.double, HandConstants.HAND_CALIBRATION_MIN_GAP, 1e-9)
        assertEquals(limits["HAND_CALIBRATION_LOW_FPS"]!!.jsonPrimitive.double, HandConstants.HAND_CALIBRATION_LOW_FPS, 1e-9)
        assertEquals(limits["HAND_SESSION_CHECK_SECONDS"]!!.jsonPrimitive.double, HandConstants.HAND_SESSION_CHECK_SECONDS, 1e-9)
        assertEquals(limits["HAND_SESSION_CHECK_MAX_ABSENT_SHARE"]!!.jsonPrimitive.double, HandConstants.HAND_SESSION_CHECK_MAX_ABSENT_SHARE, 1e-9)
        assertEquals(limits["HAND_SESSION_CHECK_NOISE_PERCENTILE"]!!.jsonPrimitive.double, HandConstants.HAND_SESSION_CHECK_NOISE_PERCENTILE, 1e-9)
        assertEquals(limits["HAND_SESSION_CHECK_MAX_NOISE_RATIO"]!!.jsonPrimitive.double, HandConstants.HAND_SESSION_CHECK_MAX_NOISE_RATIO, 1e-9)
        assertEquals(limits["PHONE_SCORE_PREFILTER"]!!.jsonPrimitive.double, HandConstants.PHONE_SCORE_PREFILTER.toDouble(), 1e-6)
        assertEquals(limits["PHONE_MIN_SCORE"]!!.jsonPrimitive.double, HandConstants.PHONE_MIN_SCORE, 1e-9)
        assertEquals(limits["PHONE_HELD_MIN_OVERLAP"]!!.jsonPrimitive.double, HandConstants.PHONE_HELD_MIN_OVERLAP, 1e-9)
        assertEquals(limits["PHONE_HELD_PALM_PAD"]!!.jsonPrimitive.double, HandConstants.PHONE_HELD_PALM_PAD, 1e-9)
        assertEquals(limits["PHONE_CONFIRM_SECONDS"]!!.jsonPrimitive.double, HandConstants.PHONE_CONFIRM_SECONDS, 1e-9)
        assertEquals(limits["PHONE_RELEASE_SECONDS"]!!.jsonPrimitive.double, HandConstants.PHONE_RELEASE_SECONDS, 1e-9)
        assertEquals(limits["PHONE_DETECT_INTERVAL_MS"]!!.jsonPrimitive.long, HandConstants.PHONE_DETECT_INTERVAL_MS)
        assertEquals(limits["COMPANION_HEARTBEAT_SECONDS"]!!.jsonPrimitive.int, HandConstants.COMPANION_HEARTBEAT_SECONDS)
        assertEquals(limits["COMPANION_DISCONNECT_SECONDS"]!!.jsonPrimitive.int, HandConstants.COMPANION_DISCONNECT_SECONDS)
        assertEquals(limits["MONITORING_MIN_FPS"]!!.jsonPrimitive.double, HandConstants.MONITORING_MIN_FPS, 1e-9)
        assertEquals(limits["MONITORING_LOW_FPS_SECONDS"]!!.jsonPrimitive.int, HandConstants.MONITORING_LOW_FPS_SECONDS)

        // M8-03: EnforcementConstants must match packages/shared/src/constants/limits.ts.
        assertEquals(limits["ANDROID_APP_RULE_MAX"]!!.jsonPrimitive.int, EnforcementConstants.ANDROID_APP_RULE_MAX)
        assertEquals(limits["TEMP_UNLOCK_MAX_MINUTES"]!!.jsonPrimitive.int, EnforcementConstants.TEMP_UNLOCK_MAX_MINUTES)
        assertEquals(limits["EMERGENCY_UNLOCK_MINUTES"]!!.jsonPrimitive.int, EnforcementConstants.EMERGENCY_UNLOCK_MINUTES)
        assertEquals(limits["EMERGENCY_UNLOCK_DAILY_MAX"]!!.jsonPrimitive.int, EnforcementConstants.EMERGENCY_UNLOCK_DAILY_MAX)
        assertEquals(limits["ENFORCEMENT_FOCUS_VALIDITY_MINUTES"]!!.jsonPrimitive.int, EnforcementConstants.ENFORCEMENT_FOCUS_VALIDITY_MINUTES)
        assertEquals(limits["ENFORCEMENT_REFRESH_MINUTES"]!!.jsonPrimitive.int, EnforcementConstants.ENFORCEMENT_REFRESH_MINUTES)
        assertEquals(limits["ENFORCEMENT_ACK_TIMEOUT_SECONDS"]!!.jsonPrimitive.int, EnforcementConstants.ENFORCEMENT_ACK_TIMEOUT_SECONDS)
        assertEquals(limits["INTERCEPT_DEDUPE_SECONDS"]!!.jsonPrimitive.int, EnforcementConstants.INTERCEPT_DEDUPE_SECONDS)
        assertEquals(limits["PAIRING_CODE_LENGTH"]!!.jsonPrimitive.int, EnforcementConstants.PAIRING_CODE_LENGTH)
        assertEquals(limits["PAIRING_CODE_TTL_SECONDS"]!!.jsonPrimitive.int, EnforcementConstants.PAIRING_CODE_TTL_SECONDS)
    }
}
