package com.stuckqueuevalley.fokuslah.data.realtime

import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibration
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibrationHandSamples
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibrationHandSamplesArticulation
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionSignal
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.double
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.math.BigDecimal
import java.util.UUID

class RealtimeCodecTest {

    @Test
    fun decodesCompanionOfferIntoGeneratedSdkModel() {
        val offerId = UUID.fromString("11111111-1111-4111-8111-111111111111")
        val sessionId = UUID.fromString("22222222-2222-4222-8222-222222222222")
        val raw = """{"offerId":"$offerId","expiresAt":"2026-12-03T10:02:00Z","focusSessionId":"$sessionId"}"""

        val decoded = RealtimeCodec.decodeOffer(raw)

        assertNotNull(decoded)
        assertEquals(offerId, decoded!!.offerId)
        assertEquals(sessionId, decoded.focusSessionId)
    }

    @Test
    fun decodesCompanionOfferWithNullFocusSessionId() {
        val offerId = UUID.fromString("11111111-1111-4111-8111-111111111111")
        val raw = """{"offerId":"$offerId","expiresAt":"2026-12-03T10:02:00Z","focusSessionId":null}"""

        val decoded = RealtimeCodec.decodeOffer(raw)

        assertNotNull(decoded)
        assertEquals(offerId, decoded!!.offerId)
        assertNull(decoded.focusSessionId)
    }

    @Test
    fun decodesCompanionOfferClosedWithAndWithoutDeviceId() {
        val offerId = UUID.fromString("11111111-1111-4111-8111-111111111111")
        val deviceId = UUID.fromString("33333333-3333-4333-8333-333333333333")
        val rawAccepted = """{"offerId":"$offerId","reason":"ACCEPTED","deviceId":"$deviceId"}"""
        val rawCancelled = """{"offerId":"$offerId","reason":"CANCELLED","deviceId":null}"""

        val accepted = RealtimeCodec.decodeOfferClosed(rawAccepted)
        val cancelled = RealtimeCodec.decodeOfferClosed(rawCancelled)

        assertNotNull(accepted)
        assertEquals(offerId, accepted!!.offerId)
        assertEquals(RealtimeCompanionOfferClosed.Reason.ACCEPTED, accepted.reason)
        assertEquals(deviceId, accepted.deviceId)

        assertNotNull(cancelled)
        assertEquals(RealtimeCompanionOfferClosed.Reason.CANCELLED, cancelled!!.reason)
        assertNull(cancelled.deviceId)
    }

    @Test
    fun decodesCompanionBoundAndIgnoresMalformedJson() {
        val sessionId = UUID.fromString("22222222-2222-4222-8222-222222222222")
        val decoded = RealtimeCodec.decodeBound("""{"sessionId":"$sessionId"}""")

        assertEquals(sessionId, decoded?.sessionId)
        assertNull(RealtimeCodec.decodeOffer("{invalid"))
        assertNull(RealtimeCodec.decodeOffer(null))
    }

    @Test
    fun classifiesSocketConnectErrorPayloads() {
        assertTrue(RealtimeCodec.isUnauthenticatedError("""{"message":"UNAUTHENTICATED"}"""))
        assertTrue(RealtimeCodec.isUnauthenticatedError(IllegalStateException("UNAUTHENTICATED")))
        assertFalse(RealtimeCodec.isUnauthenticatedError("""{"message":"FORBIDDEN"}"""))

        assertTrue(RealtimeCodec.isTerminalCompanionAuthError("""{"message":"FORBIDDEN"}"""))
        assertTrue(RealtimeCodec.isTerminalCompanionAuthError("""{"message":"UNAUTHENTICATED"}"""))
        assertTrue(RealtimeCodec.isTerminalCompanionAuthError("""{"data":{"code":"FORBIDDEN"},"message":"denied"}"""))
        assertFalse(RealtimeCodec.isTerminalCompanionAuthError(RuntimeException("timeout")))
        assertEquals("FORBIDDEN", RealtimeCodec.extractErrorMessage("""{"message":"FORBIDDEN"}"""))
    }

    @Test
    fun encodesSignalAndCalibrationWithJsonNumbersLongTimestampAndNoImageOrLandmarkFields() {
        val sessionId = UUID.fromString("22222222-2222-4222-8222-222222222222")
        val epochMs = 1_796_284_800_123L // > Int.MAX_VALUE
        val signal = RealtimeCompanionSignal(
            at = epochMs,
            fps = BigDecimal("29.5"),
            handCheck = RealtimeCompanionSignal.HandCheck.PASS,
            handState = RealtimeCompanionSignal.HandState.WORKING,
            phoneDetected = false,
            sessionId = sessionId,
        )

        val signalJson = RealtimeCodec.encodeSignalJson(signal)
        val signalObj = Json.parseToJsonElement(signalJson).jsonObject
        assertEquals(setOf("at", "fps", "handCheck", "handState", "phoneDetected", "sessionId"), signalObj.keys)
        assertEquals(epochMs, signalObj["at"]!!.jsonPrimitive.long)
        assertFalse((signalObj["fps"] as JsonPrimitive).isString)
        assertEquals(29.5, signalObj["fps"]!!.jsonPrimitive.double, 1e-6)

        val cal = RealtimeCompanionCalibration(
            algorithmVersion = 1L,
            deviceLabel = "android:Pixel 8",
            handSamples = RealtimeCompanionCalibrationHandSamples(
                translation = RealtimeCompanionCalibrationHandSamplesArticulation(
                    noise = BigDecimal("0.18"),
                    noiseHigh = BigDecimal("0.28"),
                    work = BigDecimal("1.45"),
                ),
                articulation = RealtimeCompanionCalibrationHandSamplesArticulation(
                    noise = BigDecimal("0.25"),
                    noiseHigh = BigDecimal("0.40"),
                    work = BigDecimal("2.10"),
                ),
                quality = RealtimeCompanionCalibrationHandSamples.Quality.GOOD,
                fps = BigDecimal("28.4"),
            ),
        )
        val calJson = RealtimeCodec.encodeCalibrationJson(cal)
        val calObj = Json.parseToJsonElement(calJson).jsonObject
        assertEquals(setOf("algorithmVersion", "deviceLabel", "handSamples"), calObj.keys)
        val samples = calObj["handSamples"]!!.jsonObject
        assertFalse((samples["fps"] as JsonPrimitive).isString)
        assertEquals(28.4, samples["fps"]!!.jsonPrimitive.double, 1e-6)
        assertFalse((samples["translation"]!!.jsonObject["noise"] as JsonPrimitive).isString)

        // AC-AND-11: No image, frame, bitmap, or landmark data in encoded socket payloads.
        assertFalse(signalJson.contains("landmark", ignoreCase = true))
        assertFalse(signalJson.contains("image", ignoreCase = true))
        assertFalse(calJson.contains("landmark", ignoreCase = true))
        assertFalse(calJson.contains("image", ignoreCase = true))
    }

    @Test
    fun decodesHandProfileAndCheckReset() {
        val companionId = UUID.fromString("11111111-1111-4111-8111-111111111111")
        val profileId = UUID.fromString("22222222-2222-4222-8222-222222222222")
        val sessionId = UUID.fromString("33333333-3333-4333-8333-333333333333")
        val profileRaw = """{"companionId":"$companionId","profileId":"$profileId","deviceLabel":"android:Pixel","algorithmVersion":1,"handSamples":{"translation":{"noise":0.2,"noiseHigh":0.3,"work":1.5},"articulation":{"noise":0.25,"noiseHigh":0.4,"work":1.9},"quality":"GOOD","fps":30}}"""
        val resetRaw = """{"companionId":"$companionId","sessionId":"$sessionId"}"""

        val profile = RealtimeCodec.decodeHandProfile(profileRaw)
        val reset = RealtimeCodec.decodeCheckReset(resetRaw)

        assertNotNull(profile)
        assertEquals(profileId, profile!!.profileId)
        assertEquals(1L, profile.algorithmVersion)
        assertEquals(0.2, profile.handSamples.translation.noise.toDouble(), 1e-6)

        assertNotNull(reset)
        assertEquals(sessionId, reset!!.sessionId)
    }

    @Test
    fun serializesNullPhoneDetectedAndClassifiesTransientVsTerminalCompanionErrors() {
        val sessionId = UUID.fromString("22222222-2222-4222-8222-222222222222")
        val signalWithNullPhone = RealtimeCompanionSignal(
            at = 1_796_284_800_500L,
            fps = BigDecimal("15.0"),
            handCheck = RealtimeCompanionSignal.HandCheck.PENDING,
            handState = RealtimeCompanionSignal.HandState.NO_HANDS,
            phoneDetected = null,
            sessionId = sessionId,
        )
        val obj = Json.parseToJsonElement(RealtimeCodec.encodeSignalJson(signalWithNullPhone)).jsonObject
        assertEquals(JsonNull, obj["phoneDetected"])

        // Transient transport errors stay Connecting so Socket.IO reconnects; terminal auth errors fail.
        assertEquals(
            CompanionConnectionState.Connecting,
            CompanionSocketClient.classifyConnectError(RuntimeException("xhr poll error")),
        )
        assertTrue(
            CompanionSocketClient.classifyConnectError("""{"data":{"code":"FORBIDDEN"},"message":"Forbidden"}""")
                is CompanionConnectionState.Failed,
        )
        assertTrue(
            CompanionSocketClient.classifyConnectError("""{"message":"UNAUTHENTICATED"}""")
                is CompanionConnectionState.Failed,
        )

        val serverMs = CompanionSocketClient.parseServerDateHeaderMillis(
            mapOf("Date" to listOf("Thu, 03 Dec 2026 10:00:00 GMT")),
        )
        assertNotNull(serverMs)
        val anchor = CompanionClockAnchor(serverEpochMs = serverMs!!, monotonicMs = 50_000L)
        assertEquals(serverMs + 400L, anchor.serverEpochFor(50_400L))
    }
}
