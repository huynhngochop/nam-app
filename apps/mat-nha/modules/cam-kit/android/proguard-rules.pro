# Media3 tìm một số extension không có trong app bằng reflection: bỏ cảnh báo, R8 tự lược phần không dùng.
-dontwarn androidx.media3.**
# Widget và service được hệ thống gọi theo tên lớp trong manifest.
-keep class vn.namapp.matnha.camkit.CamWidget { *; }
-keep class vn.namapp.matnha.camkit.HubService { *; }
