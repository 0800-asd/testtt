#import "ViewController.h"
#import <WebKit/WebKit.h>

@interface AppSchemeHandler : NSObject <WKURLSchemeHandler>
@property (nonatomic, copy) NSString *rootPath;
@end

@implementation AppSchemeHandler

- (NSString *)mimeTypeForExtension:(NSString *)ext {
    static NSDictionary *types;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        types = @{
            @"html": @"text/html; charset=utf-8",
            @"htm": @"text/html; charset=utf-8",
            @"js": @"text/javascript; charset=utf-8",
            @"mjs": @"text/javascript; charset=utf-8",
            @"css": @"text/css; charset=utf-8",
            @"json": @"application/json; charset=utf-8",
            @"webmanifest": @"application/manifest+json; charset=utf-8",
            @"svg": @"image/svg+xml",
            @"png": @"image/png",
            @"jpg": @"image/jpeg",
            @"jpeg": @"image/jpeg",
            @"gif": @"image/gif",
            @"webp": @"image/webp",
            @"ico": @"image/x-icon",
            @"woff": @"font/woff",
            @"woff2": @"font/woff2",
            @"ttf": @"font/ttf",
            @"wasm": @"application/wasm",
            @"txt": @"text/plain; charset=utf-8",
            @"xml": @"application/xml; charset=utf-8",
            @"map": @"application/json; charset=utf-8",
        };
    });
    return types[ext] ?: @"application/octet-stream";
}

- (void)finishTask:(id<WKURLSchemeTask>)task status:(NSInteger)status headers:(NSDictionary *)headers data:(NSData *)data {
    NSURL *url = task.request.URL;
    NSMutableDictionary *allHeaders = [headers mutableCopy];
    allHeaders[@"Content-Length"] = [NSString stringWithFormat:@"%lu", (unsigned long)data.length];
    allHeaders[@"Cache-Control"] = @"no-cache";
    NSHTTPURLResponse *response = [[NSHTTPURLResponse alloc] initWithURL:url
                                                              statusCode:status
                                                             HTTPVersion:@"HTTP/1.1"
                                                            headerFields:allHeaders];
    [task didReceiveResponse:response];
    if (data.length > 0) {
        [task didReceiveData:data];
    }
    [task didFinish];
}

- (void)webView:(WKWebView *)webView startURLSchemeTask:(id<WKURLSchemeTask>)urlSchemeTask {
    NSURL *url = urlSchemeTask.request.URL;
    NSString *path = url.path ?: @"/";
    if (path.length == 0 || [path isEqualToString:@"/"]) {
        path = @"/index.html";
    }
    NSString *relative = [path stringByRemovingPercentEncoding] ?: path;
    while ([relative hasPrefix:@"/"]) {
        relative = [relative substringFromIndex:1];
    }
    if ([relative hasSuffix:@"/"]) {
        relative = [relative stringByAppendingString:@"index.html"];
    }
    NSString *root = self.rootPath ?: [[NSBundle mainBundle] resourcePath];
    NSString *full = [[root stringByAppendingPathComponent:relative] stringByStandardizingPath];
    NSString *standardRoot = [root stringByStandardizingPath];
    if (![full hasPrefix:standardRoot]) {
        [self finishTask:urlSchemeTask status:403 headers:@{@"Content-Type": @"text/plain"} data:[@"Forbidden" dataUsingEncoding:NSUTF8StringEncoding]];
        return;
    }
    NSData *data = [NSData dataWithContentsOfFile:full];
    if (!data) {
        // Fallback: si no existe el archivo, sirve index.html (rutas del router hash).
        NSString *indexPath = [root stringByAppendingPathComponent:@"index.html"];
        data = [NSData dataWithContentsOfFile:indexPath];
        if (!data) {
            [self finishTask:urlSchemeTask status:404 headers:@{@"Content-Type": @"text/plain"} data:[@"Not Found" dataUsingEncoding:NSUTF8StringEncoding]];
            return;
        }
        full = indexPath;
    }
    NSString *mime = [self mimeTypeForExtension:full.pathExtension.lowercaseString];
    [self finishTask:urlSchemeTask
              status:200
             headers:@{@"Content-Type": mime, @"Access-Control-Allow-Origin": @"*"}
                data:data];
}

- (void)webView:(WKWebView *)webView stopURLSchemeTask:(id<WKURLSchemeTask>)urlSchemeTask {
}

@end

@interface ViewController () <WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate>
@property (nonatomic, strong) WKWebView *webView;
@property (nonatomic, strong) AppSchemeHandler *schemeHandler;
@property (nonatomic, assign) BOOL darkTheme;
@end

@implementation ViewController

- (NSString *)resolveWebRoot {
    NSString *resource = [[NSBundle mainBundle] resourcePath];
    NSFileManager *fm = [NSFileManager defaultManager];
    NSArray *candidates = @[
        resource,
        [resource stringByAppendingPathComponent:@"www"],
        [resource stringByAppendingPathComponent:@"Resources"],
    ];
    for (NSString *dir in candidates) {
        if ([fm fileExistsAtPath:[dir stringByAppendingPathComponent:@"index.html"]]) {
            return dir;
        }
    }
    return resource;
}

- (void)viewDidLoad {
    [super viewDidLoad];
    if (@available(iOS 13.0, *)) {
        self.darkTheme = (self.traitCollection.userInterfaceStyle == UIUserInterfaceStyleDark);
        self.view.backgroundColor = [UIColor systemBackgroundColor];
    } else {
        self.darkTheme = NO;
        self.view.backgroundColor = [UIColor whiteColor];
    }

    self.schemeHandler = [[AppSchemeHandler alloc] init];
    self.schemeHandler.rootPath = [self resolveWebRoot];

    WKWebViewConfiguration *config = [[WKWebViewConfiguration alloc] init];
    [config setURLSchemeHandler:self.schemeHandler forURLScheme:@"app"];
    config.allowsInlineMediaPlayback = YES;
    if (@available(iOS 10.0, *)) {
        config.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;
    }
    WKUserContentController *controller = [[WKUserContentController alloc] init];
    [controller addScriptMessageHandler:self name:@"theme"];
    config.userContentController = controller;

    WKWebView *webView = [[WKWebView alloc] initWithFrame:self.view.bounds configuration:config];
    webView.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    webView.navigationDelegate = self;
    webView.UIDelegate = self;
    webView.opaque = YES;
    webView.backgroundColor = self.view.backgroundColor;
    webView.scrollView.backgroundColor = self.view.backgroundColor;
    webView.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    webView.scrollView.bounces = NO;
    if (@available(iOS 11.0, *)) {
        webView.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    }
    webView.allowsBackForwardNavigationGestures = YES;
    self.webView = webView;
    [self.view addSubview:webView];

    NSURL *startURL = [NSURL URLWithString:@"app://localhost/index.html"];
    [webView loadRequest:[NSURLRequest requestWithURL:startURL]];
}

- (UIStatusBarStyle)preferredStatusBarStyle {
    if (self.darkTheme) {
        return UIStatusBarStyleLightContent;
    }
    if (@available(iOS 13.0, *)) {
        return UIStatusBarStyleDarkContent;
    }
    return UIStatusBarStyleDefault;
}

- (void)applyTheme:(BOOL)dark {
    self.darkTheme = dark;
    dispatch_async(dispatch_get_main_queue(), ^{
        UIColor *background;
        if (@available(iOS 13.0, *)) {
            background = dark
                ? [UIColor colorWithRed:18.0/255.0 green:18.0/255.0 blue:18.0/255.0 alpha:1.0]
                : [UIColor whiteColor];
        } else {
            background = dark ? [UIColor blackColor] : [UIColor whiteColor];
        }
        self.view.backgroundColor = background;
        self.webView.backgroundColor = background;
        self.webView.scrollView.backgroundColor = background;
        [self setNeedsStatusBarAppearanceUpdate];
    });
}

- (void)userContentController:(WKUserContentController *)userContentController didReceiveScriptMessage:(WKScriptMessage *)message {
    if ([message.name isEqualToString:@"theme"]) {
        NSString *value = [message.body isKindOfClass:[NSString class]] ? (NSString *)message.body : @"light";
        [self applyTheme:[value isEqualToString:@"dark"]];
    }
}

- (void)openExternalURL:(NSURL *)url {
    if (!url) return;
    dispatch_async(dispatch_get_main_queue(), ^{
        [[UIApplication sharedApplication] openURL:url options:@{} completionHandler:nil];
    });
}

- (WKWebView *)webView:(WKWebView *)webView
createWebViewWithConfiguration:(WKWebViewConfiguration *)configuration
   forNavigationAction:(WKNavigationAction *)navigationAction
        windowFeatures:(WKWindowFeatures *)windowFeatures {
    [self openExternalURL:navigationAction.request.URL];
    return nil;
}

- (void)webView:(WKWebView *)webView
decidePolicyForNavigationAction:(WKNavigationAction *)navigationAction
                decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler {
    NSURL *url = navigationAction.request.URL;
    NSString *scheme = url.scheme.lowercaseString ?: @"";
    if ([scheme isEqualToString:@"app"] || [scheme isEqualToString:@"about"] || [scheme isEqualToString:@"blob"] || [scheme isEqualToString:@"data"]) {
        decisionHandler(WKNavigationActionPolicyAllow);
        return;
    }
    [self openExternalURL:url];
    decisionHandler(WKNavigationActionPolicyCancel);
}

@end
