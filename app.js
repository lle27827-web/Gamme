const $=id=>document.getElementById(id);
const glyph={K:"♔",Q:"♕",R:"♖",B:"♗",N:"♘",P:"♙",k:"♚",q:"♛",r:"♜",b:"♝",n:"♞",p:"♟"};
const files="abcdefgh";
let engine=null,engineReady=false,enginePromise=null,engineTestResolve=null,lastResult="",recognizer=null,recognizerModule=null,recognitionBusy=false,lastRecognizedPlacement="",screenStream=null,scanTimer=null,lastFrameAt=0,analysisBusy=false,pwaRegistration=null,chessModule=null,lastSpeechText="",lastEvaluationText="",calibrationPlacement=null,selectedVoiceURI="",dualAnalysis=null,latestUtterance=null,scanGeneration=0;
function parseFen(fen){
 const parts=fen.trim().split(/\s+/),placement=parts[0];
 if(!placement)throw Error("FEN không có vị trí quân cờ.");
 const rows=placement.split("/");
 if(rows.length!==8)throw Error("FEN phải có đúng 8 hàng.");
 const board=[];
 for(const row of rows){
  let count=0;
  for(const c of row){
   if(/[1-8]/.test(c)){count+=Number(c);for(let i=0;i<Number(c);i++)board.push("");}
   else if(glyph[c]){count++;board.push(c);}
   else throw Error("Ký tự quân cờ không hợp lệ trong FEN: "+c);
  }
  if(count!==8)throw Error("Mỗi hàng FEN phải có đúng 8 ô.");
 }
 if(board.length!==64)throw Error("Vị trí không có đủ 64 ô.");
 return {board,turn:parts[1]==="b"?"b":"w",castling:parts[2]||"-"};
}
$("imageInput").onchange=async e=>{const f=e.target.files[0];if(!f)return;const u=URL.createObjectURL(f);$("preview").src=u;$("imageWrap").hidden=false;$("recognitionNote").textContent="Đã tải ảnh. Bắt đầu AI nhận diện bàn cờ…";await recognizeSource(f,false)};
$("clearImage").onclick=()=>{$("imageInput").value="";$("imageWrap").hidden=true;$("preview").removeAttribute("src")};


function checkScreenCaptureSupport(){const secure=window.isSecureContext;const supported=!!(navigator.mediaDevices&&typeof navigator.mediaDevices.getDisplayMedia==="function");const el=$("screenSupportStatus");if(!secure){el.textContent="Cần mở ứng dụng bằng địa chỉ HTTPS an toàn để dùng chia sẻ màn hình.";$("shareScreen").disabled=true;return}if(supported){el.textContent="Thiết bị có hỗ trợ chia sẻ màn hình qua trình duyệt. Trên iPhone, hãy dùng Safari iOS 27 trở lên và chấp thuận hộp thoại chia sẻ của iOS.";$("shareScreen").disabled=false}else{el.textContent="Trình duyệt hiện tại chưa hỗ trợ API chia sẻ màn hình. Hãy thử Safari iOS 27 trở lên; nếu vẫn không có, dùng tải ảnh bàn cờ.";$("shareScreen").disabled=true}}
function captureCurrentFrame(manual=false){const v=$("screenVideo");if(!v.videoWidth||!v.videoHeight)return false;const c=document.createElement("canvas");c.width=v.videoWidth;c.height=v.videoHeight;c.getContext("2d",{alpha:false}).drawImage(v,0,0);$("preview").src=c.toDataURL("image/jpeg",0.82);$("imageWrap").hidden=false;lastFrameAt=Date.now();$("scanStatus").textContent=(manual?"Đã chụp thủ công":"Đã lấy khung hình")+" · "+new Date(lastFrameAt).toLocaleTimeString("vi-VN")+" · "+v.videoWidth+"×"+v.videoHeight;return true}
function stopAutoScan(){scanGeneration++;if(scanTimer){clearTimeout(scanTimer);scanTimer=null}}
async function processScreenFrame(auto=false){
 const video=$("screenVideo");
 if(!screenStream||!video.videoWidth||recognitionBusy)return false;
 const canvas=document.createElement("canvas");
 const scale=Math.min(1,1600/video.videoWidth);canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
 const context=canvas.getContext("2d",{alpha:false});
 if(!context)return false;
 context.drawImage(video,0,0,canvas.width,canvas.height);
 $("preview").src=canvas.toDataURL("image/jpeg",0.84);
 $("imageWrap").hidden=false;lastFrameAt=Date.now();
 $("scanStatus").textContent=(auto?"Đang tìm bàn cờ trong màn hình":"Đã chụp màn hình, đang tìm vùng bàn cờ")+" · "+new Date(lastFrameAt).toLocaleTimeString("vi-VN");
 await recognizeSource(await createImageBitmap(canvas),auto);return true;
}
function startAutoScan(){
 stopAutoScan();
 if(!screenStream)return;
 const generation=++scanGeneration;
 $("scanStatus").textContent="Đang quét liên tục · chỉ giữ khung hình mới nhất, tự thay thế khung cũ.";
 const tick=async()=>{
  if(generation!==scanGeneration||!screenStream)return;
  if(document.visibilityState==="visible"&&!recognitionBusy){
   try{await processScreenFrame(true)}catch(error){$("scanStatus").textContent="Đang chờ khung hình mới: "+(error.message||"lỗi xử lý")}
  }
  if(generation===scanGeneration&&screenStream)scanTimer=setTimeout(tick,1200);
 };
 scanTimer=setTimeout(tick,300);
}
async function requestAnalysisNotifications(){if(!("Notification" in window)){ $("scanStatus").textContent="Trình duyệt không hỗ trợ thông báo hệ thống.";return false;}if(Notification.permission==="granted")return true;if(Notification.permission==="denied"){ $("scanStatus").textContent="Thông báo đang bị chặn trong cài đặt trình duyệt.";return false;}try{const permission=await Notification.requestPermission();if(permission!=="granted")$("scanStatus").textContent="Bạn chưa cấp quyền thông báo.";return permission==="granted";}catch(e){return false;}}
async function notifyBestMove(move){if(!("Notification" in window)||Notification.permission!=="granted")return;try{const reg=pwaRegistration||await navigator.serviceWorker.ready;await reg.showNotification("Chess AI · Có gợi ý mới",{body:"Nước đi tốt nhất: "+move+". Mở Chess AI để xem thế cờ và đánh giá.",tag:"chess-ai-best-move",renotify:true});}catch(e){console.warn("Không thể gửi thông báo:",e)}}
function stopScreenShare(){stopAutoScan();if(screenStream){screenStream.getTracks().forEach(track=>track.stop());screenStream=null}$("screenVideo").srcObject=null;$("screenPanel").hidden=true;$("shareScreen").disabled=false;$("shareScreen").textContent="▣ Chia sẻ màn hình"}
$("shareScreen").onclick=async()=>{if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia){$("recognitionNote").textContent="Trình duyệt này chưa cung cấp chức năng chia sẻ màn hình. Hãy thử mở bằng Safari phiên bản mới nhất hoặc tải ảnh bàn cờ.";return}try{await requestAnalysisNotifications();screenStream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:10},audio:false});lastRecognizedPlacement=calibrationPlacement||"";$("screenVideo").srcObject=screenStream;$("screenPanel").hidden=false;$("shareScreen").disabled=true;$("shareScreen").textContent="Đang chia sẻ…";$("screenState").textContent="Đã kết nối màn hình";await $("screenVideo").play();screenStream.getVideoTracks()[0].addEventListener("ended",stopScreenShare,{once:true});$("recognitionNote").textContent="Đã bắt đầu chia sẻ. Mỗi khung hình được chụp tự động và đưa vào đúng bộ nhận diện ảnh đang dùng cho ảnh tải lên; khi đã xác nhận lượt đi, các thế cờ mới sẽ tự động được phân tích và kết quả hiển thị trong mục Gợi ý nước đi.";await processScreenFrame(false);startAutoScan();}catch(e){$("recognitionNote").textContent=e.name==="NotAllowedError"?"Bạn đã hủy hoặc từ chối chia sẻ màn hình. Hãy cho phép chia sẻ rồi thử lại.":"Không thể chia sẻ màn hình trên trình duyệt này. Hãy thử tải ảnh bàn cờ."}};
$("captureFrame").onclick=async()=>{if(!await processScreenFrame(false))$("scanStatus").textContent="Chưa nhận được hình ảnh màn hình hoặc bộ nhận diện đang xử lý khung hình trước.";};
$("stopShare").onclick=stopScreenShare;

function resumeDeviceSpeech(){if(!("speechSynthesis" in window))return;try{if(latestUtterance)speechSynthesis.resume()}catch(e){}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"){$("scanStatus").textContent="Safari/iOS có thể tạm ngưng chia sẻ màn hình và quét khi ứng dụng ở nền hoặc khóa máy. Ứng dụng sẽ tiếp tục từ khung hình mới nhất khi bạn quay lại.";}else{resumeDeviceSpeech();if(screenStream){$("scanStatus").textContent="Đã quay lại Safari · tiếp tục quét bàn cờ.";processScreenFrame(true);startAutoScan()}}});
window.addEventListener("pageshow",resumeDeviceSpeech);
window.addEventListener("focus",resumeDeviceSpeech);

async function loadRecognizer(){
 if(recognizer)return recognizer;
 $("recognitionStatus").textContent="Đang tải mô hình AI nhận diện (lần đầu)…";
 const mod=await import("https://esm.sh/@scoriiu/fenshot@0.1.6?bundle");
 recognizerModule=mod;
 if(typeof mod.createRecognizer!=="function"||typeof mod.resolveOrientation!=="function"||typeof mod.placementToFen!=="function"){
  throw Error("Gói nhận diện không cung cấp đủ hàm cần thiết; chưa thể nhận diện bàn cờ.");
 }
 recognizer=mod.createRecognizer({
  modelUrl:"https://cdn.jsdelivr.net/npm/@scoriiu/fenshot@0.1.6/model/chess-tiles-v2.onnx",
  wasmPaths:"https://cdn.jsdelivr.net/npm/onnxruntime-web@1.26.0/dist/"
 });
 return recognizer;
}
function placementOnly(fen){return fen.split(/\s+/)[0]}
async function loadChessRules(){
 if(chessModule)return chessModule;
 const mod=await import("https://esm.sh/chess.js@1.4.0?bundle");
 if(typeof mod.Chess!=="function")throw Error("Không tải được bộ luật cờ vua.");
 chessModule=mod;return mod;
}
async function inferNextPosition(previousFen,nextPlacement){
 const {Chess}=await loadChessRules();
 const game=new Chess(previousFen),matches=[];
 for(const move of game.moves({verbose:true})){
  const candidate=new Chess(previousFen);
  candidate.move({from:move.from,to:move.to,promotion:move.promotion});
  if(candidate.fen().split(" ")[0]===nextPlacement)matches.push(candidate.fen());
  if(matches.length>1)break;
 }
 return matches.length===1?matches[0]:null;
}
async function recognizeBestBoardCandidate(source,rec){
 let base=source,ownsBase=false;
 if(!(source&&((source.width&&source.height)||(source.videoWidth&&source.videoHeight)||(source.naturalWidth&&source.naturalHeight)))){base=await createImageBitmap(source);ownsBase=true}
 const width=base.width||base.videoWidth||base.naturalWidth,height=base.height||base.videoHeight||base.naturalHeight;
 const attempts=[base],created=[];
 if(width>0&&height>0){
  const minSide=Math.min(width,height),seen=new Set();
  const addCrop=(ratio,xRatio,yRatio)=>{
   const side=Math.max(96,Math.round(minSide*ratio)),x=Math.max(0,Math.min(width-side,Math.round((width-side)*xRatio))),y=Math.max(0,Math.min(height-side,Math.round((height-side)*yRatio)));
   const key=[x,y,side].join(":");if(seen.has(key))return;seen.add(key);
   const canvas=document.createElement("canvas");canvas.width=side;canvas.height=side;
   canvas.getContext("2d",{alpha:false}).drawImage(base,x,y,side,side,0,0,side,side);
   created.push(createImageBitmap(canvas));
  };
  for(const ratio of [.92,.80,.68,.56])addCrop(ratio,.5,.5);
  for(const y of [0,.5,1])for(const x of [0,.5,1])addCrop(.70,x,y);
  attempts.push(...await Promise.all(created));
 }
 let best=null;
 try{for(const candidate of attempts){const result=await rec.recognize(candidate);if(result&&result.placement){if(!best||(Number(result.meanConfidence)||0)>(Number(best.meanConfidence)||0))best=result;if(result.reliable)return result}}return best}
 finally{for(const candidate of attempts.slice(1)){try{candidate.close()}catch(e){}}if(ownsBase){try{base.close()}catch(e){}}}
}
async function recognizeSource(source,auto=false){
 if(recognitionBusy||(auto&&document.visibilityState!=="visible"))return;
 recognitionBusy=true;
 try{
  $("recognitionStatus").textContent="AI đang đọc lưới 8×8 và nhận diện quân cờ…";
  const rec=await loadRecognizer(),result=await recognizeBestBoardCandidate(source,rec);
  if(!result||!result.placement){$("recognitionStatus").textContent="Chưa tìm thấy bàn cờ";$("recognitionNote").textContent="AI đã thử ảnh toàn màn hình và nhiều vùng cắt tự động nhưng chưa tìm thấy bàn cờ đủ rõ. Hãy phóng to bàn cờ hoặc giữ trọn bốn cạnh trong vùng chia sẻ.";return}
  const resolved=recognizerModule.resolveOrientation(result.placement),placement=typeof resolved==="string"?resolved:resolved.placement;
  const confidence=Math.round((result.meanConfidence||0)*100);
  if(!result.reliable){$("recognitionStatus").textContent="Chưa đủ tin cậy · "+confidence+"%";$("recognitionNote").textContent="AI đã thử nhiều vùng ảnh nhưng một số quân cờ chưa chắc chắn. Chưa phân tích để tránh đưa ra nước đi sai; hãy phóng to bàn cờ.";return}
  const changed=placement!==lastRecognizedPlacement;
  lastRecognizedPlacement=placement;calibrationPlacement=placement;
  $("recognitionStatus").textContent="Đã đọc 64 ô · độ tin cậy "+confidence+"%";
  $("positionSummary").textContent=describePlacement(placement);
  $("recognitionNote").textContent=auto?(changed?"Phát hiện vị trí mới, đang phân tích cả Trắng và Đen.":"Vị trí không đổi, giữ nguyên kết quả."):"Đã lưu ảnh tham chiếu và nhận diện vị trí quân cờ. Đang phân tích cả hai bên.";
  if(!auto||changed)analyzeBothSides(placement,auto);
 }catch(err){$("recognitionStatus").textContent="Lỗi nhận diện";$("recognitionNote").textContent="Không thể xử lý ảnh: "+(err.message||String(err))}
 finally{if(source&&typeof source.close==="function"){try{source.close()}catch(e){}}recognitionBusy=false}
}

function describePlacement(placement){
 const parsed=parseFen(placement+" w - - 0 1"),names={K:"Vua trắng",Q:"Hậu trắng",R:"Xe trắng",B:"Tượng trắng",N:"Mã trắng",P:"Tốt trắng",k:"Vua đen",q:"Hậu đen",r:"Xe đen",b:"Tượng đen",n:"Mã đen",p:"Tốt đen"};
 const entries=[];parsed.board.forEach((piece,index)=>{if(piece)entries.push(files[index%8]+(8-Math.floor(index/8))+": "+names[piece])});
 return entries.length?entries.join(" · "):"Không nhận diện được quân cờ";
}
function fenForPlacement(placement,side){
 // FENShot already infers castling rights from the visible king/rook home squares.
 // Keep its valid FEN intact; never split on an escaped literal "\\s".
 const fen=recognizerModule.placementToFen(placement,side);
 const fields=fen.trim().split(/\s+/);
 if(fields.length!==6||fields[1]!==side)throw Error("Mô hình trả về FEN không hợp lệ: "+fen);
 return fen;
}
async function analyzeBothSides(placement,auto=false){
 try{
  const {Chess}=await loadChessRules();
  const whiteFen=fenForPlacement(placement,"w"),blackFen=fenForPlacement(placement,"b");
  // Reject impossible or malformed positions before they reach the engine.
  new Chess(whiteFen);new Chess(blackFen);
  await startEngine();
  latestPositionFen=whiteFen;
  dualAnalysis={queue:[{side:"w",fen:whiteFen},{side:"b",fen:blackFen}],results:{},active:null,activeEval:"",auto,placement};
  $("engineState").textContent="Đang phân tích hai bên";
  $("analysis").innerHTML="<div class='muted'>Stockfish đang tính phương án cho Trắng và Đen…</div>";
  runNextDualAnalysis();
 }catch(e){
  analysisBusy=false;
  $("engineState").textContent="Không thể phân tích";
  $("analysis").textContent="Không thể phân tích thế cờ: "+(e.message||String(e));
 }
}
function runNextDualAnalysis(){
 if(!dualAnalysis||analysisBusy||!engine||!engineReady)return;
 const item=dualAnalysis.queue.shift();
 if(!item){finishDualAnalysis();return}
 dualAnalysis.active=item;dualAnalysis.activeEval="Chưa có đánh giá";analysisBusy=true;
 try{
  engine.postMessage("ucinewgame");
  engine.postMessage("position fen "+item.fen);
  engine.postMessage("go depth "+$("depth").value);
 }catch(e){
  analysisBusy=false;dualAnalysis.active=null;
  $("engineState").textContent="Lỗi gửi lệnh cho Stockfish";
  $("analysis").textContent=e.message||String(e);
 }
}
function finishDualAnalysis(){
 const d=dualAnalysis;if(!d)return;const w=d.results.w,b=d.results.b;
 $("analysis").innerHTML="<div class='side-result'><h3>Trắng · nước tốt nhất</h3><div class='best'>"+(w?w.move:"Không có")+"</div><div class='eval'>"+(w?w.evaluation:"")+"</div></div><div class='side-result'><h3>Đen · nước tốt nhất</h3><div class='best'>"+(b?b.move:"Không có")+"</div><div class='eval'>"+(b?b.evaluation:"")+"</div></div>";
 $("engineState").textContent="Đã phân tích cả hai bên";lastResult=(w?w.move:"")+(b?" | "+b.move:"");
 lastSpeechText=buildFullSpokenAnalysis(w,b);latestAnalysisResults={w,b};
 $("analyze").disabled=false;if(d.auto){notifyBestMove("Trắng: "+(w?w.move:"không có")+" · Đen: "+(b?b.move:"không có"));if($("autoRead").checked)speakText(lastSpeechText);}dualAnalysis=null;
}
$("recognizeBoard").onclick=async()=>{
 const file=$("imageInput").files[0];
 if(file){await recognizeSource(file,false);return}
 if(screenStream&&$("screenVideo").videoWidth){
  await processScreenFrame(false);
 }else if($("preview").src){
  await recognizeSource($("preview"),false);
 }else{$("recognitionNote").textContent="Hãy tải ảnh bàn cờ hoặc bắt đầu chia sẻ màn hình trước."}
};

function startEngine(){
 if(engine&&engineReady)return Promise.resolve();
 if(enginePromise)return enginePromise;
 enginePromise=new Promise((resolve,reject)=>{
  let settled=false;
  let worker=null,blobUrl=null;
  const cleanup=()=>{if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null}};
  const fail=message=>{
   if(settled)return;settled=true;clearTimeout(timer);cleanup();
   if(worker){worker.terminate();if(engine===worker)engine=null}
   engineReady=false;enginePromise=null;
   reject(Error(message));
  };
  const timer=setTimeout(()=>fail("Stockfish không phản hồi sau 25 giây. Hãy tải lại trang hoặc kiểm tra kết nối CDN."),25000);
  try{
   const code='importScripts("https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js");';
   blobUrl=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
   worker=new Worker(blobUrl);engine=worker;
   worker.onmessage=e=>{
    const line=String(e.data||"");
    if(line==="uciok"){worker.postMessage("isready");return}
    if(line==="readyok"){
     if(!settled){settled=true;clearTimeout(timer);cleanup();engineReady=true;enginePromise=null;resolve()}
     return;
    }
    if(line.startsWith("info depth")){
     const m=line.match(/depth (\d+).*?score (cp|mate) (-?\d+).*? pv ([a-h][1-8][a-h][1-8][qrbn]?)/);
     if(m&&dualAnalysis&&dualAnalysis.active){
      const score=Number(m[3]);
      const signed=dualAnalysis.active.side==="b"?-score:score;
      const mateText=signed>0?"chiếu hết cho Trắng trong "+Math.abs(score)+" nước":signed<0?"chiếu hết cho Đen trong "+Math.abs(score)+" nước":"thế chiếu hết chưa xác định";
      const ev=m[2]==="mate"?mateText:"đánh giá "+(signed/100).toFixed(2)+" theo góc nhìn Trắng";
      dualAnalysis.activeEval="Độ sâu "+m[1]+" · "+ev;
     }
    }
    if(line.startsWith("bestmove")){
     const m=line.match(/bestmove (\S+)/);
     analysisBusy=false;
     if(engineTestResolve){
      const done=engineTestResolve;engineTestResolve=null;done(m&&m[1]&&m[1]!=="(none)"?m[1]:null);
     }else if(dualAnalysis&&dualAnalysis.active){
      const active=dualAnalysis.active;
      dualAnalysis.results[active.side]={move:m&&m[1]!=="(none)"?m[1]:"Không có",evaluation:dualAnalysis.activeEval,fen:active.fen};
      dualAnalysis.active=null;
     }
     // Always resume the current queue. A newer screen position may have
     // replaced the old analysis while Stockfish was still thinking.
     if(dualAnalysis)runNextDualAnalysis();
    }
   };
   worker.onerror=()=>fail("Không tải được Stockfish từ CDN hoặc worker bị trình duyệt chặn.");
   worker.postMessage("uci");
  }catch(e){fail("Không thể khởi động Stockfish: "+(e.message||String(e)))}
 });
 return enginePromise;
}
function testEngineSearch(fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"){
 if(!engine||!engineReady)return Promise.reject(Error("Stockfish chưa sẵn sàng."));
 if(analysisBusy||dualAnalysis)return Promise.reject(Error("Hãy đợi lượt phân tích hiện tại kết thúc rồi chạy kiểm định."));
 return new Promise((resolve,reject)=>{
  let settled=false;
  const timer=setTimeout(()=>{
   if(settled)return;settled=true;engineTestResolve=null;analysisBusy=false;
   try{engine.postMessage("stop")}catch(e){}
   if(dualAnalysis)runNextDualAnalysis();
   reject(Error("Stockfish đã sẵn sàng nhưng không trả về nước đi thử trong 15 giây."));
  },15000);
  engineTestResolve=move=>{
   if(settled)return;settled=true;clearTimeout(timer);
   if(move)resolve(move);else reject(Error("Stockfish không trả về nước đi hợp lệ cho thế khai cuộc."));
  };
  analysisBusy=true;
  try{engine.postMessage("ucinewgame");engine.postMessage("position fen "+fen);engine.postMessage("go depth 1")}
  catch(e){clearTimeout(timer);settled=true;engineTestResolve=null;analysisBusy=false;reject(e)}
 });
}
async function runTrainingSimulation(){
 const button=$("runSimulation"),report=$("simulationReport");
 button.disabled=true;$("simulationState").textContent="Đang kiểm định…";
 report.textContent="Đang tạo bộ thế cờ mẫu và kiểm tra 64 ô, 12 loại quân…";
 const fixtures=[
  ["Vị trí khai cuộc","rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"],
  ["Khai cuộc Ý","r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4"],
  ["Phòng thủ Sicilian","rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2"],
  ["Tàn cuộc tốt","8/8/4k3/8/4K3/8/4P3/8 w - - 0 1"],
  ["Thế phong cấp","4k3/P7/8/8/8/8/8/4K3 w - - 0 1"],
  ["Quyền nhập thành","r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"]
 ];
 const checks=[],symbols=new Set(),coords=new Set();
 try{
  for(let i=0;i<64;i++)coords.add(files[i%8]+(8-Math.floor(i/8)));
  if(coords.size!==64)throw Error("Bộ tọa độ không đủ 64 ô.");
  for(const [name,fen] of fixtures){
   const parsed=parseFen(fen);
   if(parsed.board.length!==64)throw Error(name+": không đủ 64 ô.");
   parsed.board.forEach(p=>{if(p)symbols.add(p)});
   checks.push(name+": FEN hợp lệ, đủ 64 ô");
  }
  const expected="KQRBNPkqrbnp";
  if([...expected].some(p=>!symbols.has(p)))throw Error("Bộ mẫu chưa bao phủ đủ 12 loại quân.");
  checks.push("12/12 loại quân Trắng/Đen đã được bao phủ");
  checks.push("64/64 tọa độ a8–h1 duy nhất");
  $("simulationState").textContent="Đang tải mô hình nhận diện…";
  const rec=await loadRecognizer();
  if(typeof rec.warmUp==="function")await Promise.resolve(rec.warmUp());
  checks.push("Mô hình FENShot/ONNX đã khởi tạo");
  $("simulationState").textContent="Đang kiểm tra luật và engine…";
  const {Chess}=await loadChessRules();
  for(const [name,fen] of fixtures){
   const game=new Chess(fen);
   if(game.moves().length===0)throw Error(name+": không sinh được nước đi hợp lệ.");
   checks.push(name+": "+game.moves().length+" nước đi hợp lệ");
  }
  await startEngine();
  checks.push("Stockfish đã hoàn tất bắt tay UCI");
  const whiteTestFen=fixtures[0][1];
  const blackTestFen=whiteTestFen.replace(" w "," b ");
  const whiteTestMove=await testEngineSearch(whiteTestFen);
  checks.push("Stockfish phân tích được lượt Trắng: "+whiteTestMove);
  const blackTestMove=await testEngineSearch(blackTestFen);
  checks.push("Stockfish phân tích được lượt Đen: "+blackTestMove);
  report.innerHTML="<strong>Kiểm định hoàn tất</strong><ul>"+checks.map(x=>"<li>✓ "+x+"</li>").join("")+"</ul><p class='hint'>Đây là kiểm định mô phỏng cấu trúc, luật cờ và khả năng khởi động mô hình/engine. Độ chính xác nhận diện ảnh thực tế vẫn cần được đo bằng bộ ảnh bàn cờ gán nhãn và thiết bị/trình duyệt thực tế.</p>";
  $("simulationState").textContent="Đạt "+checks.length+" phép kiểm tra";
 }catch(e){
  report.innerHTML="<strong>Kiểm định chưa đạt</strong><p>"+String(e.message||e)+"</p><ul>"+checks.map(x=>"<li>✓ "+x+"</li>").join("")+"</ul>";
  $("simulationState").textContent="Có lỗi cần sửa";
 }finally{button.disabled=false}
}
$("runSimulation").onclick=runTrainingSimulation;

$("analyze").onclick=()=>{if(calibrationPlacement)analyzeBothSides(calibrationPlacement,false);else $("analysis").textContent="Hãy tải ảnh bàn cờ để AI nhận diện trước."};
function squareName(square){
 if(!/^[a-h][1-8]$/.test(square))return square;
 const filesVi={a:"a",b:"bê",c:"xê",d:"dê",e:"e",f:"ép",g:"giê",h:"hát"};
 return "ô "+filesVi[square[0]]+" "+square[1];
}
function spokenMove(fen,move,side){
 if(!move||move==="Không có")return "Không tìm thấy nước đi hợp lệ.";
 const pieceNames={K:"vua",Q:"hậu",R:"xe",B:"tượng",N:"mã",P:"tốt",k:"vua",q:"hậu",r:"xe",b:"tượng",n:"mã",p:"tốt"};
 let pieceName="quân";
 try{const parsed=parseFen(fen);const sq=move.slice(0,2),index=(8-Number(sq[1]))*8+"abcdefgh".indexOf(sq[0]);pieceName=pieceNames[parsed.board[index]]||pieceName;}catch(e){}
 const from=squareName(move.slice(0,2)),to=squareName(move.slice(2,4));
 const promotion=move.length>4?" và phong cấp thành "+({q:"hậu",r:"xe",b:"tượng",n:"mã"}[move[4]]||""):"";
 return "Bên "+(side==="w"?"Trắng":"Đen")+". Nên đi "+pieceName+" từ "+from+" đến "+to+promotion+".";
}
function buildFullSpokenAnalysis(w,b){
 return "Đã phân tích xong thế cờ. "+(w?spokenMove(w.fen,w.move,"w"):"Chưa có nước đi cho bên Trắng.")+" "+(w&&w.evaluation?w.evaluation+". ":"")+(b?spokenMove(b.fen,b.move,"b"):"Chưa có nước đi cho bên Đen.")+" "+(b&&b.evaluation?b.evaluation+". ":"")+"Đây là hai phương án giả định độc lập cho từng bên.";
}
function refreshVoiceList(){
 if(!("speechSynthesis" in window))return;
 const select=$("voiceChoice");if(!select)return;
 const voices=speechSynthesis.getVoices();
 const vi=voices.filter(v=>(v.lang||"").toLowerCase().startsWith("vi"));
 const list=vi.length?vi:voices;
 select.innerHTML="";
 const auto=document.createElement("option");auto.value="";auto.textContent=vi.length?"Tự động · giọng tiếng Việt":"Tự động · giọng thiết bị";select.append(auto);
 list.forEach(v=>{const o=document.createElement("option");o.value=v.voiceURI;o.textContent=v.name+" · "+v.lang;select.append(o)});
 select.value=selectedVoiceURI;
 $("voiceStatus").textContent=vi.length?"Tìm thấy "+vi.length+" giọng tiếng Việt trên thiết bị.":"Thiết bị chưa cung cấp giọng tiếng Việt; có thể cài thêm giọng trong cài đặt hệ thống.";
}
function restartVoiceRecognition(delay=450){
 if(!voiceListening||!voiceRecognition||window.speechSynthesis?.speaking)return;
 clearTimeout(voiceRestartTimer);
 voiceRestartTimer=setTimeout(()=>{
  if(!voiceListening||window.speechSynthesis?.speaking)return;
  try{voiceRecognition.start();$("talkMic").textContent="■ Đang lắng nghe";$("voiceStatus").textContent="Trợ lý đang lắng nghe. Bạn có thể nói tiếp bất cứ lúc nào."}
  catch(e){/* The browser may still be closing the previous recognition session. onend will retry. */}
 },delay);
}
let speechQueue=[],speechQueueToken=0;
function speakNextChunk(token){
 if(token!==speechQueueToken)return;
 const chunk=speechQueue.shift();
 if(!chunk){latestUtterance=null;if(voiceListening){$("voiceStatus").textContent="Đã trả lời xong. Tôi đang tiếp tục lắng nghe.";restartVoiceRecognition(650)}else $("voiceStatus").textContent="Đã đọc xong.";return}
 const utterance=new SpeechSynthesisUtterance(chunk);latestUtterance=utterance;utterance.lang="vi-VN";utterance.rate=Number($("voiceRate")?.value||0.9);utterance.pitch=1;
 const voice=speechSynthesis.getVoices().find(v=>v.voiceURI===selectedVoiceURI)||speechSynthesis.getVoices().find(v=>(v.lang||"").toLowerCase().startsWith("vi"));if(voice)utterance.voice=voice;
 utterance.onstart=()=>{$("voiceStatus").textContent="Trợ lý đang trả lời bằng giọng nói…"};
 utterance.onend=()=>{latestUtterance=null;speakNextChunk(token)};
 utterance.onerror=e=>{$("voiceStatus").textContent="Giọng đọc bị gián đoạn: "+e.error;if(token===speechQueueToken)speakNextChunk(token)};
 speechSynthesis.speak(utterance);
}
function speakText(text){
 if(!text||!("speechSynthesis" in window)){if($("voiceStatus"))$("voiceStatus").textContent="Trình duyệt không hỗ trợ đọc văn bản.";return false}
 try{
  if(voiceRecognition&&voiceListening){try{voiceRecognition.stop()}catch(e){}}
  speechQueueToken++;const token=speechQueueToken;speechQueue=[];speechSynthesis.cancel();
  const sentences=String(text).match(/[^.!?。！？]+[.!?。！？]?/g)||[String(text)];let chunk="";
  for(const sentence of sentences){const part=sentence.trim();if(!part)continue;if((chunk+" "+part).trim().length>210&&chunk){speechQueue.push(chunk.trim());chunk=part}else chunk+=(chunk?" ":"")+part}
  if(chunk)speechQueue.push(chunk.trim());speakNextChunk(token);return true;
 }catch(e){console.warn("Không thể đọc kết quả:",e);if(voiceListening)restartVoiceRecognition(700);return false}
}
$("voiceChoice").onchange=e=>{selectedVoiceURI=e.target.value};
$("voiceRate").onchange=()=>{};
$("enableVoice").onclick=()=>{
 if(!("speechSynthesis" in window)){$("voiceStatus").textContent="Trình duyệt không hỗ trợ giọng nói.";return}
 refreshVoiceList();
 speakText("Xin chào. Tôi là trợ lý cờ vua. Bạn cứ nói chuyện tự nhiên, tôi sẽ lắng nghe, trả lời bằng giọng nói và tiếp tục chờ câu hỏi tiếp theo.");
};
if("speechSynthesis" in window){refreshVoiceList();speechSynthesis.onvoiceschanged=refreshVoiceList;}
$("speak").onclick=()=>{if(!lastResult){speakText("Hiện chưa có kết quả phân tích. Bạn có thể chia sẻ màn hình hoặc hỏi tôi một câu bất kỳ.");return}speakText(lastSpeechText||"Chưa có nội dung phân tích để đọc.")};

let voiceRecognition=null,voiceListening=false,conversationHistory=[],lastSpokenSide="both",latestAnalysisResults={},latestPositionFen="",assistantActive=false,voiceRestartTimer=null,assistantRequestQueue=Promise.resolve();
function addConversationMessage(role,message){
 const log=$("conversationLog");if(!log)return;
 const item=document.createElement("div");item.className="chat-message "+role;
 const who=document.createElement("strong");who.textContent=role==="user"?"Bạn":"Trợ lý";item.append(who);
 const body=document.createElement("p");body.textContent=message;item.append(body);log.append(item);log.scrollTop=log.scrollHeight;
 conversationHistory.push({role,message});if(conversationHistory.length>20)conversationHistory.shift();
}
function currentAnalysisAnswer(question){
 const q=question.toLowerCase(),results=dualAnalysis?dualAnalysis.results:latestAnalysisResults;
 const w=results.w,b=results.b,hasW=!!w&&w.move&&w.move!=="Không có",hasB=!!b&&b.move&&b.move!=="Không có";
 const fmt=(r,side)=>r?spokenMove(r.fen,r.move,side)+". "+(r.evaluation||"Chưa có đánh giá."):"Chưa có nước đi hợp lệ cho bên này.";
 if(!hasW&&!hasB)return "Tôi đã nghe bạn nói: "+question+". Hiện tôi chưa nhận diện được thế cờ hoặc chưa có kết quả Stockfish, nhưng tôi vẫn đang ở đây và có thể trò chuyện với bạn. Bạn có thể mô tả điều muốn hỏi, hoặc chia sẻ màn hình để tôi phân tích bàn cờ.";
 const wantsWhite=/trắng|white/.test(q),wantsBlack=/đen|black/.test(q),selected=wantsWhite?(hasW?w:null):wantsBlack?(hasB?b:null):null;
 if(selected)return fmt(selected,wantsWhite?"w":"b");
 if(/vì sao|tại sao|giải thích|why/.test(q)){const target=lastSpokenSide==="w"?w:lastSpokenSide==="b"?b:(hasW?w:b),side=target===w?"w":"b";return target?"Phương án tốt nhất hiện tại là "+fmt(target,side)+" Stockfish chọn nước này theo đánh giá tổng thể. Tôi chưa có biến phân tích nhiều nước nên không muốn bịa lý do cụ thể.":"Tôi chưa có kết quả để giải thích, nhưng vẫn có thể trò chuyện với bạn."}
 return "Tôi đã nghe bạn hỏi: "+question+". Với dữ liệu hiện có, phương án Trắng là "+fmt(w,"w")+" Phương án Đen là "+fmt(b,"b")+" Bạn muốn tôi giải thích thêm phần nào?";
}
async function processVoiceQuestion(raw){
 const question=String(raw||"").trim();if(!question)return;
 addConversationMessage("user",question);
 const send=$("talkSend");if(send)send.disabled=true;
 $("voiceStatus").textContent="Tôi đã nghe bạn. Đang suy nghĩ câu trả lời…";
 let answer="";
 try{
  const history=conversationHistory.slice(-12).map(x=>({role:x.role==="assistant"?"assistant":"user",content:x.message}));
  const context={fen:latestPositionFen||null,recognizedPosition:lastRecognizedPlacement||null,pieces:$("positionSummary")?.textContent||"",stockfish:{white:latestAnalysisResults.w?{bestMove:latestAnalysisResults.w.move,evaluation:latestAnalysisResults.w.evaluation}:null,black:latestAnalysisResults.b?{bestMove:latestAnalysisResults.b.move,evaluation:latestAnalysisResults.b.evaluation}:null},screenSharing:!!screenStream,hasRecognizedPosition:!!lastRecognizedPlacement,note:"Nếu chưa có bàn cờ hoặc kết quả Stockfish, hãy trả lời câu hỏi trò chuyện thông thường một cách tự nhiên; đừng bắt người dùng phải cung cấp bàn cờ."};
  const response=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:history,context})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||"Không kết nối được mô hình hội thoại.");
  answer=String(data.answer||"").trim();if(!answer)throw Error("Mô hình chưa trả về câu trả lời.");
 }catch(error){
  answer=currentAnalysisAnswer(question);
  const message=String(error.message||error);
  if(message.includes("OPENAI_API_KEY")||message.includes("chưa được cấu hình")){$("voiceStatus").textContent="Chưa cấu hình khóa API trên máy chủ. Đang dùng câu trả lời dự phòng.";answer+=" Khả năng trò chuyện tự nhiên bằng mô hình ngôn ngữ sẽ hoạt động sau khi chủ dự án cấu hình API key trên Vercel."}
  else{$("voiceStatus").textContent="Kết nối mô hình gặp lỗi; đang dùng câu trả lời dự phòng.";answer+=" Hiện kết nối mô hình hội thoại đang gặp sự cố."}
 }
 addConversationMessage("assistant",answer);
 speakText(answer);
 if(send)send.disabled=false;
}
function handleVoiceQuestion(raw){
 const question=String(raw||"").trim();if(!question)return;
 assistantRequestQueue=assistantRequestQueue.then(()=>processVoiceQuestion(question)).catch(error=>{console.error("Voice conversation error",error);});
 return assistantRequestQueue;
}
function setupVoiceConversation(){
 const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 const mic=$("talkMic"),input=$("talkInput"),send=$("talkSend");
 if(SpeechRecognition){
  voiceRecognition=new SpeechRecognition();voiceRecognition.lang="vi-VN";voiceRecognition.continuous=true;voiceRecognition.interimResults=false;voiceRecognition.maxAlternatives=1;
  voiceRecognition.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++){if(e.results[i].isFinal){const t=e.results[i][0].transcript.trim();if(t)handleVoiceQuestion(t)}}};
  voiceRecognition.onerror=e=>{
   $("voiceStatus").textContent="Micro gặp thông báo: "+e.error+". Nếu trình duyệt cho phép, trợ lý sẽ tiếp tục nghe; bạn cũng có thể nhập câu hỏi.";
   if(e.error==="not-allowed"||e.error==="service-not-allowed"){voiceListening=false;mic.textContent="🎙 Bật micro"}
  };
  voiceRecognition.onend=()=>{if(voiceListening&&!window.speechSynthesis?.speaking)restartVoiceRecognition(650);else if(!voiceListening)mic.textContent="🎙 Bật micro"};
  mic.onclick=()=>{
   if(voiceListening){voiceListening=false;clearTimeout(voiceRestartTimer);try{voiceRecognition.stop()}catch(e){}mic.textContent="🎙 Bật micro";$("voiceStatus").textContent="Đã tắt micro.";return}
   voiceListening=true;restartVoiceRecognition(100);mic.textContent="■ Đang bật micro";$("voiceStatus").textContent="Đang xin quyền nghe tiếng Việt…";
  };
 }else{
  mic.disabled=true;mic.textContent="Micro không hỗ trợ";
  $("voiceStatus").textContent="Trình duyệt này không hỗ trợ nhận giọng nói trực tiếp. Bạn vẫn có thể nhập câu hỏi và nghe câu trả lời.";
 }
 send.onclick=()=>{const q=input.value;input.value="";handleVoiceQuestion(q)};
 input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();send.click()}});
}

checkScreenCaptureSupport();
setupVoiceConversation();
const activate=$("activateAssistant");
if(activate)activate.onclick=()=>{assistantActive=!assistantActive;activate.classList.toggle("active",assistantActive);activate.textContent=assistantActive?"● Trợ lý AI đang bật":"✦ Kích hoạt trợ lý AI";$("voicePanel").scrollIntoView({behavior:"smooth",block:"start"});if(assistantActive){if(screenStream){startAutoScan();$("scanStatus").textContent="Trợ lý đang bật và tiếp tục quét màn hình khi trang được phép hoạt động.";}else{$("recognitionNote").textContent="Trợ lý đã bật. Hãy nhấn “Chia sẻ màn hình” để AI nhìn thấy bàn cờ, sau đó bật micro để trò chuyện.";}if(voiceRecognition&&!voiceListening){try{voiceListening=true;voiceRecognition.start();$("talkMic").textContent="■ Tắt micro";$("voiceStatus").textContent="Trợ lý đã kích hoạt và đang nghe câu hỏi tiếng Việt.";}catch(e){voiceListening=false;$("voiceStatus").textContent="Trợ lý đã bật. Hãy nhấn nút micro trong khung hội thoại.";}}}else{if(voiceRecognition&&voiceListening){voiceListening=false;voiceRecognition.stop();}$("talkMic").textContent="🎙 Bật micro";$("voiceStatus").textContent="Trợ lý đã tắt.";}};
if("serviceWorker" in navigator)window.addEventListener("load",async()=>{try{pwaRegistration=await navigator.serviceWorker.register("./sw.js")}catch(e){console.warn("Service worker registration failed",e)}});
