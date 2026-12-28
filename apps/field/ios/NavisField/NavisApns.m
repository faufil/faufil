// The APNs device token, for src/lib/notifications/apns-native.ts.
//
// iOS gives the token to the AppDelegate only (didRegisterForRemoteNotificationsWithDeviceToken).
// AppDelegate.swift posts it as an NSNotification and this module, which listens from its
// creation, hands it to JavaScript: `requestToken()` resolves with it, and every token after
// that is also sent as a `NavisApnsToken` event, because a token can change while the app runs.
// NSNotification rather than a direct call keeps Swift and Objective-C apart (no bridging header).
//
// A push arriving with the app in the foreground reaches AppDelegate's willPresent, which
// posts it here: while JavaScript listens, it goes out as a `NavisApnsMessage` event (the
// payload without `aps`) and the claim is marked, so iOS does not show it a second time.
// Taps stay with react-native-notify-kit, which turns them into its press event.
#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <UIKit/UIKit.h>

static NSString *const NavisApnsDidRegister = @"NavisApnsDidRegister";
static NSString *const NavisApnsDidFail = @"NavisApnsDidFail";
static NSString *const NavisApnsForegroundPush = @"NavisApnsForegroundPush";
static NSString *const NavisApnsTokenEvent = @"NavisApnsToken";
static NSString *const NavisApnsMessageEvent = @"NavisApnsMessage";

@interface NavisApns : RCTEventEmitter
@end

@implementation NavisApns {
  // Touched on the main queue only: methodQueue is main and AppDelegate posts on main.
  NSMutableArray<RCTPromiseResolveBlock> *_resolvers;
  NSMutableArray<RCTPromiseRejectBlock> *_rejecters;
  BOOL _hasListeners;
}

RCT_EXPORT_MODULE(NavisApns)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (dispatch_queue_t)methodQueue
{
  return dispatch_get_main_queue();
}

- (instancetype)init
{
  if ((self = [super init])) {
    _resolvers = [NSMutableArray new];
    _rejecters = [NSMutableArray new];
    NSNotificationCenter *center = [NSNotificationCenter defaultCenter];
    [center addObserver:self selector:@selector(didRegister:) name:NavisApnsDidRegister object:nil];
    [center addObserver:self selector:@selector(didFail:) name:NavisApnsDidFail object:nil];
    [center addObserver:self
               selector:@selector(foregroundPush:)
                   name:NavisApnsForegroundPush
                 object:nil];
  }
  return self;
}

- (void)dealloc
{
  [[NSNotificationCenter defaultCenter] removeObserver:self];
}

- (NSArray<NSString *> *)supportedEvents
{
  return @[ NavisApnsTokenEvent, NavisApnsMessageEvent ];
}

- (void)startObserving
{
  _hasListeners = YES;
}

- (void)stopObserving
{
  _hasListeners = NO;
}

// Asks iOS for the token. Works without the notification permission (the token only lets the
// server address the phone; whether an alert shows is the user's choice).
RCT_EXPORT_METHOD(requestToken : (RCTPromiseResolveBlock)resolve reject : (RCTPromiseRejectBlock)reject)
{
  [_resolvers addObject:resolve];
  [_rejecters addObject:reject];
  [[UIApplication sharedApplication] registerForRemoteNotifications];
}

- (void)didRegister:(NSNotification *)notification
{
  NSString *token = notification.userInfo[@"token"];
  if (token == nil) return;
  NSArray<RCTPromiseResolveBlock> *resolvers = [_resolvers copy];
  [_resolvers removeAllObjects];
  [_rejecters removeAllObjects];
  for (RCTPromiseResolveBlock resolve in resolvers) resolve(token);
  if (_hasListeners) [self sendEventWithName:NavisApnsTokenEvent body:token];
}

- (void)didFail:(NSNotification *)notification
{
  NSString *message = notification.userInfo[@"message"] ?: @"registerForRemoteNotifications failed";
  NSArray<RCTPromiseRejectBlock> *rejecters = [_rejecters copy];
  [_resolvers removeAllObjects];
  [_rejecters removeAllObjects];
  for (RCTPromiseRejectBlock reject in rejecters) reject(@"apns_register_failed", message, nil);
}

- (void)foregroundPush:(NSNotification *)notification
{
  if (!_hasListeners) return;
  NSMutableDictionary *payload = [notification.userInfo mutableCopy] ?: [NSMutableDictionary new];
  [payload removeObjectForKey:@"aps"];
  [self sendEventWithName:NavisApnsMessageEvent body:payload];
  if ([notification.object isKindOfClass:[NSMutableDictionary class]]) {
    [(NSMutableDictionary *)notification.object setObject:@YES forKey:@"taken"];
  }
}

@end
