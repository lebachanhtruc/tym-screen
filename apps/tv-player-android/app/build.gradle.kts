import java.util.Properties
import org.gradle.api.GradleException

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.serialization")
}

val keystorePropsFile = rootProject.file("../../keystore/keystore.properties")
val keystoreProps = Properties().apply {
    if (keystorePropsFile.exists()) {
        keystorePropsFile.inputStream().use { load(it) }
    }
}

android {
    namespace = "ca.tymproduction.screen"
    compileSdk = 34

    defaultConfig {
        applicationId = "ca.tymproduction.screen"
        minSdk = 24
        targetSdk = 34
        versionCode = 9
        versionName = "1.10.0"

        // Default server URL (can be changed on TV via remote menu / D-pad center long-press)
        buildConfigField("String", "DEFAULT_SERVER_URL", "\"https://tym-screen.vercel.app\"")
    }

    signingConfigs {
        create("release") {
            val ksPath = System.getenv("TYM_KEYSTORE_PATH")
                ?: keystoreProps.getProperty("storeFile")
            val ksPass = System.getenv("TYM_KEYSTORE_PASSWORD")
                ?: keystoreProps.getProperty("storePassword")
            val alias = System.getenv("TYM_KEY_ALIAS")
                ?: keystoreProps.getProperty("keyAlias")
            val keyPass = System.getenv("TYM_KEY_PASSWORD")
                ?: keystoreProps.getProperty("keyPassword")
            if (!ksPath.isNullOrBlank() && !ksPass.isNullOrBlank() && !alias.isNullOrBlank() && !keyPass.isNullOrBlank()) {
                storeFile = rootProject.file(ksPath)
                storePassword = ksPass
                keyAlias = alias
                keyPassword = keyPass
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            // Fail-fast: NEVER fall back to the debug keystore for release APKs.
            // A mismatched signature breaks in-place OTA upgrades on deployed store TVs.
            signingConfig = signingConfigs.getByName("release")
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
        isCoreLibraryDesugaringEnabled = true
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.2")

    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.6")

    // Jetpack Media3 ExoPlayer (Hardware-accelerated 1080p loop on TCL Fire TV / Android TV)
    implementation("androidx.media3:media3-exoplayer:1.4.1")
    implementation("androidx.media3:media3-common:1.4.1")

    // Image loading (for cached local JPEG/PNG/WebP posters)
    implementation("io.coil-kt:coil:2.7.0")

    // Networking & JSON serialization
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")

    // Offline local QR code matrix renderer (zero external API required)
    implementation("com.google.zxing:core:3.5.3")

    // Unit testing
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.jetbrains.kotlin:kotlin-test:2.0.21")
}

// Fail-fast guard: abort immediately if any Release build task runs without the permanent release keystore.
gradle.taskGraph.whenReady {
    val buildingRelease = allTasks.any { task ->
        val name = task.name
        name.contains("Release") &&
            (name.startsWith("assemble") ||
                name.startsWith("bundle") ||
                name.startsWith("package") ||
                name.startsWith("validateSigning"))
    }
    if (buildingRelease) {
        val relSigning = android.signingConfigs.getByName("release")
        val ksFile = relSigning.storeFile
        val missingCreds =
            relSigning.storePassword.isNullOrBlank() ||
                relSigning.keyAlias.isNullOrBlank() ||
                relSigning.keyPassword.isNullOrBlank()
        if (ksFile == null || !ksFile.exists() || missingCreds) {
            throw GradleException(
                """
                |❌ BLOCKED: Release APK signing keystore is missing or incomplete!
                |   Expected keystore/keystore.properties (or TYM_KEYSTORE_* env vars) pointing to tym-screen-release.jks.
                |   Fallback to the Android debug keystore is permanently disabled so deployed TVs never receive
                |   an incompatible signature that breaks OTA updates.
                """.trimMargin()
            )
        }
    }
}

// Automated pre-release APK verification (certificate fingerprint + packageId + permissions + SHA-256)
tasks.register<Exec>("verifyReleaseApk") {
    group = "verification"
    description = "Verify release APK signature matches pinned TYM Production release cert and print SHA-256."
    workingDir = rootProject.file("../..")
    commandLine(
        "bash",
        "scripts/verify-apk-release.sh",
        "apps/tv-player-android/app/build/outputs/apk/release/app-release.apk"
    )
}

tasks.matching { it.name == "assembleRelease" }.configureEach {
    finalizedBy("verifyReleaseApk")
}
