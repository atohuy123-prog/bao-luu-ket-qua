import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {getFirestore, collection, doc, getDocsFromServer, query, where, onSnapshot, writeBatch, updateDoc, serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
const app=initializeApp({apiKey:'AIzaSyB_fbYhw4Su-EPPVKAyqF2sf42OUM9oUn4',authDomain:'bao-luu-ket-qua.firebaseapp.com',projectId:'bao-luu-ket-qua',storageBucket:'bao-luu-ket-qua.firebasestorage.app',messagingSenderId:'761686531877',appId:'1:761686531877:web:4e75020b0cc0d958bdc4cc'});
const auth=getAuth(app), store=getFirestore(app), $=id=>document.getElementById(id), local=window.blLocal;
const statusText={pending:'Chờ nhận',accepted:'Đã nhận',rejected:'Từ chối',cancelled:'Đã hủy',delivered:'Đã giao'};
let user=null, members=new Map(), sent=new Map(), received=new Map(), sentReady=false, inboxReady=false, unsubs=[], busy=false, page='home', generation=0;
let chosen=new Set();
const money=n=>Number(n||0).toLocaleString('vi-VN')+' đ';
const fmtDate=s=>String(s||'');
function el(tag,txt,cls){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;}
function button(txt,fn,cls='secondary'){const b=el('button',txt,cls);b.type='button';b.disabled=busy;b.onclick=fn;return b;}
function notice(s){$('blNote').textContent=s||'';}
function errorText(e){return e?.code==='permission-denied'?'Không có quyền. Kiểm tra UID và Quy tắc Firestore.':e?.code==='auth/invalid-credential'||e?.code==='auth/wrong-password'||e?.code==='auth/user-not-found'?'Tên đăng nhập hoặc mật khẩu không đúng.':e?.code==='unavailable'||e?.code==='auth/network-request-failed'?'Không có kết nối Internet.':String(e?.message||e);}
function memberName(id){const n=members.get(id)||'Thành viên';const duplicate=[...members.values()].filter(v=>v.toLocaleLowerCase('vi')===n.toLocaleLowerCase('vi')).length>1;return duplicate?n+' · '+id.slice(-6):n;}
function listenNames(u,g){unsubs.push(onSnapshot(collection(store,'members'),{includeMetadataChanges:true},snap=>{if(g!==generation||user?.uid!==u.uid||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;const next=new Map(snap.docs.map(d=>[d.id,String(d.data().name||d.data().Name||d.id)]));if(next.size===members.size&&[...next].every(([id,n])=>members.get(id)===n))return;members=next;$('blWho').textContent=memberName(u.uid);drawMembers();blDrawSoonV24();},e=>{if(g===generation&&user?.uid===u.uid)$('blRenameMsg').textContent=errorText(e);}));}
$('blRenameOpen').onclick=()=>{if(!user||busy)return;const f=$('blRenameForm');f.hidden=!f.hidden;if(!f.hidden){$('blRenameAccount').textContent='Tên đăng nhập: '+(user.email||'').replace(/@ship\.local$/i,'');$('blRenameInput').value=members.get(user.uid)||'';$('blRenameMsg').textContent='';$('blRenameInput').focus();}};
$('blRenameForm').onsubmit=async e=>{e.preventDefault();if(!user||busy)return;const name=$('blRenameInput').value.trim(), uid=user.uid, g=generation;if(!name||name.length>40){$('blRenameMsg').textContent='Tên cần từ 1 đến 40 ký tự.';return;}if(!navigator.onLine){$('blRenameMsg').textContent='Cần Internet để lưu tên.';return;}busy=true;$('blRenameSave').disabled=true;$('blRenameInput').disabled=true;$('blRenameMsg').textContent='Đang lưu...';draw();try{await updateDoc(doc(store,'members',uid),{name});if(g!==generation||user?.uid!==uid)return;members.set(uid,name);$('blWho').textContent=memberName(uid);drawMembers();$('blRenameMsg').textContent='Đã lưu tên hiển thị.';}catch(e){if(g===generation)$('blRenameMsg').textContent=errorText(e);}finally{if(g===generation){busy=false;$('blRenameSave').disabled=false;$('blRenameInput').disabled=false;draw();}}};
function setPage(p){page=p;$('blMenu').hidden=true;$('blHome').hidden=p!=='home';$('blTransfer').hidden=p==='home';$('blPageTitle').textContent={send:'Chuyển đơn',inbox:'Đơn nhận',outbox:'Đơn đã chuyển',balance:'Đối soát dự kiến'}[p]||'';if(p==='send'){$('blDate').value=local.day();chosen.clear();}notice('');draw();if(p!=='home')window.scrollTo(0,0);}
function lock(o){if(!o.transferId)return false;const t=sent.get(o.transferId);if(t)return ['pending','accepted','delivered'].includes(t.status);return !sentReady||busy||!navigator.onLine;}
window.blLocked=lock;
window.blLockText=o=>{const t=sent.get(o.transferId);return t?'Đơn chuyển: '+(statusText[t.status]||t.status):'Đang xác minh đơn chuyển';};
let blFrameV24=0;
function blDrawSoonV24(){if(blFrameV24)return;const g=generation;blFrameV24=requestAnimationFrame(()=>{blFrameV24=0;if(g===generation&&user)draw();});}
function syncDelivered(ids,readyChanged){if(!user)return;const db=local.snapshot();let changed=false,repaint=false;for(const o of db.orders){if(!o.transferId||(!readyChanged&&!ids.has(o.transferId)))continue;repaint=true;const t=sent.get(o.transferId);if(sentReady&&t?.status==='delivered'&&o.status!=='done'){o.status='done';changed=true;}}if(changed)local.save(db);if(repaint)local.render();}

// Use existing authenticated recipient snapshots. Never query a new collection.
let blNewSeenV25=null,blNewIdsV25=new Set();
const blNewOrderV25=document.createElement('aside');
blNewOrderV25.id='blNewOrderV25';blNewOrderV25.hidden=true;
const blNewInfoV25=el('div',undefined,'blNewInfo');
blNewInfoV25.setAttribute('role','status');blNewInfoV25.setAttribute('aria-live','polite');blNewInfoV25.setAttribute('aria-atomic','true');
const blNewTitleV25=el('strong'),blNewTextV25=el('span');blNewInfoV25.append(blNewTitleV25,blNewTextV25);
const blNewOpenV25=el('button','Xem đơn'),blNewCloseV25=el('button','×','blNewClose');
blNewOpenV25.type=blNewCloseV25.type='button';blNewCloseV25.setAttribute('aria-label','Đóng thông báo');
blNewOrderV25.append(blNewInfoV25,blNewOpenV25,blNewCloseV25);document.body.append(blNewOrderV25);
function blNewHideV25(){blNewIdsV25.clear();blNewOrderV25.hidden=true;blNewTitleV25.textContent='';blNewTextV25.textContent='';}
blNewCloseV25.onclick=blNewHideV25;
blNewOpenV25.onclick=()=>{if(!user||busy)return;blNewHideV25();setPage('inbox');};
function blNewResetV25(){blNewSeenV25=null;blNewHideV25();}
function blNewSnapshotV25(uid){
 if(!user||user.uid!==uid)return;
 const k='bl_notified_v25:'+uid;
 if(blNewSeenV25===null){try{const a=JSON.parse(localStorage.getItem(k)||'[]');blNewSeenV25=new Set(Array.isArray(a)?a.filter(x=>typeof x==='string'):[]);}catch(e){blNewSeenV25=new Set();}}
 const pending=new Map();for(const [id,t] of received)if(t.recipientId===uid&&t.status==='pending')pending.set(id,t);
 for(const id of blNewIdsV25)if(!pending.has(id))blNewIdsV25.delete(id);
 for(const id of pending.keys())if(!blNewSeenV25.has(id))blNewIdsV25.add(id);
 const next=new Set(pending.keys());
 if(next.size!==blNewSeenV25.size||[...next].some(id=>!blNewSeenV25.has(id))){try{localStorage.setItem(k,JSON.stringify([...next]));}catch(e){}}
 blNewSeenV25=next;
 if(!blNewIdsV25.size){blNewHideV25();return;}
 const senders=new Set([...blNewIdsV25].map(id=>memberName(pending.get(id).senderId)));
 blNewTitleV25.textContent='🔔 '+blNewIdsV25.size+' đơn mới';
 blNewTextV25.textContent=senders.size===1?[...senders][0]+' vừa gửi đơn cho bạn.':'Có đơn mới từ '+senders.size+' thành viên.';
 blNewOrderV25.hidden=false;
}

function stop(){blNewResetV25();if(blFrameV24){cancelAnimationFrame(blFrameV24);blFrameV24=0;}for(const f of unsubs)f();unsubs=[];sent.clear();received.clear();members.clear();sentReady=false;inboxReady=false;chosen.clear();}

// Bank details stay on this browser, scoped to the authenticated user's UID.
function blBankKeyV26(){return 'bl_bank_v26:'+user.uid;}
function blBankReadV26(){if(!user)return null;try{const b=JSON.parse(localStorage.getItem(blBankKeyV26())||'null');return b&&/^\d{1,32}$/.test(b.number)&&typeof b.bank==='string'&&b.bank.trim()&&typeof b.owner==='string'&&b.owner.trim()?b:null;}catch(e){return null;}}
function blBankClearV26(){ $('blBankFormV26').hidden=true;for(const id of ['blBankNumberV26','blBankNameV26','blBankOwnerV26'])$(id).value='';$('blBankUserV26').textContent='';$('blBankMsgV26').textContent='';}
function blBankOpenV26(){if(!user||$('blMain').hidden)return;$('blMenu').hidden=false;$('blBankFormV26').hidden=false;const b=blBankReadV26();$('blBankNumberV26').value=b?.number||'';$('blBankNameV26').value=b?.bank||'';$('blBankOwnerV26').value=b?.owner||'';$('blBankUserV26').textContent='Tài khoản: '+(user.email||'').replace(/@ship\.local$/i,'');$('blBankMsgV26').textContent='';$('blBankNumberV26').focus();}
$('blBankOpenV26').onclick=()=>{if(!user||busy)return;if(!$('blBankFormV26').hidden)blBankClearV26();else blBankOpenV26();};
$('blBankFormV26').onsubmit=e=>{e.preventDefault();if(!user||busy||$('blMain').hidden)return;const number=$('blBankNumberV26').value.trim(),bank=$('blBankNameV26').value.trim(),owner=$('blBankOwnerV26').value.trim();if(!/^\d{1,32}$/.test(number)||!bank||bank.length>60||!owner||owner.length>80||/[\r\n]/.test(bank+owner)){$('blBankMsgV26').textContent='Kiểm tra số tài khoản, ngân hàng và chủ tài khoản.';return;}try{localStorage.setItem(blBankKeyV26(),JSON.stringify({number,bank,owner}));$('blBankMsgV26').textContent='Đã lưu ngân hàng.';}catch(e){$('blBankMsgV26').textContent='Không lưu được trên điện thoại.';}};
function blSmsBodyV26(b,amount){return [b.number,b.bank,b.owner,'Của AC '+amount.toLocaleString('vi-VN')+'đ'].join('\n');}
window.blSmsV26=o=>{if(!user||busy||$('blMain').hidden)return;const phone=String(o.phone||'').trim();if(!/^0\d{9}$/.test(phone)){alert('Đơn chưa có số điện thoại hợp lệ (10 số).');return;}if(o.legacy){alert('Hãy phân loại tiền cũ thành COD và ship trước.');return;}const cod=Number(o.cod),ship=Number(o.ship),amount=cod+ship;if(!Number.isSafeInteger(cod)||!Number.isSafeInteger(ship)||cod<0||ship<0||!Number.isSafeInteger(amount)||amount<=0){alert('Kiểm tra lại tổng tiền COD + ship của đơn.');return;}const b=blBankReadV26();if(!b){alert('Chưa cài đặt ngân hàng. Hãy lưu thông tin rồi bấm CK lại.');blBankOpenV26();window.scrollTo(0,0);return;}const body=blSmsBodyV26(b,amount);window.location.href='sms:'+phone+'?body='+encodeURIComponent(body);};


window.blBindCkV27=b=>{
  b.classList.add('blCkV27');b.type='button';
  b.title='Bấm để soạn SMS; giữ 5 giây để sửa ngân hàng';
  b.setAttribute('aria-label','CK: bấm để nhắn tin, giữ 5 giây để sửa ngân hàng');
  let timer=null, start=null, suppress=false;
  const stop=()=>{clearTimeout(timer);timer=null;start=null;b.classList.remove('blCkHoldingV27');};
  b.addEventListener('pointerdown',e=>{
    if(b.disabled||!e.isPrimary||e.button!==0)return;
    stop();suppress=false;start={id:e.pointerId,x:e.clientX,y:e.clientY};
    b.classList.add('blCkHoldingV27');
    try{b.setPointerCapture(e.pointerId);}catch(_){}
    timer=setTimeout(()=>{
      if(!start||!b.isConnected||b.disabled){stop();return;}
      suppress=true;stop();
      if(!user||busy||$('blMain').hidden)return;
      blBankOpenV26();$('blBankFormV26').scrollIntoView({block:'start'});
    },5000);
  });
  b.addEventListener('pointermove',e=>{if(start&&e.pointerId===start.id&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>12){suppress=true;stop();}});
  b.addEventListener('pointerup',stop);
  b.addEventListener('pointercancel',()=>{suppress=true;stop();});
  b.addEventListener('lostpointercapture',stop);
  b.addEventListener('contextmenu',e=>e.preventDefault());
  b.addEventListener('click',e=>{if(suppress&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();suppress=false;}},true);
  return b;
};

window.blSwipeV27=(card,bar)=>{
  bar.classList.add('blActionsV29');
  const buttons=[...bar.querySelectorAll('button,a.call')];
  for(const b of buttons){
    const t=b.textContent.trim();
    if(t==='Chưa giao'||t==='Đã giao')b.classList.add('blStatusV29');
    if(t==='Chuyển')b.classList.add('blTransferV29');
  }
  const ck=buttons.find(b=>b.textContent.trim()==='CK');
  const status=buttons.find(b=>b.classList.contains('blStatusV29'));
  const transfer=buttons.find(b=>b.classList.contains('blTransferV29'));
  if(ck&&status){bar.insertBefore(ck,status);if(transfer)bar.insertBefore(transfer,status.nextSibling);}
  const del=buttons.find(b=>b.textContent.trim()==='Xóa');
  if(!del)return card;
  const wrap=document.createElement('div');wrap.className='blSwipeV27';wrap.tabIndex=0;
  wrap.setAttribute('aria-label','Đơn hàng: vuốt trái để hiện thùng rác');
  const tray=document.createElement('div');tray.className='blSwipeTrayV27';
  del.classList.add('blSwipeDeleteV27');del.type='button';del.tabIndex=-1;
  del.setAttribute('aria-label','Xóa đơn');del.title='Xóa đơn';
  const ns='http://www.w3.org/2000/svg', icon=document.createElementNS(ns,'svg');
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'27',height:'27',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))icon.setAttribute(k,v);
  const path=document.createElementNS(ns,'path');path.setAttribute('d','M3 6h18 M8 6V4h8v2 M5 6l1 15h12l1-15 M10 10v7 M14 10v7');icon.append(path);del.replaceChildren(icon);
  tray.append(del);card.classList.add('blSwipeCardV27');wrap.append(tray,card);
  const WIDTH=72;let opened=false,start=null,drag=false,blocked=false,offset=0,timer=null;
  function stopTimer(){clearTimeout(timer);timer=null;}
  function move(x){offset=Math.max(-WIDTH,Math.min(0,x));card.style.transform='translate3d('+offset+'px,0,0)';}
  function settle(open){
    stopTimer();start=null;drag=false;opened=open;
    card.classList.remove('blSwipingV27');wrap.classList.remove('blDraggingV29');
    if(open){if(window.blOpenSwipeV27&&window.blOpenSwipeV27!==close)window.blOpenSwipeV27();window.blOpenSwipeV27=close;}
    else if(window.blOpenSwipeV27===close)window.blOpenSwipeV27=null;
    wrap.classList.toggle('blSwipeOpenV27',open);del.tabIndex=open?0:-1;move(open?-WIDTH:0);
    if(open)timer=setTimeout(close,3000);
  }
  function close(){settle(false);}
  function down(e){
    if(!e.isPrimary||e.button!==0)return;
    blocked=false;
    if(del.contains(e.target)){if(opened)stopTimer();return;}
    if(e.target.closest('input,textarea,select'))return;
    if(window.blOpenSwipeV27&&window.blOpenSwipeV27!==close)window.blOpenSwipeV27();
    stopTimer();start={id:e.pointerId,x:e.clientX,y:e.clientY,offset};drag=false;
  }
  function moving(e){
    if(!start||start.id!==e.pointerId)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    if(!drag){
      if(Math.abs(dy)>9&&Math.abs(dy)>Math.abs(dx)){settle(opened);return;}
      if(Math.abs(dx)<9||Math.abs(dx)<Math.abs(dy)*1.2||(!opened&&dx>0))return;
      drag=true;blocked=true;wrap.classList.add('blDraggingV29');card.classList.add('blSwipingV27');
      try{wrap.setPointerCapture(e.pointerId);}catch(_){}
    }
    if(e.cancelable)e.preventDefault();move(start.offset+dx);
  }
  function up(e){
    if(!start||start.id!==e.pointerId)return;
    const wasDrag=drag;
    const target=wasDrag?offset<=-WIDTH/3:opened;
    if(wasDrag){blocked=true;if(e.cancelable)e.preventDefault();}
    settle(target);
  }
  // Capture-phase handlers also detect swipes beginning on Gọi, CK or status buttons.
  // Only a true horizontal drag captures the pointer, so normal taps/vertical scroll remain usable.
  wrap.addEventListener('pointerdown',down,true);
  wrap.addEventListener('pointermove',moving,{capture:true,passive:false});
  wrap.addEventListener('pointerup',up,true);
  wrap.addEventListener('pointercancel',e=>{if(start?.id===e.pointerId){blocked=drag;settle(false);}},true);
  wrap.addEventListener('lostpointercapture',e=>{if(e.target===wrap&&start?.id===e.pointerId){blocked=drag;settle(false);}});
  wrap.addEventListener('click',e=>{
    if((blocked&&e.detail!==0)||(del.contains(e.target)&&!opened)){e.preventDefault();e.stopImmediatePropagation();blocked=false;return;}
    if(opened&&!del.contains(e.target)&&!e.target.closest('button,a'))close();
  },true);
  del.addEventListener('pointerup',()=>{if(opened){stopTimer();timer=setTimeout(close,3000);}});
  del.addEventListener('pointercancel',()=>{if(opened){stopTimer();timer=setTimeout(close,3000);}});
  del.addEventListener('click',close);
  wrap.addEventListener('keydown',e=>{if(e.key==='Escape'){close();return;}if(e.target!==wrap)return;if(e.key==='ArrowLeft'){e.preventDefault();settle(true);del.focus();}else if(e.key==='ArrowRight'){e.preventDefault();close();}});
  return wrap;
};
function clearUi(){blBankClearV26();blNewResetV25();$('blRenameForm').hidden=true;$('blRenameInput').value='';$('blRenameMsg').textContent='';$('blRenameAccount').textContent=''; $('blMain').hidden=true;$('blGate').hidden=false;$('blPassword').value='';$('blRecords').replaceChildren();$('blRecipient').replaceChildren();$('blPick').replaceChildren();$('blNote').textContent='';local.lock();}
function startListeners(u,g){for(const [field,map] of [['senderId',sent],['recipientId',received]]){const q=query(collection(store,'transfers'),where(field,'==',u.uid));unsubs.push(onSnapshot(q,{includeMetadataChanges:true},s=>{if(g!==generation||user?.uid!==u.uid)return;const sending=field==='senderId';const ready=!s.metadata.fromCache&&!s.metadata.hasPendingWrites;const readyChanged=ready!==(sending?sentReady:inboxReady);const ids=new Set();for(const c of s.docChanges()){const id=c.doc.id;ids.add(id);if(c.type==='removed')map.delete(id);else map.set(id,c.doc.data());}if(sending)sentReady=ready;else inboxReady=ready;if(!sending&&ready)blNewSnapshotV25(u.uid);if(!ids.size&&!readyChanged)return;if(sending)syncDelivered(ids,readyChanged);blDrawSoonV24();},e=>{if(g!==generation)return;if(field==='senderId')sentReady=false;else inboxReady=false;notice(errorText(e));local.render();draw();}));}}
$('blLogin').onsubmit=async e=>{e.preventDefault();const b=$('blLoginBtn');b.disabled=true;$('blLoginMsg').textContent='Đang đăng nhập...';try{let n=$('blUsername').value.trim().toLowerCase();if(!n.includes('@'))n+='@ship.local';await signInWithEmailAndPassword(auth,n,$('blPassword').value);$('blPassword').value='';}catch(e){$('blLoginMsg').textContent=errorText(e);}finally{b.disabled=false;}};
$('blExit').onclick=async()=>{if(busy)return;clearUi();try{await signOut(auth);location.reload();}catch(e){$('blLoginMsg').textContent=errorText(e);}};
$('blGateExit').onclick=async()=>{try{await signOut(auth);location.reload();}catch(e){$('blLoginMsg').textContent=errorText(e);}};
$('blMenuBtn').onclick=()=>{$('blMenu').hidden=!$('blMenu').hidden;};
for(const b of document.querySelectorAll('[data-bl-page]'))b.onclick=()=>setPage(b.dataset.blPage);
$('blImport').onclick=()=>{if(!user||busy)return;try{if(local.importOld(user.uid)){ $('blImport').hidden=true;notice('Đã nhập đơn cũ vào tài khoản admin trên máy này.');alert('Đã nhập đơn cũ.');}}catch(e){alert(errorText(e));}};
$('blDate').onchange=()=>{chosen.clear();drawPick();};
$('blSelectAll').onclick=()=>{for(const o of eligible())chosen.add(key(o));drawPick();};
function key(o){return o.date+':'+o.seq;}
window.blSendOne=o=>{if(!user||busy||!sentReady||!navigator.onLine){alert('Cần kết nối và đồng bộ trước khi chuyển đơn.');return;}if(o.status!=='pending'||o.legacy||lock(o)){alert('Đơn không đủ điều kiện chuyển.');return;}setPage('send');$('blDate').value=o.date;chosen.clear();chosen.add(key(o));$('blPayout').value='';drawPick();$('blRecipient').focus();};
// Archive is personal, on this device, and never removes financial records.
function blArchiveV23(){try{const x=JSON.parse(localStorage.getItem('bl_archive_v23:'+user.uid)||'[]');return new Set(Array.isArray(x)?x:[]);}catch(e){return new Set();}}
function blArchiveWrite(ids){try{localStorage.setItem('bl_archive_v23:'+user.uid,JSON.stringify([...ids]));return true;}catch(e){alert('Không lưu được thay đổi trên máy.');return false;}}
function blArchiveHide(id){if(!user||busy)return;const t=(page==='inbox'?received:sent).get(id);if(!t||!['delivered','rejected','cancelled'].includes(t.status))return;if(!confirm('Xóa đơn khỏi danh sách trên máy này? Lịch sử và công nợ vẫn được giữ.'))return;const ids=blArchiveV23();ids.add(id);if(blArchiveWrite(ids))draw();}
function blArchiveRestore(ids){if(!user||busy)return;const current=blArchiveV23();for(const id of ids)current.delete(id);if(blArchiveWrite(current))draw();}

function eligible(){return local.snapshot().orders.filter(o=>o.date===$('blDate').value&&o.status==='pending'&&!o.legacy&&!lock(o));}
function drawPick(){if(page!=='send')return;const root=$('blPick');root.replaceChildren();for(const o of eligible()){const l=el('label',undefined,'blpick');const c=document.createElement('input');c.type='checkbox';c.checked=chosen.has(key(o));c.disabled=busy;c.onchange=()=>{if(c.checked)chosen.add(key(o));else chosen.delete(key(o));};l.append(c,el('span',local.code(o.seq)+' · '+(o.phone||'Không SĐT')+' · '+(o.address||'')+' · COD '+money(o.cod)+' · Ship '+money(o.ship)));root.append(l);}if(!root.children.length)root.append(el('p','Không có đơn chưa giao đủ điều kiện. Đơn tiền cũ phải phân loại COD/ship trước.','note'));$('blSend').disabled=busy||!sentReady||!navigator.onLine||members.size<2;$('blSelectAll').disabled=busy;}
function drawMembers(){const sel=$('blRecipient'), old=sel.value;sel.replaceChildren(new Option('Chọn người nhận',''));for(const [id,name] of members)if(id!==user?.uid)sel.add(new Option(memberName(id),id));if([...sel.options].some(o=>o.value===old))sel.value=old;}
function draw(){if(!user)return;$('blInboxCount').textContent=String([...received.values()].filter(t=>t.status==='pending').length);$('blConnection').textContent=sentReady&&inboxReady&&navigator.onLine?'Đã kết nối':'Chưa đồng bộ';$('blExit').disabled=busy;for(const b of document.querySelectorAll('#blMenu button[data-bl-page]'))b.disabled=busy;if(page==='send'){ $('blSendFields').hidden=false;$('blRecords').replaceChildren();drawPick();return;} $('blSendFields').hidden=true;if(page==='home')return;const root=$('blRecords');root.replaceChildren();if(page==='balance'){drawBalance(root);return;}const map=page==='inbox'?received:sent;const ready=page==='inbox'?inboxReady:sentReady;if(!ready)root.append(el('p','Đang tải hoặc mất kết nối. Chưa xác nhận dữ liệu mới nhất.','note'));const archived=blArchiveV23();const hiddenIds=[...map.keys()].filter(id=>archived.has(id));if(hiddenIds.length)root.append(button('Khôi phục '+hiddenIds.length+' đơn đã xóa',()=>blArchiveRestore(hiddenIds)));const sorted=[...map.entries()].filter(([id])=>!archived.has(id)).sort((a,b)=>(b[1].createdAt?.seconds||0)-(a[1].createdAt?.seconds||0));const blHiddenInboxV30=new Set(page==='inbox'?blArchiveReadV30('inbox'):[]);
const blVisibleV30=sorted.filter(([id])=>!blHiddenInboxV30.has(id));
if(page==='inbox'&&blHiddenInboxV30.size)root.append(button('Khôi phục đơn đã xóa',()=>blArchiveRestoreV30('inbox')));
for(const [id,t] of blVisibleV30){const o=t.order||{}, a=el('article'), from=page==='inbox';a.append(el('strong',(from?'Từ: ':'Đến: ')+memberName(from?t.senderId:t.recipientId)),el('div',statusText[t.status]||String(t.status),'status'),el('div',fmtDate(o.date)+' · '+(o.phone||'Không SĐT'),'phone'),el('div',o.address||'Chưa có địa chỉ','addr'),el('div','COD: '+money(o.cod)+' · Ship: '+money(o.ship),'breakdown'),el('div','Công người giao: '+money(o.payout)+' · Người bán: '+money(Number(o.ship||0)-Number(o.payout||0)),'note'));if(o.remindAt)a.append(el('div','Hẹn: '+new Date(o.remindAt).toLocaleString('vi-VN'),'reminder'));const bar=el('div',undefined,'row blActionsV29');if(from&&['accepted','pending'].includes(t.status)&&/^0\d{9}$/.test(o.phone||'')){const call=el('a','Gọi','call');call.href='tel:'+o.phone;bar.append(call);}if(from&&t.status==='pending'){bar.append(button('Nhận đơn',()=>change(id,'accepted'),''),button('Từ chối',()=>change(id,'rejected')));}if(from&&t.status==='accepted')bar.append(button('Đã giao',()=>change(id,'delivered'),''));if(from&&['accepted','delivered'].includes(t.status)&&/^0\d{9}$/.test(o.phone||''))bar.append(window.blBindCkV27(button('CK',()=>window.blSmsV26(o))));if(!from&&t.status==='pending')bar.append(button('Hủy chuyển',()=>change(id,'cancelled')));for(const b of bar.querySelectorAll('button'))b.disabled=busy||!ready||!navigator.onLine;if(!from&&['delivered','rejected','cancelled'].includes(t.status))bar.append(button('Xóa',()=>blArchiveHide(id),'danger'));a.append(bar);
if(from&&['delivered','rejected','cancelled'].includes(t.status)){
  const controls=el('div',undefined,'row blArchiveActionsV30');
  controls.append(button('Xóa đơn',()=>blHideInboxV30(id),'danger'));
  a.append(controls);
}
root.append(window.blSwipeV27(a,bar));}if(!blVisibleV30.length)root.append(el('p','Chưa có đơn.','note'));}
// V3.0: view-only archives, scoped to the signed-in account on this device.
function blArchiveReadV30(kind){
  if(!user)return [];
  try{const a=JSON.parse(localStorage.getItem('bl_archive_v30:'+user.uid+':'+kind)||'[]');return Array.isArray(a)?a.filter(x=>typeof x==='string'):[];}catch(e){return [];}
}
function blArchiveSaveV30(kind,values){
  if(!user)return false;
  try{localStorage.setItem('bl_archive_v30:'+user.uid+':'+kind,JSON.stringify([...new Set(values)]));return true;}catch(e){alert('Không lưu được thay đổi trên máy.');return false;}
}
function blArchiveRestoreV30(kind){if(!busy&&blArchiveSaveV30(kind,[]))draw();}
function blHideInboxV30(id){
  if(!user||busy||page!=='inbox')return;
  const t=received.get(id);
  if(!t||!['delivered','rejected','cancelled'].includes(t.status))return;
  if(!confirm('Xóa đơn khỏi danh sách của bạn trên máy này? Công nợ và lịch sử giao dịch vẫn giữ nguyên.'))return;
  if(blArchiveSaveV30('inbox',[...blArchiveReadV30('inbox'),id]))draw();
}
function blHideBalanceV30(signature){
  if(!user||busy||page!=='balance'||!sentReady||!inboxReady)return;
  if(!confirm('Ẩn khoản đối soát này trên máy của bạn? Đây không phải xác nhận đã thanh toán; số tiền thực tế và dữ liệu người khác vẫn giữ nguyên.'))return;
  if(blArchiveSaveV30('balance',[...blArchiveReadV30('balance'),signature]))draw();
}
function drawBalance(root){
  root.append(el('p','Dự kiến: nếu người giao thu đủ COD + ship, người giao giữ tiền công và trả phần còn lại cho người bán. Chưa tính các khoản đã thanh toán thực tế. Xóa chỉ ẩn trên máy này, không phải chốt tiền.','note'));
  if(!sentReady||!inboxReady){root.append(el('p','Chưa có dữ liệu được xác nhận từ máy chủ.','note'));return;}
  const sums=new Map();
  for(const [map,dir] of [[sent,1],[received,-1]])for(const [transferId,t] of map){
    if(t.status!=='delivered')continue;
    const o=t.order||{},n=Number(o.cod)+Number(o.ship)-Number(o.payout);
    if(!Number.isSafeInteger(n)||n<0)continue;
    const id=dir===1?t.recipientId:t.senderId;
    const item=sums.get(id)||{n:0,ids:[]};item.n+=dir*n;item.ids.push([dir,transferId,n]);sums.set(id,item);
  }
  const archived=new Set(blArchiveReadV30('balance'));let hidden=0,visible=0;
  for(const [id,item] of sums){
    const n=item.n;
    const signature=JSON.stringify([id,n,item.ids.sort((a,b)=>String(a[1]).localeCompare(String(b[1]))||a[0]-b[0])]);
    if(archived.has(signature)){hidden++;continue;}
    const a=el('article');
    a.append(el('strong',memberName(id)),el('div',n>=0?'Dự kiến họ trả bạn: '+money(n):'Dự kiến bạn trả họ: '+money(-n),'breakdown'));
    const controls=el('div',undefined,'row blArchiveActionsV30');controls.append(button('Xóa khoản',()=>blHideBalanceV30(signature),'danger'));a.append(controls);root.append(a);visible++;
  }
  if(!visible)root.append(el('p',hidden?'Không có khoản đang hiển thị.':'Chưa có đơn chuyển đã giao.','note'));
  if(archived.size)root.append(button('Khôi phục khoản đã xóa',()=>blArchiveRestoreV30('balance')));
}
async function change(id,status){if(busy||!navigator.onLine)return;if(['delivered','cancelled','rejected'].includes(status)&&!confirm('Xác nhận '+statusText[status].toLowerCase()+'?'))return;busy=true;draw();notice('Đang cập nhật...');try{await updateDoc(doc(store,'transfers',id),{status});notice('Đã cập nhật.');}catch(e){notice(errorText(e));}finally{busy=false;draw();}}
$('blSend').onclick=async()=>{if(!user||busy||!sentReady||!navigator.onLine)return;const target=$('blRecipient').value;if(!target||target===user.uid||!members.has(target)){notice('Chọn người nhận.');return;}const orders=eligible().filter(o=>chosen.has(key(o)));if(!orders.length){notice('Chọn ít nhất một đơn.');return;}if(orders.length>8){notice('Tối đa 8 đơn mỗi lượt.');return;}let payout;try{if(!$('blPayout').value.trim())throw Error('Nhập tiền công mỗi đơn, có thể nhập 0.');payout=local.parseMoney($('blPayout').value);if(orders.some(o=>payout>o.ship))throw Error('Tiền công không được lớn hơn tiền ship của từng đơn.');}catch(e){notice(errorText(e));return;}if(!confirm('Chuyển '+orders.length+' đơn cho '+memberName(target)+'? Người nhận sẽ thấy SĐT, địa chỉ và số tiền của những đơn này.'))return;busy=true;draw();notice('Đang gửi...');try{const next=local.snapshot(),batch=writeBatch(store);for(const src of orders){const o=next.orders.find(x=>key(x)===key(src));if(!o||o.status!=='pending'||(o.transferId&&sent.has(o.transferId)&&['pending','accepted','delivered'].includes(sent.get(o.transferId).status)))throw Error('Một đơn không còn hợp lệ.');let id=o.transferId;if(!id||sent.has(id))id=doc(collection(store,'transfers')).id;o.transferId=id;const payload={date:o.date,seq:o.seq,phone:o.phone||'',address:o.address||'',cod:o.cod,ship:o.ship,payout,remindAt:o.remindAt||''};batch.set(doc(store,'transfers',id),{senderId:user.uid,recipientId:target,status:'pending',order:payload,createdAt:serverTimestamp()});}if(!local.save(next))throw Error('Không lưu được mã chuyển trên máy.');local.render();await batch.commit();chosen.clear();notice('Đã gửi '+orders.length+' đơn.');setPage('outbox');notice('Đã gửi '+orders.length+' đơn.');}catch(e){notice(errorText(e)+' Nếu mất kết nối, kiểm tra mục Đơn đã chuyển trước khi gửi lại.');}finally{busy=false;local.render();draw();}};
window.addEventListener('online',draw);window.addEventListener('offline',()=>{sentReady=false;inboxReady=false;local.render();draw();});
onAuthStateChanged(auth,async u=>{const g=++generation;stop();clearUi();if(!u){user=null;$('blLogin').hidden=false;$('blGateExit').hidden=true;$('blLoginMsg').textContent='Nhập tài khoản để sử dụng.';return;}if(user&&user.uid!==u.uid){location.reload();return;}user=null;$('blLogin').hidden=true;$('blGateExit').hidden=false;$('blLoginMsg').textContent='Đang kiểm tra quyền thành viên...';try{const all=await getDocsFromServer(collection(store,'members'));if(g!==generation)return;if(!all.docs.some(d=>d.id===u.uid))throw Error('Tài khoản chưa được cấp quyền thành viên.');for(const d of all.docs)members.set(d.id,String(d.data().name||d.data().Name||d.id));user=u;if(!local.activate(u.uid))throw Error('Không đọc được dữ liệu riêng của tài khoản.');$('blWho').textContent=memberName(u.uid);$('blImport').hidden=!local.canImport(u.uid);drawMembers();$('blGate').hidden=true;$('blMain').hidden=false;setPage('home');startListeners(u,g);listenNames(u,g);}catch(e){if(g!==generation)return;clearUi();$('blLoginMsg').textContent=errorText(e);$('blGateExit').hidden=false;}});
