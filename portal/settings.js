/* Classroom preferences. Unset keys inherit the installed Jitsi defaults. */
(() => {
const groups=[]
let group
function section(fa,en){group={fa,en,items:[]};groups.push(group)}
function fields(rows){
 for(const row of rows.trim().split('\n')){
  const [key,fa,en,type='bool']=row.split('|')
  group.items.push({key,fa,en,type})
 }
}
section('ورود و اتاق انتظار','Joining and lobby')
fields(`
rights.audio|میکروفون|Microphone
rights.video|دوربین|Camera
rights.desktop|اشتراک صفحه|Screen sharing
rights.documents|بارگذاری اسناد|Document uploads
rights.notes|ویرایش یادداشت|Edit notes
rights.board|نوشتن روی وایت‌برد|Whiteboard editing
prejoin|بررسی تجهیزات قبل از ورود|Prejoin screen
requireDisplayName|نام نمایشی اجباری|Require a display name
readOnlyName|قفل نام نمایشی|Read-only name
prejoinConfig.hideDisplayName|پنهان کردن نام در صفحه ورود|Hide name on prejoin
startWithAudioMuted|شروع با میکروفون خاموش|Start muted
startWithVideoMuted|شروع با دوربین خاموش|Start camera off
startLowBandwidthMode|شروع با مصرف کمتر اینترنت|Start in low bandwidth mode
startSilent|ورود بدون دریافت صدا|Join without incoming audio
lobby.autoKnock|درخواست خودکار ورود در صورت فعال بودن لابی|Auto-knock when lobby is active
lobby.enableChat|گفت‌وگوی اتاق انتظار|Lobby chat
lobby.showHangUp|نمایش خروج در لابی|Lobby hangup button
securityUi.hideLobbyButton|پنهان کردن کنترل اتاق انتظار|Hide lobby control
securityUi.disableLobbyPassword|غیرفعال کردن رمز در لابی|Disable lobby password
disableInviteFunctions|غیرفعال کردن دعوت در جلسه|Disable in-call invitations
doNotStoreRoom|ذخیره نکردن در جلسات اخیر|Exclude from recent meetings
`)
section('میکروفون و صدا','Microphone and audio')
fields(`
startAudioMuted|قطع میکروفون افراد جدید پس از این تعداد|Mute new arrivals after|0:10000
enableNoAudioDetection|تشخیص نبود صدا|Detect missing audio
enableNoisyMicDetection|تشخیص میکروفون پرنویز|Detect noisy microphone
enableTalkWhileMuted|هشدار صحبت با میکروفون خاموش|Speaking while muted warning
disableAudioLevels|پنهان کردن سطح صدا|Disable audio levels
disableAEC|غیرفعال کردن حذف اکو|Disable echo cancellation
disableAGC|غیرفعال کردن تنظیم خودکار بلندی صدا|Disable automatic gain
disableNS|غیرفعال کردن کاهش نویز|Disable noise suppression
disableAP|غیرفعال کردن پردازش صدا|Disable audio processing
audioQuality.stereo|صدای استریو|Stereo
audioQuality.enableAdvancedAudioSettings|تنظیمات پیشرفته صدا|Advanced audio controls
audioQuality.enableOpusDtx|کاهش ارسال صدا در سکوت|Opus DTX
audioQuality.opusMaxAverageBitrate|حداکثر نرخ میانگین صدا (بیت بر ثانیه)|Opus bitrate (bps)|6000:510000
enableOpusRed|افزونگی صدا در شبکه ضعیف|Opus redundancy
`)
section('دوربین و کیفیت تصویر','Camera and video')
fields(`
resolution|وضوح درخواستی دوربین|Target resolution|180,240,360,480,540,720,1080,2160
cameraFacingMode|دوربین پیش‌فرض گوشی|Mobile camera|user,environment
startVideoMuted|خاموش کردن تصویر افراد جدید پس از این تعداد|Disable new videos after|0:10000
channelLastN|تعداد تصویر دریافتی (منفی یک یعنی همه)|Received videos (-1 for all)|-1:1000
startLastN|تعداد تصویر اولیه|Initial videos|-1:1000
maxFullResolutionParticipants|تعداد تصاویر با کیفیت کامل|Full-resolution participants|1:100
disableSimulcast|غیرفعال کردن ارسال هم‌زمان چند کیفیت|Disable simulcast
videoQuality.enableAdaptiveMode|کیفیت تطبیقی|Adaptive video
disableLocalVideoFlip|غیرفعال کردن کنترل تصویر آینه‌ای|Disable flip control
doNotFlipLocalVideo|نمایش بدون آینه|Unmirrored self view
disableSelfView|پنهان کردن تصویر خود|Hide self view
disableSelfViewSettings|پنهان کردن تنظیمات تصویر خود|Hide self-view settings
disableVirtualBackground|غیرفعال کردن پس‌زمینه مجازی|Disable virtual backgrounds
disableAddingBackgroundImages|ممنوعیت افزودن تصویر پس‌زمینه|Disable uploading backgrounds
disableCameraTintForeground|غیرفعال کردن رنگ روی تصویر|Disable camera tint
p2p.enabled|ارتباط مستقیم در تماس دونفره|Peer-to-peer for two people
`)
section('اشتراک صفحه','Screen sharing')
fields(`
desktopSharingFrameRate.min|حداقل فریم بر ثانیه|Minimum FPS|1:60
desktopSharingFrameRate.max|حداکثر فریم بر ثانیه|Maximum FPS|1:60
screenShareSettings.desktopPreferCurrentTab|اولویت تب فعلی|Prefer current tab
screenShareSettings.desktopSystemAudio|صدای سیستم|System audio|include,exclude
screenShareSettings.desktopSurfaceSwitching|تغییر صفحه هنگام اشتراک|Surface switching|include,exclude
screenShareSettings.desktopDisplaySurface|انتخاب اولیه منبع|Preferred surface|browser,window,monitor
screenShareSettings.desktopSelfBrowserSurface|نمایش تب جلسه در فهرست|Current tab in picker|include,exclude
`)
section('چت، نظرسنجی و واکنش‌ها','Chat, polls and reactions')
fields(`
disableChat|غیرفعال کردن چت|Disable chat
disableChatSmileys|غیرفعال کردن شکلک‌ها|Disable chat smileys
disableReactions|غیرفعال کردن واکنش‌ها|Disable reactions
disableReactionsInChat|پنهان کردن واکنش‌ها در چت|Hide reactions in chat
disableReactionsModeration|غیرفعال کردن مدیریت واکنش‌ها|Disable reaction moderation
disablePolls|غیرفعال کردن نظرسنجی|Disable polls
showPollSingleAnswerSetting|نمایش گزینه تک‌پاسخی|Single-choice poll setting
showEndPollButton|نمایش پایان نظرسنجی|End poll button
showChatPermissionsModeratorSetting|نمایش مدیریت مجوز چت|Chat permission controls
showSharedVideoPermissionsModeratorSetting|نمایش مدیریت مجوز ویدیوی مشترک|Shared video permissions
remoteVideoMenu.disablePrivateChat|محدودیت چت خصوصی|Private chat restriction|all,allow-moderator-chat,disable-visitor-chat
disableIncomingMessageSound|بی‌صدا کردن پیام‌ها|Mute message sounds
disableJoinLeaveSounds|بی‌صدا کردن ورود و خروج|Mute join and leave sounds
`)
section('شرکت‌کنندگان و اتاق‌های گروهی','People and breakout rooms')
fields(`
participantsPane.enabled|پنل افراد|Participants panel
participantsPane.hideModeratorSettingsTab|پنهان کردن تنظیمات مدیر|Hide moderation tab
participantsPane.hideMoreActionsButton|پنهان کردن گزینه‌های بیشتر|Hide more actions
participantsPane.hideMuteAllButton|پنهان کردن قطع صدای همه|Hide mute all
disableModeratorIndicator|مخفی کردن نشان میزبان|Hide moderator badge
disableRemoteMute|غیرفعال کردن کنترل قطع صدای دیگران|Disable remote mute control
remoteVideoMenu.disableKick|پنهان کردن اخراج کاربر|Hide remove action
remoteVideoMenu.disableGrantModerator|پنهان کردن اعطای مدیریت|Hide grant moderator
remoteVideoMenu.disableDemote|پنهان کردن لغو مدیریت|Hide demote action
disableSelfDemote|غیرفعال کردن انصراف از مدیریت|Disable self-demotion
raisedHands.disableLowerHandByModerator|غیرفعال کردن پایین آوردن دست توسط مدیر|Disable moderator lowering hands
raisedHands.disableLowerHandNotification|حذف اعلان پایین آوردن دست|Disable lower-hand notification
raisedHands.disableNextSpeakerNotification|حذف اعلان سخنران بعدی|Disable next speaker notification
raisedHands.disableRemoveRaisedHandOnFocus|حفظ دست بالا هنگام صحبت|Keep hand raised on focus
breakoutRooms.hideAddRoomButton|پنهان کردن ساخت اتاق گروهی|Hide add room
breakoutRooms.hideAutoAssignButton|پنهان کردن تقسیم خودکار|Hide auto assign
breakoutRooms.hideJoinRoomButton|پنهان کردن پیوستن به اتاق|Hide join room
showBreakoutRoomJoinPermissionsModeratorSetting|نمایش مجوز پیوستن به اتاق‌ها|Breakout join permissions
`)
section('چیدمان، ابزارها و نمایش','Layout and controls')
fields(`
toolbarConfig.alwaysVisible|نوار ابزار همیشه نمایان|Always show toolbar
toolbarConfig.initialTimeout|زمان نمایش اولیه (میلی‌ثانیه)|Initial toolbar timeout (ms)|0:600000
toolbarConfig.timeout|زمان پنهان شدن (میلی‌ثانیه)|Toolbar timeout (ms)|0:600000
toolbarConfig.autoHideWhileChatIsOpen|پنهان شدن نوار هنگام چت|Hide toolbar during chat
disableShortcuts|غیرفعال کردن میان‌برها|Disable shortcuts
filmstrip.disabled|پنهان کردن نوار تصاویر|Hide filmstrip
filmstrip.disableResizable|قفل اندازه نوار تصاویر|Lock filmstrip size
filmstrip.disableStageFilmstrip|حذف نوار کنار ارائه|Disable stage filmstrip
filmstrip.stageFilmstripParticipants|تعداد افراد کنار ارائه|Stage filmstrip size|1:20
tileView.disabled|غیرفعال کردن نمای شبکه‌ای|Disable tile view
tileView.numberOfVisibleTiles|حداکثر تصویر شبکه‌ای|Visible tiles|1:49
disableTileEnlargement|غیرفعال کردن بزرگ‌نمایی کاشی|Disable tile enlargement
disableResponsiveTiles|غیرفعال کردن کاشی‌های واکنش‌گرا|Disable responsive tiles
hideDisplayName|پنهان کردن نام‌ها|Hide display names
hideConferenceTimer|پنهان کردن زمان جلسه|Hide meeting timer
hideConferenceSubject|پنهان کردن عنوان جلسه|Hide meeting title
hideDominantSpeakerBadge|پنهان کردن نشان سخنران|Hide speaker badge
hideParticipantsStats|پنهان کردن آمار افراد|Hide participant stats
speakerStats.disabled|غیرفعال کردن آمار سخنران|Disable speaker stats
speakerStats.disableSearch|حذف جست‌وجوی آمار|Disable stats search
connectionIndicators.disabled|پنهان کردن نشان اتصال|Hide connection indicators
connectionIndicators.disableDetails|پنهان کردن جزئیات اتصال|Hide connection details
connectionIndicators.autoHide|پنهان شدن خودکار نشان اتصال|Auto-hide indicators
disableProfile|غیرفعال کردن پروفایل|Disable profile
hideEmailInSettings|پنهان کردن ایمیل در تنظیمات|Hide email in settings
pip.disabled|غیرفعال کردن تصویر در تصویر|Disable picture-in-picture
pip.showToolbarButton|نمایش دکمه تصویر در تصویر|Show PiP button
timeTimer.enabled|زمان‌سنج|Timer
`)
section('ضبط و سرویس‌های تکمیلی','Recording and integrations')
fields(`
localRecording.disable|غیرفعال کردن ضبط محلی|Disable local recording
localRecording.notifyAllParticipants|اعلان ضبط محلی به همه|Notify everyone of local recording
localRecording.disableSelfRecording|غیرفعال کردن ضبط شخصی|Disable self recording
recordingService.enabled|ضبط روی سرور|Server recording
recordingService.sharingEnabled|اشتراک ضبط سرور|Share server recordings
liveStreaming.enabled|پخش زنده|Live streaming
transcription.enabled|زیرنویس خودکار|Transcription
transcription.translationEnabled|ترجمه زیرنویس|Caption translation
transcription.useAppLanguage|زبان برنامه برای زیرنویس|Use app language for captions
whiteboard.enabled|تخته سفید مشترک|Shared whiteboard
whiteboard.userLimit|سقف کاربران تخته سفید|Whiteboard user limit|1:1000
fileSharing.enabled|اشتراک فایل|File sharing
fileSharing.maxFileSize|حداکثر حجم فایل (مگابایت)|File limit (MB)|1:1000
openSharedDocumentOnJoin|باز کردن سند مشترک هنگام ورود|Open shared document on join
e2ee.disabled|غیرفعال کردن گزینه رمزنگاری سرتاسری|Disable E2EE option
`)
const toolbar='camera chat closedcaptions desktop download embedmeeting etherpad feedback fullscreen hangup help highlight invite linktosalesforce livestreaming microphone noisesuppression participants-pane profile raisehand recording security select-background settings shareaudio sharedvideo shortcuts stats tileview toggle-camera videoquality whiteboard'.split(' ')
const toolbarFA='دوربین|چت|زیرنویس|اشتراک صفحه|دانلود|جاسازی جلسه|سند مشترک|بازخورد|تمام صفحه|خروج|راهنما|برجسته‌سازی|دعوت|Salesforce|پخش زنده|میکروفون|کاهش نویز|افراد|پروفایل|بالا بردن دست|ضبط|امنیت|پس‌زمینه|تنظیمات|اشتراک صدا|ویدیوی مشترک|میان‌برها|آمار|نمای شبکه‌ای|تعویض دوربین|کیفیت تصویر|تخته سفید'.split('|')
section('دکمه‌های نوار ابزار','Toolbar buttons')
toolbar.forEach((key,i)=>key!=='hangup'&&group.items.push({key:'button.'+key,fa:toolbarFA[i],en:key.replaceAll('-',' '),type:'bool'}))
section('کیفیت اتصال و بازیابی','Connection and recovery')
fields(`
enableIceRestart|برقراری مجدد اتصال پس از قطعی|Restart ICE after disconnection
enableIceRestartOnNetworkChange|اتصال مجدد هنگام تغییر شبکه|Restart ICE on network change
enableForcedReload|بارگذاری دوباره پس از خطای اتصال|Allow forced reload
enableTcc|کنترل ازدحام شبکه|Transport congestion control
enableRemb|برآورد پهنای باند گیرنده|Receiver bandwidth estimation
disableRtx|غیرفعال کردن ارسال دوباره بسته‌های گم‌شده|Disable packet retransmission
useTurnUdp|استفاده از UDP برای رله در صورت پشتیبانی|Use TURN over UDP when available
p2p.backToP2PDelay|تأخیر بازگشت به ارتباط مستقیم (ثانیه)|Delay before resuming direct connection (seconds)|0:300
p2p.screenshareCodec|کدک اشتراک صفحه در تماس دونفره|Direct call presentation codec|VP8,VP9,H264,AV1
p2p.mobileScreenshareCodec|کدک اشتراک موبایل در تماس دونفره|Mobile direct presentation codec|VP8,VP9,H264,AV1
videoQuality.screenshareCodec|کدک اشتراک صفحه گروهی|Group presentation codec|VP8,VP9,H264,AV1
videoQuality.mobileScreenshareCodec|کدک اشتراک موبایل در گروه|Mobile group presentation codec|VP8,VP9,H264,AV1
connectionIndicators.autoHideTimeout|زمان مخفی شدن نشان اتصال (میلی‌ثانیه)|Hide indicators after (ms)|0:120000
connectionIndicators.inactiveDisabled|پنهان کردن نشان اتصال غیرفعال|Hide inactive indicators
disableShowMoreStats|پنهان کردن جزئیات بیشتر آمار|Hide additional statistics
`)
section('اعلان‌ها و حریم خصوصی','Notifications and privacy')
fields(`
notificationTimeouts.short|مدت اعلان کوتاه (میلی‌ثانیه)|Short notification (ms)|500:120000
notificationTimeouts.medium|مدت اعلان متوسط (میلی‌ثانیه)|Medium notification (ms)|500:120000
notificationTimeouts.long|مدت اعلان بلند (میلی‌ثانیه)|Long notification (ms)|500:300000
notificationTimeouts.extraLong|مدت اعلان طولانی (میلی‌ثانیه)|Extended notification (ms)|500:600000
timeTimer.suppressForSeconds|تأخیر نمایش زمان‌سنج (ثانیه)|Timer display delay (seconds)|0:3600
disableThirdPartyRequests|محدود کردن درخواست به سرویس‌های ثالث|Limit third-party requests
disableInitialGUM|جلوگیری از درخواست اولیهٔ دوربین و میکروفون|Skip initial camera and microphone request
audioLevelsInterval|فاصله نمایش میزان صدا (میلی‌ثانیه)|Audio level interval (ms)|50:5000
transcription.autoTranscribeOnRecord|شروع رونویسی هنگام ضبط|Transcribe when recording starts
transcription.autoCaptionOnTranscribe|نمایش زیرنویس هنگام رونویسی|Show captions during transcription
transcription.preferredLanguage|زبان ترجیحی رونویسی|Preferred transcription language|fa-IR,en-US,en-GB,ar-SA,tr-TR,de-DE,fr-FR,es-ES
disable1On1Mode|استفاده از نمای گروهی در تماس دونفره|Use group layout in two-person calls
pip.enableBrowserPiP|تصویر در تصویر مرورگر|Browser picture-in-picture
pip.showOnPrejoin|تصویر در تصویر پیش از ورود|Show picture-in-picture before joining
`)
const sections=[
 ['ورود و امنیت','Access'],
 ['کاربران و نقش‌ها','People'],
 ['صدا و تصویر','Audio and video'],
 ['اشتراک و همکاری','Sharing'],
 ['گفت‌وگو','Interaction'],
 ['ضبط و زیرنویس','Recording'],
 ['نمایش و ابزارها','Appearance'],
 ['اتصال','Connection']
]
const buckets=sections.map(()=>new Map())
for(const [i,g] of groups.entries())for(const item of g.items){
 const k=item.key
 let n=[0,2,2,3,4,1,6,5,6,7,6][i]
 let [fa,en]=[g.fa,g.en]
 if(k.startsWith('rights.')){n=1;fa='دسترسی اولیه شرکت‌کنندگان';en='Initial participant permissions'}
 if(i===7){fa='ضبط و پخش زنده';en='Recording and streaming'}
 if(/^(whiteboard|fileSharing|openSharedDocument)/.test(k)){n=3;fa='تخته، فایل و سند مشترک';en='Whiteboard, files and documents'}
 if(/^transcription/.test(k)){n=5;fa='زیرنویس و ترجمه';en='Captions and translation'}
 if(/^(e2ee|disableThirdPartyRequests|disableInitialGUM)/.test(k)){n=0;fa='حریم خصوصی';en='Privacy'}
 if(/^connectionIndicators|^p2p\./.test(k)){n=7;fa='اتصال و تماس دونفره';en='Connection and direct calls'}
 if(/^videoQuality\..*creenshareCodec/.test(k)){n=3;fa='کیفیت ارائه';en='Presentation quality'}
 if(/^audioLevelsInterval|^startWith|^startSilent|^startLowBandwidthMode/.test(k)){n=2;fa='صدا و تصویر هنگام ورود';en='Initial media'}
 if(/^notificationTimeouts|^disableJoinLeaveSounds|^disableIncomingMessageSound/.test(k)){n=6;fa='اعلان‌ها';en='Notifications'}
 if(i===10&&n===6&&fa===g.fa){fa='نمایش جلسه';en='Meeting display'}
 if(i===8){
  const name=k.slice(7)
  n=['security','invite','embedmeeting'].includes(name)?0:['participants-pane','profile'].includes(name)?1:['microphone','camera','videoquality','toggle-camera','noisesuppression','select-background'].includes(name)?2:['desktop','whiteboard','sharedvideo','shareaudio','etherpad'].includes(name)?3:['raisehand','chat'].includes(name)?4:['recording','livestreaming','closedcaptions'].includes(name)?5:6
  fa='دکمه‌های نوار ابزار';en='Toolbar buttons'
 }
 const map=buckets[n]
 if(!map.has(en))map.set(en,{fa,en,items:[],section:n})
 map.get(en).items.push(item)
}
const organized=buckets.flatMap(map=>[...map.values()])
const initial={prejoin:true,startWithAudioMuted:true,startWithVideoMuted:true}
const fieldsByName=new Map(groups.flatMap(g=>g.items.map(f=>[f.key,f])))
function normalize(source){
 const config={}
 for(const [key,value] of Object.entries(source)){
  const f=fieldsByName.get(key)
  if(!f)throw Error(key)
  const type=f.type
  if(type==='bool'){
   if(typeof value!=='boolean')throw Error(key)
  }else if(type.includes(':')){
   const [min,max]=type.split(':').map(Number)
   if(!Number.isInteger(value)||value<min||value>max)throw Error(key)
  }else if(!type.split(',').includes(String(value))||typeof value!==(key==='resolution'?'number':'string'))throw Error(key)
  config[key]=value
 }
 const min=config['desktopSharingFrameRate.min'],max=config['desktopSharingFrameRate.max']
 if(min>max)throw Error('desktopSharingFrameRate.min')
 return config
}
globalThis.MeetSettings={groups:organized,sections,initial,normalize,toolbar}
})()
