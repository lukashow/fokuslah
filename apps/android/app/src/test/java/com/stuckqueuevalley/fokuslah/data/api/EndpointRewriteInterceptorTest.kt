package com.stuckqueuevalley.fokuslah.data.api

import com.stuckqueuevalley.fokuslah.data.local.InMemoryEndpointConfigStorage
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Test

class EndpointRewriteInterceptorTest {

    @Test
    fun `rewrites scheme host port and preserves path prefix and query`() {
        val original = "https://fokuslah-api.lukas.how/api/v1/devices?limit=10".toHttpUrl()
        val targetBase = "http://192.168.1.42:4000/custom".toHttpUrl()

        val rewritten = EndpointRewriteInterceptor.rewriteUrl(
            originalUrl = original,
            targetBase = targetBase,
            originalBaseSegments = emptyList(),
        )

        assertEquals("http://192.168.1.42:4000/custom/api/v1/devices?limit=10", rewritten.toString())
    }

    @Test
    fun `switches live okhttp traffic to new server without rebuilding client`() {
        val serverA = MockWebServer()
        val serverB = MockWebServer()
        serverA.start()
        serverB.start()
        try {
            serverA.enqueue(MockResponse().setBody("from-a"))
            serverB.enqueue(MockResponse().setBody("from-b"))

            val baseA = serverA.url("/").toString().trimEnd('/')
            val baseB = serverB.url("/").toString().trimEnd('/')
            val store = InMemoryEndpointConfigStorage(
                defaultApiUrl = baseA,
                defaultRealtimeUrl = baseA,
                defaultWebAppUrl = "https://fokuslah.lukas.how",
                allowCleartextHttp = true,
            )

            val client = OkHttpClient.Builder()
                .addInterceptor(EndpointRewriteInterceptor(store, retrofitBaseUrl = baseA))
                .build()

            val firstBody = client.newCall(
                Request.Builder().url("$baseA/api/v1/health/ready?probe=1").build(),
            ).execute().use { it.body?.string() }
            assertEquals("from-a", firstBody)
            assertEquals("/api/v1/health/ready?probe=1", serverA.takeRequest().path)

            store.save(apiUrl = baseB, webAppUrl = "https://staging.example.com")

            val secondBody = client.newCall(
                Request.Builder().url("$baseA/api/v1/health/ready?probe=2").build(),
            ).execute().use { it.body?.string() }
            assertEquals("from-b", secondBody)
            assertEquals("/api/v1/health/ready?probe=2", serverB.takeRequest().path)
        } finally {
            serverA.shutdown()
            serverB.shutdown()
        }
    }
}
