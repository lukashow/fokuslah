package com.stuckqueuevalley.fokuslah.data.realtime

import com.stuckqueuevalley.fokuslah.sdk.infrastructure.Serializer
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionBound
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOffer
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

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

    fun extractErrorMessage(raw: Any?): String? {
        if (raw == null) return null
        if (raw is Throwable) return raw.message ?: raw.toString()
        val text = raw.toString()
        val parsed = runCatching {
            val element = Serializer.kotlinxSerializationJson.parseToJsonElement(text)
            ((element as? JsonObject)?.get("message") as? JsonPrimitive)?.contentOrNull
        }.getOrNull()
        return parsed ?: text
    }

    fun isUnauthenticatedError(raw: Any?): Boolean {
        val message = extractErrorMessage(raw) ?: return false
        return message.contains("UNAUTHENTICATED", ignoreCase = true)
    }

    fun isTerminalCompanionAuthError(raw: Any?): Boolean {
        val message = extractErrorMessage(raw) ?: return false
        return message.contains("FORBIDDEN", ignoreCase = true) ||
            message.contains("UNAUTHENTICATED", ignoreCase = true)
    }

    private fun <T> decode(raw: Any?, serializer: KSerializer<T>): T? {
        val text = raw?.toString() ?: return null
        return runCatching {
            Serializer.kotlinxSerializationJson.decodeFromString(serializer, text)
        }.getOrNull()
    }
}
