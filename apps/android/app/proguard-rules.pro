# kotlinx.serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keepclasseswithmembers class kotlinx.serialization.json.** { kotlinx.serialization.KSerializer serializer(...); }
-keep,includedescriptorclasses class com.stuckqueuevalley.fokuslah.**$$serializer { *; }
-keepclassmembers class com.stuckqueuevalley.fokuslah.** { *** Companion; }
-keepclasseswithmembers class com.stuckqueuevalley.fokuslah.** { kotlinx.serialization.KSerializer serializer(...); }

# Retrofit
-keepattributes Signature, Exceptions
-keepclassmembers,allowshrinking,allowobfuscation interface * {
    @retrofit2.http.* <methods>;
}
-dontwarn javax.annotation.**
-dontwarn kotlin.Unit
-dontwarn retrofit2.KotlinExtensions
-dontwarn retrofit2.KotlinExtensions$*

# OkHttp
-dontwarn okhttp3.internal.platform.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**

# Socket.IO / Engine.IO
-keep class io.socket.** { *; }
-keep class io.engineio.** { *; }
-dontwarn io.socket.**
-dontwarn io.engineio.**

# MediaPipe Tasks Vision, Protobuf Lite & Google Flogger
# - MediaPipe builds calculator options via com.google.protobuf.Any and GeneratedMessageLite
#   reflective field lookup (MessageSchema.reflectField).
# - MediaPipe's Graph.<clinit> calls FluentLogger.forEnclosingClass(), which walks the
#   stack trace and reflectively loads Flogger's AndroidPlatform; R8 obfuscation/inlining
#   throws IllegalStateException ("no caller found on the stack").
-keep class com.google.mediapipe.** { *; }
-dontwarn com.google.mediapipe.**
-keep class com.google.protobuf.** { *; }
-keep class * extends com.google.protobuf.GeneratedMessageLite { *; }
-dontwarn com.google.protobuf.**
-keep class com.google.common.flogger.** { *; }
-dontwarn com.google.common.flogger.**
-keep class org.tensorflow.lite.** { *; }
-dontwarn org.tensorflow.lite.**

# ML Kit Barcode
-keep class com.google.mlkit.** { *; }
-dontwarn com.google.mlkit.**

# Tink (crypto for DataStore)
-keep class com.google.crypto.tink.** { *; }
-dontwarn com.google.crypto.tink.**

# Room
-keep class * extends androidx.room.RoomDatabase { *; }
-keep @androidx.room.Entity class * { *; }
-keep @androidx.room.Dao interface * { *; }

# Firebase Messaging
-keep class com.google.firebase.messaging.** { *; }

# WorkManager
-keep class * extends androidx.work.Worker
-keep class * extends androidx.work.ListenableWorker
