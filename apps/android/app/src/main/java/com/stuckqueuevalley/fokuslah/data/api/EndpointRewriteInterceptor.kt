package com.stuckqueuevalley.fokuslah.data.api

import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.data.local.EndpointConfigStorage
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.Response
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Rewrites outgoing Retrofit HTTP requests to the active API endpoint from
 * [EndpointConfigStorage] so switching servers takes effect immediately without
 * rebuilding the Hilt singleton Retrofit graph.
 */
@Singleton
class EndpointRewriteInterceptor(
    private val endpointConfigStorage: EndpointConfigStorage,
    retrofitBaseUrl: String,
) : Interceptor {

    @Inject
    constructor(endpointConfigStorage: EndpointConfigStorage) : this(
        endpointConfigStorage = endpointConfigStorage,
        retrofitBaseUrl = BuildConfig.API_URL,
    )

    private val basePrefixSegments: List<String> =
        retrofitBaseUrl.trim().trimEnd('/').toHttpUrlOrNull()
            ?.encodedPathSegments
            ?.filter { it.isNotEmpty() }
            .orEmpty()

    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val targetBase = endpointConfigStorage.currentApiUrl.toHttpUrlOrNull()
            ?: return chain.proceed(original)

        val rewrittenUrl = rewriteUrl(original.url, targetBase, basePrefixSegments)
        val updated = if (rewrittenUrl != original.url) {
            original.newBuilder().url(rewrittenUrl).build()
        } else {
            original
        }
        return chain.proceed(updated)
    }

    internal companion object {
        fun rewriteUrl(
            originalUrl: HttpUrl,
            targetBase: HttpUrl,
            originalBaseSegments: List<String>,
        ): HttpUrl {
            val origSegments = originalUrl.encodedPathSegments
            val hasTrailingSlash = origSegments.isNotEmpty() && origSegments.last().isEmpty()
            val nonEmptyOrig = origSegments.filter { it.isNotEmpty() }

            val relativeSegments = if (
                originalBaseSegments.isNotEmpty() &&
                nonEmptyOrig.size >= originalBaseSegments.size &&
                nonEmptyOrig.subList(0, originalBaseSegments.size) == originalBaseSegments
            ) {
                nonEmptyOrig.drop(originalBaseSegments.size)
            } else {
                nonEmptyOrig
            }

            val targetPrefix = targetBase.encodedPathSegments.filter { it.isNotEmpty() }
            val builder = originalUrl.newBuilder()
                .scheme(targetBase.scheme)
                .host(targetBase.host)
                .port(targetBase.port)
                .encodedPath("/")

            for (segment in targetPrefix) {
                builder.addEncodedPathSegment(segment)
            }
            for (segment in relativeSegments) {
                builder.addEncodedPathSegment(segment)
            }
            if (hasTrailingSlash && (targetPrefix.isNotEmpty() || relativeSegments.isNotEmpty())) {
                builder.addEncodedPathSegment("")
            }
            return builder.build()
        }
    }
}
