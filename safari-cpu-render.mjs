// Safari software encoder: the exact pixel/PNG/H.264 approach verified on
// Intel and Apple Silicon. The installed app fetches version-pinned upstream
// files once, stores them with the existing voice gift, and reads them locally.
// No lesson content is sent to the CDN or server.
export const SAFARI_ENCODER_BASE='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/';
export const SAFARI_ENCODER_FILES=['ffmpeg-core.js','ffmpeg-core.wasm'].map(name=>SAFARI_ENCODER_BASE+name);

function safariRendererNeeded(){
  return /Safari/.test(navigator.userAgent)&&!/Chrome|Chromium|Edg\//.test(navigator.userAgent);
}
async function readSafariEncoderAssets(){
  const cache=await caches.open(voiceGiftCache);
  const responses=await Promise.all(safariEncoderFiles.map(url=>cache.match(url)));
  if(responses.length!==2||responses.some(response=>!response?.ok||response.type==='opaque'))throw Error('voiceGiftRequired');
  const [js,wasm]=await Promise.all(responses.map(response=>response.arrayBuffer()));
  const head=new Uint8Array(wasm,0,Math.min(8,wasm.byteLength));
  if(js.byteLength<10000||wasm.byteLength<1000000||head.join(',')!=='0,97,115,109,1,0,0,0')throw Error('voiceGiftDownloadError');
  return [js,wasm];
}
// Encode the actual canvas pixels without depending on WebKit's image exporter.
export async function encodeSafariPng(pixels,width,height){
  const crcTable=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;crcTable[i]=c>>>0;}
  function chunk(type,payload){const result=new Uint8Array(payload.length+12),view=new DataView(result.buffer);view.setUint32(0,payload.length);for(let i=0;i<4;i++)result[i+4]=type.charCodeAt(i);result.set(payload,8);let crc=0xffffffff;for(let i=4;i<result.length-4;i++)crc=crcTable[(crc^result[i])&255]^(crc>>>8);view.setUint32(result.length-4,(crc^0xffffffff)>>>0);return result;}
  const hdr=new Uint8Array(13),v=new DataView(hdr.buffer);v.setUint32(0,width);v.setUint32(4,height);hdr[8]=8;hdr[9]=2;
  const stride=width*3+1,raw=new Uint8Array(stride*height);for(let y=0;y<height;y++){const start=y*stride;raw[start]=1;let r=0,g=0,b=0;for(let x=0;x<width;x++){const at=(y*width+x)*4,off=start+1+x*3;const nr=pixels[at],ng=pixels[at+1],nb=pixels[at+2];raw[off]=nr-r;raw[off+1]=ng-g;raw[off+2]=nb-b;r=nr;g=ng;b=nb;}}
  const compressed=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  return new Blob([new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',compressed),chunk('IEND',new Uint8Array())],{type:'image/png'});
}
export function sampleSafariPixels(pixels){const values=new Set();for(let i=0;i<pixels.length;i+=4*97){values.add((pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2]);if(values.size>=8)break;}return values.size;}
async function readSafariFrame(context,canvas){const image=context.getImageData(0,0,canvas.width,canvas.height);const colors=sampleSafariPixels(image.data);if(colors<3)throw Error('Canvas readback is blank: '+colors+' sampled colors');return {image,colors};}
function safariEncoderWorker(){let core;self.onmessage=async({data:m})=>{try{let out;if(m.action==='load'){const js=URL.createObjectURL(new Blob([m.js],{type:'text/javascript'})),wasm=URL.createObjectURL(new Blob([m.wasm],{type:'application/wasm'}));try{importScripts(js);core=await self.createFFmpegCore({mainScriptUrlOrBlob:js+'#'+btoa(JSON.stringify({wasmURL:wasm}))});}finally{URL.revokeObjectURL(js);URL.revokeObjectURL(wasm);}out=true;}else if(m.action==='write'){core.FS.writeFile(m.name,new Uint8Array(m.bytes));out=true;}else if(m.action==='encode'){core.setTimeout(180000);core.exec('-framerate',String(m.fps),'-i','frame%06d.png','-i','audio.wav','-t',String(m.duration),'-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart','output.mp4');if(core.ret!==0)throw Error('CPU encoding exit '+core.ret);out=core.FS.readFile('output.mp4');}else throw Error('Unknown encoder action');if(out instanceof Uint8Array){const copy=out.slice();self.postMessage({ok:true,bytes:copy.buffer},[copy.buffer]);}else self.postMessage({ok:true});}catch(error){self.postMessage({ok:false,error:String(error?.message||error)})}}}
async function renderSafariMp4(project,signal,onProgress,canvas,ctx,narration,pages,duration){canvas.style.cssText='position:fixed;right:0;bottom:0;width:320px;height:180px;pointer-events:none;z-index:99998';canvas.setAttribute('aria-hidden','true');document.body.append(canvas);const workerUrl=URL.createObjectURL(new Blob(['('+safariEncoderWorker.toString()+')()'],{type:'text/javascript'}));let worker;try{worker=new Worker(workerUrl);}catch(error){URL.revokeObjectURL(workerUrl);canvas.remove();throw error;}let activeReject;const abort=()=>{worker.terminate();activeReject?.(Error('cancelled'));};signal.addEventListener('abort',abort,{once:true});const send=(message,transfer=[])=>new Promise((resolve,reject)=>{if(signal.aborted){reject(Error('cancelled'));return;}const finish=(error,value)=>{clearTimeout(timer);activeReject=null;if(error)reject(error);else resolve(value);};const timer=setTimeout(()=>finish(Error('offlineRenderFailed')),message.action==='encode'?210000:60000);activeReject=error=>finish(error);worker.onmessage=e=>{if(!e.data.ok)finish(Error(e.data.error));else finish(null,e.data.bytes);};worker.onerror=e=>finish(Error(e.message||'CPU worker failed'));try{worker.postMessage(message,transfer)}catch(error){finish(error)}});try{const [js,wasm]=await readSafariEncoderAssets();await send({action:'load',js,wasm},[js,wasm]);const samples=narration.getChannelData(0),wave=new ArrayBuffer(44+samples.length*2),v=new DataView(wave);function chars(at,s){for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));}chars(0,'RIFF');v.setUint32(4,wave.byteLength-8,true);chars(8,'WAVE');chars(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,narration.sampleRate,true);v.setUint32(28,narration.sampleRate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);chars(36,'data');v.setUint32(40,samples.length*2,true);for(let i=0;i<samples.length;i++)v.setInt16(44+2*i,Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),true);await send({action:'write',name:'audio.wav',bytes:wave},[wave]);const fps=videoFps,total=Math.ceil(duration*fps);let storedBytes=0;for(let i=0;i<total;i++){if(signal.aborted)throw Error('cancelled');const elapsed=i/fps,page=pages.find(item=>item.end>elapsed)||pages.at(-1);drawPreviewFrame(ctx,project,page,elapsed,duration);let frame;try{frame=await readSafariFrame(ctx,canvas);}catch(error){if(i!==0)throw error;const fallback=typeof OffscreenCanvas==='function'?new OffscreenCanvas(canvas.width,canvas.height):null;if(!fallback)throw error;const alternate=fallback.getContext('2d',{alpha:false,willReadFrequently:true});if(!alternate)throw error;drawPreviewFrame(alternate,project,page,elapsed,duration);frame=await readSafariFrame(alternate,fallback);ctx=alternate;}const image=await encodeSafariPng(frame.image.data,canvas.width,canvas.height);const bytes=await image.arrayBuffer();storedBytes+=bytes.byteLength;if(storedBytes>384*1024*1024)throw Error('offlineRenderFailed');await send({action:'write',name:'frame'+String(i).padStart(6,'0')+'.png',bytes},[bytes]);if(i%fps===0)onProgress(30+Math.round(45*i/total),null);}onProgress(78,null);const output=await send({action:'encode',fps,duration});const blob=new Blob([output],{type:'video/mp4'});const tracks=await previewMp4Tracks(blob);if(!tracks.includes('vide')||!tracks.includes('soun'))throw Error('CPU renderer missing tracks');await confirmPreviewPlayback(blob,duration,signal);return blob;}finally{signal.removeEventListener('abort',abort);worker.terminate();URL.revokeObjectURL(workerUrl);canvas.remove()}}


// NODE BUILD INTEGRATION
import {readFileSync} from 'node:fs';
export function installSafariCpuRenderer(html){
  if(html.includes('async function renderSafariMp4('))return html;
  function replace(before,after){if(html.split(before).length!==2)throw Error('Missing or repeated Safari integration anchor: '+before);html=html.replace(before,()=>after);}
// Only the installed web app gets the additional Safari encoder. Leave the
// Windows launcher and ordinary teacher demo unchanged.
const safariSource=readFileSync(new URL(import.meta.url),'utf8').split('// NODE BUILD INTEGRATION')[0].replace(/^export /gm,'');
replace('const voiceGiftFiles=[',safariSource+"\nconst safariEncoderFiles=safariRendererNeeded()?SAFARI_ENCODER_FILES:[];\nconst voiceGiftFiles=[\n  ...safariEncoderFiles,");
replace("const ctx=canvas.getContext('2d',{alpha:false});", "const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:safariRendererNeeded()});");
replace("if(!ctx||!canvas.captureStream||typeof MediaRecorder==='undefined'||!window.AudioContext)throw Error('browserVideoUnavailable');", "if(!ctx||!window.AudioContext||(!safariRendererNeeded()&&(!canvas.captureStream||typeof MediaRecorder==='undefined')))throw Error('browserVideoUnavailable');");
replace("const types=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm']", "const types=safariRendererNeeded()?[]:['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm']");
replace("if(!types.length)throw Error('browserVideoUnavailable');", "if(!types.length&&!safariRendererNeeded())throw Error('browserVideoUnavailable');");
replace('  for(const mimeType of (safari?types.flatMap(type=>[type,type]):types)){', '  if(safari)return renderSafariMp4(project,signal,onProgress,canvas,ctx,narration,pages,duration);\n  for(const mimeType of types){');
replace('  if(missing)return {missing,failed:[]};', "  if(missing)return {missing,failed:[]};\n  if(safariRendererNeeded()){try{await readSafariEncoderAssets();}catch{return {missing:0,failed:[],interrupted:true};}}");
const safariGiftDetails={
  en:'Safari also downloads the FFmpeg software encoder (about 31 MB) from jsDelivr. It is saved in this browser profile and renders MP4s on your computer; no lesson content is sent to the download provider.',
  he:'ב-Safari ההורדה כוללת גם את מנוע הקידוד FFmpeg (כ-31 מגה-בייט) מ-jsDelivr. הוא נשמר בדפדפן ומייצר סרטוני MP4 במחשב שלך. תוכן השיעור לא נשלח לספק ההורדה.',
  fr:'Sur Safari, le téléchargement comprend aussi l’encodeur logiciel FFmpeg (environ 31 Mo), fourni par jsDelivr. Il est conservé dans ce profil et crée les MP4 sur votre ordinateur. Le contenu des cours n’est pas envoyé au fournisseur.',
  ar:'على Safari، يتضمن التنزيل أيضا برنامج ترميز FFmpeg (حوالي 31 ميغابايت) من jsDelivr. يُحفظ في ملف تعريف المتصفح وينشئ فيديوهات MP4 على جهازك. لا تُرسل محتويات الدروس إلى مزود التنزيل.'
};
replace('const [downloadQuestion,downloadExplanation]=voiceGiftDetails[state.lang]||voiceGiftDetails.en;', 'const [downloadQuestion,originalDownloadExplanation]=voiceGiftDetails[state.lang]||voiceGiftDetails.en;\n  const downloadExplanation=safariRendererNeeded()?originalDownloadExplanation.slice(0,originalDownloadExplanation.lastIndexOf(". ")+1)+" "+('+JSON.stringify(safariGiftDetails)+'[state.lang]||'+JSON.stringify(safariGiftDetails.en)+'):originalDownloadExplanation;');

  return html;
}
