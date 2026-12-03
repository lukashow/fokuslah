package com.stuckqueuevalley.fokuslah.data.api

import com.stuckqueuevalley.fokuslah.sdk.FokuslahSdk
import com.stuckqueuevalley.fokuslah.sdk.api.DevicesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.UUID

class CompanionOfferRepositoryTest {
    private lateinit var server: MockWebServer
    private lateinit var tokenStorage: FakeTokenStorage

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
        tokenStorage = FakeTokenStorage()
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    private fun createApi(): DevicesApi {
        val client = OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor(tokenStorage))
            .build()
        return FokuslahSdk.create(server.url("/").toString(), client)
            .create(DevicesApi::class.java)
    }

    @Test
    fun acceptReturnsCompanionClaimAndSendsAndroidHeaders() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        tokenStorage.save("device-access-token", "device-refresh-token")
        val offerId = UUID.fromString("11111111-1111-4111-8111-111111111111")
        val sessionId = UUID.fromString("22222222-2222-4222-8222-222222222222")
        server.enqueue(
            MockResponse()
                .setResponseCode(201)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    """{"accessToken":"companion-jwt","sessionId":"$sessionId","expiresAt":"2026-12-03T22:00:00Z"}""",
                ),
        )

        val repo = CompanionOfferRepository(createApi(), dispatcher)
        val result = repo.accept(offerId)

        assertTrue(result.isSuccess)
        val claim = result.getOrThrow()
        assertEquals("companion-jwt", claim.accessToken)
        assertEquals(sessionId, claim.sessionId)

        val request = server.takeRequest()
        assertEquals("POST", request.method)
        assertEquals("/api/v1/companion-offers/$offerId/accept", request.path)
        assertEquals("ANDROID", request.getHeader("X-Client-Type"))
        assertEquals("Bearer device-access-token", request.getHeader("Authorization"))
    }

    @Test
    fun acceptMapsClosedOffer409ToOfferClosedReason() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val offerId = UUID.fromString("11111111-1111-4111-8111-111111111111")
        server.enqueue(
            MockResponse()
                .setResponseCode(409)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    """{"error":{"code":"COMPANION_OFFER_CLOSED","message":"Closed","requestId":"req-1"}}""",
                ),
        )

        val repo = CompanionOfferRepository(createApi(), dispatcher)
        val result = repo.accept(offerId)

        assertTrue(result.isFailure)
        val err = result.exceptionOrNull() as CompanionOfferException
        assertEquals(CompanionOfferFailureReason.OFFER_CLOSED, err.reason)
    }

    @Test
    fun acceptMaps404And403ToNotFoundAndForbidden() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val offerId = UUID.fromString("11111111-1111-4111-8111-111111111111")
        server.enqueue(
            MockResponse()
                .setResponseCode(404)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    """{"error":{"code":"COMPANION_OFFER_NOT_FOUND","message":"Missing","requestId":"req-2"}}""",
                ),
        )
        server.enqueue(
            MockResponse()
                .setResponseCode(403)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    """{"error":{"code":"FORBIDDEN","message":"Forbidden","requestId":"req-3"}}""",
                ),
        )

        val repo = CompanionOfferRepository(createApi(), dispatcher)
        val r404 = repo.accept(offerId).exceptionOrNull() as CompanionOfferException
        val r403 = repo.accept(offerId).exceptionOrNull() as CompanionOfferException

        assertEquals(CompanionOfferFailureReason.OFFER_NOT_FOUND, r404.reason)
        assertEquals(CompanionOfferFailureReason.FORBIDDEN, r403.reason)
    }

    @Test
    fun acceptSupportsNullSessionIdAndMapsNetworkFailure() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val offerId = UUID.fromString("11111111-1111-4111-8111-111111111111")
        server.enqueue(
            MockResponse()
                .setResponseCode(201)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    """{"accessToken":"unbound-jwt","sessionId":null,"expiresAt":"2026-12-03T22:00:00Z"}""",
                ),
        )

        val repo = CompanionOfferRepository(createApi(), dispatcher)
        val claim = repo.accept(offerId).getOrThrow()
        assertEquals("unbound-jwt", claim.accessToken)
        assertNull(claim.sessionId)

        server.shutdown()
        val networkErr = repo.accept(offerId).exceptionOrNull() as CompanionOfferException
        assertEquals(CompanionOfferFailureReason.NETWORK, networkErr.reason)
    }
}
