package com.stuckqueuevalley.fokuslah.constants

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertTrue
import org.junit.Test

class LimitsGeneratedTest {
    @Test
    fun loadsLimitsGeneratedJsonFromGradleTestResources() {
        val stream = requireNotNull(
            javaClass.classLoader?.getResourceAsStream("limits.generated.json"),
        ) { "limits.generated.json must be packaged in Gradle unit test resources" }

        val limits = Json.parseToJsonElement(stream.bufferedReader().use { it.readText() }).jsonObject

        assertTrue(limits.isNotEmpty())
        assertTrue(limits["AUTH_ACCESS_TOKEN_SECONDS"]!!.jsonPrimitive.int > 0)
        assertTrue(limits["COMPANION_OFFER_TTL_SECONDS"]!!.jsonPrimitive.int > 0)
        assertTrue(limits["COMPANION_DISCONNECT_SECONDS"]!!.jsonPrimitive.int > 0)
    }
}
