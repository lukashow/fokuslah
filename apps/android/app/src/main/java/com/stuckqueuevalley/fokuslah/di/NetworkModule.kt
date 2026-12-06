package com.stuckqueuevalley.fokuslah.di

import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.data.api.AuthInterceptor
import com.stuckqueuevalley.fokuslah.data.api.EndpointRewriteInterceptor
import com.stuckqueuevalley.fokuslah.data.api.TokenAuthenticator
import com.stuckqueuevalley.fokuslah.data.local.EndpointConfigStorage
import com.stuckqueuevalley.fokuslah.sdk.FokuslahSdk
import com.stuckqueuevalley.fokuslah.sdk.api.AnalyticsApi
import com.stuckqueuevalley.fokuslah.sdk.api.AuthApi
import com.stuckqueuevalley.fokuslah.sdk.api.DevicesApi
import com.stuckqueuevalley.fokuslah.sdk.api.EnforcementApi
import com.stuckqueuevalley.fokuslah.sdk.api.FocusSessionsApi
import com.stuckqueuevalley.fokuslah.sdk.api.HabitsApi
import com.stuckqueuevalley.fokuslah.sdk.api.HydrationApi
import com.stuckqueuevalley.fokuslah.sdk.api.TasksApi
import com.stuckqueuevalley.fokuslah.sdk.api.UsersApi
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

    @Provides
    @Singleton
    fun provideUsersApi(retrofit: Retrofit): UsersApi =
        retrofit.create(UsersApi::class.java)

    @Provides
    @Singleton
    fun provideAnalyticsApi(retrofit: Retrofit): AnalyticsApi =
        retrofit.create(AnalyticsApi::class.java)

    @Provides
    @Singleton
    fun provideFocusSessionsApi(retrofit: Retrofit): FocusSessionsApi =
        retrofit.create(FocusSessionsApi::class.java)

    @Provides
    @Singleton
    fun provideTasksApi(retrofit: Retrofit): TasksApi =
        retrofit.create(TasksApi::class.java)

    @Provides
    @Singleton
    fun provideHabitsApi(retrofit: Retrofit): HabitsApi =
        retrofit.create(HabitsApi::class.java)

    @Provides
    @Singleton
    fun provideHydrationApi(retrofit: Retrofit): HydrationApi =
        retrofit.create(HydrationApi::class.java)
}
