const list = await (await fetch('http://localhost:8097/json/list')).json()
const t = list.filter(x=>x.appId==='com.navisfield.debug' || /navisfield/.test(x.description??x.title??'')).at(-1) ?? list.at(-1)
const ws = new WebSocket(t.webSocketDebuggerUrl,{headers:{origin:'http://localhost:8097'}})
const expr = process.argv[2]
ws.onopen = () => ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:expr,returnByValue:true}}))
ws.onmessage = (m) => { const d=JSON.parse(m.data); if(d.id===1){console.log(JSON.stringify(d.result??d.error).slice(0,1500)); process.exit(0)} }
ws.onerror = (e) => {console.log('err',e.message); process.exit(1)}
setTimeout(()=>{console.log('delai depasse'); process.exit(1)},10000)
