#!/bin/zsh
# Relance l'app avec la marque des touches ; coupe le bandeau LogBox du build de développement.
D=${0:a:h}; xcrun simctl terminate $UDID com.navisfield.debug 2>/dev/null
SIMCTL_CHILD_TZ=Europe/Paris SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=$D/touches/touches.dylib xcrun simctl launch $UDID com.navisfield.debug
for i in {1..20}; do sleep 1; r=$(node $D/js.mjs "(()=>{const m=[...__r.getModules()].find(([i,x])=>/LogBox\/Data\/LogBoxData\.js$/.test(x.verboseName||''));if(!m)return 'introuvable';const d=__r(m[0]);d.setDisabled(true);d.clear();return 'coupe '+d.isDisabled()})()" 2>&1); [[ $r == *coupe* ]] && break; done; echo $r
