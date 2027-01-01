const $=id=>document.getElementById(id);
const glyph={K:"♔",Q:"♕",R:"♖",B:"♗",N:"♘",P:"♙",k:"♚",q:"♛",r:"♜",b:"♝",n:"♞",p:"♟"};
const initial="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
let squares=Array(64).fill(""),turn="w",castling="KQkq",selectedPiece="P",engine=null,engineReady=false,lastResult="",latestFen=initial,recognizer=null,recognizerModule=null,recognitionBusy=false,lastRecognizedPlacement="",lastAutoAnalysisAt=0;
const files="abcdefgh";
function parseFen(fen){const parts=fen.trim().split(/\s+/);if(parts.length<4)throw Error("FEN cần tối thiểu 4 trường.");const rows=parts[0].split("/");if(rows.length!==8)throw Error("FEN phải có 8 hàng.");const out=[];for(const row of rows){let count=0;for(const c of row){if(/[1-8]/.test(c)){count+=Number(c);for(let i=0;i<Number(c);i++)out.push("");}else if(glyph[c]){count++;out.push(c)}else throw Error("Ký tự FEN không hợp lệ.");}if(count!==8)throw Error("Mỗi hàng FEN phải có đúng 8 ô.");}return {board:out,turn:parts[1]==="b"?"b":"w",castling:parts[2]||"-"}}
function toFen(){let rows=[];for(let r=0;r<8;r++){let s="",empty=0;for(let c=0;c<8;c++){const p=squares[r*8+c];if(!p)empty++;else{if(empty)s+=empty,empty=0;s+=p}}if(empty)s+=empty;rows.push(s)}return rows.join("/")+" "+turn+" "+castling+" - 0 1"}
function render(){const b=$("board");b.innerHTML="";squares.forEach((p,i)=>{const el=document.createElement("button");el.className="square "+((Math.floor(i/8)+i%8)%2?"dark":"light")+(i===selectedSquare?" selected":"");el.type="button";el.textContent=glyph[p]||"";el.setAttribute("aria-label",files[i%8]+(8-Math.floor(i/8))+" "+(p||"trống"));el.onclick=()=>{squares[i]=selectedPiece==="."?"":selectedPiece;render()};b.append(el)});$("fen").value=toFen()}
let selectedSquare=-1;
function picker(){const p=$("piecePicker");p.innerHTML="";["K","Q","R","B","N","P","k","q","r","b","n","p","."].forEach(x=>{const bt=document.createElement("button");bt.textContent=x==="."?"⌫":glyph[x];bt.title=x==="."?"Xóa ô":x;bt.onclick=()=>{selectedPiece=x;[...p.children].forEach(c=>c.style.outline="");bt.style.outline="2px solid #e8bd70"};p.append(bt)});p.firstChild.click()}
function setFen(v){const x=parseFen(v);squares=x.board;turn=x.turn;castling=x.castling;$("turn").value=turn;render()}
$("turn").onchange=e=>{turn=e.target.value;$("turnConfirmed").checked=false;$("engineState").textContent="Chờ xác nhận lượt đi";render()};$("applyFen").onclick=()=>{try{setFen($("fen").value);$("recognitionNote").textContent="Đã nạp FEN. Hãy xác nhận vị trí và quyền nhập thành trước khi phân tích."}catch(e){alert(e.message)}};
$("copyFen").onclick=async()=>{await navigator.clipboard.writeText(toFen());$("copyFen").textContent="Đã sao chép";setTimeout(()=>$("copyFen").textContent="Sao chép FEN",1300)};
$("resetBoard").onclick=()=>setFen(initial);
$("imageInput").onchange=async e=>{const f=e.target.files[0];if(!f)return;const u=URL.createObjectURL(f);$("preview").src=u;$("imageWrap").hidden=false;$("recognitionNote").textContent="Đã tải ảnh. Bắt đầu AI nhận diện bàn cờ…";await recognizeSource(f,false)};
$("clearImage").onclick=()=>{$("imageInput").value="";$("imageWrap").hidden=true;$("preview").removeAttribute("src")};
let screenStream=null,scanTimer=null,lastFrameAt=0,analysisBusy=false,pendingAnalysisFen=null,pwaRegistration=null;
let chessModule=null,lastTrustedFen=null,lastSpeechText="",lastEvaluationText="";
function checkScreenCaptureSupport(){const secure=window.isSecureContext;const supported=!!(navigator.mediaDevices&&typeof navigator.mediaDevices.getDisplayMedia==="function");const el=$("screenSupportStatus");if(!secure){el.textContent="Cần mở ứng dụng bằng địa chỉ HTTPS an toàn để dùng chia sẻ màn hình.";$("shareScreen").disabled=true;return}if(supported){el.textContent="Thiết bị có hỗ trợ chia sẻ màn hình qua trình duyệt. Trên iPhone, hãy dùng Safari iOS 27 trở lên và chấp thuận hộp thoại chia sẻ của iOS.";$("shareScreen").disabled=false}else{el.textContent="Trình duyệt hiện tại chưa hỗ trợ API chia sẻ màn hình. Hãy thử Safari iOS 27 trở lên; nếu vẫn không có, dùng tải ảnh bàn cờ.";$("shareScreen").disabled=true}}
function captureCurrentFrame(manual=false){const v=$("screenVideo");if(!v.videoWidth||!v.videoHeight)return false;const c=document.createElement("canvas");c.width=v.videoWidth;c.height=v.videoHeight;c.getContext("2d",{alpha:false}).drawImage(v,0,0);$("preview").src=c.toDataURL("image/jpeg",0.82);$("imageWrap").hidden=false;lastFrameAt=Date.now();$("scanStatus").textContent=(manual?"Đã chụp thủ công":"Đã lấy khung hình")+" · "+new Date(lastFrameAt).toLocaleTimeString("vi-VN")+" · "+v.videoWidth+"×"+v.videoHeight;return true}
function stopAutoScan(){if(scanTimer){clearInterval(scanTimer);scanTimer=null}}
async function processScreenFrame(auto=false){
 const video=$("screenVideo");
 if(!screenStream||!video.videoWidth||recognitionBusy)return false;
 const canvas=document.createElement("canvas");
 canvas.width=video.videoWidth;canvas.height=video.videoHeight;
 const context=canvas.getContext("2d",{alpha:false});
 if(!context)return false;
 context.drawImage(video,0,0);
 $("preview").src=canvas.toDataURL("image/jpeg",0.88);
 $("imageWrap").hidden=false;
 lastFrameAt=Date.now();
 $("scanStatus").textContent=(auto?"Tự động chụp và chuyển khung hình vào bộ nhận diện":"Đã chụp và chuyển khung hình vào bộ nhận diện")+" · "+new Date(lastFrameAt).toLocaleTimeString("vi-VN");
 await recognizeSource(await createImageBitmap(canvas),auto);
 return true;
}
function startAutoScan(){
 stopAutoScan();
 if($("autoScan").checked&&screenStream){
  $("scanStatus").textContent="Đang tự động chụp khung hình và đưa trực tiếp vào cùng bộ nhận diện/phân tích ảnh tải lên.";
  scanTimer=setInterval(()=>{if(document.visibilityState==="visible")processScreenFrame(true)},2500);
 }
}
async function requestAnalysisNotifications(){if(!("Notification" in window)){ $("scanStatus").textContent="Trình duyệt không hỗ trợ thông báo hệ thống.";return false;}if(Notification.permission==="granted")return true;if(Notification.permission==="denied"){ $("scanStatus").textContent="Thông báo đang bị chặn trong cài đặt trình duyệt.";return false;}try{const permission=await Notification.requestPermission();if(permission!=="granted")$("scanStatus").textContent="Bạn chưa cấp quyền thông báo.";return permission==="granted";}catch(e){return false;}}
async function notifyBestMove(move){if(!("Notification" in window)||Notification.permission!=="granted")return;try{const reg=pwaRegistration||await navigator.serviceWorker.ready;await reg.showNotification("Chess AI · Có gợi ý mới",{body:"Nước đi tốt nhất: "+move+". Mở Chess AI để xem thế cờ và đánh giá.",tag:"chess-ai-best-move",renotify:true});}catch(e){console.warn("Không thể gửi thông báo:",e)}}
function stopScreenShare(){stopAutoScan();if(screenStream){screenStream.getTracks().forEach(track=>track.stop());screenStream=null}$("screenVideo").srcObject=null;$("screenPanel").hidden=true;$("shareScreen").disabled=false;$("shareScreen").textContent="▣ Chia sẻ màn hình"}
$("shareScreen").onclick=async()=>{if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia){$("recognitionNote").textContent="Trình duyệt này chưa cung cấp chức năng chia sẻ màn hình. Hãy thử mở bằng Safari phiên bản mới nhất hoặc tải ảnh bàn cờ.";return}try{await requestAnalysisNotifications();screenStream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:10},audio:false});lastRecognizedPlacement="";lastTrustedFen=null;$("turnConfirmed").checked=false;$("screenVideo").srcObject=screenStream;$("screenPanel").hidden=false;$("shareScreen").disabled=true;$("shareScreen").textContent="Đang chia sẻ…";$("screenState").textContent="Đã kết nối màn hình";await $("screenVideo").play();screenStream.getVideoTracks()[0].addEventListener("ended",stopScreenShare,{once:true});$("recognitionNote").textContent="Đã bắt đầu chia sẻ. Mỗi khung hình được chụp tự động và đưa vào đúng bộ nhận diện ảnh đang dùng cho ảnh tải lên; khi đã xác nhận lượt đi, các thế cờ mới sẽ tự động được phân tích và kết quả hiển thị trong mục Gợi ý nước đi.";await processScreenFrame(false);startAutoScan();}catch(e){$("recognitionNote").textContent=e.name==="NotAllowedError"?"Bạn đã hủy hoặc từ chối chia sẻ màn hình. Hãy cho phép chia sẻ rồi thử lại.":"Không thể chia sẻ màn hình trên trình duyệt này. Hãy thử tải ảnh bàn cờ."}};
$("captureFrame").onclick=async()=>{if(!await processScreenFrame(false))$("scanStatus").textContent="Chưa nhận được hình ảnh màn hình hoặc bộ nhận diện đang xử lý khung hình trước.";};
$("stopShare").onclick=stopScreenShare;
$("autoScan").onchange=startAutoScan;
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")$("scanStatus").textContent="Trang đang ở nền: iOS có thể hạn chế hoặc tạm ngưng xử lý khung hình. Không thể đảm bảo quét liên tục nếu rời Safari hoặc khóa máy.";else if(screenStream){$("scanStatus").textContent="Trang đã hoạt động trở lại; tiếp tục chụp và phân tích khung hình.";processScreenFrame(true)}});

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
function updateBoardFromPlacement(placement){
 const parsed=parseFen(placement+" "+turn+" - - 0 1");
 squares=parsed.board;render();
}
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
async function recognizeSource(source,auto=false){
 if(recognitionBusy)return;
 if(auto&&document.visibilityState!=="visible")return;
 recognitionBusy=true;
 try{
  $("recognitionStatus").textContent="Đang nhận diện bàn cờ và 64 ô…";
  const rec=await loadRecognizer();
  const result=await rec.recognize(source);
  if(!result||!result.placement){$("recognitionStatus").textContent="Không tìm thấy bàn cờ";$("recognitionNote").textContent="AI chưa tìm thấy bàn cờ rõ ràng. Hãy chụp lại sao cho đủ 4 cạnh bàn cờ, không nghiêng và không bị che.";return}
  const resolved=recognizerModule.resolveOrientation(result.placement);
  const placement=typeof resolved==="string"?resolved:resolved.placement;
  const orientation=typeof resolved==="string"?"":resolved.orientation;
  if(!result.reliable){
   $("recognitionStatus").textContent="Nhận diện chưa chắc chắn · "+Math.round(result.minConfidence*100)+"% ô thấp nhất";
   $("recognitionNote").textContent="AI đã tìm thấy bàn cờ nhưng có ô chưa chắc chắn. Hãy kiểm tra và sửa bàn cờ bên dưới trước khi phân tích. Không tự động đưa ra nước đi từ kết quả chưa tin cậy.";
   updateBoardFromPlacement(placement);return;
  }
  const changed=placement!==lastRecognizedPlacement;
  updateBoardFromPlacement(placement);
  lastRecognizedPlacement=placement;
  $("recognitionStatus").textContent="Đã nhận diện · độ tin cậy "+Math.round(result.meanConfidence*100)+"%";
  if(!changed){$("recognitionNote").textContent="Đã quét: thế cờ không thay đổi. Giữ nguyên kết quả phân tích hiện tại.";return}
  if($("turnConfirmed").checked&&lastTrustedFen){
   $("recognitionNote").textContent="Phát hiện nước đi mới. Đang kiểm tra nước đi hợp lệ…";
   try{
    const inferred=await inferNextPosition(lastTrustedFen,placement);
    if(inferred){
     lastTrustedFen=inferred;const parts=inferred.split(" ");turn=parts[1];castling=parts[2];
     $("turn").value=turn;$("fen").value=inferred;
     $("recognitionNote").textContent="Đã nhận diện nước đi hợp lệ. Tự động cập nhật lượt đi và phân tích thế cờ mới.";
     lastAutoAnalysisAt=Date.now();analyzePosition();
    }else{
     lastTrustedFen=null;$("turnConfirmed").checked=false;
     $("recognitionNote").textContent="Bàn cờ thay đổi nhưng không khớp duy nhất một nước đi hợp lệ. Có thể đã đi nhiều nước hoặc ảnh chưa ổn định. Hãy kiểm tra và xác nhận lại lượt đi.";
     $("engineState").textContent="Cần xác nhận lại lượt đi";$("analysis").textContent="Tạm dừng phân tích tự động để tránh gợi ý sai bên.";
    }
   }catch(ruleError){lastTrustedFen=null;$("turnConfirmed").checked=false;$("recognitionNote").textContent="Không xác định được lượt đi tự động: "+ruleError.message+". Hãy xác nhận lại lượt đi."}
  }else{
   turn=$("turn").value;castling="-";
   const fields=recognizerModule.placementToFen(placement,turn).split(" ");
   fields[1]=turn;fields[2]="-";fields[3]="-";fields[4]="0";fields[5]="1";$("fen").value=fields.join(" ");
   $("recognitionNote").textContent="Đã nhận diện bàn cờ mới. Chọn bên đang tới lượt và xác nhận một lần để bật phân tích tự động cho các nước tiếp theo.";
   $("engineState").textContent="Chờ xác nhận lượt đi";$("analysis").textContent="Bàn cờ đã được nhận diện. Xác nhận lượt đi để bắt đầu phân tích.";
  }
 }catch(err){
  $("recognitionStatus").textContent="Không tải được AI nhận diện";
  $("recognitionNote").textContent="Lỗi nhận diện: "+(err.message||String(err))+". Kiểm tra kết nối mạng rồi thử lại.";
 }finally{if(source&&typeof source.close==="function"){try{source.close()}catch(e){}}recognitionBusy=false}
}
async function analyzePosition(){
 const fen=$("fen").value.trim();
 if(!$("turnConfirmed").checked){
  $("engineState").textContent="Chờ xác nhận lượt đi";
  $("analysis").textContent="Hãy chọn đúng bên đang tới lượt và đánh dấu xác nhận lượt đi trước khi phân tích.";
  $("analyze").disabled=false;
  return;
 }
 try{
  parseFen(fen);pendingAnalysisFen=fen;$("analyze").disabled=true;
  $("engineState").textContent="Đang khởi động AI phân tích…";
  $("analysis").textContent="Đang tải Stockfish và chuẩn bị phân tích…";
  await startEngine();
  if(analysisBusy){engine.postMessage("stop");$("engineState").textContent="Đang cập nhật thế cờ mới…";return;}
  runPendingAnalysis();
 }catch(e){$("analysis").textContent=e.message;$("engineState").textContent="Chưa sẵn sàng";$("analyze").disabled=false}
}
function runPendingAnalysis(){
 if(!pendingAnalysisFen||!engine||!engineReady||analysisBusy)return;
 const fen=pendingAnalysisFen;pendingAnalysisFen=null;analysisBusy=true;
 $("engineState").textContent="Đang phân tích thế cờ";
 $("analysis").textContent="Stockfish đang tìm nước đi tốt nhất…";
 engine.postMessage("ucinewgame");engine.postMessage("position fen "+fen);engine.postMessage("go depth "+$("depth").value);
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

function startEngine(){if(engine&&engineReady)return Promise.resolve();if(engine&& !engineReady){engine.terminate();engine=null}return new Promise((resolve,reject)=>{try{const code='importScripts("https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js");';const url=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));engine=new Worker(url);let timer=setTimeout(()=>reject(Error("Engine khởi động quá lâu. Hãy thử tải lại trang.")),20000);engine.onmessage=e=>{const line=String(e.data);if(line==="uciok"){engine.postMessage("isready")}if(line==="readyok"){clearTimeout(timer);engineReady=true;resolve()}if(line.startsWith("info depth")){const m=line.match(/depth (\d+).*?score (cp|mate) (-?\d+).*? pv ([a-h][1-8][a-h][1-8][qrbn]?)/);if(m){lastEvaluationText=m[2]==="mate"?"đánh giá chiếu hết trong "+m[3]+" nước":("đánh giá "+(Number(m[3])/100).toFixed(2));$("analysis").innerHTML='<div class="eval">Độ sâu '+m[1]+' · '+(m[2]==="mate"?"Chiếu hết trong "+m[3]:"Đánh giá "+(Number(m[3])/100).toFixed(2))+'</div><div class="best">'+m[4]+'</div><div class="muted">Nước đi tốt nhất tạm thời (tọa độ ô)</div>'}}if(line.startsWith("bestmove")){const m=line.match(/bestmove (\S+)/);analysisBusy=false;if(m&&m[1]!=="(none)"&&!pendingAnalysisFen){lastResult=m[1];lastSpeechText=buildSpokenResult(m[1],lastEvaluationText);$("analysis").insertAdjacentHTML("beforeend","<p class='eval'>Nước đi tốt nhất (ô đi → ô đến): <b>"+m[1]+"</b></p>");$("analyze").disabled=false;$("engineState").textContent="Phân tích xong";notifyBestMove(m[1]);if(screenStream&&$("autoScan").checked&&$("autoRead").checked)speakText(lastSpeechText);}if(pendingAnalysisFen)runPendingAnalysis();}};engine.onerror=()=>{clearTimeout(timer);engineReady=false;engine=null;reject(Error("Không tải được engine từ CDN."))};engine.postMessage("uci")}catch(e){reject(e)}})}
$("turnConfirmed").onchange=()=>{
 if($("turnConfirmed").checked){
  turn=$("turn").value;
  if(lastRecognizedPlacement){
   const fields=$("fen").value.trim().split(/\s+/);
   if(fields.length>=4){
    fields[1]=turn;fields[2]="-";fields[3]="-";$("fen").value=fields.join(" ");
    lastTrustedFen=$("fen").value;
    if(screenStream&&$("autoScan").checked)analyzePosition();
   }
  }
 }else{lastTrustedFen=null;$("engineState").textContent="Chờ xác nhận lượt đi";}
};
$("analyze").onclick=analyzePosition;
function squareName(square){
 if(!/^[a-h][1-8]$/.test(square))return square;
 const filesVi={a:"a",b:"bê",c:"xê",d:"dê",e:"e",f:"ép",g:"giê",h:"hát"};
 return "ô "+filesVi[square[0]]+" "+square[1];
}
function buildSpokenResult(move,evaluation){
 const from=squareName(move.slice(0,2)),to=squareName(move.slice(2,4));
 const promotion=move.length>4?" phong cấp thành "+({q:"hậu",r:"xe",b:"tượng",n:"mã"}[move[4]]||""):"";
 return "Phân tích hoàn tất. Nước đi tốt nhất là từ "+from+" đến "+to+promotion+". "+(evaluation||"");
}
function speakText(text){
 if(!text||!("speechSynthesis" in window))return false;
 try{
  speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang="vi-VN";utterance.rate=0.9;utterance.pitch=1;
  utterance.onerror=e=>console.warn("Giọng đọc không phát được:",e.error);
  speechSynthesis.speak(utterance);return true;
 }catch(e){console.warn("Không thể đọc kết quả:",e);return false}
}
function speakBestMove(move){lastSpeechText=buildSpokenResult(move,lastEvaluationText);return speakText(lastSpeechText)}

$("speak").onclick=()=>{
 if(!lastResult){alert("Chưa có kết quả phân tích.");return}
 speakText(lastSpeechText||buildSpokenResult(lastResult,lastEvaluationText))
};
picker();setFen(initial);checkScreenCaptureSupport();
if("serviceWorker" in navigator)window.addEventListener("load",async()=>{try{pwaRegistration=await navigator.serviceWorker.register("./sw.js")}catch(e){console.warn("Service worker registration failed",e)}});
