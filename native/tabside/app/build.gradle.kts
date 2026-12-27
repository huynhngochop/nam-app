plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "vn.namapp.tabside"
    compileSdk = 36

    defaultConfig {
        applicationId = "vn.namapp.tabside"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }


    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        }
        // Bản cài thử: giống hệt release, khác tên gói. Ký bằng khoá tạm do máy build tự tạo, repo công khai không chứa khoá nào.
        create("preview") {
            initWith(getByName("release"))
            applicationIdSuffix = ".preview"
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += "release"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // Không thư viện nào ngoài Kotlin: bỏ metadata thừa để APK nhỏ nhất.
    packaging.resources.excludes += setOf("META-INF/**", "kotlin/**", "**/*.kotlin_builtins", "DebugProbesKt.bin")
    dependenciesInfo.includeInApk = false

    lint {
        abortOnError = true
        // Quyền xem app đã dùng chỉ bật được trong cài đặt, lint luôn báo.
        disable += setOf("ProtectedPermissions", "OldTargetApi", "GradleDependency", "AndroidGradlePluginVersion")
    }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
}
