package com.stuckqueuevalley.fokuslah.data.api

import com.stuckqueuevalley.fokuslah.sdk.FokuslahSdk
import com.stuckqueuevalley.fokuslah.sdk.api.AuthApi
import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

class TokenAuthenticatorTest {
    private lateinit var server: MockWebServer
    private lateinit var tokenStorage: FakeTokenStorage
    private lateinit var client: OkHttpClient

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
        tokenStorage = FakeTokenStorage()

        val refreshClient = OkHttpClient.Builder()
            .addInterceptor { chain ->
                chain.proceed(
                    chain.request().newBuilder()
                        .header("X-Client-Type", "ANDROID")
                        .build(),
                )
            }
            .build()
        val refreshApi = FokuslahSdk.create(server.url("/").toString(), refreshClient)
            .create(AuthApi::class.java)

        client = OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor(tokenStorage))
            .authenticator(TokenAuthenticator(tokenStorage, refreshApi))
            .build()
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun refreshesTokenOn401AndRetriesOnceWithRotatedToken() = runTest {
        tokenStorage.save("expired-access", "old-refresh")

        server.enqueue(MockResponse().setResponseCode(401))
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    AuthRepositoryTest.VALID_AUTH_RESULT_JSON
                        .replace("access-1", "fresh-access")
                        .replace("refresh-1", "fresh-refresh"),
                ),
        )
        server.enqueue(MockResponse().setResponseCode(200).setBody("ok"))

        val response = client.newCall(
            Request.Builder().url(server.url("/api/v1/users/me")).build(),
        ).execute()

        assertEquals(200, response.code)
        assertEquals("fresh-access", tokenStorage.getAccessToken())
        assertEquals("fresh-refresh", tokenStorage.getRefreshToken())

        val firstReq = server.takeRequest()
        assertEquals("Bearer expired-access", firstReq.getHeader("Authorization"))

        val refreshReq = server.takeRequest()
        assertEquals("/api/v1/auth/refresh", refreshReq.path)
        assertEquals("ANDROID", refreshReq.getHeader("X-Client-Type"))

        val retriedReq = server.takeRequest()
        assertEquals("Bearer fresh-access", retriedReq.getHeader("Authorization"))
    }

    @Test
    fun clearsTokensWhenRefreshFailsWith401() = runTest {
        tokenStorage.save("expired-access", "revoked-refresh")

        server.enqueue(MockResponse().setResponseCode(401))
        server.enqueue(MockResponse().setResponseCode(401))

        val response = client.newCall(
            Request.Builder().url(server.url("/api/v1/users/me")).build(),
        ).execute()

        assertEquals(401, response.code)
        assertNull(tokenStorage.getAccessToken())
        assertNull(tokenStorage.getRefreshToken())
    }

    @Test
    fun preservesTokensOnTransient5xxRefreshFailure() = runTest {
        tokenStorage.save("expired-access", "valid-refresh")

        server.enqueue(MockResponse().setResponseCode(401))
        server.enqueue(MockResponse().setResponseCode(503))

        val response = client.newCall(
            Request.Builder().url(server.url("/api/v1/users/me")).build(),
        ).execute()

        assertEquals(401, response.code)
        assertEquals("expired-access", tokenStorage.getAccessToken())
        assertEquals("valid-refresh", tokenStorage.getRefreshToken())
    }

    @Test
    fun clearsTokensWhenRefreshOmitsRotatedRefreshToken() = runTest {
        tokenStorage.save("expired-access", "old-refresh")

        val bodyWithoutRefresh = AuthRepositoryTest.VALID_AUTH_RESULT_JSON
            .replace("\"refreshToken\": \"refresh-1\",", "")
        server.enqueue(MockResponse().setResponseCode(401))
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody(bodyWithoutRefresh),
        )

        val response = client.newCall(
            Request.Builder().url(server.url("/api/v1/users/me")).build(),
        ).execute()

        assertEquals(401, response.code)
        assertNull(tokenStorage.getAccessToken())
        assertNull(tokenStorage.getRefreshToken())
    }

    @Test
    fun stopsAfterSingleRetryWhenRetriedRequestStillReturns401() = runTest {
        tokenStorage.save("expired-access", "old-refresh")

        server.enqueue(MockResponse().setResponseCode(401))
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    AuthRepositoryTest.VALID_AUTH_RESULT_JSON
                        .replace("access-1", "fresh-access")
                        .replace("refresh-1", "fresh-refresh"),
                ),
        )
        server.enqueue(MockResponse().setResponseCode(401))

        val response = client.newCall(
            Request.Builder().url(server.url("/api/v1/users/me")).build(),
        ).execute()

        assertEquals(401, response.code)
        assertEquals(3, server.requestCount)
    }

    @Test
    fun skipsRefreshWhenRequestHadNoAuthorizationHeader() = runTest {
        server.enqueue(MockResponse().setResponseCode(401))

        val response = client.newCall(
            Request.Builder().url(server.url("/api/v1/auth/login")).build(),
        ).execute()

        assertEquals(401, response.code)
        assertEquals(1, server.requestCount)
    }

    @Test
    fun coalescesConcurrent401ResponsesIntoSingleRefreshCall() = runTest {
        tokenStorage.save("expired-access", "old-refresh")

        val refreshCount = AtomicInteger(0)
        val initialHits = CountDownLatch(2)
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                return when (request.path) {
                    "/api/v1/auth/refresh" -> {
                        refreshCount.incrementAndGet()
                        MockResponse()
                            .setResponseCode(200)
                            .setBodyDelay(50, TimeUnit.MILLISECONDS)
                            .addHeader("Content-Type", "application/json")
                            .setBody(
                                AuthRepositoryTest.VALID_AUTH_RESULT_JSON
                                    .replace("access-1", "fresh-access")
                                    .replace("refresh-1", "fresh-refresh"),
                            )
                    }
                    else -> {
                        if (request.getHeader("Authorization") == "Bearer fresh-access") {
                            MockResponse().setResponseCode(200).setBody("ok")
                        } else {
                            initialHits.countDown()
                            initialHits.await(2, TimeUnit.SECONDS)
                            MockResponse().setResponseCode(401)
                        }
                    }
                }
            }
        }

        val pool = Executors.newFixedThreadPool(2)
        try {
            val f1 = pool.submit<Int> {
                client.newCall(Request.Builder().url(server.url("/api/v1/users/me")).build())
                    .execute().code
            }
            val f2 = pool.submit<Int> {
                client.newCall(Request.Builder().url(server.url("/api/v1/users/me")).build())
                    .execute().code
            }
            assertEquals(200, f1.get(5, TimeUnit.SECONDS))
            assertEquals(200, f2.get(5, TimeUnit.SECONDS))
            assertEquals(1, refreshCount.get())
        } finally {
            pool.shutdownNow()
        }
    }
}
