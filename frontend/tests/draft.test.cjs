const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const exportsDraft={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/quizDraft.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:exportsDraft});
const {restoreDraft}=exportsDraft;
const loaded=[{id:0,backendId:1,answerIds:[10,11],loaiCauHoi:'TRAC_NGHIEM'},{id:1,backendId:2,answerIds:[20,21],loaiCauHoi:'SAP_XEP'},{id:2,backendId:3,answerIds:[],loaiCauHoi:'DIEN_TU'}];
const now=20*3600*1000;

test('F5 restores order, current question, flags, answers and total start time without a per-question timer',()=>{
  const d=restoreDraft(JSON.stringify({version:2,savedAt:now-2000,startedAt:now-10000,questionIds:[2,1,3],currentId:2,remaining:{1:12,2:0,3:20},answers:{2:{tokenIds:[21]}},flagged:{2:true}}),loaded,now);
  assert.equal(d.questions.map(q=>q.backendId).join(','),'2,1,3');
  assert.equal(d.current,0);
  assert.equal(d.flagged[2],true);
  assert.equal(d.answers[2].tokenIds.join(','),'21');
  assert.equal(d.startedAt,now-10000);
  assert.equal('remaining' in d,false);
});

test('answers retain the latest valid selection and discard deleted question/answer IDs',()=>{
  const d=restoreDraft(JSON.stringify({version:2,savedAt:now-3000,currentId:1,remaining:{1:0},answers:{1:{dapAnId:11},2:{tokenIds:[20,20,99]},3:{textAnswer:'中国'},99:{dapAnId:10}}}),loaded,now);
  assert.equal(d.answers[1].dapAnId,11);
  assert.equal(d.answers[2].tokenIds.join(','),'20');
  assert.equal(d.answers[3].textAnswer,'中国');
  assert.equal(d.answers[99],undefined);
});

test('legacy and long-running drafts remain usable; corrupt JSON and future timestamps are rejected safely',()=>{
  assert.equal(restoreDraft(JSON.stringify({savedAt:now,answers:{1:11}}),loaded,now).answers[1].dapAnId,11);
  assert.equal(Object.keys(restoreDraft('{broken',loaded,now).answers).length,0);
  const longDraft=restoreDraft(JSON.stringify({version:2,savedAt:now-4*3600*1000,startedAt:now-5*3600*1000,answers:{1:10}}),loaded,now);
  assert.equal(longDraft.answers[1].dapAnId,10);
  assert.equal(longDraft.startedAt,now-5*3600*1000);
  assert.equal(Object.keys(restoreDraft(JSON.stringify({savedAt:now+1000,answers:{1:10}}),loaded,now).answers).length,0);
});

test('multiple selections survive F5 with invalid IDs removed and empty selections stay unanswered',()=>{
  const qs=[{...loaded[0],nhieuDapAn:true}];
  const d=restoreDraft(JSON.stringify({version:2,savedAt:now-3000,currentId:1,remaining:{1:0},answers:{1:{dapAnIds:[10,11,11,999]}}}),qs,now);
  assert.equal(d.answers[1].dapAnIds.join(','),'10,11');
  const empty=restoreDraft(JSON.stringify({savedAt:now,answers:{1:{dapAnIds:[]}}}),qs,now);
  assert.equal(empty.answers[1].dapAnIds.length,0);
});

test('idempotency attempt ID survives refresh and legacy/corrupt values are ignored',()=>{
  const attemptId='ab6cf8d0-7c76-4ed3-8bcd-11f839c6869e';
  const draft=JSON.stringify({version:4,savedAt:now,attemptId,answers:{1:{dapAnId:11}}});
  assert.equal(restoreDraft(draft,loaded,now).attemptId,attemptId);
  assert.equal(restoreDraft(JSON.stringify({savedAt:now,attemptId:'not-a-uuid'}),loaded,now).attemptId,undefined);
  assert.equal(restoreDraft(JSON.stringify({savedAt:now,answers:{1:11}}),loaded,now).attemptId,undefined);
});

test('pending submitted payload is retained verbatim for safe replay despite question-bank changes',()=>{
  const attemptId='ab6cf8d0-7c76-4ed3-8bcd-11f839c6869e';
  const pendingSubmission={attemptId,chuDeId:1,tenNguoiChoi:'Khách',thoiGianLam:45,danhSachTraLoi:[{cauHoiId:99,dapAnId:999,thoiGianTraLoi:0}]};
  const restored=restoreDraft(JSON.stringify({version:4,savedAt:now,attemptId,pendingSubmission,answers:{1:{dapAnId:11}}}),loaded,now);
  assert.equal(JSON.stringify(restored.pendingSubmission),JSON.stringify(pendingSubmission));
  assert.equal(restored.answers[1].dapAnId,11);
  assert.equal(restoreDraft(JSON.stringify({savedAt:now,attemptId,pendingSubmission:{...pendingSubmission,attemptId:'other'}}),loaded,now).pendingSubmission,undefined);
});
