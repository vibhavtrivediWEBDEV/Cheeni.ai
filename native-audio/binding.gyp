{
  "targets": [
    {
      "target_name": "native_audio_capture",
      "sources": [
        "src/native_audiocapture.mm"
      ],
      "include_dirs": [
        "<!(node -e \"require('node-addon-api').include\")"
      ],
      "libraries": [
        "-framework CoreAudio",
        "-framework AVFoundation",
        "-framework Foundation"
      ],
      "cflags!": ["-fno-exceptions"],
      "cflags": ["-ObjC++", "-std=c++17"],
      "xcode_settings": {
        "GCC_ENABLE_CPP_EXCEPTIONS": "YES",
        "MACOSX_DEPLOYMENT_TARGET": "14.2",
        "CLANG_CXX_LANGUAGE_STANDARD": "c++17",
        "GCC_PREPROCESSOR_DEFINITIONS": ["NAPI_DISABLE_CPP_EXCEPTIONS"]
      }
    }
  ]
}
