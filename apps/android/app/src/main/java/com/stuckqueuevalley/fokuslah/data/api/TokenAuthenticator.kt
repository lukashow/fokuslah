package com.stuckqueuevalley.fokuslah.data.api

import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import com.stuckqueuevalley.fokuslah.di.UnauthenticatedAuthApi
import com.stuckqueuevalley.fokuslah.sdk.api.AuthApi
import com.stuckqueuevalley.fokuslah.sdk.model.RefreshTokenDto
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.Authenticator
import okhttp3.Request
import okhttp3.Response
import okhttp3.Route
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class TokenAuthenticator @Inject constructor(
    private val tokenStorage: TokenStorage,
    @UnauthenticatedAuthApi private val authApi: AuthApi,
) : Authenticator {

    private val mutex = Mutex()

    override fun authenticate(route: Route?, response: Response): Request? {
        val usedAuthHeader = response.request.header("Authorization") ?: return null
        if (response.responseCount >= 2) return null

        val usedToken = usedAuthHeader.removePrefix("Bearer ")
        val freshToken = runBlocking { refreshAccessToken(usedToken) } ?: return null
        return response.request.newBuilder()
            .header("Authorization", "Bearer $freshToken")
            .build()
    }

    /**
     * Single-flight token refresh shared between OkHttp [authenticate] and Socket.IO reconnects.
     * Returns the fresh access token on success, or `null` if refresh fails or the session is cleared.
     */
    suspend fun refreshAccessToken(failedToken: String? = null): String? = mutex.withLock {
        val currentToken = tokenStorage.getAccessToken()
        if (failedToken != null && currentToken != null && currentToken != failedToken) {
            return@withLock currentToken
        }

        val refreshToken = tokenStorage.getRefreshToken() ?: run {
            tokenStorage.clear()
            return@withLock null
        }

        val refreshResponse = try {
            authApi.authRefresh(RefreshTokenDto(refreshToken = refreshToken))
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            return@withLock null
        }

        if (!refreshResponse.isSuccessful) {
            if (refreshResponse.code() in AUTH_FAILURE_CODES) {
                tokenStorage.clear()
            }
            return@withLock null
        }

        val tokens = refreshResponse.body()
        val newRefreshToken = tokens?.refreshToken
        if (tokens == null || newRefreshToken.isNullOrBlank()) {
            tokenStorage.clear()
            return@withLock null
        }

        tokenStorage.save(tokens.accessToken, newRefreshToken)
        tokens.accessToken
    }

    companion object {
        private val AUTH_FAILURE_CODES = setOf(401, 403)
    }
}

private val Response.responseCount: Int
    get() {
        var count = 1
        var prior = priorResponse
        while (prior != null) {
            count++
            prior = prior.priorResponse
        }
        return count
    }
