-keep class com.kamweflex.app.** { *; }
-keepclassmembers class com.kamweflex.app.** { *; }
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
-dontwarn javax.annotation.**
-keepattributes Signature,*Annotation*,InnerClasses,EnclosingMethod
-keep class com.google.firebase.** { *; }
-keep class com.google.android.gms.auth.** { *; }

