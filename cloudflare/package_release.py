from pathlib import Path
import json,hashlib,zipfile,shutil,re
root=Path(__file__).resolve().parent.parent
site=root/'public'
dist=root/'native_flutter/dist'
apk=dist/'MedBank-Android.apk'
assert (root/'native_flutter/pubspec.yaml').read_text().find('1.1.0+6017')>=0
sha=hashlib.sha256(apk.read_bytes()).hexdigest()
assert sha!=(dist/'previous-release.sha').read_text().strip()
size=apk.stat().st_size
part=20*1024**2
manifest=dict(android=6017,windows=0,ios=0,bytes=size,partSize=part,sha256=sha)
(site/'releases.json').write_text(json.dumps(manifest),encoding='utf8')
apps=site/'apps.html'
s=apps.read_text(encoding='utf8')
a=s.index('<p>',s.index('<section id="android">'))
b=s.index('</code>',a)+len('</code>')
s=s[:a]+f"""<p>نزّل تطبيق أندرويد 1.1.0 وافتح الملف ووافق على التثبيت. سجّل بنفس حسابك. لو عندك الاختصار القديم، احتفظ به لحد ما تتأكد من دخولك.</p>
<details><summary>تفاصيل ملف APK · {size/1e6:.1f} ميجابايت</summary>
بصمة الملف للتحقق من النسخة <code>{sha}</code>
"""+s[b:]
apps.write_text(s,encoding='utf8')
shutil.copyfile(apk,site/'MedBank-Pro.apk')
with zipfile.ZipFile(dist/'MedBank-60.19.zip','w',zipfile.ZIP_DEFLATED) as z:
 for f in site.rglob('*'):
  name=f.relative_to(site).as_posix()
  if name.split('/')[0] in {'books','books_chunks','data','_redirects','.assetsignore','sw.js.bak','MedBank-Pro-Windows.exe','MedBank-Pro.apk','releases'} or not f.is_file():continue
  z.write(f,name)
 z.write(root/'cloudflare/pages-worker.mjs','_worker.js')
 z.write(root/'cloudflare/pages-routes.json','_routes.json')
 with apk.open('rb') as src:
  for i in range((size+part-1)//part):z.writestr(f'releases/6017/part-{i}.bin',src.read(part),compress_type=zipfile.ZIP_STORED)
 print(len(z.namelist()),manifest)
 assert '.well-known/assetlinks.json' in z.namelist()
 assert len(z.namelist())<1000