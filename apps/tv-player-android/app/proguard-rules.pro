# Keep Kotlinx Serialization models intact
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class ca.tymproduction.screen.model.**$$serializer { *; }
-keepclassmembers class ca.tymproduction.screen.model.** {
    *** Companion;
}
-keepclasseswithmembers class ca.tymproduction.screen.model.** {
    kotlinx.serialization.KSerializer serializer(...);
}
