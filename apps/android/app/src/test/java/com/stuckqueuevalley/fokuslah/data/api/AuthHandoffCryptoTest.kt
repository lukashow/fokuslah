package com.stuckqueuevalley.fokuslah.data.api

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class AuthHandoffCryptoTest {
    @Test
    fun rfc7636S256VectorMatchesSpecification() {
        // RFC 7636 Appendix B test vector.
        val verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
        val expectedChallenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
        assertEquals(expectedChallenge, AuthHandoffCrypto.deriveCodeChallenge(verifier))
    }

    @Test
    fun buildsLocalizedHandoffUrl() {
        val url = AuthHandoffCrypto.buildHandoffUrl(
            webAppUrl = "https://fokuslah.lukas.how/",
            languageTag = "zh-CN",
            codeChallenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
            state = "abcdefghijklmnop123456",
        )
        assertEquals(
            "https://fokuslah.lukas.how/zh-CN/android-handoff?code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&state=abcdefghijklmnop123456",
            url,
        )
        assertEquals("ms", AuthHandoffCrypto.resolveWebLocale("ms-MY"))
        assertEquals("en", AuthHandoffCrypto.resolveWebLocale("en-GB"))
    }

    @Test
    fun parsesValidCallbackUriAndRejectsInvalidOnes() {
        val parsed = AuthHandoffCrypto.parseCallbackUri(
            "fokuslah://auth-callback?code=code_1234567890abcdef1234&state=state_1234567890abcd",
        )
        assertNotNull(parsed)
        assertEquals("code_1234567890abcdef1234", parsed!!.code)
        assertEquals("state_1234567890abcd", parsed.state)

        assertNull(AuthHandoffCrypto.parseCallbackUri("fokuslah://lockdown?code=12345678"))
        assertNull(AuthHandoffCrypto.parseCallbackUri("https://fokuslah.lukas.how/auth-callback?code=abc&state=def"))
        assertNull(AuthHandoffCrypto.parseCallbackUri("fokuslah://auth-callback?code=short&state=short"))
    }
}
