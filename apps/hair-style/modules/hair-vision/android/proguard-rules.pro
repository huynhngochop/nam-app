# MediaPipe gọi lớp Java từ JNI và đọc proto bằng reflection: giữ nguyên gói, bỏ cảnh báo lớp chỉ dùng lúc biên dịch.
-keep class com.google.mediapipe.** { *; }
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite { <fields>; }
-dontwarn com.google.mediapipe.**
-dontwarn com.google.auto.value.**
-dontwarn autovalue.shaded.**
-dontwarn javax.lang.model.**
-dontwarn com.google.errorprone.annotations.**
-dontwarn org.checkerframework.**
