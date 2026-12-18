# JNI tìm hàm theo tên lớp và tên phương thức: giữ nguyên cầu nối và giao diện báo tiến độ.
-keep class vn.namapp.editvideo.speech.WhisperBridge { *; }
-keep interface vn.namapp.editvideo.speech.WhisperBridge$ProgressListener { *; }
-keep class * implements vn.namapp.editvideo.speech.WhisperBridge$ProgressListener { void onProgress(int); }
