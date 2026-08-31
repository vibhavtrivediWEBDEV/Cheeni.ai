#include <napi.h>
#include <Foundation/Foundation.h>
#include "../AudioCaptureBridge.swift"

// Swift bridge wrapper
@interface AudioCaptureWrapper : NSObject
- (bool)startCapture:(NSArray<NSString *> *)processNames;
- (void)stopCapture;
- (void)setAudioBufferCallback:(void(^)(NSData *))callback;
@end

@interface AudioCaptureWrapper ()
@property (nonatomic, strong) AudioCaptureBridge *bridge;
@end

@implementation AudioCaptureWrapper
- (instancetype)init {
    self = [super init];
    if (self) {
        self.bridge = [[AudioCaptureBridge alloc] init];
    }
    return self;
}

- (bool)startCapture:(NSArray<NSString *> *)processNames {
    return [self.bridge startCapture:processNames];
}

- (void)stopCapture {
    [self.bridge stopCapture];
}

- (void)setAudioBufferCallback:(void(^)(NSData *))callback {
    [self.bridge setAudioBufferCallback:callback];
}
@end

// Node.js addon class
class NativeAudioCapture : public Napi::ObjectWrap<NativeAudioCapture> {
public:
    static Napi::Object Init(Napi::Env env, Napi::Object exports) {
        Napi::HandleScope scope(env);

        Napi::Function func = DefineClass(env, "NativeAudioCapture", {
            InstanceMethod("startCapture", &NativeAudioCapture::StartCapture),
            InstanceMethod("stopCapture", &NativeAudioCapture::StopCapture),
        });

        exports.Set("NativeAudioCapture", func);
        return exports;
    }

    NativeAudioCapture(const Napi::CallbackInfo& info) : Napi::ObjectWrap<NativeAudioCapture>(info) {
        wrapper_ = [[AudioCaptureWrapper alloc] init];
    }

    ~NativeAudioCapture() {
        if (wrapper_) {
            [wrapper_ release];
        }
    }

private:
    AudioCaptureWrapper *wrapper_;
    Napi::FunctionReference audioBufferCallback_;

    Napi::Value StartCapture(const Napi::CallbackInfo& info) {
        Napi::Env env = info.Env();

        if (info.Length() < 2) {
            Napi::TypeError::New(env, "Expected 2 arguments: processNames array and callback")
                .ThrowAsJavaScriptException();
            return env.Null();
        }

        if (!info[0].IsArray()) {
            Napi::TypeError::New(env, "First argument must be an array of process names")
                .ThrowAsJavaScriptException();
            return env.Null();
        }

        if (!info[1].IsFunction()) {
            Napi::TypeError::New(env, "Second argument must be a callback function")
                .ThrowAsJavaScriptException();
            return env.Null();
        }

        // Get process names
        Napi::Array processNames = info[0].As<Napi::Array>();
        NSMutableArray<NSString *> *nsProcessNames = [NSMutableArray array];
        
        for (uint32_t i = 0; i < processNames.Length(); i++) {
            Napi::Value val = processNames[i];
            if (val.IsString()) {
                std::string str = val.As<Napi::String>();
                [nsProcessNames addObject:[NSString stringWithUTF8String:str.c_str()]];
            }
        }

        // Store callback
        audioBufferCallback_ = Napi::Persistent(info[1].As<Napi::Function>());

        // Set up audio buffer callback
        [wrapper_ setAudioBufferCallback:^(NSData *audioData) {
            // Convert NSData to Node.js Buffer
            const uint8_t *bytes = (const uint8_t *)[audioData bytes];
            size_t length = [audioData length];
            
            Napi::Buffer<uint8_t> buffer = Napi::Buffer<uint8_t>::Copy(env, bytes, length);
            
            // Call JavaScript callback
            audioBufferCallback_.Call({buffer});
        }];

        // Start capture
        bool success = [wrapper_ startCapture:nsProcessNames];
        
        return Napi::Boolean::New(env, success);
    }

    Napi::Value StopCapture(const Napi::CallbackInfo& info) {
        Napi::Env env = info.Env();

        [wrapper_ stopCapture];
        
        return env.Undefined();
    }
};

NODE_API_MODULE(native_audio_capture, NativeAudioCapture::Init)
