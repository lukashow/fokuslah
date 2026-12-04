package com.stuckqueuevalley.fokuslah.data.local

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EndpointConfigStorageTest {

    @Test
    fun `defaults are returned and realtime follows custom api url`() {
        val store = InMemoryEndpointConfigStorage(
            defaultApiUrl = "https://fokuslah-api.lukas.how",
            defaultRealtimeUrl = "https://fokuslah-api.lukas.how",
            defaultWebAppUrl = "https://fokuslah.lukas.how",
            allowCleartextHttp = false,
        )

        assertFalse(store.config.value.isCustom)
        assertEquals("https://fokuslah-api.lukas.how", store.currentApiUrl)
        assertEquals("https://fokuslah-api.lukas.how", store.currentRealtimeUrl)
        assertEquals("https://fokuslah.lukas.how", store.currentWebAppUrl)

        val result = store.save(
            apiUrl = " https://staging-api.example.com/ ",
            webAppUrl = "https://staging.example.com///",
        )
        assertTrue(result is EndpointSaveResult.Saved)
        assertTrue((result as EndpointSaveResult.Saved).apiUrlChanged)
        assertTrue(store.config.value.isCustom)
        assertEquals("https://staging-api.example.com", store.currentApiUrl)
        assertEquals("https://staging-api.example.com", store.currentRealtimeUrl)
        assertEquals("https://staging.example.com", store.currentWebAppUrl)

        val apiChangedOnReset = store.resetToDefaults()
        assertTrue(apiChangedOnReset)
        assertFalse(store.config.value.isCustom)
        assertEquals("https://fokuslah-api.lukas.how", store.currentApiUrl)
        assertEquals("https://fokuslah.lukas.how", store.currentWebAppUrl)
    }

    @Test
    fun `release policy rejects cleartext http while debug allows it`() {
        val releaseStore = InMemoryEndpointConfigStorage(
            defaultApiUrl = "https://fokuslah-api.lukas.how",
            defaultRealtimeUrl = "https://fokuslah-api.lukas.how",
            defaultWebAppUrl = "https://fokuslah.lukas.how",
            allowCleartextHttp = false,
        )

        val releaseResult = releaseStore.save(
            apiUrl = "http://127.0.0.1:4000",
            webAppUrl = "https://fokuslah.lukas.how",
        )
        assertTrue(releaseResult is EndpointSaveResult.Invalid)
        val invalid = releaseResult as EndpointSaveResult.Invalid
        assertEquals(EndpointValidationError.HTTPS_REQUIRED, invalid.apiError)
        assertNull(invalid.webError)
        assertEquals("https://fokuslah-api.lukas.how", releaseStore.currentApiUrl)

        val debugStore = InMemoryEndpointConfigStorage(
            defaultApiUrl = "http://10.0.2.2:4000",
            defaultRealtimeUrl = "http://10.0.2.2:4000",
            defaultWebAppUrl = "http://10.0.2.2:3000",
            allowCleartextHttp = true,
        )
        val debugResult = debugStore.save(
            apiUrl = "http://192.168.1.50:4000/",
            webAppUrl = "http://192.168.1.50:3000/",
        )
        assertTrue(debugResult is EndpointSaveResult.Saved)
        assertEquals("http://192.168.1.50:4000", debugStore.currentApiUrl)
        assertEquals("http://192.168.1.50:4000", debugStore.currentRealtimeUrl)
        assertEquals("http://192.168.1.50:3000", debugStore.currentWebAppUrl)
    }

    @Test
    fun `invalid urls or query strings are rejected`() {
        val store = InMemoryEndpointConfigStorage(
            defaultApiUrl = "https://fokuslah-api.lukas.how",
            defaultRealtimeUrl = "https://fokuslah-api.lukas.how",
            defaultWebAppUrl = "https://fokuslah.lukas.how",
            allowCleartextHttp = true,
        )

        val badScheme = store.save("ftp://example.com", "https://example.com?foo=bar")
        assertTrue(badScheme is EndpointSaveResult.Invalid)
        val invalid = badScheme as EndpointSaveResult.Invalid
        assertEquals(EndpointValidationError.INVALID_URL, invalid.apiError)
        assertEquals(EndpointValidationError.INVALID_URL, invalid.webError)
    }

    @Test
    fun `updating only web url reports apiUrlChanged false`() {
        val store = InMemoryEndpointConfigStorage(
            defaultApiUrl = "https://fokuslah-api.lukas.how",
            defaultRealtimeUrl = "https://fokuslah-api.lukas.how",
            defaultWebAppUrl = "https://fokuslah.lukas.how",
            allowCleartextHttp = false,
        )

        val result = store.save(
            apiUrl = "https://fokuslah-api.lukas.how",
            webAppUrl = "https://preview.fokuslah.lukas.how",
        )
        assertEquals(EndpointSaveResult.Saved(apiUrlChanged = false), result)
        assertTrue(store.config.value.isCustom)
        assertEquals("https://preview.fokuslah.lukas.how", store.currentWebAppUrl)
    }

    @Test
    fun `disabled flag ignores custom endpoint overrides`() {
        val store = InMemoryEndpointConfigStorage(
            defaultApiUrl = "https://fokuslah-api.lukas.how",
            defaultRealtimeUrl = "https://fokuslah-api.lukas.how",
            defaultWebAppUrl = "https://fokuslah.lukas.how",
            allowCleartextHttp = false,
            isCustomEndpointsEnabled = false,
        )

        val result = store.save(
            apiUrl = "https://staging-api.example.com",
            webAppUrl = "https://staging.example.com",
        )
        assertEquals(EndpointSaveResult.Saved(apiUrlChanged = false), result)
        assertFalse(store.config.value.isCustom)
        assertEquals("https://fokuslah-api.lukas.how", store.currentApiUrl)
        assertEquals("https://fokuslah.lukas.how", store.currentWebAppUrl)
    }
}
