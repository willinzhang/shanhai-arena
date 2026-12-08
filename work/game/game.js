'use strict';
/*QUIZ_COMMON*/
const MAX_HP=500,WINS_TO_MATCH=2;
const keysets=[['A','S','D','F'],['J','K','L',';']];
let players=[],epoch=0,view='arena',sound=true,ctx,noticeTimer,dialogKind='';
const stage=$('#stage'),dlg=$('#dialog');
const imageUrl=k=>ART[k];
$('.scene').style.backgroundImage='url("'+imageUrl('arena')+'")';
$('#fighters').innerHTML=HERO.map((h,i)=>'<div class="fighter p'+(i+1)+'"><div class="recoil"><div class="sprite"><div class="facing"><div class="pose" role="img" aria-label="'+h.name+'"></div></div></div></div></div>').join('');
$('.embers').innerHTML=Array.from({length:18},(_,j)=>'<i style="--x:'+((j*53+2)%99)+'%;--y:'+((j*29+18)%85+10)+'%;--speed:'+(2.8+(j%4)*.45)+'s;--lag:-'+(j*.77)+'s;--tint:'+(j%2?'#ffad64':'#b3ecea')+'"></i>').join('');
const fighters=[...document.querySelectorAll('.fighter')];
function message(s){$('#toast').textContent=s;$('#toast').classList.add('on');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#toast').classList.remove('on'),1900)}
function dialog(title,html,kind=''){dialogKind=kind;$('#dialogTitle').textContent=title;$('#dialogBody').innerHTML=html;if(!dlg.open)dlg.showModal()}
function closeDialog(){if(dlg.open)dlg.close();dialogKind=''}
$('#close').onclick=closeDialog;
dlg.addEventListener('click',e=>{if(e.target===dlg){const b=dlg.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeDialog()}});
/*SFX_CODE*/
function missTone(){
  if(!sound||ctx?.state!=='running')return;
  [170,125].forEach((hz,k)=>{
    const o=ctx.createOscillator(),g=ctx.createGain(),at=ctx.currentTime+k*.065;
    o.frequency.value=hz;g.gain.setValueAtTime(.0001,at);
    g.gain.exponentialRampToValueAtTime(.055,at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+.20);
    o.connect(g).connect(sfxBus);o.start(at);o.stop(at+.21);
  });
}
/*MOTION_CODE*/

/*VICTORY_CODE*/
/*ARCADE_HUD*/
/*QUESTION_ADMIN*/
/*MATCH_CODE*/
/*SELECTION_CODE*/
initialize();
