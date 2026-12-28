// Marque des touches, chargée au lancement par DYLD_INSERT_LIBRARIES : ni le code ni le build de l'app ne changent.
#import <UIKit/UIKit.h>
#import <objc/runtime.h>
static NSMapTable<UITouch *, UIView *> *marks;
@interface NVMarkWindow : UIWindow
@end
@implementation NVMarkWindow
- (UIView *)hitTest:(CGPoint)p withEvent:(UIEvent *)e { return nil; }
- (BOOL)canBecomeKeyWindow { return NO; }
@end
static NVMarkWindow *overlay;
@implementation UIWindow (NVMark)
- (void)nv_sendEvent:(UIEvent *)event {
  if (event.type == UIEventTypeTouches && ![self isKindOfClass:NVMarkWindow.class] && self.windowScene) {
    if (!overlay || overlay.windowScene != self.windowScene) {
      overlay = [[NVMarkWindow alloc] initWithWindowScene:self.windowScene];
      overlay.windowLevel = 100000; overlay.userInteractionEnabled = NO; overlay.backgroundColor = UIColor.clearColor;
      overlay.accessibilityElementsHidden = YES; overlay.hidden = NO;
    }
    for (UITouch *t in event.allTouches) {
      CGPoint p = [self convertPoint:[t locationInView:self] toWindow:nil];
      UIView *v = [marks objectForKey:t];
      if (t.phase == UITouchPhaseBegan && !v) {
        v = [[UIView alloc] initWithFrame:CGRectMake(0, 0, 46, 46)];
        v.layer.cornerRadius = 23; v.userInteractionEnabled = NO;
        v.backgroundColor = [UIColor colorWithWhite:0.15 alpha:0.32];
        v.layer.borderWidth = 2.5; v.layer.borderColor = [UIColor colorWithWhite:1 alpha:0.9].CGColor;
        v.center = p; [overlay addSubview:v]; [marks setObject:v forKey:t];
        v.transform = CGAffineTransformMakeScale(1.35, 1.35); v.alpha = 0.3;
        [UIView animateWithDuration:0.12 animations:^{ v.transform = CGAffineTransformIdentity; v.alpha = 1; }];
      }
      v.center = p;
      if (v && (t.phase == UITouchPhaseEnded || t.phase == UITouchPhaseCancelled)) {
        [marks removeObjectForKey:t];
        [UIView animateWithDuration:0.35 delay:0.15 options:0 animations:^{ v.alpha = 0; v.transform = CGAffineTransformMakeScale(1.4, 1.4); } completion:^(BOOL f) { [v removeFromSuperview]; }];
      }
    }
  }
  [self nv_sendEvent:event];
}
@end
__attribute__((constructor)) static void start(void) {
  marks = [NSMapTable strongToStrongObjectsMapTable];
  method_exchangeImplementations(class_getInstanceMethod(UIWindow.class, @selector(sendEvent:)), class_getInstanceMethod(UIWindow.class, @selector(nv_sendEvent:)));
}
