pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\.android.*")
                includeGroupByRegex("com\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        // Resolve the real-time SoundTouch wrapper from JitPack before Maven Central
        // so a Maven Central rate limit cannot mask this JitPack-only artifact.
        maven {
            url = uri("https://jitpack.io")
            content {
                includeGroup("com.github.neboyang")
                includeGroup("com.github.neboyang.VoiceChanger")
                includeGroup("com.github.davidliu")
            }
        }
        mavenCentral()
    }
}

rootProject.name = "KamweflexAndroid"
include(":app")
