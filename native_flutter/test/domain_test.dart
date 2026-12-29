import 'package:flutter_test/flutter_test.dart';
import 'package:medbank_native/domain.dart';

void main(){
  const device='DEV-ABCD-1234';
  Access profile(String pkg,[RowData extra=const {}])=>Access({'devices':[device],'package':pkg,'status':'active',...extra},device);
  test('module scope, overrides and device',(){
    expect(profile('CVS').modules(1),['cvs']);
    expect(profile('RENAL').modules(1),['renal']);
    expect(profile('BUNDLE').modules(1),['cvs','renal']);
    expect(profile('BUNDLE',{'visibleModules':['renal']}).modules(1),['renal']);
    expect(profile('CVS',{'devices':[]}).modules(1),isEmpty);
    expect(profile('CVS',{'status':'pending'}).modules(1),isEmpty);
    expect(profile('CVS',{'status':'blocked'}).modules(1),isEmpty);
    expect(newDevice(),matches(RegExp(r'^DEV-[A-F0-9]{4}-[A-F0-9]{4}$')));
  });
  test('semester-2 hidden unless admin-enabled globally or per student',(){
    expect(profile('BUNDLE').modules(1),['cvs','renal']);
    expect(profile('GIT').modules(1),isEmpty);
    expect(profile('CVS',{'semester2Modules':['git']}).modules(1),['cvs','git']);
    expect(profile('BUNDLE',{'semester2GlobalEnabled':['endocrine']}).modules(1),
      ['cvs','renal','endocrine']);
    expect(profile('BUNDLE',{'visibleModules':['cvs','git']}).modules(1),['cvs']);
  });
  test('trial and paid expiry are exclusive',(){
    expect(profile('CVS',{'subscriptionEndsAt':12}).active(12),isFalse);
    expect(profile('CVS',{'isTrial':true}).active(10),isFalse);
    expect(profile('CVS',{'isTrial':true,'trialEndsAtTimestamp':11}).active(10),isTrue);
    expect(profile('CVS',{'isTrial':true,'trialEndsAtTimestamp':11}).active(11),isFalse);
  });
  test('daily rooms use Cairo date and separate audiences',(){
    final t=DateTime(2026,12,27);
    expect(roomCode(roomPrefix('women',t),1),'DailyW20261227000001');
    expect(roomCode(roomPrefix('men',t),2),'DailyM20261227000002');
    expect(()=>roomPrefix('all',t),throwsArgumentError);
  });
  test('net targets exclude breaks',(){
    for(final target in [25,300,360,840]){
      for(final span in [15,25,50,90]){
        final blocks=schedule(target,span,5,['CVS','Renal']);
        expect(blocks.length,lessThanOrEqualTo(150));
        var elapsed=0,studied=0;
        for(final b in blocks){
          expect(b['startOffsetMin'],elapsed);
          elapsed+=number(b['durationMinutes']);
          expect(b['endOffsetMin'],elapsed);
          if(b['type']!='break')studied+=number(b['durationMinutes']);
        }
        expect(studied,target);
      }
    }
  });
  test('spaced review resets after failed recall',(){
    final first=review({},5,0);
    expect(first['interval'],1);
    expect(review(first,4,0)['interval'],6);
    expect(review(first,1,0)['reps'],0);
  });
  test('published changes preserve order and exclude deleted items',(){
    final changed=mergeQuestions([{'id':1,'q':'original','correct':0},{'id':2}],[
      {'id':'1','correct':1},{'id':2,'isDeleted':true},{'id':3,'format':'written'},{'id':4,'q':'new'}],false);
    expect(changed.length,2);
    expect(changed.first['correct'],1);
    expect(changed.first['q'],'original');
    expect(changed.last['id'],4);
  });
  test('bank sources',(){
    expect(source({'sourceType':'dept'}),'dept');
    expect(source({'examName':'ECG'}),'doctors');
    expect(source({'examName':'Final 2025'}),'exams');
  });
}
