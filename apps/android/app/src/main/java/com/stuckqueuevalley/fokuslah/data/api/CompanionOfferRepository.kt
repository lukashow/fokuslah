package com.stuckqueuevalley.fokuslah.data.api

import com.stuckqueuevalley.fokuslah.di.IoDispatcher
import com.stuckqueuevalley.fokuslah.sdk.api.DevicesApi
import com.stuckqueuevalley.fokuslah.sdk.infrastructure.Serializer
import com.stuckqueuevalley.fokuslah.sdk.model.CompanionClaimResultDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.ErrorResponse
import com.stuckqueuevalley.fokuslah.sdk.model.ErrorResponseError
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.withContext
import java.io.IOException
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

enum class CompanionOfferFailureReason {
    OFFER_CLOSED,
    OFFER_NOT_FOUND,
    FORBIDDEN,
    NETWORK,
    UNKNOWN,
}

class CompanionOfferException(val reason: CompanionOfferFailureReason) : Exception(reason.name)

interface CompanionOfferAcceptClient {
    suspend fun accept(offerId: UUID): Result<CompanionClaimResultDtoOutput>
}

@Singleton
class CompanionOfferRepository @Inject constructor(
    private val devicesApi: DevicesApi,
    @IoDispatcher private val io: CoroutineDispatcher,
) : CompanionOfferAcceptClient {

    override suspend fun accept(offerId: UUID): Result<CompanionClaimResultDtoOutput> =
        withContext(io) {
            try {
                val response = devicesApi.companionOffersAccept(offerId)
                if (!response.isSuccessful) {
                    val reason = classifyError(response.code(), response.errorBody()?.string())
                    return@withContext Result.failure(CompanionOfferException(reason))
                }
                val body = response.body()
                    ?: return@withContext Result.failure(
                        CompanionOfferException(CompanionOfferFailureReason.UNKNOWN),
                    )
                Result.success(body)
            } catch (e: CancellationException) {
                throw e
            } catch (_: IOException) {
                Result.failure(CompanionOfferException(CompanionOfferFailureReason.NETWORK))
            } catch (_: Exception) {
                Result.failure(CompanionOfferException(CompanionOfferFailureReason.UNKNOWN))
            }
        }

    private fun classifyError(httpCode: Int, errorBody: String?): CompanionOfferFailureReason {
        val code = errorBody?.let {
            runCatching {
                Serializer.kotlinxSerializationJson.decodeFromString<ErrorResponse>(it).error.code
            }.getOrNull()
        }
        return when {
            code == ErrorResponseError.Code.COMPANION_OFFER_CLOSED || httpCode == 409 ->
                CompanionOfferFailureReason.OFFER_CLOSED
            code == ErrorResponseError.Code.COMPANION_OFFER_NOT_FOUND || httpCode == 404 ->
                CompanionOfferFailureReason.OFFER_NOT_FOUND
            code == ErrorResponseError.Code.FORBIDDEN || httpCode == 403 ->
                CompanionOfferFailureReason.FORBIDDEN
            else -> CompanionOfferFailureReason.UNKNOWN
        }
    }
}
