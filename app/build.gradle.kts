plugins {
    id("com.android.application")
}

android {
    namespace = "no.fanspill.shpongleland"
    compileSdk = 35

    defaultConfig {
        applicationId = "no.fanspill.shpongleland"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "1.1"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            // Signeres med feilsøkingsnøkkelen slik at APK-en kan installeres direkte.
            // Bytt til din egen nøkkel før du publiserer i Google Play.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.activity:activity:1.10.1")
    implementation("androidx.core:core:1.15.0")
    implementation("androidx.webkit:webkit:1.13.0")
}
