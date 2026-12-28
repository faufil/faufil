# Écrit Pilote.xcodeproj (application hôte vide + test d'interface), sans outil à installer.
import plistlib, os
here = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(here, 'Pilote.xcodeproj')
os.makedirs(P + '/xcshareddata/xcschemes', exist_ok=True)
O = {}
def add(k, isa, **v): O[k] = dict(isa=isa, **v); return k
def cfg(k, **s): 
    add(k + 'c', 'XCBuildConfiguration', name='Debug', buildSettings=s)
    return add(k + 'l', 'XCConfigurationList', buildConfigurations=[k + 'c'], defaultConfigurationIsVisible='0', defaultConfigurationName='Debug')
ID = lambda n: ('%024X' % n)
base = dict(SDKROOT='iphoneos', IPHONEOS_DEPLOYMENT_TARGET='16.0', GENERATE_INFOPLIST_FILE='YES', CLANG_ENABLE_OBJC_ARC='YES', CLANG_ENABLE_MODULES='YES', CODE_SIGN_IDENTITY='-', CODE_SIGNING_ALLOWED='YES', PRODUCT_NAME='$(TARGET_NAME)', TARGETED_DEVICE_FAMILY='1,2', ONLY_ACTIVE_ARCH='YES')
prods, targets = [], []
def target(n, name, src, typ, ext, deps, **s):
    f = add(ID(n+1), 'PBXFileReference', path=src, sourceTree='<group>', lastKnownFileType='sourcecode.c.objc')
    pr = add(ID(n+2), 'PBXFileReference', path=name + ext, sourceTree='BUILT_PRODUCTS_DIR', includeInIndex='0', explicitFileType='wrapper.application' if ext == '.app' else 'wrapper.cfbundle')
    b = add(ID(n+3), 'PBXBuildFile', fileRef=f)
    ph = [add(ID(n+4), 'PBXSourcesBuildPhase', files=[b], buildActionMask='2147483647', runOnlyForDeploymentPostprocessing='0'), add(ID(n+5), 'PBXFrameworksBuildPhase', files=[], buildActionMask='2147483647', runOnlyForDeploymentPostprocessing='0')]
    c = ID(n+6); add(c, 'XCBuildConfiguration', name='Debug', buildSettings=dict(PRODUCT_BUNDLE_IDENTIFIER='org.example.' + name.lower(), **s))
    l = add(ID(n+7), 'XCConfigurationList', buildConfigurations=[c], defaultConfigurationIsVisible='0', defaultConfigurationName='Debug')
    add(ID(n), 'PBXNativeTarget', name=name, productName=name, productType=typ, productReference=pr, buildPhases=ph, buildRules=[], dependencies=deps, buildConfigurationList=l)
    prods.append(pr); targets.append(ID(n)); return f
a = target(0x100, 'Hote', 'hote.m', 'com.apple.product-type.application', '.app', [])
px = add(ID(0x301), 'PBXContainerItemProxy', containerPortal=ID(1), proxyType='1', remoteGlobalIDString=ID(0x100), remoteInfo='Hote')
dep = add(ID(0x302), 'PBXTargetDependency', target=ID(0x100), targetProxy=px)
b = target(0x200, 'Pilote', 'Pilote.m', 'com.apple.product-type.bundle.ui-testing', '.xctest', [dep], TEST_TARGET_NAME='Hote')
pg = add(ID(3), 'PBXGroup', children=prods, name='Products', sourceTree='<group>')
mg = add(ID(2), 'PBXGroup', children=[a, b, pg], sourceTree='<group>')
add(ID(4), 'XCBuildConfiguration', name='Debug', buildSettings=base)
add(ID(5), 'XCConfigurationList', buildConfigurations=[ID(4)], defaultConfigurationIsVisible='0', defaultConfigurationName='Debug')
add(ID(1), 'PBXProject', attributes=dict(LastUpgradeCheck='2600', TargetAttributes={ID(0x200): dict(TestTargetID=ID(0x100))}), buildConfigurationList=ID(5), compatibilityVersion='Xcode 14.0', developmentRegion='fr', hasScannedForEncodings='0', knownRegions=['fr', 'Base'], mainGroup=mg, productRefGroup=pg, projectDirPath='', projectRoot='', targets=targets)
plistlib.dump(dict(archiveVersion='1', classes={}, objectVersion='56', objects=O, rootObject=ID(1)), open(P + '/project.pbxproj', 'wb'))
ref = lambda n, name, bn: f'<BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="{ID(n)}" BuildableName="{bn}" BlueprintName="{name}" ReferencedContainer="container:Pilote.xcodeproj"/>'
open(P + '/xcshareddata/xcschemes/Pilote.xcscheme', 'w').write(f'''<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion="2600" version="1.7"><BuildAction parallelizeBuildables="YES" buildImplicitDependencies="YES"><BuildActionEntries><BuildActionEntry buildForTesting="YES" buildForRunning="YES" buildForProfiling="NO" buildForArchiving="NO" buildForAnalyzing="NO">{ref(0x100,'Hote','Hote.app')}</BuildActionEntry></BuildActionEntries></BuildAction>
<TestAction buildConfiguration="Debug" selectedDebuggerIdentifier="" selectedLauncherIdentifier="Xcode.IDEFoundation.Launcher.PosixSpawn" shouldUseLaunchSchemeArgsEnv="YES"><Testables><TestableReference skipped="NO">{ref(0x200,'Pilote','Pilote.xctest')}</TestableReference></Testables></TestAction></Scheme>''')
