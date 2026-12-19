import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/reviewer.js',import.meta.url),'utf8');
function ui(){
 const elements=Object.fromEntries(['quizAnswers','freeAnswer','revealFreeAnswer','gradeFreeAnswer','aiGradeStatus','feedback','quizBody','startQuiz','startAiGrading','quizScope'].map(id=>[id,{disabled:false,remove(){this.removed=true}}]));
 elements.quizAnswers.querySelector=()=>({remove(){}});
 elements.quizBody.querySelectorAll=()=>[elements.freeAnswer,elements.gradeFreeAnswer,elements.revealFreeAnswer];
 return elements;
}
const section=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to));

test('toolbar starts free-answer quizzes and normal start keeps choice cards',()=>{
 const elements={quizScope:{value:'weak'},startQuiz:{},startAiGrading:{}};
 const cards=[{id:'choice'},{id:'free',responseMode:'free'}];
 const context=vm.createContext({$:id=>elements[id],filter:scope=>{assert.equal(scope,'weak');return cards},wrongOnce:new Set(),nextQuiz(){}});
 vm.runInContext('let queue,quizTotal,quizAttempts,quizPosition,firstRight;'+section('function startQuiz(', 'function nextQuiz(')+section('$("startQuiz").onclick=', '$("quizScope").onchange=')+'globalThis.ids=()=>queue;',context);
 elements.startAiGrading.onclick({type:'click'});
 assert.deepEqual(Array.from(context.ids()),['free']);
 elements.startQuiz.onclick({type:'click'});
 assert.deepEqual(Array.from(context.ids()).sort(),['choice','free']);
 cards.pop();elements.startAiGrading.onclick();assert.equal(context.ids().length,0);
});

test('free-answer button passes its card and draft to the grading API',async()=>{
 const elements=ui();
 let request,graded,saved=0;
 const context=vm.createContext({quizRenderVersion:0,active:'set',imageMarkup:()=>'',esc:x=>x,$:id=>elements[id],aiSettings:()=>({apiKey:'test-key'}),selectedAiModel:()=>'test-model',esc:x=>x,wrongOnce:new Set(),queue:[],firstRight:0,saveQuiz:async()=>{saved++},saveQuizView(){},nextQuiz(){},grade:(...args)=>{graded=args},fetch:async(url,options)=>{assert.match(elements.feedback.innerHTML,/採点中/);assert.equal(elements.freeAnswer.disabled,true);assert.equal(elements.gradeFreeAnswer.disabled,true);request={url,...options};return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({correct:true,feedback:'よくできました'})}]}}]})}}});
 vm.runInContext(section('function renderFreeInput(', 'function renderFreeAnswer('),context);
 const card={id:'free',question:'問題',answerText:'正解例',explanation:'解説'},attempt={freeDraft:'回答',answered:null};
 context.renderQuiz=()=>{context.renderFreeInput(card,attempt);context.renderAiFeedback(card,attempt)};
 context.renderFreeInput(card,attempt);
 await elements.gradeFreeAnswer.onclick();
 assert.match(JSON.parse(request.body).contents[0].parts[0].text,/問題: 問題\n正解例: 正解例/);
 assert.equal(attempt.answered,true);assert.deepEqual(graded,['free','good','quiz']);assert.equal(saved,1);
 assert.match(elements.feedback.innerHTML,/よくできました/);
 assert.equal(elements.freeAnswer.value,'回答');assert.equal(elements.freeAnswer.readOnly,true);
 context.renderQuiz();assert.equal(elements.freeAnswer.readOnly,true);assert.match(elements.feedback.innerHTML,/よくできました/);
});

test('free-answer grading shows missing settings and API failures',async()=>{
 const elements=ui();
 let key='';
 const context=vm.createContext({quizRenderVersion:0,active:'set',imageMarkup:()=>'',esc:x=>x,$:id=>elements[id],aiSettings:()=>({apiKey:key}),selectedAiModel:()=>'test-model',saveQuiz(){},fetch:async()=>({ok:false,status:403,json:async()=>({error:{message:'API denied'}})})});
 vm.runInContext(section('function renderFreeInput(', 'function renderFreeAnswer('),context);
 context.renderFreeInput({},{freeDraft:'回答',answered:null});
 await elements.gradeFreeAnswer.onclick();assert.match(elements.aiGradeStatus.textContent,/APIキー/);
 key='test-key';await elements.gradeFreeAnswer.onclick();
 assert.equal(elements.aiGradeStatus.textContent,'API denied');assert.equal(elements.gradeFreeAnswer.disabled,false);
});
