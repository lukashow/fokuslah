package com.stuckqueuevalley.fokuslah.sdk

import com.stuckqueuevalley.fokuslah.sdk.infrastructure.Serializer
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

/** Supply the trusted Fokuslah origin (no API prefix) and the app-owned auth client. */
object FokuslahSdk {
    @OptIn(ExperimentalSerializationApi::class)
    val json: Json by lazy {
        Json(Serializer.kotlinxSerializationJson) {
            explicitNulls = false
        }
    }

    fun create(baseUrl: String, http: OkHttpClient): Retrofit {
        val origin = baseUrl.toHttpUrl()
        require(origin.encodedPath == "/" && origin.query == null && origin.fragment == null &&
            origin.username.isEmpty() && origin.password.isEmpty()) { "Expected the Fokuslah origin" }
        val client = http.newBuilder().followRedirects(false).followSslRedirects(false).build()
        return Retrofit.Builder()
            .baseUrl(origin)
            .client(client)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
    }
}
