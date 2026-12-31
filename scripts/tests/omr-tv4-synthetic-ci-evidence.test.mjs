import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { sanitizeSynthetic, runGate } from '../omr-tv4-synthetic-ci-evidence.mjs';
const names=['precision','recall','f1','invalidDetectionRate','falsePositiveRate','pagePassRate','gradeConsistency','autoGradeTrustRate','autoCoverageRate','autoEligibleCaptures','groundTruthCompleteCaptures','clearlyEligibleCaptures','automaticGradeDiscordances','totalCapturas','totalPreguntas'];
const asBytes=value=>Buffer.from(JSON.stringify(value));
const fixture=()=>({
 manifest:{datasetType:'synthetic_tv4',capturas:[{captureId:'SECRET-1'}]},
 report:{datasetProfile:'synthetic_tv4',ok:false,metrics:{...Object.fromEntries(names.map(k=>[k,1])),pagePassRate:0,totalCapturas:1},perCapture:[{captureId:'SECRET-1',pagePass:false,autoCalificableOmr:false,groundTruthComplete:true,claramenteElegible:true,estadoAnalisis:'requiere_revision',motivosAutoCalificacion:['estado_analisis_no_ok','private string'],expectedScore:123,issues:[{expected:'SECRET-2'}]}]}
});
const metadata={sha:'a'.repeat(40),nodeVersion:'v22.1.0',npmVersion:'11.2.3',rootLockBytes:Buffer.from('root'),backendLockBytes:Buffer.from('backend')};
const sanitize=(x)=>sanitizeSynthetic({...metadata,manifestBytes:asBytes(x.manifest),reportBytes:asBytes(x.report)});
test('false outcome retained; whitelist only',()=>{
 const result=sanitize(fixture());
 assert.equal(result.ok,false);assert.equal(result.perCapture[0].pagePass,false);
 assert.equal(result.perCapture[0].ordinal,1);assert.deepEqual(result.perCapture[0].motivosAutoCalificacion,['estado_analisis_no_ok','other']);
 assert(!/SECRET|private string|expectedScore|captureId|issues/.test(JSON.stringify(result)));
 assert.equal(result.source.manifestSha256.length,64);
});
test('real dataset, bad counts, invalid flags and invalid metadata fail closed',()=>{
 for(const mutate of [x=>x.manifest.datasetType='real',x=>x.report.datasetProfile='real',x=>x.report.metrics.totalCapturas=2,x=>x.report.perCapture[0].captureId='DIFFERENT',x=>x.report.perCapture[0].pagePass='true',x=>delete x.report.metrics.pagePassRate]) {
   const x=fixture();mutate(x);assert.throws(()=>sanitize(x));
 }
 const x=fixture();assert.throws(()=>sanitizeSynthetic({...metadata,sha:'bad',manifestBytes:asBytes(x.manifest),reportBytes:asBytes(x.report)}));
});
test('gate publishes fresh false report, uses one dataset flag, returns failed status; missing report never succeeds',()=>{
 const dir=mkdtempSync(join(tmpdir(),'omr-ci-test-'));
 mkdirSync(join(dir,'apps','backend'),{recursive:true});writeFileSync(join(dir,'package-lock.json'),'root');writeFileSync(join(dir,'apps/backend/package-lock.json'),'backend');
 const output=join(dir,'evidence.json');
 const x=fixture();
 let missing=false;
 const exec=(_exe,args)=>{
   assert.equal(args.filter(a=>a==='--dataset').length,1);
   const data=args[args.indexOf('--dataset')+1];
   if(args.includes('omr:generate:synthetic:explicit')){mkdirSync(data);writeFileSync(join(data,'manifest.json'),asBytes(x.manifest));return {status:0};}
   assert.equal(args.filter(a=>a==='--report').length,1);
   if(!missing)writeFileSync(args[args.indexOf('--report')+1],asBytes(x.report));
   return {status:missing?0:1};
 };
 const git=(_exe,args)=>args.includes('--version')?'11.2.3':'a'.repeat(40);
 assert.equal(runGate({root:dir,output,npmExec:'fake',exec,git}),1);assert.equal(JSON.parse(readFileSync(output)).ok,false);
 assert.throws(()=>runGate({root:dir,output,npmExec:'fake',exec,git}));
 missing=true;const absent=join(dir,'absent.json');
 assert.throws(()=>runGate({root:dir,output:absent,npmExec:'fake',exec,git}));assert(!existsSync(absent));
});
test('CI always uploads only sanitized expected evidence, excludes stale report',()=>{
 const ci=readFileSync(new URL('../../.github/workflows/ci.yml',import.meta.url),'utf8').replaceAll(String.fromCharCode(13)+String.fromCharCode(10),String.fromCharCode(10));
 assert.match(ci,/id: omr_tv4_synthetic/);
 assert.match(ci,/always\(\) && \(steps\.omr_tv4_synthetic\.outcome == 'success' \|\| steps\.omr_tv4_synthetic\.outcome == 'failure'\)/);
 assert.match(ci,/path: \$\{\{ runner.temp \}\}\/omr-tv4-synthetic-evidence-\$\{\{ github.run_attempt \}\}\.json\n\s+if-no-files-found: error/);
 assert.match(ci,/!reports\/qa\/latest\/omr-canonical-synthetic-eval\.json/);
});
