import { readFile, writeFile } from 'node:fs/promises'
import { capture } from './capture.mjs'

const data = await capture()
const sound = (await readFile('artifacts/sound-check.wav')).toString('base64')
const icon = (await readFile('public/star.svg')).toString('base64')
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>芙芙的跨年夜 · 实机画面</title>
<link rel="icon" href="data:image/svg+xml;base64,${icon}">
<style>
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 58% -24%,#2b3155,#11182e 61%);color:#fff0df;font:15px/1.55 "Microsoft YaHei","PingFang SC",system-ui,sans-serif;min-height:100vh}main{width:min(96vw,1400px,calc((100dvh - 233px)*1.778));min-width:min(800px,95vw);margin:auto;padding:10px 0 8px}
header,.row,.controls,header h1,.small{display:flex;align-items:center}header,.row{justify-content:space-between;gap:18px}h1,h2,p{margin:0}h1{font-size:19px;gap:10px;letter-spacing:.025em}header{padding:5px 0 14px}header span{color:#bdc9de;font-size:13px;letter-spacing:.09em}h2{font-size:21px}header img{width:32px}button{background:none;border:none;cursor:pointer;padding:0;color:inherit;font:inherit}
figure{display:block;aspect-ratio:16/9;margin:0;overflow:hidden;background:#080d1b;border-radius:13px;box-shadow:0 5px 20px #070b1875;position:relative}#frame{height:100%;width:100%;display:block;object-fit:contain;cursor:zoom-in}
#frame:fullscreen{background:#070b13;cursor:zoom-out;object-fit:contain}
.row{padding:14px 0}.small{gap:14px;color:#ffdb9a}.small span{color:#ffb7d2;font-size:13px}p{font-size:14px;color:#c6d3ec;margin-top:3px}.controls{gap:14px}.controls button{font-size:25px;display:grid;place-items:center;width:41px;height:41px;border-radius:50%;border:1px solid #a8b8d255;background:#263253}.controls button:hover{background:#42557d}button:focus-visible{outline:2px solid #ffd685;outline-offset:1px}
output{font:14px/1.3 Consolas,monospace;white-space:nowrap;color:#dbe3ff}nav{display:flex;padding:3px 2px 9px;overflow-x:auto;gap:8px;scrollbar-width:thin;scrollbar-color:#485378 transparent}
nav button{border:2px solid transparent;border-radius:7px;overflow:hidden;flex:1;min-width:74px;position:relative;opacity:.67}
nav button img{width:100%;display:block;aspect-ratio:16/9;object-fit:cover}nav button:hover,nav button[aria-pressed=true]{opacity:1}nav button[aria-pressed=true]{border-color:#ffce8d;box-shadow:0 0 0 1px #ffc37840}
@media(max-width:670px){.row{gap:10px;align-items:flex-start;flex-wrap:wrap}.small{gap:10px}h2{font-size:17px}h1{font-size:16px}header span{font-size:12px}.controls{gap:9px;margin-left:auto}header img{width:24px}p{font-size:13px}main{padding:14px 0}.controls button{width:36px;height:36px}}
[hidden]{display:none!important}
header{gap:12px}
header h1{margin-right:auto}
header button{border:1px solid #7b88ac80;border-radius:22px;padding:6px 13px;background:#233359;white-space:nowrap;font-size:13px;color:#ffdfaa;transition:background .15s}
header button:hover{background:#3d5185}
.gallery-keys{display:flex;align-items:center;gap:8px;color:#d9e3ff;font-size:12px;white-space:nowrap;margin-right:6px}
kbd{font:600 12px/1 Consolas,monospace;border:1px solid #9db1eb85;border-bottom-width:2px;border-radius:5px;color:#ffdfa6;padding:2px 5px}
@media(max-width:1010px){header{flex-wrap:wrap;gap:7px}.gallery-keys{order:5;width:100%;justify-content:flex-end}}
#sound-label{font-size:12px;color:#c1d2fe;min-width:100px;text-align:right}
@media(max-width:740px){header{flex-wrap:wrap;gap:6px}header span,#sound-label{display:none}header button{padding:4px 8px;font-size:12px}}
</style>
</head>
<body><main>
<header><h1><img alt="" src="data:image/svg+xml;base64,${icon}">芙芙的跨年夜</h1>
<div class="gallery-keys"><kbd>← →</kbd>翻页 <kbd>Z</kbd>全屏 <kbd>M</kbd>试听 <kbd>/</kbd>按键指南</div>
<span id="sound-label">2027 · 实机画面</span><button id="listen" aria-keyshortcuts="M" title="四种脚步、坐下起身、烟花、踏星、穿环、风铃和对焦音效">▷ 试听音效</button><button id="secrets">查看花海彩蛋</button></header>
<audio preload="none" src="data:audio/wav;base64,${sound}"></audio>
<figure><img id="frame" alt="" title="点击或按 Z 查看大图" tabindex="0" role="button" aria-keyshortcuts="Z Enter Space"></figure>
<div class="row"><section aria-live="polite"><div class="small"><h2></h2><span></span></div><p></p></section>
<div class="controls"><button id="previous" aria-label="上一张" aria-keyshortcuts="ArrowLeft">‹</button><output></output><button id="next" aria-label="下一张" aria-keyshortcuts="ArrowRight">›</button></div></div>
<nav aria-label="选择画面"></nav></main>
<script>
const all=${JSON.stringify(data)}
const frames=all.filter(frame=>!frame.secret)
let cursor=0
const sample=document.querySelector('audio')
const listen=document.getElementById('listen')
const info=document.getElementById('sound-label')
listen.onclick=async()=>{
 if(!sample.paused)return sample.pause()
 try{await sample.play()}catch{info.textContent='浏览器未能播放音效'}
}
sample.onplay=()=>listen.textContent='Ⅱ 暂停试听'
sample.onpause=()=>{listen.textContent='▷ 试听音效';info.textContent='2027 · 实机画面'}
sample.ontimeupdate=()=>{
 if(sample.paused)return
 const labels=[[1.927,'雪地'],[3.616,'石路'],[5.305,'木板'],[7.1,'地毯'],[8.13,'坐下'],[9.2,'起身'],[9.77,'引线'],[11.253,'鞭炮'],[12.54,'升空'],[16,'烟花绽放']]
 info.textContent='正在试听 · '+labels.find(([end])=>sample.currentTime<end)[1]
}
const big=document.getElementById('frame')
function thumbnail({title,url},i){
 const button=document.createElement('button')
 const img=document.createElement('img')
 img.src=url;img.alt=title;button.title=title
 button.appendChild(img);document.querySelector('nav').appendChild(button)
 button.onclick=()=>show(i)
 return button
}
const thumbs=frames.map(thumbnail)
const more=document.getElementById('secrets')
more.onclick=()=>{
 const n=frames.length
 for(const entry of all.filter(f=>f.secret)){
  thumbs.push(thumbnail(entry,frames.length))
  frames.push(entry)
 }
 more.hidden=true
 show(n)
}
function show(i){
 cursor=(i+frames.length)%frames.length
 const {title,url,place,description}=frames[cursor]
 big.src=url;big.alt=title
 document.querySelector('h2').textContent=title
 document.querySelector('.small span').textContent=place
 document.querySelector('p').textContent=description
 document.querySelector('output').textContent=String(cursor+1).padStart(2,'0')+' / '+frames.length
 thumbs.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===cursor)))
 const nav=document.querySelector('nav'),thumb=thumbs[cursor]
 nav.scrollLeft=thumb.offsetLeft-nav.offsetLeft-(nav.clientWidth-thumb.clientWidth)/2
}
document.getElementById('previous').onclick=()=>show(cursor-1)
document.getElementById('next').onclick=()=>show(cursor+1)
window.onkeydown=e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  e.preventDefault()
  show(cursor+(e.key==='ArrowLeft'?-1:1))
  return
 }
 const fullscreen=e.code==='KeyZ'||(e.target===big&&(e.key==='Enter'||e.key===' '))
 if(!fullscreen&&e.code!=='KeyM'&&e.code!=='Slash')return
 e.preventDefault()
 if(e.repeat)return
 if(fullscreen)big.click()
 else if(e.code==='KeyM')listen.click()
 else show(frames.findIndex(f=>f.title==='按键指南'))
}
big.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await big.requestFullscreen?.()}catch{}}
show(0)
</script></body></html>`
await writeFile('artifacts/preview.html', html)
console.log('已生成离线实机图集', data.length, '张')
