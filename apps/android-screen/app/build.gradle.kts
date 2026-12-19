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
        versionCode = 3
        versionName = "2.1"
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
    implementation(platform("org.jetbrains.kotlin:kotlin-bom:1.9.24"))
    implementation("androidx.appcompat:appcompat:1.6.1")
    implementation("androidx.camera:camera-core:1.3.4")
    implementation("androidx.camera:camera-camera2:1.3.4")
    implementation("androidx.camera:camera-lifecycle:1.3.4")
    implementation("androidx.camera:camera-view:1.3.4")
    implementation("com.google.guava:listenablefuture:1.0")
    implementation("com.google.zxing:core:3.5.3")
}
