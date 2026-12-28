// Exports NavisPhoneMeasures.swift to React Native, with the same methods as the
// Android module. The Swift class carries the code; this file only declares its methods, so
// no bridging header is needed.
#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(NavisPhoneMeasures, NSObject)

RCT_EXTERN_METHOD(start : (NSDictionary *)config resolver : (RCTPromiseResolveBlock)resolve rejecter : (RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(stop : (RCTPromiseResolveBlock)resolve rejecter : (RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(setSoloOuting : (BOOL)active resolver : (RCTPromiseResolveBlock)resolve rejecter : (RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(read : (double)limit resolver : (RCTPromiseResolveBlock)resolve rejecter : (RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(confirm : (double)seq resolver : (RCTPromiseResolveBlock)resolve rejecter : (RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(clear : (RCTPromiseResolveBlock)resolve rejecter : (RCTPromiseRejectBlock)reject)

@end
