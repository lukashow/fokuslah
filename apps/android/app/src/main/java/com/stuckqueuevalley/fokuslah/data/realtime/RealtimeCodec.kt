package com.stuckqueuevalley.fokuslah.data.realtime

import com.stuckqueuevalley.fokuslah.sdk.infrastructure.Serializer
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionBound
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOffer
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import kotlinx.serialization.KSerializer

/**
 * Decodes Socket.IO event arguments into generated Kotlin SDK realtime models (FR-AND-02, AC-AND-07).
 */
object RealtimeCodec {
    fun decodeOffer(raw: Any?): RealtimeCompanionOffer? =
        decode(raw, RealtimeCompanionOffer.serializer())

    fun decodeOfferClosed(raw: Any?): RealtimeCompanionOfferClosed? =
        decode(raw, RealtimeCompanionOfferClosed.serializer())

    fun decodeBound(raw: Any?): RealtimeCompanionBound? =
        decode(raw, RealtimeCompanionBound.serializer())

    private fun <T> decode(raw: Any?, serializer: KSerializer<T>): T? {
        val text = raw?.toString() ?: return null
        return runCatching {
            Serializer.kotlinxSerializationJson.decodeFromString(serializer, text)
        }.getOrNull()
    }
}
