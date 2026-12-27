plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

fun secret(name: String): String = providers.environmentVariable(name).orNull.orEmpty()

// Mã quảng cáo thử công khai của Google: https://developers.google.com/admob/android/test-ads
val testApp = "ca-app-pub-3940256099942544~3347511713"
val testBanner = "ca-app-pub-3940256099942544/6300978111"
val testAdaptive = "ca-app-pub-3940256099942544/9214589741"

android {
    namespace = "vn.namapp.tabside"
    compileSdk = 36

    defaultConfig {
        applicationId = "vn.namapp.tabside"
        minSdk = 26
        targetSdk = 36
        // Bản phát hành lấy số lần chạy workflow, nên mỗi bản tải lên Google Play luôn có số lớn hơn bản trước.
        versionCode = providers.gradleProperty("tabsideBuild").orNull?.toInt() ?: 1
        versionName = "1.0.0"
        manifestPlaceholders["admobApp"] = testApp
    }

    signingConfigs {
        // Khoá tải lên Google Play, chỉ có trong GitHub Secrets. Xem .github/workflows/tabside-release.yml.
        create("upload") {
            val path = secret("TABSIDE_KEYSTORE")
            if (path.isNotEmpty()) {
                storeFile = file(path)
                storePassword = secret("TABSIDE_KEYSTORE_PASSWORD")
                keyAlias = secret("TABSIDE_KEY_ALIAS")
                keyPassword = secret("TABSIDE_KEY_PASSWORD").ifEmpty { secret("TABSIDE_KEYSTORE_PASSWORD") }
            }
        }
    }

    buildFeatures.buildConfig = true

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            if (secret("TABSIDE_KEYSTORE").isNotEmpty()) signingConfig = signingConfigs.getByName("upload")
            // Thiếu mã AdMob thật thì bản phát hành không hiện quảng cáo, không bao giờ hiện quảng cáo thử.
            buildConfigField("String", "AD_SIDEBAR", "\"${secret("TABSIDE_ADMOB_SIDEBAR")}\"")
            buildConfigField("String", "AD_SCREEN", "\"${secret("TABSIDE_ADMOB_SCREEN")}\"")
            buildConfigField("boolean", "REPORT", "false")
            manifestPlaceholders["admobApp"] = secret("TABSIDE_ADMOB_APP").ifEmpty { testApp }
        }
        // Bản cài thử: giống hệt release, khác tên gói. Ký bằng khoá tạm do máy build tự tạo, repo công khai không chứa khoá nào.
        create("preview") {
            initWith(getByName("release"))
            applicationIdSuffix = ".preview"
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += "release"
            buildConfigField("String", "AD_SIDEBAR", "\"$testBanner\"")
            buildConfigField("String", "AD_SCREEN", "\"$testAdaptive\"")
            buildConfigField("boolean", "REPORT", "true")
            manifestPlaceholders["admobApp"] = testApp
        }
    }

    // Chỉ giữ 10 ngôn ngữ của app, bỏ hàng chục ngôn ngữ đi kèm thư viện.
    androidResources.localeFilters += listOf("en", "vi", "es", "pt-rBR", "in", "hi", "ar", "fr", "de", "ja")

    // Người dùng đổi ngôn ngữ ngay trong app nên bản trên Google Play phải có đủ các ngôn ngữ.
    bundle.language.enableSplit = false

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging.resources.excludes += setOf("META-INF/**", "kotlin/**", "**/*.kotlin_builtins", "DebugProbesKt.bin", "**/*.properties")
    dependenciesInfo.includeInApk = false

    lint {
        abortOnError = true
        // Quyền xem app đã dùng chỉ bật được trong cài đặt, lint luôn báo.
        disable += setOf("ProtectedPermissions", "OldTargetApi", "GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion")
    }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

dependencies {
    // Quảng cáo và hỏi đồng ý: hai thư viện duy nhất, chiếm gần hết dung lượng APK.
    implementation("com.google.android.gms:play-services-ads:25.5.0")
    implementation("com.google.android.ump:user-messaging-platform:4.0.0")
    testImplementation("junit:junit:4.13.2")
}
