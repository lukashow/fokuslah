package com.stuckqueuevalley.fokuslah.data.realtime

import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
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
    fun decodesCompanionOfferClosedWithReason() {
        val offerId = UUID.fromString("11111111-1111-4111-8111-111111111111")
        val deviceId = UUID.fromString("33333333-3333-4333-8333-333333333333")
        val raw = """{"offerId":"$offerId","reason":"ACCEPTED","deviceId":"$deviceId"}"""

        val decoded = RealtimeCodec.decodeOfferClosed(raw)

        assertNotNull(decoded)
        assertEquals(offerId, decoded!!.offerId)
        assertEquals(RealtimeCompanionOfferClosed.Reason.ACCEPTED, decoded.reason)
        assertEquals(deviceId, decoded.deviceId)
    }

    @Test
    fun decodesCompanionBoundAndIgnoresMalformedJson() {
        val sessionId = UUID.fromString("22222222-2222-4222-8222-222222222222")
        val decoded = RealtimeCodec.decodeBound("""{"sessionId":"$sessionId"}""")

        assertEquals(sessionId, decoded?.sessionId)
        assertNull(RealtimeCodec.decodeOffer("{invalid"))
        assertNull(RealtimeCodec.decodeOffer(null))
    }
}
