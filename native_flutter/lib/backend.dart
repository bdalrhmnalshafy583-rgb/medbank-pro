part of 'main.dart';

const base='https://medbank-pro.pages.dev/api/';
const androidId=String.fromEnvironment('ANDROID_APP_ID');
const iosId=String.fromEnvironment('IOS_APP_ID');
const iosClient=String.fromEnvironment('IOS_CLIENT_ID');
const webClient=String.fromEnvironment('GOOGLE_WEB_CLIENT_ID');

late SharedPreferences prefs;
late String device;
FirebaseAuth get auth=>FirebaseAuth.instance;
FirebaseFirestore get db=>FirebaseFirestore.instance;
String get uid=>auth.currentUser!.uid;
DocumentReference<RowData> get profile=>db.collection('users').doc(uid);
Query<RowData> mine(String key)=>db.collection(key).where('owner',isEqualTo:uid);
DateTime cairo()=>tz.TZDateTime.now(tz.getLocation('Africa/Cairo'));

Future<void> boot() async {
  zones.initializeTimeZones();
  prefs=await SharedPreferences.getInstance();
  device=prefs.getString('installation')??newDevice();
  if(!await prefs.setString('installation',device))throw 'تعذّر حفظ هوية الجهاز';
  if(Firebase.apps.isNotEmpty)return;
  Future<RowData> config()async{
    final res=await http.get(Uri.parse('${base}firebase-config')).timeout(const Duration(seconds:10));
    final RowData fresh=jsonDecode(res.body);
    if(fresh['projectId']!='elshafey-medbank'||fresh['apiKey'] is! String||fresh['appId'] is! String)throw 'إعدادات غير صالحة';
    await prefs.setString('firebase.public.v1',res.body);
    return fresh;
  }
  final cached=prefs.getString('firebase.public.v1');
  final RowData c=cached==null?await config():jsonDecode(cached);
  if(cached!=null)unawaited(config().then<void>((_){}).catchError((Object _){}));
  if(c['projectId']!='elshafey-medbank')throw 'تعذر التحقق من إعدادات المنصة';
  final id=Platform.isWindows?c['appId']:Platform.isIOS?iosId:androidId;
  if(id=='')throw 'لم يتم إعداد هوية التطبيق في Firebase';
  const key=String.fromEnvironment('FIREBASE_API_KEY');
  await Firebase.initializeApp(options:FirebaseOptions(apiKey:key.isEmpty?c['apiKey']:key,
    appId:id,projectId:c['projectId'],messagingSenderId:c['messagingSenderId'],
    authDomain:c['authDomain'],storageBucket:c['storageBucket']));
  db.settings=const Settings(persistenceEnabled:false);
}

Future<void>? googleInit;
Future<void> login()async{
  String? token;
  if(Platform.isWindows){
    return desktopLogin();
  }else{
    if(webClient.isEmpty)throw 'معرّف تسجيل الدخول غير متاح';
    await (googleInit??=GoogleSignIn.instance.initialize(clientId:Platform.isIOS?iosClient:null,serverClientId:webClient));
    token=(await GoogleSignIn.instance.authenticate()).authentication.idToken;
  }
  if(token==null)throw 'تعذّر تأكيد الحساب';
  await auth.signInWithCredential(GoogleAuthProvider.credential(idToken:token));
}
Stream<Access> account(User user)async*{
  final ref=db.collection('users').doc(user.uid);
  if(prefs.getBool('registered/${user.uid}')!=true)await db.runTransaction((tx)async{
    if(!(await tx.get(ref)).exists){
      tx.set(ref,{'uid':user.uid,'email':user.email??'','displayName':user.displayName??'طالب',
        'whatsapp':'','photoURL':user.photoURL??'','status':'pending','package':'BUNDLE','devices':[device],
        'maxDevices':1,'registeredAt':FieldValue.serverTimestamp(),'lastLogin':FieldValue.serverTimestamp()});
    }
  });
  await for(final doc in ref.snapshots()){
    if(!doc.exists)throw 'الحساب غير متاح';
    if(prefs.getBool('registered/${user.uid}')!=true)await prefs.setBool('registered/${user.uid}',true);
    // Global semester-2 switches (admin-only write, signed-in read). Any
    // failure keeps semester-2 hidden; per-student grants ride on the profile.
    List<dynamic> globalEnabled=[];
    try{
      final cfg=await db.collection('config').doc('semester2').get();
      globalEnabled=cfg.data()?['enabledModules'] as List? ?? [];
    }catch(_){}
    yield Access({...doc.data()!,'semester2GlobalEnabled':globalEnabled},device);
  }
}
Future<http.Response> request(String path,{RowData? body,String? code})async{
  final user=auth.currentUser!;
  final token=await user.getIdToken();
  final response=await http.post(Uri.parse('$base$path'),headers:{'Authorization':'Bearer $token',
    'X-Device-Id':device,'Content-Type':'application/json',if(code!=null)'X-Activation-Code':code},
    body:jsonEncode(body??{})).timeout(const Duration(seconds:65));
  if(auth.currentUser?.uid!=user.uid)throw 'انتهت الجلسة';
  if(response.statusCode<200||response.statusCode>=300){
    throw switch(response.statusCode){
      401=>'سجّل الدخول مرة أخرى',403=>'تحقق من الاشتراك والجهاز وصلاحية الموديول',
      409=>'تحقق من عدد الأجهزة المرتبطة أو صلاحية الكود',429=>'طلبات كثيرة، حاول بعد قليل',
      _=>'تعذّر تنفيذ الطلب (${response.statusCode})'};
  }
  return response;
}
Future<RowData> api(String path,[RowData? body])async=>jsonDecode(utf8.decode((await request(path,body:body)).bodyBytes));
Future<List<RowData>> fetchBank(String module,bool written)async{
  final current=uid;
  final raw=await api('bank/$module');
  if(uid!=current)throw 'انتهت الجلسة';
  final changes=await db.collection('live_questions').where('module',isEqualTo:module).get(const GetOptions(source:Source.server));
  return mergeQuestions(rows(raw[written?'written':'questions']),changes.docs.map((d)=>d.data()),written);
}
class DownloadProgress extends ValueNotifier<double>{
  DownloadProgress():super(0);
  bool get cancelled=>!hasListeners;
}
Future<Uint8List> book(RowData data,DownloadProgress progress)async{
  await WidgetsBinding.instance.endOfFrame;
  final bytes=BytesBuilder(copy:false);
  for(int i=0;i<data['chunks'];i++){
    if(progress.cancelled)throw 'تم الإلغاء';
    final part=(await request("book/${data['id']}/$i")).bodyBytes;
    if(part.length!=min(data['chunkSize'] as int,(data['bytes'] as int)-bytes.length))throw 'جزء غير مكتمل';
    bytes.add(part);
    progress.value=bytes.length/data['bytes'];
  }
  final pdf=bytes.takeBytes();
  if(pdf.length!=data['bytes']||ascii.decode(pdf.take(5).toList())!='%PDF-')throw 'الكتاب غير مكتمل';
  return pdf;
}
