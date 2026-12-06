const fs=require('node:fs');const path=require('node:path');
const expected='https://quiz-manhnhom-api.onrender.com/api';
let hasExpectedApi=false;
function scan(dir){for(const name of fs.readdirSync(dir)){const p=path.join(dir,name);if(fs.statSync(p).isDirectory())scan(p);else if(/\.(js|html)$/.test(name)){const t=fs.readFileSync(p,'utf8');if(/localhost:8080|127\.0\.0\.1:8080/.test(t))throw new Error('Local API found in production artifact: '+p);if(t.includes('quiz-app-10-kln9.onrender.com'))throw new Error('Retired Render API found in production artifact: '+p);hasExpectedApi ||= t.includes(expected);}}}
scan(path.join(__dirname,'../dist'));
if(!hasExpectedApi)throw new Error('Production artifact does not reference the current Quiz API');
console.log('PASS: production artifact uses current Render API and contains no localhost or retired API');
