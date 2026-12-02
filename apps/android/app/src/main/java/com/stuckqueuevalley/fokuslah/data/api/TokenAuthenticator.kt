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

        return runBlocking {
            mutex.withLock {
                val currentToken = tokenStorage.getAccessToken()
                val usedToken = usedAuthHeader.removePrefix("Bearer ")

                if (currentToken != null && currentToken != usedToken) {
                    return@runBlocking response.request.newBuilder()
                        .header("Authorization", "Bearer $currentToken")
                        .build()
                }

                val refreshToken = tokenStorage.getRefreshToken() ?: run {
                    tokenStorage.clear()
                    return@runBlocking null
                }

                val refreshResponse = try {
                    authApi.authRefresh(RefreshTokenDto(refreshToken = refreshToken))
                } catch (e: CancellationException) {
                    throw e
                } catch (_: Exception) {
                    return@runBlocking null
                }

                if (!refreshResponse.isSuccessful) {
                    if (refreshResponse.code() in AUTH_FAILURE_CODES) {
                        tokenStorage.clear()
                    }
                    return@runBlocking null
                }

                val tokens = refreshResponse.body()
                val newRefreshToken = tokens?.refreshToken
                if (tokens == null || newRefreshToken.isNullOrBlank()) {
                    tokenStorage.clear()
                    return@runBlocking null
                }

                tokenStorage.save(tokens.accessToken, newRefreshToken)

                response.request.newBuilder()
                    .header("Authorization", "Bearer ${tokens.accessToken}")
                    .build()
            }
        }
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
