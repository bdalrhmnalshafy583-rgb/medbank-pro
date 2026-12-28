const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const EventEmitter = require('node:events');
const crypto = require('node:crypto');

test('desktop isolation, external links, fullscreen and network error handling',()=>{
  const app = new EventEmitter(), links=[], opened=[], files=[];
  app.whenReady=()=>({then:fn=>fn()});
  let win;
  class BrowserWindow extends EventEmitter {
    constructor(opts){
      super();
      win=this;
      this.opts=opts;
      this.webContents=new EventEmitter();
      this.webContents.setWindowOpenHandler=fn=>this.popup=fn;
    }
    isDestroyed(){return false;}
    async loadURL(url){opened.push(url);}
    async loadFile(file){files.push(file);}
    setFullScreen(flag){this.full=flag;}
    isFullScreen(){return Boolean(this.full);}
  }
  const shell={openExternal:async url=>links.push(url)};
  vm.runInNewContext(fs.readFileSync('windows-app/main.js','utf8'),{
    __dirname:'windows-app',console,URL,require:key=>key==='electron'?{app,BrowserWindow,shell}:require(key)
  });
  assert.equal(win.opts.webPreferences.sandbox,true);
  assert.equal(win.opts.webPreferences.contextIsolation,true);
  assert.equal(win.opts.webPreferences.nodeIntegration,false);
  assert.deepEqual(opened,['https://medbank-pro.pages.dev/']);
  for (const url of ['file:///demo','javascript:void(0)','https://example.test/']) {
    assert.equal(win.popup({url}).action,'deny');
  }
  assert.deepEqual(links,['https://example.test/']);
  win.webContents.emit('before-input-event',{preventDefault(){}},{type:'keyDown',key:'F11'});
  assert.equal(win.full,true);
  for(const [code,main] of [[-3,true],[-106,false],[-106,true]])
    win.webContents.emit('did-fail-load',{},code,'',opened[0],main);
  assert.equal(files.length,1);
  assert.match(files[0],/offline.html$/);
  assert.match(fs.readFileSync('windows-app/offline.html','utf8'),/href="https:\/\/medbank-pro.pages.dev\/"/);
});

test('app center lists the existing APK checksum and manifest icons exist',()=>{
  const apps=fs.readFileSync('public/apps.html','utf8');
  const digest=crypto.createHash('sha256').update(fs.readFileSync('public/MedBank-Pro.apk')).digest('hex');
  assert.ok(apps.includes(digest));
  for(const name of ['MedBank-Pro.apk','MedBank_Pro.mobileconfig']){
    assert.ok(apps.includes('https://medbank-pro.pages.dev/'+name));
    assert.ok(fs.statSync('public/'+name).size>0);
  }
  assert.ok(!apps.includes('.exe')&&apps.includes('Edge'));
  for(const icon of JSON.parse(fs.readFileSync('public/manifest.json')).icons)
    assert.ok(fs.existsSync('public/'+icon.src),icon.src);
  new vm.Script(apps.split('<script>')[1].split('</script>')[0]);
});
