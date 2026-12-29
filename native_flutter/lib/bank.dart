part of 'main.dart';

const names={'cvs':'القلب والأوعية الدموية   CVS','renal':'الكُلى   Renal','git':'الجهاز الهضمي   GIT','metabolism':'الأيض   Metabolism','endocrine':'الغدد الصماء   Endocrine','reproductive':'التناسلي   Reproductive','others':'مواد أخرى   Others'};
Widget chooser(List<String> modules,bool pdf)=>page('اختار الموديول',Builder(builder:(c)=>stack([
  if(modules.isEmpty)const Text('فعّل الاشتراك أو اربط جهازك من الصفحة الرئيسية للوصول للمحتوى.'),
  for(final m in modules)tile(names[m]!,()=>go(c,pdf?library(m):sections(m)),icon:Icons.folder_outlined)])));
const modes={'exams':'امتحانات السنين السابقة','lecture':'أسئلة كل محاضرة','dept':'أسئلة كتب الأقسام',
  'doctors':'تجميعات الدكاترة','pdf':'كتب الأقسام PDF','written':'الأسئلة المقالية والحالات',
  'custom':'امتحان مخصص','star':'المفضلة','wrong':'مراجعة الأخطاء','stats':'إحصائياتي'};
Widget sections(String m)=>page(names[m]!,Builder(builder:(c)=>stack([
  for(final e in modes.entries)tile(e.value,()=>go(c,e.key=='pdf'?library(m):e.key=='stats'?stats(m):bank(m,e.key)))])));
Widget load<T>(Future<T> future,Widget Function(BuildContext,T) view)=>FutureBuilder<T>(future:future,builder:(c,s)=>result(s,(data)=>view(c,data)));
Widget library(String m)=>page('كتب الأقسام PDF',load(rootBundle.loadString('assets/books.json'),(c,raw)=>stack([
  for(final b in rows(jsonDecode(raw)).where((b)=>b['module']==m))
    tile(b['title'],(){
      final progress=DownloadProgress();
      go(c,page(b['title'],FutureBuilder<Uint8List>(future:book(b,progress),builder:(_,s){
        if(s.hasError)return Center(child:Text(explain(s.error)));
        if(s.hasData)return PdfViewer.data(s.data!,sourceName:b['id']);
        return ValueListenableBuilder<double>(valueListenable:progress,builder:(_,v,child)=>Center(child:CircularProgressIndicator(value:v)));
      })));
    },sub:"${b['pages']} صفحة",icon:Icons.picture_as_pdf_outlined)])));
String markKey(String m,String kind)=>'$uid/$m/$kind';
Set<String> marks(String m,String kind)=>(prefs.getStringList(markKey(m,kind))??[]).toSet();
Future<void> mark(String m,String kind,String id,bool on)async{
  final ids=marks(m,kind);
  if(on){ids.add(id);}else{ids.remove(id);}
  await prefs.setStringList(markKey(m,kind),ids.toList());
}
Widget bank(String m,String mode)=>page(modes[mode]!,load(fetchBank(m,mode=='written'),(c,all){
  final saved=marks(m,mode);
  final groups=<String,List<RowData>>{};
  for(final q in all){
    if(['exams','dept','doctors'].contains(mode)&&source(q)!=mode)continue;
    if(['wrong','star'].contains(mode)&&!saved.contains("${q['id']}"))continue;
    final label=mode=='custom'?"${q['subject']??'عام'}":groupLabel(q,mode);
    (groups[label]??=[]).add(q);
  }
  if(groups.isEmpty)return const Center(child:Text('مفيش أسئلة هنا حاليًا'));
  String search='';
  return StatefulBuilder(builder:(ctx,refresh)=>stack([
    TextField(decoration:const InputDecoration(prefixIcon:Icon(Icons.search),hintText:'ابحث في العناوين والأسئلة'),onChanged:(v)=>refresh(()=>search=v.trim().toLowerCase())),
    const SizedBox(height:14),
    for(final e in (mode=='custom'?{'كل المواد':all,...groups}:groups).entries)
      if(e.key.toLowerCase().contains(search)||e.value.any((q)=>textOf(q).toLowerCase().contains(search)))
      tile(e.key,()async{
        var list=e.value.where((q)=>e.key.toLowerCase().contains(search)||textOf(q).toLowerCase().contains(search)).toList();
        if(mode=='custom'){
          final n=await ask(ctx,'عدد الأسئلة حتى ${list.length}',value:min(20,list.length).toString(),limit:5);
          if(n==null)return;
          final count=number(n);
          if(count<1||count>list.length){notify(ctx,'اختر عددًا في النطاق');return;}
          list.shuffle();list=list.take(count).toList();
        }
        go(ctx,Quiz(m,list,mode=='written'));
      },sub:'${e.value.length} سؤال')]));
}));
class Quiz extends StatefulWidget{
  final String m;
  final List<RowData> items;
  final bool written;
  const Quiz(this.m,this.items,this.written,{super.key});
  @override State<Quiz> createState()=>_Quiz();
}
class _Quiz extends State<Quiz>{
  int index=0,right=0;
  int? selected;
  bool busy=false,finished=false;
  final record=db.collection('examResults').doc();
  @override Widget build(BuildContext c){
    final q=widget.items[index], m=widget.m,id="${q['id']}";
    final options=q['options'] as List? ?? [];
    final correct=number(q['correct'],-1),star=marks(m,'star').contains(id);
    if(finished)return page('النتيجة',stack([Text('$right من ${widget.items.length}',style:Theme.of(c).textTheme.displaySmall),
      tile('مراجعة الأخطاء',()=>go(c,bank(m,'wrong'))),tile('العودة',()=>Navigator.pop(c))]));
    return page('سؤال ${index+1} من ${widget.items.length}',stack([
      LinearProgressIndicator(value:(index+1)/widget.items.length),
      Padding(padding:const EdgeInsets.symmetric(vertical:24),child:SelectableText(textOf(q),textDirection:TextDirection.ltr,style:Theme.of(c).textTheme.titleLarge)),
      if(widget.written)ExpansionTile(title:const Text('عرض الإجابة النموذجية'),children:[SelectableText("${q['modelAnswer']??q['answer']??'لا توجد إجابة'}")])
      else for(int i=0;i<options.length;i++)Directionality(textDirection:TextDirection.ltr,child:tile('${options[i]}',(){
        if(selected!=null)return;
        setState((){selected=i;if(i==correct)right++;});
        attempt(c,()=>mark(m,'wrong',id,i!=correct));
      },end:Icon(selected==null?Icons.circle_outlined:i==correct?Icons.check_circle:i==selected?Icons.cancel:Icons.circle_outlined,
        color:selected==null?null:i==correct?Colors.green:i==selected?Colors.red:null))),
      if(selected!=null)SelectableText("${q['explanation']??''}",textDirection:TextDirection.ltr),
      const SizedBox(height:16),
      if(!widget.written)Wrap(children:[
        IconButton(tooltip:'المفضلة',icon:Icon(star?Icons.star:Icons.star_border,color:Colors.amber),onPressed:()=>attempt(c,()async{
          await mark(m,'star',id,!star);if(mounted)setState((){});
        })),
        TextButton(onPressed:()=>go(c,discussion(m,id)),child:const Text('المناقشة')),
        TextButton(onPressed:()=>go(c,Tutor(contextData:{'module':m,'question':textOf(q),'options':options,
          'correct':correct,'selected':selected??-1,'explanation':q['explanation']??''})),child:const Text('اشرح لي'))]),
      FilledButton(onPressed:busy||(!widget.written&&selected==null)?null:()async{
        if(index+1<widget.items.length){setState((){index++;selected=null;});return;}
        if(widget.written){Navigator.pop(c);return;}
        setState(()=>busy=true);
        await attempt(c,()async{
          await record.set({'owner':uid,'moduleId':m,'correct':right,'total':widget.items.length,'completedAt':now()});
          if(mounted)setState(()=>finished=true);
        });
        if(mounted)setState(()=>busy=false);
      },child:Text(index+1==widget.items.length?'إنهاء':'التالي'))
    ]));
  }
}
Widget discussion(String module,String id){
  final messages=db.collection('question_threads').doc(Uri.encodeComponent('$module|$id')).collection('messages');
  return page('مناقشة السؤال',Builder(builder:(c)=>Column(children:[
    Expanded(child:live(messages.orderBy('created',descending:true).limit(100),(docs)=>stack([
      for(final d in docs)ListTile(title:Text(d.data()['alias']),subtitle:Text(d.data()['body']),
        trailing:d.data()['author']==uid?IconButton(icon:const Icon(Icons.delete_outline),onPressed:()=>attempt(c,d.reference.delete)):null)]))),
    FilledButton(onPressed:()=>attempt(c,()async{
      final name=await ask(c,'اسمك في المناقشة',limit:32);
      if(name==null||name.isEmpty||!c.mounted)return;
      final body=await ask(c,'مشاركتك',lines:4);
      if(body!=null&&body.isNotEmpty)await messages.add({'author':uid,'alias':name,'body':body,'created':FieldValue.serverTimestamp()});
    }),child:const Text('أضف مشاركة'))])));
}
