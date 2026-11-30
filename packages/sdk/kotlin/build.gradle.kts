import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    `java-library`
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.openapi.generator)
}

group = "com.stuckqueuevalley.fokuslah"
version = "0.1.0"

val sdkPackage = "com.stuckqueuevalley.fokuslah.sdk"
val generated = layout.buildDirectory.dir("generated/openapi")

openApiGenerate {
    inputSpec.set(layout.projectDirectory.file("../../contracts/openapi.json").asFile.absolutePath)
    outputDir.set(generated)
    cleanupOutput.set(true)
    generatorName.set("kotlin")
    library.set("jvm-retrofit2")
    packageName.set(sdkPackage)
    apiPackage.set("$sdkPackage.api")
    modelPackage.set("$sdkPackage.model")
    configOptions.set(mapOf(
        "serializationLibrary" to "kotlinx_serialization",
        "useCoroutines" to "true",
        "enumUnknownDefaultCase" to "true",
        "hideGenerationTimestamp" to "true",
    ))
    // Keep Retrofit interfaces, models and serialization helpers; not the template's
    // generic ApiClient, which would install a BODY logging interceptor by default.
    ignoreFileOverride.set(layout.projectDirectory.file("openapi-ignore.txt").asFile.absolutePath)
    globalProperties.set(mapOf(
        "apis" to "", "models" to "", "supportingFiles" to "",
        "apiDocs" to "false", "modelDocs" to "false", "apiTests" to "false", "modelTests" to "false",
    ))
    importMappings.set(mapOf("JsonElement" to "kotlinx.serialization.json.JsonElement"))
    typeMappings.set(mapOf("AnyType" to "JsonElement"))
}

java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}
kotlin {
    compilerOptions { jvmTarget.set(JvmTarget.JVM_17) }
    sourceSets.main { kotlin.srcDir(generated.map { it.dir("src/main/kotlin") }) }
}
tasks.compileKotlin { dependsOn(tasks.openApiGenerate) }

dependencies {
    api(libs.retrofit.asProvider())
    api(libs.okhttp)
    api(libs.serialization.json)
    implementation(libs.retrofit.json)
    implementation(libs.coroutines)
    testImplementation(kotlin("test-junit"))
}
