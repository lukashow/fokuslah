package com.stuckqueuevalley.fokuslah.data.realtime

import com.stuckqueuevalley.fokuslah.sdk.infrastructure.Serializer
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionBound
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibration
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCheckReset
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionHandProfile
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOffer
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionSignal
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeEnforcementAck
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeEnforcementState
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.KSerializer
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonEncoder
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.JsonUnquotedLiteral
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.modules.SerializersModule
import kotlinx.serialization.modules.overwriteWith
import java.math.BigDecimal

/**
 * Encodes [BigDecimal] as an unquoted JSON number (matching Zod `z.number()`) rather than a
 * quoted string, while accepting either JSON numbers or numeric strings when decoding.
 */
@OptIn(ExperimentalSerializationApi::class)
private object NumericBigDecimalSerializer : KSerializer<BigDecimal> {
    override val descriptor: SerialDescriptor =
        PrimitiveSerialDescriptor("NumericBigDecimal", PrimitiveKind.DOUBLE)

    override fun serialize(encoder: Encoder, value: BigDecimal) {
        if (encoder is JsonEncoder) {
            encoder.encodeJsonElement(JsonUnquotedLiteral(value.toPlainString()))
        } else {
            encoder.encodeString(value.toPlainString())
        }
    }

    override fun deserialize(decoder: Decoder): BigDecimal {
        val raw = if (decoder is JsonDecoder) {
            decoder.decodeJsonElement().jsonPrimitive.content
        } else {
            decoder.decodeString()
        }
        return BigDecimal(raw)
    }
}

/**
 * Encodes and decodes Socket.IO event arguments using generated Kotlin SDK realtime models
 * (FR-AND-02, AC-AND-07).
 */
object RealtimeCodec {
    private val json: Json = Json {
        serializersModule = Serializer.kotlinxSerializationAdapters overwriteWith SerializersModule {
            contextual(BigDecimal::class, NumericBigDecimalSerializer)
        }
        encodeDefaults = true
        ignoreUnknownKeys = true
        isLenient = true
    }

    @OptIn(ExperimentalSerializationApi::class)
    private val nonNullJson: Json = Json(json) {
        explicitNulls = false
    }

    fun decodeOffer(raw: Any?): RealtimeCompanionOffer? =
        decode(raw, RealtimeCompanionOffer.serializer())

    fun decodeOfferClosed(raw: Any?): RealtimeCompanionOfferClosed? =
        decode(raw, RealtimeCompanionOfferClosed.serializer())

    fun decodeBound(raw: Any?): RealtimeCompanionBound? =
        decode(raw, RealtimeCompanionBound.serializer())

    fun decodeHandProfile(raw: Any?): RealtimeCompanionHandProfile? =
        decode(raw, RealtimeCompanionHandProfile.serializer())

    fun decodeCheckReset(raw: Any?): RealtimeCompanionCheckReset? =
        decode(raw, RealtimeCompanionCheckReset.serializer())

    fun encodeSignalJson(signal: RealtimeCompanionSignal): String =
        json.encodeToString(RealtimeCompanionSignal.serializer(), signal)

    fun encodeCalibrationJson(calibration: RealtimeCompanionCalibration): String =
        json.encodeToString(RealtimeCompanionCalibration.serializer(), calibration)

    fun decodeEnforcementState(raw: Any?): RealtimeEnforcementState? =
        decode(raw, RealtimeEnforcementState.serializer())

    fun encodeEnforcementAckJson(ack: RealtimeEnforcementAck): String =
        nonNullJson.encodeToString(RealtimeEnforcementAck.serializer(), ack)

    fun extractErrorMessage(raw: Any?): String? {
        if (raw == null) return null
        if (raw is Throwable) return raw.message ?: raw.toString()
        val text = raw.toString()
        val parsed = runCatching {
            val obj = json.parseToJsonElement(text) as? JsonObject ?: return@runCatching null
            val dataCode = ((obj["data"] as? JsonObject)?.get("code") as? JsonPrimitive)?.contentOrNull
            if (!dataCode.isNullOrBlank()) return@runCatching dataCode
            (obj["message"] as? JsonPrimitive)?.contentOrNull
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
            json.decodeFromString(serializer, text)
        }.getOrNull()
    }
}
