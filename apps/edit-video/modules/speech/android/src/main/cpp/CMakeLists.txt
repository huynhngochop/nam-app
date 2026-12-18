# Thư viện native nhận giọng nói: whisper.cpp (MIT, bản 1.9.1, ggml 0.15.1) chỉ với backend CPU, cộng cầu nối JNI.
#
# Nguồn chép vào thư mục whisper/: whisper.cpp 1.9.1 (ggml 0.15.1) đúng như bản đi kèm gói npm nodejs-whisper 0.4.1
# (github.com/ggml-org/whisper.cpp không tải được trong môi trường dựng). Chỉ giữ file mà bản CPU cần: lõi ggml,
# backend CPU (chung + arch/arm), whisper.cpp. Bỏ ggml-opt.cpp (huấn luyện), mọi backend GPU, ví dụ, test, công cụ.
# Không sửa file nào của whisper.cpp; nâng bản thì chép đè cả thư mục rồi dịch thử.
#
# - arm64-v8a: hai bản. `evwhisper` cho mọi máy ARMv8 (NEON), `evwhisper_v82` cho máy ARMv8.2 trở lên (fp16 + dotprod,
#   nhanh hơn rõ với mô hình lượng tử). Kotlin đọc /proc/cpuinfo để chọn bản (WhisperBridge.kt).
# - armeabi-v7a: một bản NEON-VFPv4.
# - x86_64 (chỉ máy ảo của CI để mở thử màn hình): một bản generic.
#
# Ước lượng mỗi bản sau -O3, gc-sections, LTO, strip: khoảng 1,3–1,7 MB (.so không nén trong APK).
cmake_minimum_required(VERSION 3.18)
project(evspeech C CXX)

set(CMAKE_C_STANDARD 11)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(W ${CMAKE_CURRENT_SOURCE_DIR}/whisper)

set(EV_SOURCES
  ${W}/ggml/src/ggml.c
  ${W}/ggml/src/ggml.cpp
  ${W}/ggml/src/ggml-alloc.c
  ${W}/ggml/src/ggml-backend.cpp
  ${W}/ggml/src/ggml-backend-reg.cpp
  ${W}/ggml/src/ggml-backend-dl.cpp
  ${W}/ggml/src/ggml-backend-meta.cpp
  ${W}/ggml/src/ggml-quants.c
  ${W}/ggml/src/ggml-threading.cpp
  ${W}/ggml/src/gguf.cpp
  ${W}/ggml/src/ggml-cpu/ggml-cpu.c
  ${W}/ggml/src/ggml-cpu/ggml-cpu.cpp
  ${W}/ggml/src/ggml-cpu/quants.c
  ${W}/ggml/src/ggml-cpu/traits.cpp
  ${W}/ggml/src/ggml-cpu/repack.cpp
  ${W}/ggml/src/ggml-cpu/unary-ops.cpp
  ${W}/ggml/src/ggml-cpu/binary-ops.cpp
  ${W}/ggml/src/ggml-cpu/vec.cpp
  ${W}/ggml/src/ggml-cpu/ops.cpp
  ${W}/src/whisper.cpp
  ${CMAKE_CURRENT_SOURCE_DIR}/ev_whisper.cpp
  ${CMAKE_CURRENT_SOURCE_DIR}/ev_jni.cpp
)

set(EV_ARM_SOURCES
  ${W}/ggml/src/ggml-cpu/arch/arm/quants.c
  ${W}/ggml/src/ggml-cpu/arch/arm/repack.cpp
)

if(ANDROID)
  find_library(EV_LOG_LIB log)
else()
  # Chỉ để dịch thử trên máy tính (kiểm tra thiếu file, lỗi cú pháp): cần JDK cho jni.h.
  find_package(JNI REQUIRED)
endif()

function(ev_library name arch flags)
  if(arch STREQUAL "arm")
    add_library(${name} SHARED ${EV_SOURCES} ${EV_ARM_SOURCES})
  else()
    add_library(${name} SHARED ${EV_SOURCES})
    target_compile_definitions(${name} PRIVATE GGML_CPU_GENERIC)
  endif()

  target_include_directories(${name} PRIVATE
    ${W}/include
    ${W}/src
    ${W}/ggml/include
    ${W}/ggml/src
    ${W}/ggml/src/ggml-cpu
  )
  if(NOT ANDROID)
    target_include_directories(${name} PRIVATE ${JNI_INCLUDE_DIRS})
  endif()

  target_compile_definitions(${name} PRIVATE
    _GNU_SOURCE
    NDEBUG
    GGML_USE_CPU
    GGML_USE_CPU_REPACK
    GGML_SCHED_MAX_COPIES=4
    GGML_VERSION="0.15.1"
    GGML_COMMIT="vendored"
    WHISPER_VERSION="1.9.1"
  )
  target_compile_options(${name} PRIVATE
    -O3
    -pthread
    -fvisibility=hidden
    $<$<COMPILE_LANGUAGE:CXX>:-fvisibility-inlines-hidden>
    -ffunction-sections
    -fdata-sections
    -Wno-unused-function
    -Wno-unused-variable
    -Wno-unused-parameter
    ${flags}
  )
  target_link_options(${name} PRIVATE -Wl,--gc-sections -Wl,--exclude-libs,ALL)

  if(ANDROID)
    # Android 15 trở lên: thư viện phải canh trang 16 KB.
    target_link_options(${name} PRIVATE -Wl,-z,max-page-size=16384 -flto -Wl,-s)
    target_compile_options(${name} PRIVATE -flto)
    target_link_libraries(${name} ${EV_LOG_LIB} android m)
  else()
    target_link_libraries(${name} pthread m)
  endif()
endfunction()

if(ANDROID_ABI STREQUAL "arm64-v8a")
  ev_library(evwhisper "arm" "-march=armv8-a")
  ev_library(evwhisper_v82 "arm" "-march=armv8.2-a+fp16+dotprod")
elseif(ANDROID_ABI STREQUAL "armeabi-v7a")
  ev_library(evwhisper "arm" "-mfpu=neon-vfpv4")
else()
  ev_library(evwhisper "generic" "")
endif()
