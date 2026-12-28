// Pilote XCUITest : lit des gestes dans un dossier partagé avec le Mac et les joue, sans attendre que l'app soit « au repos ».
#import <XCTest/XCTest.h>
#import <objc/runtime.h>
@interface Pilote : XCTestCase
@end
static void noop(id s, SEL c, BOOL a, BOOL b) {}
static void noop1(id s, SEL c, BOOL a) {}
@implementation Pilote
+ (void)setUp {
  Class k = NSClassFromString(@"XCUIApplicationProcess");
  Method m = class_getInstanceMethod(k, NSSelectorFromString(@"waitForQuiescenceIncludingAnimationsIdle:isPreEvent:"));
  if (m) method_setImplementation(m, (IMP)noop);
  m = class_getInstanceMethod(k, NSSelectorFromString(@"waitForQuiescenceIncludingAnimationsIdle:"));
  if (m) method_setImplementation(m, (IMP)noop1);
}
- (XCUIElement *)find:(NSDictionary *)c in:(XCUIApplication *)app {
  NSPredicate *p = c[@"id"] ? [NSPredicate predicateWithFormat:@"identifier == %@", c[@"id"]]
    : c[@"ph"] ? [NSPredicate predicateWithFormat:@"placeholderValue == %@", c[@"ph"]]
    : c[@"label"] ? [NSPredicate predicateWithFormat:@"label == %@", c[@"label"]]
    : [NSPredicate predicateWithFormat:@"label CONTAINS %@", c[@"contains"]];
  XCUIElementQuery *q = [[app descendantsMatchingType:XCUIElementTypeAny] matchingPredicate:p];
  return c[@"last"] ? [q elementBoundByIndex:q.count - 1] : q.firstMatch;
}
- (NSDictionary *)run:(NSDictionary *)c {
  XCUIApplication *app = [[XCUIApplication alloc] initWithBundleIdentifier:c[@"app"] ?: @"com.navisfield.debug"];
  XCUIApplication *sb = [[XCUIApplication alloc] initWithBundleIdentifier:@"com.apple.springboard"];
  NSString *op = c[@"op"];
  XCUICoordinate *o = [sb coordinateWithNormalizedOffset:CGVectorMake(0, 0)];
  XCUICoordinate *(^at)(NSString *, NSString *) = ^(NSString *x, NSString *y) { return [o coordinateWithOffset:CGVectorMake([c[x] doubleValue], [c[y] doubleValue])]; };
  if ([op isEqual:@"ping"]) return @{ @"ok": @YES };
  if ([op isEqual:@"find"]) {
    XCUIElement *e = [self find:c in:app];
    if (![e waitForExistenceWithTimeout:[c[@"timeout"] doubleValue]]) return @{ @"ok": @NO };
    CGRect f = e.frame;
    return @{ @"ok": @YES, @"x": @(f.origin.x), @"y": @(f.origin.y), @"w": @(f.size.width), @"h": @(f.size.height), @"label": e.label ?: @"", @"value": [NSString stringWithFormat:@"%@", e.value ?: @""] };
  }
  if ([op isEqual:@"tree"]) return @{ @"ok": @YES, @"tree": app.debugDescription ?: @"" };
  if ([op isEqual:@"tap"]) { [at(@"x", @"y") tap]; return @{ @"ok": @YES }; }
  if ([op isEqual:@"press"]) { [at(@"x", @"y") pressForDuration:[c[@"s"] doubleValue]]; return @{ @"ok": @YES }; }
  if ([op isEqual:@"drag"]) {
    [at(@"x", @"y") pressForDuration:0.05 thenDragToCoordinate:at(@"x2", @"y2") withVelocity:[c[@"v"] doubleValue] thenHoldForDuration:0.15];
    return @{ @"ok": @YES };
  }
  if ([op isEqual:@"type"]) { [app typeText:c[@"text"]]; return @{ @"ok": @YES }; }
  if ([op isEqual:@"pinch"]) { [[self find:c in:app] pinchWithScale:[c[@"scale"] doubleValue] velocity:[c[@"v"] doubleValue]]; return @{ @"ok": @YES }; }
  return @{ @"ok": @NO, @"err": @"op inconnue" };
}
- (void)testPilote {
  self.continueAfterFailure = YES;
  NSString *dir = NSProcessInfo.processInfo.environment[@"PILOTE_DIR"];
  NSFileManager *fm = NSFileManager.defaultManager;
  NSString *in = [dir stringByAppendingPathComponent:@"cmd.json"], *out = [dir stringByAppendingPathComponent:@"rep.json"];
  while (![fm fileExistsAtPath:[dir stringByAppendingPathComponent:@"stop"]]) {
    @autoreleasepool {
      NSData *d = [NSData dataWithContentsOfFile:in];
      if (!d) { [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.02]]; continue; }
      [fm removeItemAtPath:in error:nil];
      NSDictionary *c = [NSJSONSerialization JSONObjectWithData:d options:0 error:nil];
      NSMutableDictionary *r;
      @try { r = [[self run:c] mutableCopy]; } @catch (NSException *e) { r = [@{ @"ok": @NO, @"err": e.reason ?: @"" } mutableCopy]; }
      r[@"n"] = c[@"n"] ?: @0;
      [[NSJSONSerialization dataWithJSONObject:r options:0 error:nil] writeToFile:out atomically:YES];
    }
  }
}
@end
