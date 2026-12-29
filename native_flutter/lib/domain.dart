import 'dart:math';

typedef RowData = Map<String, dynamic>;
int number(Object? v, [int fallback=0]) => v is num ? v.toInt() : int.tryParse('$v') ?? fallback;
String day(DateTime t) => t.toIso8601String().substring(0,10);
String idCode(int bytes) {
  final rng = Random.secure();
  return List.generate(bytes, (_) => rng.nextInt(256).toRadixString(16).padLeft(2,'0')).join().toUpperCase();
}
String newDevice() => 'DEV-${idCode(2)}-${idCode(2)}';
int now() => DateTime.now().millisecondsSinceEpoch;

class Access {
  final RowData data;
  final String device;
  Access(this.data,this.device);
  bool get bound => (data['devices'] as List? ?? []).contains(device);
  int get expires {
    final paid=number(data['subscriptionEndsAt']);
    if(data['isTrial']!=true) return paid;
    final trial=number(data['trialEndsAtTimestamp'],DateTime.tryParse('${data['trialEndsAt']}')?.millisecondsSinceEpoch ?? -1);
    return paid>0?min(trial,paid):trial;
  }
  bool active(int time) => data['status']=='active' && (expires>time || (expires==0 && data['isTrial']!=true));
  List<String> modules(int time) {
    if(!active(time)||!bound) return [];
    final visible=data['visibleModules'];
    final package=(data['package']??'bundle').toString().toLowerCase();
    final legacy=['cvs','renal'].where((m)=>visible is List?visible.contains(m):package=='bundle'||package.split('+').contains(m));
    // Semester-2: hidden unless the admin enabled it globally
    // (config/semester2, merged in backend.dart) or granted this student
    // (users/{uid}.semester2Modules). Package/visibleModules never open it,
    // and the server re-checks on every bank/book request.
    final granted={...(data['semester2Modules'] as List? ?? []),
      ...(data['semester2GlobalEnabled'] as List? ?? [])};
    final semester2=['git','metabolism','endocrine','reproductive','others']
      .where(granted.contains);
    return [...legacy,...semester2];
  }
}

List<RowData> schedule(int target,int focus,int rest,List<String> topics) {
  if(target<25||target>840||focus<15||focus>120||rest<1||rest>30) throw ArgumentError('duration');
  final blocks=<RowData>[];
  int offset=0, index=0;
  void add(String type,String title,int mins) {
    blocks.add({'id':idCode(10),'type':type,'title':title,'durationMinutes':mins,'startOffsetMin':offset,'endOffsetMin':offset+mins,'completed':false});
    offset+=mins;
  }
  final revision=target>=125?min(60,(target*.12).floor()):0;
  int left=target-revision;
  while(left>0){
    final minutes=min(left,focus);
    add('focus',topics.isEmpty?'جلسة ${index+1}':topics[index%topics.length],minutes);
    left-=minutes;index++;
    if(left>0||revision>0)add('break','استراحة',index%3==0?max(20,rest):rest);
  }
  if(revision>0)add('revision','مراجعة واسترجاع',revision);
  return blocks;
}

RowData review(RowData card,int grade,int time) {
  final n=number(card['reps']);
  final ease=(card['ease'] as num? ?? 2.5).toDouble();
  final days=grade<3?1:n==0?1:n==1?6:max(1,(number(card['interval'])*ease).round());
  return {'interval':days,'ease':max(1.3,ease+.1-(5-grade)*(.08+(5-grade)*.02)),
    'reps':grade<3?0:n+1,'dueAt':time+days*86400000,'lastReviewedAt':time,
    'reviews':number(card['reviews'])+1};
}

String roomPrefix(String group,DateTime cairo){
  if(!['men','women'].contains(group))throw ArgumentError('group');
  return 'Daily${group=='women'?'W':'M'}${day(cairo).replaceAll('-','')}';
}
String roomCode(String prefix,int seatBlock)=>prefix+seatBlock.toString().padLeft(6,'0');

String textOf(RowData q)=>(q['q']??q['title']??q['question']??q['text']??'').toString();
String source(RowData q){
  if(q['sourceType']=='doctor')return 'doctors';
  if(q['sourceType']=='past')return 'exams';
  final name='${q['examName']??''}';
  if(q['sourceType']=='dept'||RegExp(r'department book|كتاب القسم|2027|pharma 27',caseSensitive:false).hasMatch(name))return 'dept';
  if(RegExp(r'المرشدي|فوزي|fawzy|الوكيل|ECG|بصمجة|ركز عليها|repeated|yield|revision|المجمع|CamScanner|حل اند',caseSensitive:false).hasMatch(name))return 'doctors';
  return 'exams';
}
String groupLabel(RowData q,String mode){
  if(mode=='lecture')return '${q['subject']??''} · ${q['lectureTitle']??q['lectureId']??'عام'}';
  if(mode=='written'||mode=='dept')return '${q['subject']??'عام'}';
  return '${q['examName']??'أسئلة مجمعة'}';
}
List<RowData> mergeQuestions(List<RowData> originals, Iterable<RowData> updates, bool written) {
  final byId={for(final q in originals) '${q["id"]}':q};
  for(final update in updates){
    final id=update['id']?.toString();
    if(id==null || written!=(update['format']=='written'||(update['modelAnswer']??'')!='')) continue;
    if(update['isDeleted']==true){
      byId.remove(id);
    }else{
      byId[id]={...?byId[id],...update};
    }
  }
  return byId.values.toList();
}
List<RowData> rows(dynamic raw)=>(raw as List? ?? []).map((e)=>Map<String,dynamic>.from(e as Map)).toList();

