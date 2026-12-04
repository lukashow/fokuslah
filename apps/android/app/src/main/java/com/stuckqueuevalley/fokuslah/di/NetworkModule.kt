package com.stuckqueuevalley.fokuslah.di

import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.data.api.AuthInterceptor
import com.stuckqueuevalley.fokuslah.data.api.EndpointRewriteInterceptor
import com.stuckqueuevalley.fokuslah.data.api.TokenAuthenticator
import com.stuckqueuevalley.fokuslah.data.local.EndpointConfigStorage
import com.stuckqueuevalley.fokuslah.sdk.FokuslahSdk
import com.stuckqueuevalley.fokuslah.sdk.api.AuthApi
import com.stuckqueuevalley.fokuslah.sdk.api.DevicesApi
import com.stuckqueuevalley.fokuslah.sdk.api.EnforcementApi
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import java.util.UUID
import javax.inject.Named
import javax.inject.Qualifier
import javax.inject.Singleton

@Qualifier
@Retention(AnnotationRetention.BINARY)
annotation class UnauthenticatedAuthApi

@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {

    @Provides
    @Named("apiBaseUrl")
    fun provideApiBaseUrl(endpointConfigStorage: EndpointConfigStorage): String =
        endpointConfigStorage.currentApiUrl

    @Provides
    @Singleton
    @UnauthenticatedAuthApi
    fun provideUnauthenticatedAuthApi(
        endpointRewriteInterceptor: EndpointRewriteInterceptor,
    ): AuthApi {
        val client = OkHttpClient.Builder()
            .addInterceptor(endpointRewriteInterceptor)
            .addInterceptor { chain ->
                val request = chain.request().newBuilder()
                    .header("X-Client-Type", "ANDROID")
                    .header("X-Request-Id", UUID.randomUUID().toString())
                    .build()
                chain.proceed(request)
            }
            .build()
        return FokuslahSdk.create(BuildConfig.API_URL, client).create(AuthApi::class.java)
    }

    @Provides
    @Singleton
    fun provideOkHttpClient(
        endpointRewriteInterceptor: EndpointRewriteInterceptor,
        authInterceptor: AuthInterceptor,
        tokenAuthenticator: TokenAuthenticator,
    ): OkHttpClient =
        OkHttpClient.Builder()
            .addInterceptor(endpointRewriteInterceptor)
            .addInterceptor(authInterceptor)
            .authenticator(tokenAuthenticator)
            .build()

    @Provides
    @Singleton
    fun provideRetrofit(client: OkHttpClient): Retrofit =
        FokuslahSdk.create(BuildConfig.API_URL, client)

    @Provides
    @Singleton
    fun provideAuthApi(retrofit: Retrofit): AuthApi =
        retrofit.create(AuthApi::class.java)

    @Provides
    @Singleton
    fun provideDevicesApi(retrofit: Retrofit): DevicesApi =
        retrofit.create(DevicesApi::class.java)

    @Provides
    @Singleton
    fun provideEnforcementApi(retrofit: Retrofit): EnforcementApi =
        retrofit.create(EnforcementApi::class.java)
}
