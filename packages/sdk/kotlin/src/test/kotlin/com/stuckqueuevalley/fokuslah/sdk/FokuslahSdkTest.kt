package com.stuckqueuevalley.fokuslah.sdk

import com.stuckqueuevalley.fokuslah.sdk.api.HealthApi
import com.stuckqueuevalley.fokuslah.sdk.model.ErrorResponse
import com.stuckqueuevalley.fokuslah.sdk.infrastructure.Serializer
import kotlinx.coroutines.runBlocking
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith


class FokuslahSdkTest {
    @Test
    fun generatedHealthCallUsesSuppliedClientAndDecodesResponse() = runBlocking {
        // Intercept locally: no external request, database, credentials or emulator.
        val client = OkHttpClient.Builder().addInterceptor { chain ->
            assertEquals("https://fokuslah.invalid/api/v1/health/ready", chain.request().url.toString())
            Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1)
                .code(200).message("OK")
                .body("""{"status":"ok","addedLater":true}""".toResponseBody("application/json".toMediaType()))
                .build()
        }.build()
        val api = FokuslahSdk.create("https://fokuslah.invalid", client).create(HealthApi::class.java)
        val response = api.healthReady()
        assertEquals(200, response.code())
        assertEquals("ok", response.body()?.status?.value)
        Unit
    }

    @Test
    fun retainsStructuredErrorDetailsAndUnderstandsNewServerErrorCodes() {
        val json = Serializer.kotlinxSerializationJson
        val details = """{"nested":[true,1,null]}"""
        val parsed = json.decodeFromString<ErrorResponse>(
            """{"error":{"code":"A_FUTURE_CODE","message":"failure","requestId":"id","details":$details}}"""
        )
        assertEquals("unknown_default_open_api", parsed.error.code.value)
        assertEquals(json.parseToJsonElement(details), parsed.error.details)
    }

    @Test
    fun rejectsBaseUrlWithEmbeddedCredentialsOrApiPrefix() {
        val client = OkHttpClient()
        for (value in listOf("https://user@example.invalid", "https://example.invalid/api/v1/")) {
            assertFailsWith<IllegalArgumentException> { FokuslahSdk.create(value, client) }
        }
    }
}
