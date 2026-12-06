import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.hilt)
    alias(libs.plugins.ksp)
}

if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

android {
    namespace = "com.stuckqueuevalley.fokuslah"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.stuckqueuevalley.fokuslah"
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("VERSION_CODE")
            ?: project.findProperty("VERSION_CODE") as String?)
            ?.toIntOrNull() ?: 1
        versionName = (System.getenv("VERSION_NAME")
            ?: project.findProperty("VERSION_NAME") as String?)
            ?.takeIf { it.isNotBlank() } ?: "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        // Optional local signing properties, never committed (git-ignored).
        // Copy keystore.properties.example and point it at your keystore.
        val keystoreProperties = Properties().apply {
            val propsFile = rootProject.file("keystore.properties")
            if (propsFile.isFile) propsFile.inputStream().use { load(it) }
        }
        val keystorePath = (System.getenv("ANDROID_KEYSTORE_FILE")
            ?: (keystoreProperties["RELEASE_KEYSTORE_FILE"] as String?)
            ?: (project.findProperty("RELEASE_KEYSTORE_FILE") as String?))
            ?.takeIf { it.isNotBlank() }
        if (keystorePath != null) {
            create("release") {
                // Relative paths resolve against the android root, not the app module.
                storeFile = rootProject.file(keystorePath)
                storePassword = (System.getenv("ANDROID_KEYSTORE_PASSWORD")
                    ?: (keystoreProperties["RELEASE_KEYSTORE_PASSWORD"] as String?)
                    ?: (project.findProperty("RELEASE_KEYSTORE_PASSWORD") as String?))
                    ?.takeIf { it.isNotBlank() }
                keyAlias = (System.getenv("ANDROID_KEY_ALIAS")
                    ?: (keystoreProperties["RELEASE_KEY_ALIAS"] as String?)
                    ?: (project.findProperty("RELEASE_KEY_ALIAS") as String?))
                    ?.takeIf { it.isNotBlank() }
                keyPassword = (System.getenv("ANDROID_KEY_PASSWORD")
                    ?: (keystoreProperties["RELEASE_KEY_PASSWORD"] as String?)
                    ?: (project.findProperty("RELEASE_KEY_PASSWORD") as String?))
                    ?.takeIf { it.isNotBlank() }
            }
        }
    }

    buildTypes {
        debug {
            val apiUrl = (System.getenv("ANDROID_API_URL")
                ?: project.findProperty("FOKUSLAH_API_URL") as String?) ?: "http://10.0.2.2:4000"
            val realtimeUrl = (System.getenv("ANDROID_REALTIME_URL")
                ?: project.findProperty("FOKUSLAH_REALTIME_URL") as String?) ?: apiUrl
            val webAppUrl = (System.getenv("ANDROID_WEB_APP_URL")
                ?: project.findProperty("FOKUSLAH_WEB_APP_URL") as String?) ?: "http://10.0.2.2:3000"
            buildConfigField("String", "API_URL", "\"$apiUrl\"")
            buildConfigField("String", "REALTIME_URL", "\"$realtimeUrl\"")
            buildConfigField("String", "WEB_APP_URL", "\"$webAppUrl\"")
            buildConfigField("boolean", "ENABLE_CUSTOM_ENDPOINTS", "true")
            manifestPlaceholders["USE_CLEARTEXT_TRAFFIC"] = "true"
        }
        release {
            val apiUrl = (System.getenv("ANDROID_API_URL")
                ?: System.getenv("FOKUSLAH_API_URL")
                ?: project.findProperty("FOKUSLAH_API_URL") as String?)
                ?.takeIf { it.isNotBlank() } ?: "https://fokuslah-api.lukas.how"
            val realtimeUrl = (System.getenv("ANDROID_REALTIME_URL")
                ?: System.getenv("FOKUSLAH_REALTIME_URL")
                ?: project.findProperty("FOKUSLAH_REALTIME_URL") as String?)
                ?.takeIf { it.isNotBlank() } ?: apiUrl
            val webAppUrl = (System.getenv("ANDROID_WEB_APP_URL")
                ?: System.getenv("FOKUSLAH_WEB_APP_URL")
                ?: project.findProperty("FOKUSLAH_WEB_APP_URL") as String?)
                ?.takeIf { it.isNotBlank() } ?: "https://fokuslah.lukas.how"
            // Flip default to false (or set FOKUSLAH_ENABLE_CUSTOM_ENDPOINTS=false) before Play Store release.
            val enableCustomEndpoints = (System.getenv("FOKUSLAH_ENABLE_CUSTOM_ENDPOINTS")
                ?: project.findProperty("FOKUSLAH_ENABLE_CUSTOM_ENDPOINTS") as String?)
                ?.toBooleanStrictOrNull() ?: true
            buildConfigField("String", "API_URL", "\"$apiUrl\"")
            buildConfigField("String", "REALTIME_URL", "\"$realtimeUrl\"")
            buildConfigField("String", "WEB_APP_URL", "\"$webAppUrl\"")
            buildConfigField("boolean", "ENABLE_CUSTOM_ENDPOINTS", enableCustomEndpoints.toString())
            manifestPlaceholders["USE_CLEARTEXT_TRAFFIC"] = "false"
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
    }

    flavorDimensions += "distribution"
    productFlavors {
        create("standard") {
            dimension = "distribution"
            buildConfigField("boolean", "ENABLE_APP_BLOCKING", "false")
            buildConfigField("String", "EDITION", "\"STANDARD\"")
        }
        create("full") {
            dimension = "distribution"
            isDefault = true
            buildConfigField("boolean", "ENABLE_APP_BLOCKING", "true")
            buildConfigField("String", "EDITION", "\"FULL\"")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    androidResources {
        noCompress += listOf("task", "tflite")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    @Suppress("UnstableApiUsage")
    testOptions {
        unitTests.isIncludeAndroidResources = true
    }

    sourceSets {
        getByName("test") {
            resources.directories.add(
                layout.buildDirectory.asFile.get().resolve("generated/sharedTestResources").path,
            )
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

val syncSharedTestResources = tasks.register<Sync>("syncSharedTestResources") {
    from(rootProject.file("../../packages/shared/src/constants/limits.generated.json"))
    from(rootProject.file("../../packages/shared/src/domain/__fixtures__")) {
        include("*.json")
    }
    into(layout.buildDirectory.dir("generated/sharedTestResources"))
}

tasks.matching {
    it.name.endsWith("UnitTestJavaRes") || it.name.endsWith("UnitTestJavaResource")
}.configureEach {
    dependsOn(syncSharedTestResources)
}

// Keep aggregate/default aliases so CI (:app:testDebugUnitTest) and root pnpm scripts (:app:installDebug)
// continue to work transparently alongside explicit flavor tasks (standard / full).
tasks.register("testDebugUnitTest") {
    group = "verification"
    description = "Runs JVM unit tests for both standardDebug and fullDebug flavors."
    dependsOn("testStandardDebugUnitTest", "testFullDebugUnitTest")
}

tasks.register("installDebug") {
    group = "install"
    description = "Installs the default fullDebug flavor."
    dependsOn("installFullDebug")
}

dependencies {
    implementation("com.stuckqueuevalley.fokuslah:sdk")

    implementation(libs.core.ktx)
    implementation(libs.coroutines.android)
    implementation(libs.coroutines.play.services)

    // Compose
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.material3)
    implementation(libs.compose.runtime)
    implementation(libs.compose.ui.tooling.preview)
    debugImplementation(libs.compose.ui.tooling)
    implementation(libs.activity.compose)
    implementation(libs.lifecycle.runtime.compose)
    implementation(libs.lifecycle.service)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.navigation.compose)

    // CameraX, MediaPipe Tasks Vision (ADR 0022), and ML Kit Barcode (lockdown QR)
    implementation(libs.camerax.core)
    implementation(libs.camerax.camera2)
    implementation(libs.camerax.lifecycle)
    implementation(libs.camerax.view)
    implementation(libs.mediapipe.vision)
    implementation(libs.mlkit.barcode)

    // Hilt & WorkManager
    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    implementation(libs.hilt.navigation.compose)
    implementation(libs.hilt.work)
    ksp(libs.androidx.hilt.compiler)
    implementation(libs.work.runtime)

    // Network & Realtime
    implementation(libs.okhttp)
    implementation(libs.serialization.json)
    implementation(libs.socketio) {
        exclude(group = "org.json", module = "json")
    }

    // Local storage (DataStore, Tink AEAD, Room intercept queue)
    implementation(libs.datastore)
    implementation(libs.tink)
    implementation(libs.room.runtime)
    implementation(libs.room.ktx)
    ksp(libs.room.compiler)

    // Firebase
    implementation(platform(libs.firebase.bom.lib))
    implementation(libs.firebase.messaging)

    // Test
    testImplementation(libs.junit)
    testImplementation(libs.coroutines.test)
    testImplementation(libs.mockwebserver)
    testImplementation(libs.turbine)
    androidTestImplementation(libs.test.ext.junit)
    androidTestImplementation(libs.test.espresso)
    androidTestImplementation(libs.test.uiautomator)
    androidTestImplementation(platform(libs.compose.bom))
    androidTestImplementation(libs.compose.ui.test.junit4)
    debugImplementation(libs.compose.ui.test.manifest)
}
