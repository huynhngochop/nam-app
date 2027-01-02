// Cầu nối JNI cho vn.namapp.editvideo.speech.WhisperBridge (Kotlin). Mọi hàm gọi từ luồng nền của module.
#include <jni.h>

#include <string>

#include "ev_whisper.h"

namespace {

struct JniProgress {
  JNIEnv* env;
  jobject listener;
  jmethodID method;
};

void call_progress(int percent, void* user) {
  JniProgress* p = (JniProgress*)user;
  if (!p || !p->listener || !p->method) return;
  p->env->CallVoidMethod(p->listener, p->method, (jint)percent);
  if (p->env->ExceptionCheck()) p->env->ExceptionClear();
}

std::string to_string(JNIEnv* env, jstring s) {
  if (!s) return std::string();
  const char* c = env->GetStringUTFChars(s, nullptr);
  std::string out = c ? c : "";
  if (c) env->ReleaseStringUTFChars(s, c);
  return out;
}

void throw_state(JNIEnv* env, const std::string& msg) {
  jclass cls = env->FindClass("java/lang/IllegalStateException");
  if (cls) env->ThrowNew(cls, msg.c_str());
}

}  // namespace

extern "C" {

JNIEXPORT jlong JNICALL Java_vn_namapp_editvideo_speech_WhisperBridge_nativeInit(JNIEnv* env, jclass, jstring path) {
  std::string err;
  std::string p = to_string(env, path);
  ev::Handle* h = ev::init(p.c_str(), err);
  if (!h) {
    throw_state(env, err);
    return 0;
  }
  return (jlong)(intptr_t)h;
}

JNIEXPORT jlong JNICALL Java_vn_namapp_editvideo_speech_WhisperBridge_nativeInitFd(JNIEnv* env, jclass, jint fd,
                                                                                   jlong offset, jlong length) {
  std::string err;
  ev::Handle* h = ev::init_fd((int)fd, (int64_t)offset, (int64_t)length, err);
  if (!h) {
    throw_state(env, err);
    return 0;
  }
  return (jlong)(intptr_t)h;
}

JNIEXPORT void JNICALL Java_vn_namapp_editvideo_speech_WhisperBridge_nativeRelease(JNIEnv*, jclass, jlong handle) {
  ev::release((ev::Handle*)(intptr_t)handle);
}

JNIEXPORT void JNICALL Java_vn_namapp_editvideo_speech_WhisperBridge_nativeCancel(JNIEnv*, jclass, jlong handle) {
  ev::cancel((ev::Handle*)(intptr_t)handle);
}

// Trả JSON dạng byte UTF-8 (chữ tiếng Việt có thể có ký tự 4 byte, NewStringUTF không nhận), null khi bị huỷ.
JNIEXPORT jbyteArray JNICALL Java_vn_namapp_editvideo_speech_WhisperBridge_nativeTranscribe(
    JNIEnv* env, jclass, jlong handle, jstring pcmPath, jstring language, jint threads, jint windowSec,
    jobject listener) {
  std::string path = to_string(env, pcmPath);
  std::string lang = to_string(env, language);
  JniProgress prog{env, listener, nullptr};
  if (listener) {
    jclass cls = env->GetObjectClass(listener);
    prog.method = env->GetMethodID(cls, "onProgress", "(I)V");
    if (env->ExceptionCheck()) {
      env->ExceptionClear();
      prog.method = nullptr;
    }
  }
  std::string json, err;
  ev::Result r = ev::transcribe_file((ev::Handle*)(intptr_t)handle, path.c_str(), lang.c_str(), (int)threads,
                                     (int)windowSec, call_progress, &prog, json, err);
  if (r == ev::CANCELLED) return nullptr;
  if (r != ev::OK) {
    throw_state(env, err.empty() ? "Nhận giọng thất bại" : err);
    return nullptr;
  }
  jbyteArray out = env->NewByteArray((jsize)json.size());
  if (!out) return nullptr;  // OutOfMemoryError đã được ném
  env->SetByteArrayRegion(out, 0, (jsize)json.size(), (const jbyte*)json.data());
  return out;
}

}  // extern "C"
