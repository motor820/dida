plugins {
    id("com.android.application") version "8.11.0"
    id("org.jetbrains.kotlin.android") version "2.2.0"
}

val testPort = providers.gradleProperty("didaTestPort").orElse("18450").get().toInt()
require(testPort in 1024..65535)
val frontend = rootProject.layout.buildDirectory.dir("frontend")
val buildFrontend by tasks.registering(Exec::class) {
    workingDir(rootProject.projectDir.parentFile)
    environment("VITE_DIDA_ANDROID", "1")
    commandLine("npm", "run", "build", "--", "--outDir", frontend.get().asFile.absolutePath)
}

android {
    namespace = "net.aiking.dida"
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    compileSdk = 36

    defaultConfig {
        applicationId = "net.aiking.dida"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "0.1.2"
        buildConfigField("String", "API_ORIGIN", "\"https://dida.aiking.net:888\"")
    }
    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            buildConfigField("String", "API_ORIGIN", "\"http://127.0.0.1:$testPort\"")
        }
    }
    buildFeatures { buildConfig = true }
    sourceSets["main"].assets.srcDir(frontend)
}

tasks.named("preBuild") { dependsOn(buildFrontend) }

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}
