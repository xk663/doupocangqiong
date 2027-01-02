// Authoring catalogue. Runtime data are published separately after every artwork exists.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),data=require('../assets/js/world-data.js'),nav=require('../assets/js/world-navigation.js');
const hash=s=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
// Six distinct public sublocations per region; these additions are explicitly game design.
// id | visual environment | composition | sublocation name:type
const authored=`
beast-mountains|emerald jungle, misty limestone peaks, waterfalls and monster tracks|a branching valley climbing diagonally northeast|林缘驿棚:camp,溪涧石桥:crossing,断崖观兽台:watch,药草坡:herb,老猎人歇脚坪:inn,云瀑栈道:trail
blackrock|black basalt city, silver-roofed alchemist halls, warm furnaces|a radial fortified city around a dark stone octagonal square|玄石城门:gate,药师公会外坪:hall,丹炉街:forge,飞行运输栈:transport,黑岩药市:market,石灯客舍:inn
mo-city|sun-bleached desert city, ochre adobe, blue awnings, wind-carved rock|a hooked city wrapping a crescent oasis|风沙城门:gate,旧图铺巷:archive,砂岩交易街:market,驼铃歇脚院:inn,净水井台:spring,西城望沙台:watch
tager|vast golden dunes, crimson mesas, emerald oases, scattered desert caravans|six isolated desert landmarks along a broad winding dune trough|驼队集散坡:camp,月牙补水泉:oasis,风蚀古碑:ruins,赤砂瞭望脊:watch,避风石窟口:camp,蛇迹沙谷:trail
snake-center|serpentine sandstone architecture, turquoise pools, bronze snake motifs, desert palms|a concentric desert settlement with an offset ceremonial avenue|盘蛇外门:gate,鳞纹水渠:spring,沙民集市:market,神殿外阶:temple,环城巡望台:watch,绿荫候访庭:hall
salt-city|broad eastern imperial city, pale stone walls, tiled clan mansions and canals|two long avenues divided by a zigzag freight canal|盐城东关:gate,墨家外街:hall,商货码头:harbor,青瓦器坊:forge,柳岸客栈:inn,城务告示坪:guild
capital|grand imperial capital, ceremonial gates, symmetrical palaces and colorful commercial wards|an imperial grid crossed by a diagonal public river|帝都南门:gate,炼药公会广场:hall,百药长街:market,皇城外廊:temple,大会候场苑:guild,御河客舍:inn
yunlan|white cliffs above clouds, green pines, restrained white-stone sect buildings|a vertical terraced ascent with a winding staircase|山麓问路亭:gate,盘云石阶:trail,宗门外坪:temple,听松候访廊:hall,临崖观云台:watch,山泉洗尘池:spring
ghost-pass|weathered mountain frontier fortress, gray walls, fog-bound ravine|a narrow pass pinched between two massive cliffs|关外候检坡:gate,驿骑换乘棚:transport,关军告示廊:guild,石垛望哨:watch,行商避雨院:inn,界河旧桥:crossing
blackhill-fort|dark volcanic frontier bastion, iron braces, angular charcoal watchtowers|a square citadel with four unequal outer bastions|黑山前垒:gate,军需外市:market,修械火棚:forge,山脊烽火台:watch,驿兵候命坪:guild,北风歇脚所:inn
xuanhuang-fort|ochre ramparts, tawny cliffs, layered battlefield embankments|three stepped defensive walls overlooking a broad plain|玄黄外关:gate,行军备物场:market,古垒观望台:watch,战讯告示亭:guild,石墙避风院:inn,平原接引桥:crossing
redplain|wide red-earth grasslands, rust-colored escarpments and abandoned stone fortifications|open triangular grassland cut by a dry red riverbed|赤土来路口:gate,断壁古营:ruins,河湾饮水点:spring,草坡观风台:watch,远行人营棚:camp,西崖石径:trail
blackcorner|rugged black-market frontier region, dark roofs, warm lantern markets, barren ridges|an irregular three-basin frontier district linked by ravine bridges|黑枫渡口:harbor,暗盘坊街:market,荒坡集营:camp,巡卫石楼:watch,火谷驿亭:inn,旧市讯榜:guild
blackseal|dense black-stone trading city, red auction banners, shadowed arcades|an asymmetric diamond city with a tiered auction compound|黑印城门:gate,拍场候客坪:hall,古物交易巷:market,暗瓦客馆:inn,鉴物外廊:archive,南市通行桥:crossing
peace|orderly academy border town, pale walls, shade trees and strict public notices|a small horseshoe-shaped town surrounding a quiet lake|镇口示警牌:gate,执法告示庭:guild,柳塘过桥处:crossing,来客问路堂:hall,青檐借宿巷:inn,学院商用坊:market
outer|sunlit cultivation academy campus, red-brick teaching courtyards, bamboo and a training lake|interlocking teaching courtyards around a long rectangular practice lawn|外院接引门:gate,演武场外沿:watch,公开课候听廊:hall,学员委托墙:guild,书册借阅亭:archive,竹影休憩庭:inn
tianya|mountain transport city, floating light around a distant space dock, dark pine ridges|a cliffside spiral city rising toward a circular transport platform|天涯山门:gate,虫洞候行台:transport,行船整备坊:forge,远途补给街:market,山城客楼:inn,天桥观景坪:watch
tianqing|towering bluish ridges, high bridges, cloud tunnels, cedar forests|a forked mountain massif with layered suspended bridges|山脉入口坪:gate,流云悬桥:crossing,石脊望路台:watch,杉林行旅营:camp,山溪补水处:spring,天涯古道:trail
zhongzhou|vast cultivated central highlands, layered cities, broad rivers and distant sect silhouettes|a broad four-quadrant regional overview divided by two great rivers|北域来客驿:transport,中域行商苑:market,南域渡云港:harbor,东域问道亭:hall,诸城讯息榜:guild,山河歇脚庄:inn
tianbei|northern stone city, sloped blue-tile roofs, clan avenues, pale autumn trees|an elongated city with two rival clan streets separated by a public canal|天北关门:gate,双街交汇坪:market,韩家外巷:hall,洪街候客亭:inn,北渠石渡:crossing,城中公议榜:guild
wanshe|deep emerald ravine, twisting river, hanging vines, stony snake shelters|a serpentine canyon with alternating banks and high ledges|峡口警示坡:gate,藤索过涧桥:crossing,商旅避蛇营:camp,清溪取水湾:spring,断岩望峡台:watch,蛇纹古径:trail
qifeng|high pine-covered mountain with windy silver-gray terraces and electric cloud hints|a fan of ridges converging on a high exposed terrace|栖凤山道口:gate,风廊石阶:trail,北阁候访台:hall,松林听风亭:inn,雷纹观测石:watch,露泉石槽:spring
tianmu|clouded golden-green mountains, steep ascents, unusual metallic rock formations|a saddle-shaped twin peak above layered forest valleys|天目山麓:gate,金纹石坡:trail,登山候行坪:camp,鼠族外访亭:hall,云海望潭台:watch,山泉石屋:spring
bloodpool|crimson mineral pools under misty mountain cliffs, red stone, pale steam|concentric hot-spring basins separated by stone causeways|血潭外缘:gate,红岩候息坪:camp,雾泉观测台:watch,石脊绕潭路:trail,清水冲洗台:spring,守潭问讯亭:hall
leishan|storm-washed high mountain gathering grounds, bronze bells, dark pines and white stone|a high plateau with four unequal terraced assembly plazas|雷山迎客坪:gate,四阁候场苑:guild,铜钟外廊:temple,松崖观雷台:watch,山间补给棚:market,云阶歇脚亭:inn
tianhuang|warm yellow-stone central city, long stone avenues and space-travel infrastructure|a crescent city curved around a towering natural stone arch|天黄外城门:gate,虫洞换乘苑:transport,黄石商街:market,客商公讯堂:guild,长风客舍:inn,临城古桥:crossing
burning-valley|black-red volcanic ravine, warm lava glow, gold-roofed secluded sect buildings|a Y-shaped valley with terraced platforms above a lava river|炙火谷口:gate,冷石候访台:hall,外炉观火廊:forge,丹材接洽坪:market,火岩望谷台:watch,温泉息行苑:spring
ye-city|old scholarly clan city, blue-green courtyards, medicinal gardens and a northern square|a rectangular walled town crossed by a garden-lined diagonal lane|叶城北门:gate,叶家外药街:market,北广场候行台:transport,青藤阅讯轩:archive,药圃外廊:herb,古巷客庭:inn
holy-pill|luminous alchemical metropolis, soaring jade towers, pale gold domes and medicinal plazas|three large circular districts linked by broad elevated avenues|圣丹外关:gate,丹塔迎客广场:hall,丹会公讯苑:guild,百草交易环街:market,鉴药阅册廊:archive,青穹客楼:inn
dead-soul|gloomy gray mountain wilderness, broken stone bridges, barren trees, cold mist|a broken crescent ridge surrounding a deep shadowed hollow|山外警戒口:gate,枯木隐息坡:camp,断魂石桥:crossing,旧殿远望岩:watch,灰苔古碑:ruins,冷泉支谷:spring
tianxing|lush southern mountain forests, stars visible through high airy clouds, secretive distant pavilions|a star-shaped arrangement of five wooded ridges around an open meadow|天星林口:gate,南岭行旅坪:camp,松涧石渡:crossing,望星坡:watch,雾林问路亭:hall,芳草泉谷:herb
beast-region|immense forested mountains, giant ancient trees, broad animal trails and stone gatherings|several immense forest basins around a central sacred-looking stone ridge|兽域外缘:gate,古木集散地:market,石脊望兽台:watch,山民候访棚:hall,溪湾行旅营:camp,深林回声径:trail
bone-mountains|pale fossil-strewn mountains, gigantic weathered ribs embedded in rock, ochre fog|a spiral fossil valley descending around an enormous skeletal ridge|骸骨山口:gate,白骨岩坡:ruins,遗迹外望台:watch,避风骨脊营:camp,石沟净水湾:spring,古兽纹道:trail
ancient-city|solemn ivory ancient gateway city, broad green ceremonial avenues and geometric walls|a monumental axial gate city split by a wide ceremonial moat|古圣外城门:gate,古族候访苑:hall,礼制告示亭:guild,护城玉桥:crossing,东域来客楼:inn,白石商用坊:market
wild-town|rough timber frontier town, reddish roofs, overgrown palisades and distant jungle|a loose frontier strip expanding along a river bend|莽荒镇口:gate,猎队公榜棚:guild,荒材交易场:market,竹篱客舍:inn,林缘备行营:camp,雨河木渡:harbor
wild-region|primordial jungle, colossal roots, broken ruins, misty wetlands and distant ancient canopy|a many-branched river jungle with broad clearings between giant root walls|古域林障口:gate,巨根歇脚坪:camp,洪荒石刻:ruins,兽潮观望脊:watch,菩提远望林:trail,湿地清水湾:spring
demon-plain|vast pale ochre plain scarred by unnatural heat, white volcanic dust, scattered black stone|an open bowl-shaped plain with a diagonal dry fissure and remote landmarks|平原外缘:gate,炽痕风蚀碑:ruins,白土观测坪:watch,热浪避行营:camp,冷石绕行道:trail,行旅问讯棚:hall
fallen-mountains|dramatic craggy mountain chain, broken battle-scarred ridges and gray pine forests|two opposing ridges separated by a long narrow valley|陨落山麓:gate,断锋古道:trail,战痕残碑:ruins,观巅石台:watch,松坡行旅营:camp,谷底石泉:spring
shennong|lush poisonous medicinal jungle, giant herbs, bright green streams and mist-veiled hills|a lush double-valley network around medicinal terraces|神农林口:gate,百草辨药坡:herb,避瘴候行亭:hall,净水石溪:spring,山药交易棚:market,绿雾观望台:watch
buried-heaven|ancient battlefield mountains, dark cliffs, weathered memorial stones and sunken valleys|a broad sunken battlefield encircled by jagged ridges|葬天山外口:gate,古战残垒:ruins,沉谷望哨:watch,黑石回行径:trail,避风问路营:camp,寒溪旧渡:crossing
`.trim();
const specs=new Map(authored.split('\n').map(line=>{const [id,environment,layout,places]=line.split('|');return [id,{environment,layout,places:places.split(',').map(p=>{const [name,type]=p.split(':');return {name,type};})}];}));
const templates={
 gate:[['通行告示','查看通行告示','看看过关要带哪些凭证，什么时候放行'],['候访石阶','等候接引','在石阶旁等候，想好待会儿怎么说明来意','门前石阶'],['问路案台','问路','问问从这里能去哪些地方，哪条路好走','问路处'],['来客遮棚','打听路况','在棚下找过路人问问前面的路好不好走','路边凉棚']],
 market:[['货品陈列摊','看货问价','挑几件货品看看成色，问一问价钱','货摊'],['行旅杂货柜','询问补给','对着行囊清点短缺的东西，向店家询价','杂货柜'],['公平秤台','问收购价','问清怎么验货、过秤，按什么价收'],['商事公讯柱','打听行情','看看商户贴出的价目，再向附近摊主打听行情','行情告示']],
 inn:[['接待柜台','问房价和饭钱','问店家还有没有空房，住一晚连饭钱要多少'],['廊前茶桌','借座听闲谈','问问能否在廊下借个座，听听过客说些什么'],['寄物拴马处','询问寄存','问清寄放行李和照看坐骑的价钱'],['客房外廊','打听静室','问店家有没有清静的房间，能租多久']],
 camp:[['行路图箱','查看路线','对照路图和随身补给，估一估下段路程','行路图'],['公共歇脚垫','找地方歇脚','看看四周是否安全，再问问能不能借个地方歇脚','歇脚处'],['系绳桩架','打听同行队伍','问问附近的队伍往哪里走，是否还收同行的人','拴马桩'],['物资遮雨棚','清点行囊','在棚下清点随身的水和干粮，看看还缺什么','遮雨棚']],
 crossing:[['桥头石刻','辨认桥头石刻','看看石刻上的地名，辨认桥通向哪里'],['水岸观测石','观察水势','在岸边看看水流和水面下的落脚处','岸边岩石'],['桥侧候行亭','询问过桥规矩','打听过桥的时辰、费用和通行条件','桥边亭'],['远岸观景坪','眺望对岸','顺着对岸的山势，找找道路往哪边延伸']],
 watch:[['观景栏台','远眺山路','从栏边望去，看看远处的山势和道路','观景台'],['风向标石','看风向','留意风向和云层的变化，判断是否快要变天'],['路况公示架','查看路况','看看沿路哪里在修整，哪里还能通行','路况告示'],['安全退路阶','找回程的路','看看哪条路适合折返，估一估要花多少时间','下山石阶']],
 herb:[['辨药石案','请教药性','仔细辨认药草的根叶，向采药人请教药性'],['晒草竹架','询问药材保存方法','问问这些药草该怎么晾晒，受潮后还能不能用'],['植株护栏','观察草药生境','看看草药周围的土质、光照和水分'],['采药公记板','询问采药规矩','问清哪几处能采药，进山要提防些什么','采药告示']],
 trail:[['路旁堆石','辨认路标','看看石堆旁的足迹，判断最近有没有人走过'],['浅溪踏石','寻找落脚处','沿溪看看哪几块踏石稳当，上面有没有青苔'],['荫下休息石','看看能否歇脚','查看树荫下有没有兽迹，找一处能歇脚的地方','树荫下的石凳'],['岔路旧牌','辨认岔路','拂去旧牌上的灰土，辨认两条路各通往哪里']],
 ruins:[['风化石片','查看石纹','在石片旁蹲下，记下还看得清的纹路'],['残缺石门','查看石门','从外面看看门框和断口，留意松动的石块'],['旧字碑面','辨认碑文','借着斜光辨认残字，把看得清的几行抄下来','残碑'],['外围望台','查看周围地势','从高处看看来路和退路，再决定要不要走近','望台']],
 temple:[['外侧礼碑','查看礼碑','读一读碑上写的礼数，看看来客可以走到哪里','门外礼碑'],['门前石坪','请人通报','在门前说明来意，请人代为通报'],['鼓钟外台','询问能否旁观','问问仪式什么时候开始，来客能否旁观','钟鼓台'],['檐下候访案','等候回音','在檐下等候，留意是否有人来传话','檐下']],
 spring:[['临水护栏','查看水源','看看水色和来处，打听这水能不能喝'],['石槽边台','询问取水规矩','问问从哪里取水，每人能取多少，要不要付钱','取水台'],['上游观测石','查看上游','沿着水流往上游望，看看泉水从哪里流来','溪边岩石'],['泉旁歇脚亭','借亭歇脚','看看亭中有没有空位，问问能否在此调息片刻']],
 hall:[['公共接待案','说明来意','向接待的人报上姓名，说明来意','接待处'],['外坪公讯牌','查看告示','看看近日有什么安排，记下时间和地点','告示牌'],['候访长廊','等候时攀谈','向同在廊下等候的人打听近来的见闻'],['区域指引屏','辨认方位','看看引路图，弄清哪些地方接待来客','引路图']],
 guild:[['委托公榜','查看委托','看看榜上的委托，记下报酬、期限和要求'],['公开候客椅','请教当地规矩','向附近歇脚的人请教这里的规矩','候客长凳'],['行旅路线案','询问出行准备','对照路线，打听沿途要准备哪些物资','路线图'],['记录公用桌','整理行程','把听来的消息记下来，排一排接下来的行程','长桌']],
 forge:[['冷却工案','请教锻造工艺','等炉火稍歇，向师傅请教淬火的讲究','淬火台'],['工具陈列架','辨认工具','看看架上的工具，问问各自的用法'],['工单告示板','询问工钱','打听接什么活、收多少工钱、几时交货','工单'],['冷水外槽','询问作坊规矩','问问哪里可以旁观，哪些地方要避开炉火','冷水槽']],
 archive:[['公开阅览牌','查看借阅须知','看看哪些书册能借阅，要不要押金','借阅告示'],['册籍问询案','查找书目','向管事打听书目，问问想找的书放在哪里','书目'],['公共读书桌','整理笔记','摊开随身的笔记，把前后说法不同的地方标出来','阅览桌'],['封存柜外沿','询问查阅手续','问问查阅封存的书册需要谁的许可','封存书柜']],
 harbor:[['渡口栈板','问船期','问清下一班船何时离岸，开往哪里，船钱多少','渡口栈桥'],['旅客候船棚','打听沿岸消息','向候船的旅人打听沿岸的路况','候船棚'],['货运计量台','询问运费','问问货物怎么称重，运到对岸要多少运费','货秤'],['水上示向桩','辨认航道','顺着水面的标桩辨认航道，看看哪里水急','航道标桩']],
 transport:[['候行外台','询问班次','问问今天有哪些班次，去一趟要多少钱','候行台'],['承运行务案','核对行程','核对出发时辰和目的地，问清要带什么凭证','乘行登记处'],['整备外廊','打听乘用条件','问问能带多少行李，有没有额外的费用','外廊'],['空间观测栏','观察空间波动','隔着栏杆观察空间的波动，留意启程前的变化','观景栏']],
 oasis:[['泉眼围栏','询问水源','问问泉水能否饮用，到哪里灌水囊'],['绿荫石凳','寻找阴凉处','看看树荫下有没有空位，能不能借个地方避暑'],['风沙记号柱','辨认沙路','对照风向和路标，辨认被沙丘遮住的路','沙路标桩'],['商旅歇脚架','询问沙漠路况','向商旅打听沿途的风沙和下一处水源','商旅歇脚处']]
};
const surroundings={
 gate:'告示立在石阶旁，来客在棚下等候通行。',market:'摊前摆着各色货品，旁边有一杆公平秤。',inn:'客房外有条长廊，廊下摆着茶桌。',camp:'行旅在棚下堆放行囊，旁边留着歇脚的地方。',
 crossing:'桥头有块石刻，过桥前能从岸边看清水势。',watch:'凭栏能看见远处的道路，旁边还贴着路况告示。',herb:'药草摊在竹架上晾晒，旁边有张辨药的石案。',trail:'浅溪穿过小路，岔路口立着一块旧牌。',
 ruins:'残缺的石门外，风化的碑面上还留着几行字迹。',temple:'门前立着礼碑，来访的人在檐下等候。',spring:'泉水流过石槽，旁边有座歇脚的小亭。',hall:'长廊外贴着告示，来客在案前通报姓名。',
 guild:'委托贴在榜上，一旁的桌椅可供来客抄录。',forge:'淬火槽旁架着工具，告示板上挂着工单。',archive:'阅览桌旁立着书柜，部分柜门上贴有封条。',harbor:'栈桥伸向水面，岸边有候船棚和称货的秤台。',
 transport:'行人在外台等候，长廊一侧有人查验乘行凭证。',oasis:'泉眼四周围着栅栏，树下有歇脚的石凳。'
};
const shapes=[[[18,76],[28,46],[47,22],[72,31],[82,64],[58,77]],[[20,82],[35,64],[51,49],[69,37],[80,19],[48,16]],[[19,70],[43,80],[32,37],[67,57],[82,27],[57,15]],[[16,78],[30,46],[52,65],[69,38],[83,72],[58,20]],[[50,80],[20,62],[25,29],[51,19],[78,30],[79,66]],[[17,64],[37,31],[65,20],[81,47],[67,76],[38,78]]];
const spots=[[[20,64],[70,38],[79,72],[42,82]],[[26,41],[73,62],[43,77],[80,31]],[[17,75],[50,42],[78,68],[45,84]],[[24,62],[62,30],[82,63],[44,80]],[[20,43],[66,64],[35,78],[82,37]],[[28,73],[69,41],[83,74],[45,26]]];
const biomeLegacy={wutan:'jade-green river city with gray-tile clan courtyards',qingshan:'verdant foothill herbalist town and deep forest waterfalls',shimo:'golden desert frontier city, ochre adobe and emerald water'};
const legacyTypes={compound:'hall',market:'market',inn:'inn',auction:'hall',shop:'herb',guild:'guild',gate:'gate',residence:'inn',wild:'trail',ruin:'ruins'};
function branch(region,p,i,legacy){
 const seed=hash(region.id+'-'+p.name),xy=legacy?[legacy.x,legacy.y]:shapes[hash(region.id)%shapes.length][i].map((v,j)=>v+((seed>>j*4)%7-3));
 const id=legacy?.id||region.id+'-local-'+(i+1),kind=p.type||legacyTypes[legacy?.type]||'hall',features=templates[kind]||templates.hall,placeId=id;
 const interactions=features.map(([object,label,detail,title=object],k)=>{const [x,y]=spots[seed%spots.length][k];return {id:placeId+'-action-'+(k+1),x,y,label,title:p.name+' · '+title,description:detail+'。',prompt:'我在'+p.name+'，想'+detail+'。',condition:region.name+' · '+p.name+'的实际开放、归属、人物意愿和代价以当前正文为准',minutes:kind==='trail'||kind==='ruins'?30:15,object:region.name+'风格的'+object};});
 // This city overview shares the Wutan map. Its anchors point to the depicted streets.
 if(id==='wutan-overview'){
  const streets=[[48,50,'坊市方位','问问去坊市长街该走哪条路'],[50,73,'城门通行','打听城门什么时候开放，进城要带什么凭证'],[75,75,'佣兵告示','看看佣兵告示处最近贴了哪些委托'],[32,65,'客栈问路','问问临街客栈怎么走，住一晚要多少钱']];
  streets.forEach(([x,y,label,detail],i)=>Object.assign(interactions[i],{x,y,label,title:p.name+' · '+label,description:detail+'。',prompt:'我在乌坦城，想'+detail+'。',condition:'公开信息与通行条件以当前故事为准',object:label}));
 }
 const override=require('./data/world-place-hotspot-overrides.json')[id];if(override)override.positions.forEach(([x,y],i)=>Object.assign(interactions[i],{x,y}));
 return {id,regionId:region.id,name:p.name,type:legacy?.type||({market:'market',inn:'inn',herb:'shop',guild:'guild',gate:'gate'}[kind]||'wild'),kind,x:xy[0],y:xy[1],secret:!!legacy?.secret,minRank:legacy?.minRank||0,desc:legacy?.desc||surroundings[kind],sourceType:legacy?.sourceType||'game-design',art:legacy?.artOf?region.mapArt:legacy&&region.id==='wutan'?'assets/images/places/'+id+'-v1.webp':'assets/images/places/'+id+(['forest-grotto','tager-local-5','bloodpool-local-5'].includes(id)?'-v3.webp':'-v2.webp'),legacy:!!legacy,artOf:legacy?.artOf,interactions};
}
const regions=data.nodes.filter(nav.publicLandmark).map((n,index)=>{
 const spec=specs.get(n.id),oldScene=['wutan','qingshan','shimo'].includes(n.id)&&data.scenes.find(s=>s.id===n.id),region={id:n.id,name:n.name,shortName:n.name.split('／')[0],environment:spec?.environment||biomeLegacy[n.id],layout:spec?.layout||'existing authored regional layout',mapArt:oldScene?.art||'assets/images/regions/'+n.id+'-v2.webp',width:1536,height:1024,entry:oldScene?[...(n.localPosition||[50,90])]:[50,94],legacy:!!oldScene,index,localName:n.localName,localArt:n.localArt};
 const legacy=data.nodes.filter(p=>p.root===n.id&&!['qingshan-spring','shimo-caravan'].includes(p.id));
 region.branches=oldScene?legacy.map((p,i)=>branch(region,{name:p.name,type:legacyTypes[p.type]},i,p)):spec.places.map((p,i)=>branch(region,p,i));
 if(n.id==='qingshan')region.branches.push(branch(region,{name:'山泉石亭',type:'spring'},0,{id:'qingshan-spring',x:66,y:71,type:'wild'}));
 if(n.id==='shimo')region.branches.push(branch(region,{name:'驼队整备院',type:'transport'},0,{id:'shimo-caravan',x:69,y:77,type:'guild'}));
 if(region.branches.filter(p=>!p.secret).length<6)throw Error(n.id+' needs six public branches');
 region.roads=oldScene?null:[[region.entry,...region.branches.map(p=>[p.x,p.y])],...(index%2?[[[region.branches[1].x,region.branches[1].y],[region.branches[4].x,region.branches[4].y]]]:[[[region.branches[5].x,region.branches[5].y],[region.branches[0].x,region.branches[0].y]]])];
 return region;
});
const jobs=[];
for(const region of regions){
 if(!region.legacy)jobs.push({id:'map-'+region.id,kind:'map',regionId:region.id,target:region.mapArt,width:1536,height:1024,prompt:'Generate one unique regional exploration map illustration for '+region.name+' in a Battle Through the Heavens inspired cultivation world. This is ONE MAP, no panels. Environment: '+region.environment+'. Layout MUST be specific and different from Wutan city: '+region.layout+'. Raised isometric miniature-diorama viewpoint, continuous navigable terrain, carefully separated landmarks, readable terrain paths and open spaces. Six feature zones, arranged approximately at these percent coordinates: '+region.branches.map(p=>p.name+' at ('+p.x+','+p.y+')').join('; ')+'. Incorporate buildings/landscapes appropriate to those six locations but draw NO labels or text. South entrance around (50,94). Cohesive elegant hand-painted Chinese fantasy architecture, detailed stone/wood/vegetation, natural daylight appropriate to this biome, high definition, 3:2 landscape composition. No labels, no letters, no map pins, no UI, no watermarks, no recognizable canon characters. Do NOT replicate another town layout or a generic six identical houses.'});
 for(const p of region.branches){if(region.id==='wutan')continue;jobs.push({id:'place-'+p.id,kind:'place',regionId:region.id,placeId:p.id,target:p.art,width:1200,height:800,prompt:'Create ONE exclusive immersive location illustration, 3:2 landscape, for '+region.name+' / '+p.name+' in a Chinese cultivation fantasy RPG inspired by Battle Through the Heavens. This is a ground-level explorable scene, NOT a bird-eye map or collage. Regional environment and materials: '+region.environment+'. Specific place: '+p.name+'; a '+p.kind+' location. Make this a unique composition with architecture, terrain and atmosphere fitting this exact site. Four clearly identifiable foreground/midground objects needed for later interactive hotspots: '+p.interactions.map(q=>q.object+' near '+q.x+'% from left and '+q.y+'% from top').join('; ')+'. Rich coherent cinematic painterly realism, intricate ancient Chinese stone/wood and nature, open foreground walking space, clear depth, tasteful lighting, high definition, not overly dark. Do not show recognizable canon heroes, no modern objects, no letters, no signs with writing, no map pins, no overlays, no watermark. Every scene must be visibly different from the other places in this region, not a recolored generic courtyard.'});}
}
for(const job of jobs){if(job.placeId==='forest-grotto')job.prompt+=' CRITICAL SITE IDENTITY: a narrow concealed natural rock fissure behind a mountain waterfall, camera at the mossy outer cave mouth. Rock walls closely frame a dark opening. Only small ancient weathered fragments and a modest worn stone slab at the threshold; absolutely NO city, pavilion, giant arch, monumental gateway, inhabited reception hall, rooms or market. The mystery lies within the rocks, not in grand architecture. Four modest stone relic investigation objects, safe exterior viewpoint.';if(job.placeId==='tager-local-5')job.prompt+=' CRITICAL SITE IDENTITY: a rough natural sandstone wind-shelter CAVE MOUTH in a vast desert, NOT an inn, guesthouse, wooden hall or architectural courtyard. A modest temporary caravan shelter at the rock threshold with only a rolled map box, simple resting mats, rope tether posts and a low canvas supply shelter. Sandstone ceiling overhead, sunlight and dunes visible outside, no hotel counter or rooms. The cave rock formation must dominate the image.';}
jobs.find(j=>j.placeId==='bloodpool-local-5').prompt+=' CRITICAL: this is the CLEAR-WATER RINSING TERRACE outside the crimson mineral pools. The foreground spring pool, washing trough and small incoming waterfall must be pristine visibly pale-cyan/BLUE clear water, physically separated by a raised stone causeway from the distant RED mineral pools. Red mineral cliffs and crimson foliage remain in the background to identify the region, but NO red water at the foreground washing platform. Clean pale stone, safe exterior railing, a small resting pavilion. Distinct blue-versus-red composition, no bathers, no modern plumbing.';
if(regions.length!==43||new Set(jobs.map(j=>j.target)).size!==jobs.length)throw Error('Invalid expansion catalogue');
const catalogue={version:1,scope:'43 mainland public regions, at least six public branches per region',regions,jobs};
fs.mkdirSync(path.join(root,'output/region-expansion'),{recursive:true});fs.writeFileSync(path.join(root,'output/region-expansion/catalogue.json'),JSON.stringify(catalogue,null,2)+'\n');
fs.mkdirSync(path.join(root,'tools/data'),{recursive:true});fs.writeFileSync(path.join(root,'tools/data/world-regions.json'),JSON.stringify(catalogue,null,2)+'\n');
console.log(JSON.stringify({regions:regions.length,branches:regions.reduce((s,r)=>s+r.branches.length,0),newArtwork:jobs.length,maps:jobs.filter(j=>j.kind==='map').length,places:jobs.filter(j=>j.kind==='place').length}));
