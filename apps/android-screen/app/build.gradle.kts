plugins {
    id("com.android.application")
}

android {
    namespace = "ph.photobooth.screen"
    compileSdk = 34

    defaultConfig {
        applicationId = "ph.photobooth.screen"
        minSdk = 24
        targetSdk = 34
        versionCode = 2
        versionName = "2.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.valueOf("VERSION_17")
        targetCompatibility = JavaVersion.valueOf("VERSION_17")
    }
}

dependencies {
    // Offline QR code scanner — works without Google Play Services on any Android phone or tablet.
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")
}
