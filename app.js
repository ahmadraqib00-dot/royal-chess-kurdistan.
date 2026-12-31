(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const home = $("homeScreen"), gameScreen = $("gameScreen"), rulesPanel = $("rulesPanel");
  const GLYPH = {wK:"♔",wQ:"♕",wR:"♖",wB:"♗",wN:"♘",wP:"♙",bK:"♚",bQ:"♛",bR:"♜",bB:"♝",bN:"♞",bP:"♟"};
  const VALUE = {P:100,N:320,B:335,R:500,Q:900,K:20000};
  let state, mode="local", flipped=false, selected=null, legalTargets=[], history=[], lastMove=null, aiBusy=false, aiTimer=null;
  let captures={w:[],b:[]};
  function cancelAI(){if(aiTimer!==null){clearTimeout(aiTimer);aiTimer=null;}aiBusy=false;}

  function initialState(){
    return {board:[
      ["bR","bN","bB","bQ","bK","bB","bN","bR"],
      Array(8).fill("bP"),Array(8).fill(null),Array(8).fill(null),
      Array(8).fill(null),Array(8).fill(null),Array(8).fill("wP"),
      ["wR","wN","wB","wQ","wK","wB","wN","wR"]
    ],turn:"w",castling:{wK:true,wQ:true,bK:true,bQ:true},ep:null,half:0,full:1};
  }
  const clone = s => ({board:s.board.map(r=>r.slice()),turn:s.turn,castling:{...s.castling},ep:s.ep?{...s.ep}:null,half:s.half,full:s.full});
  const inside=(r,c)=>r>=0&&r<8&&c>=0&&c<8;
  const color=p=>p?p[0]:null, type=p=>p?p[1]:null;
  function findKing(s,side){for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(s.board[r][c]===side+"K")return [r,c];return null;}
  function attacked(s,r,c,by){
    const b=s.board, pawnDir=by==="w"?-1:1, pawnRow=r-pawnDir;
    for(const dc of [-1,1])if(inside(pawnRow,c+dc)&&b[pawnRow][c+dc]===by+"P")return true;
    for(const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]])if(inside(r+dr,c+dc)&&b[r+dr][c+dc]===by+"N")return true;
    for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if((dr||dc)&&inside(r+dr,c+dc)&&b[r+dr][c+dc]===by+"K")return true;
    const rays=[[-1,0,"RQ"],[1,0,"RQ"],[0,-1,"RQ"],[0,1,"RQ"],[-1,-1,"BQ"],[-1,1,"BQ"],[1,-1,"BQ"],[1,1,"BQ"]];
    for(const [dr,dc,types] of rays){let rr=r+dr,cc=c+dc;while(inside(rr,cc)){const p=b[rr][cc];if(p){if(color(p)===by&&types.includes(type(p)))return true;break;}rr+=dr;cc+=dc;}}
    return false;
  }
  function inCheck(s,side){const k=findKing(s,side);return !!k&&attacked(s,k[0],k[1],side==="w"?"b":"w");}
  function pseudo(s,r,c){
    const b=s.board,p=b[r][c];if(!p)return[];const side=color(p),t=type(p),out=[];
    const add=(rr,cc,extra={})=>{if(!inside(rr,cc))return false;const q=b[rr][cc];if(q&&color(q)===side)return false;out.push({from:[r,c],to:[rr,cc],...extra});return !q;};
    const slide=dirs=>{for(const [dr,dc] of dirs){let rr=r+dr,cc=c+dc;while(inside(rr,cc)){const q=b[rr][cc];if(q){if(color(q)!==side)add(rr,cc);break;}add(rr,cc);rr+=dr;cc+=dc;}}};
    if(t==="P"){
      const d=side==="w"?-1:1,start=side==="w"?6:1,rr=r+d;
      if(inside(rr,c)&&!b[rr][c]){
        add(rr,c,rr===0||rr===7?{promotion:"Q"}:{});
        if(r===start&&!b[r+2*d][c])add(r+2*d,c,{double:true});
      }
      for(const dc of [-1,1]){
        const cc=c+dc;
        if(inside(rr,cc)&&b[rr][cc]&&color(b[rr][cc])!==side)
          add(rr,cc,{capture:true,...(rr===0||rr===7?{promotion:"Q"}:{})});
      }
      if(s.ep&&s.ep.r===rr&&Math.abs(s.ep.c-c)===1)add(rr,s.ep.c,{ep:true,capture:true});
    } else if(t==="N"){for(const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]])add(r+dr,c+dc);}
    else if(t==="B")slide([[-1,-1],[-1,1],[1,-1],[1,1]]);
    else if(t==="R")slide([[-1,0],[1,0],[0,-1],[0,1]]);
    else if(t==="Q")slide([[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]]);
    else if(t==="K"){
      for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if(dr||dc)add(r+dr,c+dc);
      const home=side==="w"?7:0,enemy=side==="w"?"b":"w";
      if(r===home&&c===4&&!inCheck(s,side)){
        if(s.castling[side+"K"]&&!b[home][5]&&!b[home][6]&&b[home][7]===side+"R"&&!attacked(s,home,5,enemy)&&!attacked(s,home,6,enemy))add(home,6,{castle:"K"});
        if(s.castling[side+"Q"]&&!b[home][1]&&!b[home][2]&&!b[home][3]&&b[home][0]===side+"R"&&!attacked(s,home,3,enemy)&&!attacked(s,home,2,enemy))add(home,2,{castle:"Q"});
      }
    }
    return out;
  }
  function apply(s,m){
    const n=clone(s),b=n.board,[r,c]=m.from,[rr,cc]=m.to,p=b[r][c],side=color(p),t=type(p);
    let captured=b[rr][cc];
    b[r][c]=null;
    if(m.ep){captured=b[r][cc];b[r][cc]=null;}
    const promotesPawn=t==="P"&&(rr===0||rr===7);
    b[rr][cc]=m.promotion?side+m.promotion:(promotesPawn?side+"Q":p);
    if(m.castle){const row=side==="w"?7:0;if(m.castle==="K"){b[row][5]=b[row][7];b[row][7]=null;}else{b[row][3]=b[row][0];b[row][0]=null;}}
    if(t==="K"){n.castling[side+"K"]=false;n.castling[side+"Q"]=false;}
    if(t==="R"){if(r===7&&c===0)n.castling.wQ=false;if(r===7&&c===7)n.castling.wK=false;if(r===0&&c===0)n.castling.bQ=false;if(r===0&&c===7)n.castling.bK=false;}
    if(captured&&type(captured)==="R"){if(rr===7&&cc===0)n.castling.wQ=false;if(rr===7&&cc===7)n.castling.wK=false;if(rr===0&&cc===0)n.castling.bQ=false;if(rr===0&&cc===7)n.castling.bK=false;}
    n.ep=t==="P"&&Math.abs(rr-r)===2?{r:(r+rr)/2,c}:null;
    n.half=t==="P"||captured?0:n.half+1;
    if(side==="b")n.full++;
    n.turn=side==="w"?"b":"w";
    return n;
  }
  function legalMoves(s,from=null){
    const side=s.turn,out=[];
    for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=s.board[r][c];if(!p||color(p)!==side||(from&&(r!==from[0]||c!==from[1])))continue;
      for(const m of pseudo(s,r,c)){const final=apply(s,m);if(!inCheck(final,side))out.push(m);}
    }
    return out;
  }
  function coord([r,c]){return String.fromCharCode(97+c)+(8-r);}
  function san(s,m,moves){
    const p=s.board[m.from[0]][m.from[1]],t=type(p),target=s.board[m.to[0]][m.to[1]];
    if(m.castle)return m.castle==="K"?"O-O":"O-O-O";
    let out=t==="P"?(target||m.ep?String.fromCharCode(97+m.from[1])+"x":""):({N:"N",B:"B",R:"R",Q:"Q",K:"K"}[t]);
    if(t!=="P"){const same=moves.filter(x=>x!==m&&x.to[0]===m.to[0]&&x.to[1]===m.to[1]&&type(s.board[x.from[0]][x.from[1]])===t);if(same.length)out+=coord(m.from);if(target||m.ep)out+="x";}
    out+=coord(m.to);if(m.promotion)out+="="+m.promotion;
    const next=apply(s,m),nextMoves=legalMoves(next);if(inCheck(next,next.turn))out+=nextMoves.length?"+":"#";
    return out;
  }
  function evaluate(s){
    let score=0;
    for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=s.board[r][c];if(!p)continue;let v=VALUE[type(p)];const center=3.5-(Math.abs(3.5-r)+Math.abs(3.5-c))/2; if(type(p)==="P")v+=(color(p)==="w"?(6-r):(r-1))*5;if("N B Q".replaceAll(" ","").includes(type(p)))v+=center*5;score+=(color(p)==="w"?1:-1)*v;}
    return score;
  }
  function search(s,depth,alpha,beta){
    const moves=legalMoves(s);if(!moves.length)return inCheck(s,s.turn)?(s.turn==="w"?-999999:999999):0;
    if(depth===0)return evaluate(s);
    moves.sort((a,b)=>((s.board[b.to[0]][b.to[1]]?VALUE[type(s.board[b.to[0]][b.to[1]])]:0)-(s.board[a.to[0]][a.to[1]]?VALUE[type(s.board[a.to[0]][a.to[1]])]:0)));
    if(s.turn==="w"){let best=-Infinity;for(const m of moves){best=Math.max(best,search(apply(s,m),depth-1,alpha,beta));alpha=Math.max(alpha,best);if(beta<=alpha)break;}return best;}
    let best=Infinity;for(const m of moves){best=Math.min(best,search(apply(s,m),depth-1,alpha,beta));beta=Math.min(beta,best);if(beta<=alpha)break;}return best;
  }
  function chooseAI(s){
    const moves=legalMoves(s);if(!moves.length)return null;
    let best=null,bestScore=Infinity;
    for(const m of moves){const score=search(apply(s,m),1,-Infinity,Infinity)+(Math.random()*5);if(score<bestScore){bestScore=score;best=m;}}
    return best;
  }
  function showToast(msg){const el=$("toast");el.textContent=msg;el.classList.remove("hidden");clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>el.classList.add("hidden"),2300);}
  function gameOverText(){
    const moves=legalMoves(state);
    if(!moves.length)return inCheck(state,state.turn)?"کیشمات! "+(state.turn==="w"?"ڕەش":"سپی")+" بردییەوە":"کێشەیەک نییە؛ یاری بە یەکسانی کۆتایی هات";
    if(state.half>=100)return "یاری بە یەکسانی؛ ٥٠ جوڵە بەبێ وەرگرتن یان جوڵەی سەرباز";
    if(inCheck(state,state.turn))return "شاژ لە ژێر هێرشە!";
    return null;
  }
  function recordCapture(position,move){
    const [r,c]=move.from,[rr,cc]=move.to;
    const moving=position.board[r][c];
    const taken=move.ep?position.board[r][cc]:position.board[rr][cc];
    if(moving&&taken)captures[color(moving)].push(taken);
  }
  function render(){
    const board=$("board");board.innerHTML="";
    for(let vr=0;vr<8;vr++)for(let vc=0;vc<8;vc++){
      const r=flipped?7-vr:vr,c=flipped?7-vc:vc,sq=coord([r,c]),p=state.board[r][c],el=document.createElement("button");
      el.type="button";el.className="square "+((r+c)%2===0?"light":"dark");
      if(selected&&coord(selected)===sq)el.classList.add("selected");
      if(lastMove&&(coord(lastMove.from)===sq||coord(lastMove.to)===sq))el.classList.add("last");
      if(legalTargets.some(m=>coord(m.to)===sq))el.classList.add(p?"capture":"legal");
      if(p===state.turn+"K"&&inCheck(state,state.turn))el.classList.add("check");
      if(p){el.textContent=GLYPH[p];el.classList.add(color(p)==="w"?"piece-white":"piece-black");}
      el.setAttribute("aria-label",sq+(p?" "+p:""));el.addEventListener("click",()=>tap(r,c));board.appendChild(el);
    }
    $("turnText").textContent=state.turn==="w"?"سپێیەکان":"ڕەشەکان";
    const over=gameOverText();$("statusText").textContent=over||"یاری بەردەوامە";
    $("moveList").innerHTML=history.length?history.reduce((html,m,i)=>html+(i%2===0?`<li>${Math.floor(i/2)+1}. ${m}${history[i+1]?"　"+history[i+1]:""}</li>`:""),""):'<li>هێشتا هیچ جوڵەیەک نەکراوە</li>';
    $("moveList").scrollTop=$("moveList").scrollHeight;
    $("blackCaptured").textContent=captures.b.map(p=>GLYPH[p]).join(" ");
    $("whiteCaptured").textContent=captures.w.map(p=>GLYPH[p]).join(" ");
    if(over&&over.startsWith("کیشمات"))showToast(over);
    $("modePill").textContent=mode==="ai"?"یاری دژ بە AI":"یاریی دوو کەسی";
  }
  function doMove(m){
    const all=legalMoves(state),notation=san(state,m,all);recordCapture(state,m);state=apply(state,m);history.push(notation);lastMove={from:m.from,to:m.to};selected=null;legalTargets=[];render();
    if(mode==="ai"&&state.turn==="b"&&!gameOverText()){
      aiBusy=true;$("statusText").textContent="AI بیر دەکاتەوە...";
      aiTimer=setTimeout(()=>{
        aiTimer=null;
        if(mode!=="ai"||!state||state.turn!=="b"){aiBusy=false;return;}
        const move=chooseAI(state);
        if(move){const n=san(state,move,legalMoves(state));recordCapture(state,move);state=apply(state,move);history.push(n);lastMove={from:move.from,to:move.to};}
        aiBusy=false;render();
      },120);
    }
  }
  function tap(r,c){
    if(aiBusy||gameOverText())return;
    if(mode==="ai"&&state.turn==="b")return;
    const p=state.board[r][c],move=selected?legalTargets.find(m=>m.to[0]===r&&m.to[1]===c):null;
    if(move){doMove(move);return;}
    if(p&&color(p)===state.turn){selected=[r,c];legalTargets=legalMoves(state,selected);render();return;}
    selected=null;legalTargets=[];render();
  }
  function start(which){
    cancelAI();mode=which;state=initialState();history=[];captures={w:[],b:[]};selected=null;legalTargets=[];lastMove=null;flipped=false;aiBusy=false;
    $("gameTitle").textContent=which==="ai"?"یاری دژ بە زیرەکی دەستکرد":"یاریی دوو کەسی";
    home.classList.add("hidden");rulesPanel.classList.add("hidden");gameScreen.classList.remove("hidden");render();gameScreen.scrollIntoView({behavior:"smooth"});
  }
  function undo(){
    if(!history.length||aiBusy)return;
    const count=mode==="ai"&&state.turn==="w"?Math.min(2,history.length):1;
    // Rebuild from the initial position, replaying the retained SAN moves.
    const keep=history.slice(0,history.length-count);state=initialState();history=[];captures={w:[],b:[]};lastMove=null;
    for(const wanted of keep){const moves=legalMoves(state);let found=null;for(const m of moves){if(san(state,m,moves)===wanted){found=m;break;}}if(found){recordCapture(state,found);state=apply(state,found);history.push(wanted);lastMove={from:found.from,to:found.to};}}
    selected=null;legalTargets=[];render();
  }
  $("startLocal").onclick=$("localCard").onclick=()=>start("local");
  $("startAI").onclick=$("aiCard").onclick=()=>start("ai");
  $("rulesCard").onclick=()=>{rulesPanel.classList.remove("hidden");rulesPanel.scrollIntoView({behavior:"smooth"});};
  $("closeRules").onclick=()=>rulesPanel.classList.add("hidden");
  $("backBtn").onclick=()=>{cancelAI();gameScreen.classList.add("hidden");home.classList.remove("hidden");};
  $("brandHome").onclick=e=>{e.preventDefault();cancelAI();gameScreen.classList.add("hidden");rulesPanel.classList.add("hidden");home.classList.remove("hidden");};
  $("newBtn").onclick=()=>start(mode);
  $("undoBtn").onclick=undo;
  $("flipBtn").onclick=()=>{flipped=!flipped;render();};
})();