package com.stuckqueuevalley.fokuslah.data.realtime

import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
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
        assertFalse(RealtimeCodec.isTerminalCompanionAuthError(RuntimeException("timeout")))
        assertEquals("FORBIDDEN", RealtimeCodec.extractErrorMessage("""{"message":"FORBIDDEN"}"""))
    }
}
