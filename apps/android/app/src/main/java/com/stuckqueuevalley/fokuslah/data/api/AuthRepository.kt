package com.stuckqueuevalley.fokuslah.data.api

import com.google.firebase.messaging.FirebaseMessaging
import com.stuckqueuevalley.fokuslah.data.local.DeviceIdStorage
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import com.stuckqueuevalley.fokuslah.di.IoDispatcher
import com.stuckqueuevalley.fokuslah.di.UnauthenticatedAuthApi
import com.stuckqueuevalley.fokuslah.sdk.api.AuthApi
import com.stuckqueuevalley.fokuslah.sdk.infrastructure.Serializer
import com.stuckqueuevalley.fokuslah.sdk.model.AuthHandoffExchangeDto
import com.stuckqueuevalley.fokuslah.sdk.model.ErrorResponse
import com.stuckqueuevalley.fokuslah.sdk.model.ErrorResponseError
import com.stuckqueuevalley.fokuslah.sdk.model.LoginDto
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton

enum class AuthFailureReason {
    INVALID_CREDENTIALS,
    HANDOFF_INVALID,
    NETWORK,
    UNKNOWN,
}

class AuthFailureException(val reason: AuthFailureReason) : Exception(reason.name)

@Singleton
class AuthRepository @Inject constructor(
    @UnauthenticatedAuthApi private val unauthenticatedAuthApi: AuthApi,
    private val authApi: AuthApi,
    private val tokenStorage: TokenStorage,
    private val deviceIdStore: DeviceIdStorage,
    private val deviceRepository: DeviceRepository,
    @IoDispatcher private val io: CoroutineDispatcher,
) {
    suspend fun login(email: String, password: String): Result<Unit> = withContext(io) {
        try {
            val response = unauthenticatedAuthApi.authLogin(
                LoginDto(email = email.trim(), password = password),
            )
            if (!response.isSuccessful) {
                val reason = classifyError(response.code(), response.errorBody()?.string())
                return@withContext Result.failure(AuthFailureException(reason))
            }

            val tokens = response.body()
                ?: return@withContext Result.failure(AuthFailureException(AuthFailureReason.UNKNOWN))
            val refreshToken = tokens.refreshToken
                ?: return@withContext Result.failure(AuthFailureException(AuthFailureReason.UNKNOWN))

            tokenStorage.save(tokens.accessToken, refreshToken)
            registerDevice()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (_: IOException) {
            Result.failure(AuthFailureException(AuthFailureReason.NETWORK))
        } catch (_: Exception) {
            Result.failure(AuthFailureException(AuthFailureReason.UNKNOWN))
        }
    }

    suspend fun exchangeBrowserHandoff(code: String, codeVerifier: String): Result<Unit> =
        withContext(io) {
            try {
                val response = unauthenticatedAuthApi.authExchangeHandoff(
                    AuthHandoffExchangeDto(code = code, codeVerifier = codeVerifier),
                )
                if (!response.isSuccessful) {
                    val reason = classifyError(response.code(), response.errorBody()?.string())
                    return@withContext Result.failure(AuthFailureException(reason))
                }

                val tokens = response.body()
                    ?: return@withContext Result.failure(AuthFailureException(AuthFailureReason.UNKNOWN))
                val refreshToken = tokens.refreshToken
                    ?: return@withContext Result.failure(AuthFailureException(AuthFailureReason.UNKNOWN))

                tokenStorage.save(tokens.accessToken, refreshToken)
                registerDevice()
                Result.success(Unit)
            } catch (e: CancellationException) {
                throw e
            } catch (_: IOException) {
                Result.failure(AuthFailureException(AuthFailureReason.NETWORK))
            } catch (_: Exception) {
                Result.failure(AuthFailureException(AuthFailureReason.UNKNOWN))
            }
        }

    suspend fun logout() = withContext(io) {
        try {
            authApi.authLogout()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Local session must still clear even if the server cannot be reached.
        } finally {
            withContext(NonCancellable) {
                deviceIdStore.clear()
                tokenStorage.clear()
            }
        }
    }

    private suspend fun registerDevice() {
        try {
            val fcmToken = runCatching {
                FirebaseMessaging.getInstance().token.await()
            }.getOrNull()
            deviceRepository.register(fcmToken)
                .onSuccess { deviceId -> deviceIdStore.save(deviceId) }
        } catch (_: Exception) {
            // Registration is best-effort; the user is already logged in.
        }
    }

    private fun classifyError(httpCode: Int, errorBody: String?): AuthFailureReason {
        val code = errorBody?.let {
            runCatching {
                Serializer.kotlinxSerializationJson.decodeFromString<ErrorResponse>(it).error.code
            }.getOrNull()
        }
        return when {
            code == ErrorResponseError.Code.AUTH_TOKEN_INVALID ->
                AuthFailureReason.HANDOFF_INVALID
            code == ErrorResponseError.Code.AUTH_INVALID_CREDENTIALS ->
                AuthFailureReason.INVALID_CREDENTIALS
            httpCode == 401 -> AuthFailureReason.INVALID_CREDENTIALS
            else -> AuthFailureReason.UNKNOWN
        }
    }
}
