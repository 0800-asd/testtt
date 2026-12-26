TARGET := iphone:clang:14.5:14.0
ARCHS = arm64
INSTALL_TARGET_PROCESSES = CoinWallet

include $(THEOS)/makefiles/common.mk

APPLICATION_NAME = CoinWallet

CoinWallet_FILES = main.m AppDelegate.m ViewController.m
CoinWallet_FRAMEWORKS = UIKit Foundation WebKit CoreGraphics
CoinWallet_CFLAGS = -fobjc-arc -Wno-deprecated-declarations
CoinWallet_RESOURCE_DIRS = Resources
CoinWallet_RESOURCE_FILES = Info.plist

include $(THEOS_MAKE_PATH)/application.mk
