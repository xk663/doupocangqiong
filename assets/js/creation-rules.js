(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./battle-rules.js'),()=>require('./world-data.js'));
  else root.CreationRules=factory(root.BattleRules,()=>root.DoupoWorldData);
})(globalThis,function(battle,worldData){
  'use strict';
  const races={
    human:{name:'人族',mark:'人',tag:'诸国百家',desc:'家族、学院与宗门构成修行之路。擅长学习与协作，起点平衡。',detail:'炼药需要属性与灵魂条件，家族出身不等于拥有斗帝血脉。',source:'原著族群',refs:'第1、6章'},
    yao:{name:'魔兽族',mark:'兽',tag:'山林来客',desc:'以血脉与肉身见长，在山林中寻找自己的修行道路。',detail:'魔兽阶位、灵智与化形各有条件。本创角使用拟人角色便于对话，属于游戏改编。',source:'原著族群 · 化形改编'},
    taixu:{name:'太虚古龙',mark:'龙',tag:'古龙血脉',desc:'强韧体魄与空间天赋并存，族群生活于特殊空间。',detail:'血脉潜力不等于开局掌握空间穿梭；龙岛身份与族群秘密需要在故事中建立。此版部分段落也写作「太古虚龙」。',source:'原著族群',refs:'第987、1299章'},
    huangphoenix:{name:'天妖凰族',mark:'凰',tag:'兽域大族',desc:'重视族群与血脉的魔兽大族，拥有出色的飞行潜力。',detail:'不自动获得涅槃重生或异火，低阶角色仍受自身实力与修行条件约束。',source:'原著族群'},
    jiuyou:{name:'九幽地冥蟒',mark:'蟒',tag:'冥蛇地脉',desc:'与地下地脉和九幽黄泉相联系的魔兽族群。',detail:'九幽黄泉是地下水域，不是冥界；不因族名相似而继承九幽金祖火。',source:'原著族群',refs:'第1456章'},
    snake:{name:'蛇人族',mark:'蛇',tag:'沙海部落',desc:'在沙漠部落与族群秩序中成长，重视生存、承诺与立场。',detail:'蛇人族与九幽地冥蟒是不同族群。你与女王、各部落的关系从具体经历建立。',source:'原著族群',refs:'第208章'}
  };
  const identities={
    wanderer:{group:'行旅',mark:'行',desc:'无门无派，从基础功法与少量盘缠起步，选择自己的道路。'},
    mercenary:{group:'行旅',mark:'佣',desc:'凭委托与护送谋生。初识野外生存，有基础实战训练。'},
    caravanGuard:{group:'行旅',mark:'商',desc:'随商队旅行，熟悉补给和交易，仍需护卫与路线情报。'},
    wanderingSwordsman:{group:'行旅',mark:'剑',desc:'以兵器修行为志，凭经验与功法成长，不凭出身越级压制对手。'},
    blackCornerFugitive:{group:'行旅',mark:'隐',desc:'黑角域的过往带来警惕与麻烦。声望和仇怨需要逐步揭示。'},
    sectDisciple:{group:'传承',mark:'宗',desc:'拥有入门传承，也要承担宗门职责。具体师承在开局中建立。'},
    academyStudent:{group:'传承',mark:'院',name:'迦南预备学员',desc:'准备参加学院选拔。内院、火能与高阶功法不会自动开放。'},
    noble:{group:'传承',mark:'家',desc:'地方家族为你提供基础资源；家族责任与人情同样随之而来。'},
    alchemist:{group:'技艺',mark:'丹',name:'炼药学徒',desc:'学习药材、控火与提炼。需火中附木。炼制另查灵魂感知、材料、药方与训练。',alchemy:true},
    pillTowerDisciple:{group:'技艺',mark:'塔',name:'丹塔求学者',desc:'希望在丹域求学，仍需考核与声望，不默认掌握高品丹方。',alchemy:true},
    auctioneer:{group:'技艺',mark:'鉴',desc:'辨识物品与打听行情，靠专业和信用建立交易关系。'},
    poisonMaster:{group:'技艺',mark:'毒',desc:'了解基础毒理与用毒风险。毒师身份不等于厄难毒体。'},
    beastTamer:{group:'技艺',mark:'驯',desc:'观察魔兽习性，逐渐建立合作；无法无条件收服高阶魔兽。'},
    mercenaryLeader:{group:'行旅',mark:'旗',desc:'小型佣兵队的组织者，承担队友、补给与报酬分配责任。'},
    swordsmith:{group:'技艺',mark:'铸',desc:'学习兵器维护与锻造，手艺不直接转化为超越境界的剑法。'}
  };
  // Stable IDs drive navigation. Numeric positions support older UI callers.
  const chapters=[
    {id:'destiny',title:'命启',hint:'姓名与旅程'},
    {id:'bloodline',title:'血脉',hint:'种族与来处'},
    {id:'family',title:'家世',hint:'出生与牵挂'},
    {id:'origin',title:'出身',hint:'身份与志向'},
    {id:'foundation',title:'根骨',hint:'六维与潜力'},
    {id:'talent',title:'天赋',hint:'禀赋与属性'},
    {id:'fate',title:'命格',hint:'征兆与代价'},
    {id:'opportunity',title:'机缘',hint:'遗物与线索'},
    {id:'enter',title:'入世',hint:'行囊与开场'}
  ];
  const legacyChapterIds=['destiny','bloodline','origin','foundation','talent','enter'];
  const familyOptions=[
    {id:'ordinary',name:'普通家世',mark:'常',tag:'无特殊牵挂',desc:'在平凡环境中长大。你没有现成的势力，也保留从零认识世界的自由。',clue:''},
    {id:'mercenary_orphan',name:'佣兵遗孤',mark:'佣',tag:'旧队徽线索',desc:'你在佣兵队伍留下的旧物中长大，懂得补给与风险，也背着一段没有结清的旧事。',clue:'可向采药队打听当年护卫队的下落。'},
    {id:'alchemy_house',name:'炼药世家',mark:'丹',tag:'家传批注',desc:'家中曾以药材和丹方为生。技艺已经断续，只依稀记得家人的笔迹。',clue:'可去药铺追问家族留下的医药旧事。'},
    {id:'fallen_house',name:'没落世家',mark:'家',tag:'家族牵挂',desc:'家族曾有声望，如今只留下账册、人情与尚未了结的责任。',clue:'旧识会从家族姓氏或残存信物追问你的来历。'}
  ];
  const defaultRealm='斗之气·三段';
  const numerals=[...'一二三四五六七八九'];
  const stars=numerals.map(n=>n+'星');
  const realmGroups=battle.REALMS.map((name,tier)=>{
    let levels=stars;
    if(name==='斗之气')levels=numerals.map(n=>n+'段');
    if(name==='斗尊')levels=[...stars,'九星巅峰',...numerals.map(n=>'巅峰'+n+'转')];
    if(name==='半圣')levels=['低阶','中阶','高阶'];
    if(name==='斗圣')levels=[...stars.flatMap(n=>['初期','中期','后期'].map(phase=>n+phase)),'九星巅峰'];
    if(name==='斗帝')levels=[''];
    // From 斗者 onward, entry costs triple and each tier tops out at 1.5 times its entry cost.
    const floor=tier===0?0:16*3**(tier-1);
    return {name,levels:levels.map((level,i)=>({
      level,label:name+(level?'·'+level:''),
      cost:tier===0?Math.max(0,i-2):floor+Math.round(floor*i/(2*Math.max(1,levels.length-1)))
    }))};
  });
  const realmOptions=realmGroups.flatMap(g=>g.levels);
  const realmByName=new Map(realmOptions.map(o=>[o.label,o]));
  function realmChoice(p){return realmByName.get(p.initialRealm??defaultRealm);}

  function keepsake(id,name,icon,desc,qty=1,category='线索'){
    return {id:'boon-'+id,name,qty,icon,desc,category,status:'持有物品',learned:false};
  }
  const opportunityOptions=[
    {id:'none',name:'轻装上路',grade:'寻常',cost:0,desc:'只带上自己的行囊，把盘缠留给路上的吃住。',direction:'不添物品，按所选行囊出发。'},
    {id:'guard_token',name:'旧护卫信物',grade:'寻常',cost:2,desc:'旧货摊上收来一枚铜牌，背面还看得清半个佣兵队徽。',direction:'向采药队打听队徽，旧识身份待确认。',action:'打听旧护卫信物的来源',item:keepsake('guard-token','旧护卫信物','信','磨损的佣兵队徽，可用于询问来源。')},
    {id:'formula_fragment',name:'残缺药方',grade:'少见',cost:4,desc:'旧医书里夹着一页药方，药引那一行被火烧穿，只剩两行批注。',direction:'缺 1 味药名，须补全、辨真后再学。',action:'向懂药的人请教残方批注',item:keepsake('formula-fragment','残缺药方','方','缺少一味药名，尚未学会配方。')},
    {id:'herbs',name:'药商的谢礼',grade:'少见',cost:5,desc:'替药商看守货车换来一包晒干的药材，根须还带着山泥。',direction:'可在商铺出售，每份值 2 金币。',action:'清点药材，寻找收购的商铺',item:keepsake('herbs','低阶药材','药','药商赠送的药材，可交易。',5,'药材')},
    {id:'wood_core',name:'木系魔核',grade:'珍稀',cost:8,desc:'佣兵分给你一枚二阶木系魔核，碧绿的晶面下还能看见能量流动。',direction:'二阶材料，炼药需另备药方与药材，不能直接吞服。',action:'找炼药师鉴别魔核，打听所需配药',item:keepsake('wood-core','二阶木系魔核','核','二阶木系魔兽的魔核，炼药材料。',1,'材料')},
    {id:'flame_rumor',name:'沙海青焰',grade:'珍稀',cost:10,desc:'一位走过塔戈尔大沙漠的绘图师，曾在石漠城附近标过一处地火。',direction:'仅有 1 条异火传闻，须查明入口与火源，未得异火。',action:'打听石漠城附近的地火和地下通道'},
    {id:'storage_ring',name:'低级纳戒',grade:'罕见',cost:14,desc:'商队用一枚空纳戒抵了欠款。戒面上有一道细痕，内里的空间依旧完好。',direction:'低级储物器具，随身携带，内无物资和传承。',action:'检查纳戒的储物空间',item:keepsake('ring','低级纳戒','戒','低级储物器具，未附带战斗加成。',1,'器具')},
    {id:'skill_scroll',name:'地阶斗技残卷',grade:'奇遇',cost:18,desc:'拍卖场流出半幅卷轴，地阶低级的题签还在，运气经络图却只剩半张。',direction:'地阶低级，缺下卷。集齐并验证后才可尝试修炼。',action:'循卷轴上的印记追查下卷去向',item:keepsake('scroll','地阶斗技残卷','卷','地阶低级斗技上卷，尚未习得。')}
  ];
  function rewardText(x){
    return x.item?x.item.name+' ×'+x.item.qty+' · '+x.item.category:x.action?'传闻 ×1 · 不入囊':'额外物品 ×0';
  }
  function opportunityText(x){return [x.grade,x.cost+' 点',x.name,rewardText(x)].join(' · ');}
  function storyLead(player,inventory){
    const opportunity=opportunityFor(player);
    const held=!opportunity.item||inventory.some(i=>i.id===opportunity.item.id&&i.qty>0);
    return {opportunity,held};
  }
  const creationMethods=[
    {id:'custom',name:'自定义创建',mark:'笔',tag:'逐章构筑',desc:'按九章逐项选择，随时回到任意章节修改。'},
    {id:'quick',name:'快速创建',mark:'捷',tag:'几步入世',desc:'从稳健行旅、近战历练或采药问道开始，仍可在入场前编辑。'},
    {id:'random',name:'随机人生',mark:'签',tag:'可锁定重掷',desc:'用固定种子生成身世、天赋和机缘，锁定喜欢的部分后重掷其余内容。'}
  ];
  const quickBuilds=[
    {id:'steady',name:'稳健行旅',mark:'稳',desc:'人族散修，从乌坦城开始认识坊市、委托与修炼。',patch:{bloodlinePurity:'common',bloodlineAwakening:'dormant',freeTalents:[],race:'human',identity:'wanderer',familyId:'ordinary',fateId:'ordinary',opportunityId:'none',startLocation:'wutan',starterKit:'traveller',baseStats:{strength:5,agility:5,endurance:5,douqi:5,soul:5,speed:5},talents:[],douqiAttributes:['wind'],woodAffinity:false,bodyId:'ordinary',traitIds:[],relationshipId:'solo'}},
    {id:'martial',name:'近战历练',mark:'锋',desc:'佣兵出身，带着旧队徽在青山镇寻找第一份护卫差事。',patch:{bloodlinePurity:'common',bloodlineAwakening:'dormant',freeTalents:[],race:'human',identity:'mercenary',familyId:'mercenary_orphan',fateId:'ordinary',opportunityId:'guard_token',startLocation:'qingshan',starterKit:'traveller',baseStats:{strength:9,agility:6,endurance:6,douqi:3,soul:3,speed:3},talents:['c3'],douqiAttributes:['earth'],woodAffinity:false,bodyId:'ordinary',traitIds:['battle_instinct'],relationshipId:'old_guard_contact'}},
    {id:'herbalist',name:'采药问道',mark:'药',desc:'炼药学徒从青山镇起步，带着残缺药方核对家传批注。',patch:{bloodlinePurity:'common',bloodlineAwakening:'dormant',freeTalents:[],race:'human',identity:'alchemist',familyId:'alchemy_house',fateId:'omens',opportunityId:'formula_fragment',startLocation:'qingshan',starterKit:'herbalist',baseStats:{strength:3,agility:3,endurance:4,douqi:8,soul:9,speed:3},talents:['n2'],douqiAttributes:['fire'],woodAffinity:true,bodyId:'ordinary',traitIds:[],relationshipId:'apothecary_contact'}}
  ];
  const bloodlinePurityOptions=[
    {id:'common',name:'寻常血脉',mark:'常',tag:'稳定根基',cost:0,desc:'血脉保持平常，潜力与限制都从修炼和经历中展开。'},
    {id:'mixed',name:'支脉混融',mark:'融',tag:'微弱潜力',cost:3,desc:'家族或族群中留有一缕可考证的旁支血缘，只保留潜力线索。'},
    {id:'pure',name:'纯血根基',mark:'纯',tag:'来处更重',cost:8,desc:'族群特征更明显，也更容易被同族或敌对势力辨认。它仍不等于高阶能力。'}
  ];
  const bloodlineAwakeningOptions=[
    {id:'dormant',name:'尚未觉醒',mark:'眠',tag:'保持未知',cost:0,desc:'血脉只存在于档案中，等故事提供证据和触发条件。'},
    {id:'trace',name:'留下征兆',mark:'痕',tag:'可查线索',cost:0,desc:'出现过一次可追查的异常征兆，不直接获得战斗能力。'},
    {id:'awakened',name:'初步觉醒',mark:'醒',tag:'需支脉混融或纯血',cost:5,desc:'接触同源线索并运气时可察觉短暂共鸣，仅供追查。'}
  ];
  const bodyOptions=[
    {id:'ordinary',name:'常人体魄',mark:'常',cost:0,desc:'按六维根骨修行，体质不额外改变数值。'},
    {id:'fire_spirit',name:'天生火灵体',mark:'焰',cost:10,freeOnly:true,requires:'fire',desc:'火随心转。斗气攻击与独立战斗攻击提高 10%，炼药仍需训练。'},
    {id:'stone_bones',name:'磐岩骨',mark:'岩',cost:8,desc:'筋骨沉厚，物防与战斗防御各 +6，战斗速度 −4。'},
    {id:'tide_pool',name:'潮汐气海',mark:'潮',cost:8,desc:'吐纳如潮，面板与独立战斗的斗气上限各 +30。'},
    {id:'snow_step',name:'踏雪轻身',mark:'雪',cost:6,desc:'落足轻捷，战斗速度 +10，物防与战斗防御各 −2，最低为 0。'},
    {id:'damaged_meridians',name:'经脉旧损',mark:'伤',cost:-5,desc:'生命、斗气与规则修炼进展降低 10%。'}
  ];
  const traitOptions=[
    {id:'quick_memory',kind:'positive',name:'灵识专注',mark:'忆',cost:5,desc:'面板斗气命中 +3，独立战斗基础命中率提高 3 个百分点。'},
    {id:'battle_instinct',kind:'positive',name:'战斗直觉',mark:'战',cost:5,desc:'面板物攻和独立战斗攻击各 +3。'},
    {id:'steady_guard',kind:'positive',name:'守势如山',mark:'守',cost:5,desc:'善于卸力，物防与战斗防御各 +3。'},
    {id:'light_feet',kind:'positive',name:'步履轻捷',mark:'疾',cost:5,desc:'移步抢得先机，战斗速度 +6。'},
    {id:'frail_body',kind:'negative',name:'体弱多病',mark:'弱',cost:-5,desc:'生命上限降低 10%，与身强体健互斥。'},
    {id:'blood_debt',kind:'negative',name:'身负血仇',mark:'仇',cost:-5,desc:'开场可能暴露行踪，可选择隐去行踪、暗中查访。'},
    {id:'restless_mind',kind:'negative',name:'心猿意马',mark:'扰',cost:-5,desc:'入定时杂念丛生，每次规则修炼少获得基础进展的 10%。'},
    {id:'shaky_hand',kind:'negative',name:'临阵手颤',mark:'颤',cost:-5,desc:'出招时手腕不稳，独立战斗基础命中率降低 4 个百分点。'}
  ];
  // The price is per fate, independent of the rank formula for bespoke choices.
  function fate(id,name,grade,cost,tag,hp,dp,gold,desc,action=''){
    const benefit=[hp&&'生命上限 +'+hp,dp&&'斗气上限 +'+dp,gold&&'初始金币 +'+gold].filter(Boolean).join(' · ');
    return {id,name,mark:name[0],grade:grade+'阶',tag,cost,hp,dp,gold,desc,action,
      benefit:benefit||(action?'仅留线索 · 无数值加成':'无额外加成')};
  }
  const fateOptions=[
    fate('ordinary','平常命途','凡',0,'游历',0,0,0,'山河未书，保留出生地的行动。'),
    fate('omens','天生异象','凡',0,'寻迹',0,0,0,'满月那晚，院中枯木一夜抽芽。','托人寻找见过童年异象的长辈'),
    fate('late_bloom','大器晚成','凡',0,'修炼',0,0,0,'旧课簿上，总有一行吐纳口诀没能写完。','重试课簿上未完成的吐纳练习'),
    fate('troubled','命途多舛','凡',0,'寻迹',0,0,0,'每逢远行，梦里总有断桥拦路。','打探前路险情，再决定是否绕道'),
    fate('mountain','山行耐久','黄',10,'游历',10,0,0,'常年负篓走山路，脚下早有了分寸。','打听青山镇采药队惯走的山路'),
    fate('breath','吐纳绵长','黄',10,'修炼',0,10,0,'呼吸与檐下滴水同起同落，气息愈发悠长。','找一处安静驻地试行长息吐纳'),
    fate('market','坊市眼力','黄',12,'商路',0,0,20,'自小跟着摊主记账，攒下几枚辛苦钱。','向行商询问乌坦城药铺与坊市的差价'),
    fate('desert','沙海识途','黄',15,'游历',10,0,10,'沙海旧图上，几口水井被人用红砂圈起。','找石漠城来的商旅核对水源标记'),
    fate('incense','丹香引路','黄',18,'丹道',0,10,10,'同一炉药香，你总能闻出余味的细微分别。','到药铺请人指点两味相似药材的分别'),
    fate('post','驿路逢春','黄',20,'商路',10,0,10,'驿站寄来一笔旧款，送信人却没留下姓名。','向驿卒查问寄存行李的商队'),
    fate('steel','百炼成钢','玄',20,'修炼',20,0,0,'铁砧旁练就的筋骨，尚未在险途中试过。','挑选一桩能磨炼体魄的护送差事'),
    fate('tides','气海回澜','玄',20,'修炼',0,20,0,'行气将尽时，丹田深处常有一丝回流。','记下气息回流的时刻，请教修行教习'),
    fate('clarity','灵台清明','玄',22,'丹道',10,10,0,'闭目凝神，近处的火星爆裂声也清晰可辨。','打听黑岩城灵魂感知测试的门槛'),
    fate('iron','漠铁余音','玄',25,'游历',20,0,10,'一段漠铁旧曲，牵出一支失踪的护送队。','找过路佣兵追查石漠城商道的失踪旧案'),
    fate('medicine_fire','药火相引','玄',25,'丹道',0,20,10,'药炉升温时，你的斗气仿佛也随火苗轻颤。','打听最近的炼药师公会与测火条件'),
    fate('seal','金印识宝','玄',30,'商路',0,0,40,'一桩旧货买卖带来盘缠，也留下陌生金印。','打听米特尔拍卖场鉴物柜台的来路'),
    fate('tower_echo','塔影凝心','地',30,'修炼',0,20,20,'梦中黑塔沉入地底，醒来时杂念尽消。','查问迦南学院招生日程和入塔资格'),
    fate('beasts','万兽避锋','地',30,'游历',20,0,20,'林中百兽突然改道，留下几道不寻常的爪印。','请猎户辨读魔兽山脉外围的异常爪痕'),
    fate('pill_thunder','丹雷入梦','地',35,'丹道',10,30,0,'梦里雷云压鼎，药香却在雷声过后才散开。','寻找亲眼见过丹雷的炼药师核实梦境'),
    fate('storm','风雷行迹','地',38,'修炼',20,20,0,'旧驿图背后，几行足迹竟与风雷同势。','向中州行旅查问雷山步法的出处，尚未习得'),
    fate('ancient','古族余响','地',40,'寻迹',30,10,0,'衣襟暗纹与旧谱相似，身世仍无凭证。','寻找古圣城来客核对纹样，血脉仍待查证'),
    fate('myriad_flames','万火朝元','天',40,'丹道',0,40,20,'静坐时万千火影掠过心头，醒时掌中空空。','向丹师逐一核实火源传闻，异火仍须另寻'),
    fate('bodhi','菩提一梦','天',45,'寻迹',20,20,20,'梦中一树遮天，树下百年只在一息之间。','将梦中山形与莽荒古域行商的见闻比对'),
    fate('tomb_echo','天墓回声','天',50,'寻迹',30,30,0,'石碑上半行残字，总在入定时化作遥远回声。','寻访识得残碑的学者，另查天墓入口资格')
  ];
  function fateFor(player){
    const row=customEntries(player).find(r=>r.key==='fate');
    if(!row)return option(fateOptions,player.fateId,'ordinary');
    // Bespoke bonuses are already included in customBonuses.
    return {...row,id:'custom',grade:'自定',hp:0,dp:0,gold:0,action:''};
  }
  function fateLead(player,locationId=player.exploration?.locationId||player.startLocation,selected=fateFor(player)){
    if(selected.id!=='medicine_fire')return selected.action;
    if(locationId!=='blackrock'&&!places().some(x=>x.id===locationId&&x.scene==='blackrock'))return selected.action;
    return hasAlchemy(player)?'去黑岩城炼药师公会询问测火，核实灵魂感知并预约测试':
      '去黑岩城炼药师公会询问测火，先请教如何补足火中附木的条件';
  }
  function bonuses(player){
    const result=customBonuses(player),selected=fateFor(player);
    for(const key of ['hp','dp','gold'])result[key]+=selected[key];
    return result;
  }
  const relationshipOptions=[
    {id:'solo',name:'独自启程',mark:'独',tag:'不预设关系',desc:'开局没有建立关系，之后从真实相遇开始。'},
    {id:'old_guard_contact',name:'旧队护卫',mark:'卫',tag:'来源明确',requires:{familyId:'mercenary_orphan',opportunityId:'guard_token'},desc:'旧护卫信物给出一条可追查的联系。对方只是谨慎的线索联系人，不是高好感盟友。',relationship:{id:'rel-old-guard',name:'顾叔',role:'旧队护卫',attitude:'谨慎',status:'线索待确认',locationId:'qingshan',source:'佣兵遗孤与旧护卫信物',location:'青山镇采药队'}},
    {id:'apothecary_contact',name:'药铺旧识',mark:'药',tag:'来源明确',requires:{familyId:'alchemy_house',opportunityId:'formula_fragment'},desc:'家传批注让药铺掌柜愿意核对线索。对方提供询问机会，不默认传授丹方。',relationship:{id:'rel-apothecary',name:'周掌柜',role:'药铺掌柜',attitude:'观望',status:'线索待确认',locationId:'qingshan',source:'炼药世家与残缺药方',location:'青山镇药铺'}}
  ];
  // Bespoke openings for the original towns. All pins and local maps come from the world catalogue.
  const townOpenings=[
    {id:'wutan',name:'乌坦城',tag:'坊市与人情',spot:'乌坦城坊市',location:'加玛帝国 · 乌坦城',desc:'拍卖场、家族坊市与佣兵消息交汇，从一座城开始认识斗气大陆。',opening:'晨光落在乌坦城坊市的青石路上，商贩正在支起药材摊。你在客栈整理好行囊，沿街的叫卖声与拍卖场的消息一起传来。',options:['去坊市辨认药材','向佣兵打听附近委托','了解拍卖场的交易规矩']},
    {id:'qingshan',name:'青山镇',tag:'山林与采药',spot:'青山镇药铺外',location:'加玛帝国 · 魔兽山脉外围',desc:'补给、护送与采药构成日常。山脉深处的危险需要情报与同伴。',opening:'山雾还停留在林梢，青山镇的药铺已经开门。采药队在街口清点绳索和干粮，招募护卫的告示被风轻轻吹动。',options:['询问采药队的出发计划','补充入山所需的物资','在镇上寻找落脚处']},
    {id:'shimo',name:'石漠城',tag:'沙海与商路',spot:'石漠城城门附近',location:'加玛帝国周边 · 塔戈尔沙漠区域',desc:'佣兵团、商队与沙漠补给相互依赖；异火和部落的消息仍只是线索。',opening:'风沙沿城墙掠过，石漠城门口的商队正在卸下水囊。远方的沙丘被阳光照亮，你知道下一段旅程需要先从补给和情报开始。',options:['购买水囊与行路补给','询问佣兵团的护送委托','听听商队带来的沙漠消息']}
  ];
  let cachedWorld,cachedPlaces;
  function places(){
    const data=worldData();
    if(!data)return townOpenings;
    if(data===cachedWorld)return cachedPlaces;
    const names=new Map(data.nodes.map(n=>[n.id,n.name]));
    const scenes={
      city:'街巷里传来开门卸货的声响，早行的人已在路口聚了几拨。',town:'几名赶早的行商挑着货担，沿石板路匆匆走远。',
      market:'摊贩刚摆好货，讨价还价的声音便从隔壁传来。',auction:'门前已排起短队，有人低声打听今日的拍品。',
      mountain:'山风穿过林梢，脚下的山道转入了雾里。','mountain-range':'一道兽吼在群峰间回荡，惊起一片飞鸟。',
      desert:'沙风掠过沙丘，将一串脚印渐渐抹平。',fortress:'关墙上的旗帜猎猎作响，远处传来换防的脚步声。',
      academy:'石阶上三两人结伴而行，远处传来整齐的操练声。',gate:'几辆货车在路边停下，车夫正收紧缰绳。'
    };
    cachedPlaces=data.nodes.map(n=>{
      const town=townOpenings.find(place=>place.id===n.id);
      const region=names.get(n.root)||n.parent||'斗气大陆';
      const local=n.scene!=='world';
      const spot=local?region+' · '+n.name:n.name;
      const terrain=n.layer==='underground'?'四下幽暗，水声从岩壁深处传来。':
        n.layer.includes('space')?'远处的光影忽然扭曲，眼前的空间泛起一圈涟漪。':'远处隐约传来动静，来路与去向尚待辨认。';
      const detail=n.desc.split('；')[0].replace(/。$/,'');
      const desc=/说明性|此版|原文|原著|章节|游戏设计|事件|节点|正文|概数|不直接/.test(detail)?terrain:detail+'。';
      const intro=scenes[n.type]||terrain;
      return {id:n.id,name:n.name,scene:n.scene,x:n.x,y:n.y,region,
        tag:region,spot,location:local?region:region+' · '+n.name,desc,
        opening:'你在'+spot+'停下脚步。'+intro+'你收紧行囊，仔细辨认周围的地势。',
        options:['查看'+n.name+'附近的通路','找一处可以落脚的地方','清点行囊，留意四周的动静'],...town};
    });
    cachedWorld=data;
    return cachedPlaces;
  }
  function placeFor(id){
    const place=places().find(x=>x.id===id);
    if(!place)throw Error('找不到所选出生点，请重新选择地点');
    return place;
  }
  const provisions={
    food:['干粮','包','旅行补给'],water:['水囊','水','旅途储水'],pill:['回气丹','丹','剧情丹药，暂无直接恢复操作'],
    herbs:['低阶药材','药','可交易，辨药与炼制仍需条件'],notes:['采药札记','册','采药与辨识的入门记录'],
    wraps:['训练护腕','腕','普通训练用品，不是高阶法宝'],scarf:['遮沙巾','巾','遮挡风沙'],rope:['麻绳','绳','捆扎行装'],
    tracks:['兽迹拓本','迹','核对爪印'],guard:['护腕','护','护送时防磨'],bandage:['绷带','布','包扎用布'],
    route:['护送路线抄件','路','核对商路'],pestle:['药杵','杵','研磨药材'],vial:['空药瓶','瓶','分装药材'],
    scale:['小秤','秤','核对货重'],prices:['价目抄本','价','对照坊市报价'],bag:['空布袋','袋','收纳零货'],
    ink:['笔墨','笔','抄录见闻'],book:['空白札记','册','记录功课'],poster:['招生告示抄本','告','查问报考条件'],
    flint:['火石','石','生火照明'],border:['边关驿图','图','查找驿站'],paper:['拓纸','纸','拓印碑文'],coal:['炭笔','炭','描摹纹样']
  };
  function provision(key,qty=1){
    const [name,icon,desc]=provisions[key];
    return {id:'starter-'+key,name,icon,desc,qty};
  }
  const tools=['water','wraps','scarf','rope','guard','pestle','scale','ink','flint','coal'];
  const supplies=['food','herbs'];
  function kit(id,name,mark,action,tool,contents){
    const items=Object.entries(contents).map(([key,qty])=>provision(key,qty));
    return {id,name,mark,action,tool,items,desc:items.map(i=>i.name+'×'+i.qty).join('、')};
  }
  const kits=[
    kit('traveller','行旅行囊','行','向驿站打听下一处补给点','water',{food:3,water:1,pill:1}),
    kit('herbalist','采药行囊','药','翻开采药札记核对药材','water',{herbs:5,notes:1,water:1}),
    kit('training','修习行囊','习','找一处适合练习基本功的空地','wraps',{wraps:1,pill:1,food:2}),
    kit('desert','沙漠商旅','沙','向商旅问清沿途水源','scarf',{water:2,scarf:1,food:2}),
    kit('tracker','魔兽追踪','兽','拿兽迹拓本对照附近的爪痕','rope',{rope:1,tracks:1,food:2}),
    kit('escort','佣兵护送','护','找佣兵核对护送路线抄件','guard',{guard:1,bandage:2,route:1}),
    kit('apprentice','药铺学徒','药','请药铺伙计指点如何分拣药材','pestle',{herbs:3,pestle:1,vial:2}),
    kit('merchant','坊市学商','商','拿价目抄本去坊市比价','scale',{scale:1,prices:1,bag:2}),
    kit('scholar','学院游学','学','核实招生告示上的报名条件','ink',{ink:1,book:1,poster:1}),
    kit('patrol','边关巡行','关','向巡卫打听驿图上的关隘','flint',{water:1,flint:1,food:2,border:1}),
    kit('ruins','遗迹勘探','拓','询问附近可供拓印的古碑','coal',{paper:3,coal:1,rope:1,flint:1}),
    kit('light','轻装独行','简','打听当地适合独行的路线','rope',{food:1,water:1,rope:1})
  ];
  // A custom entry replaces the corresponding preset. Only catalogue effects and ranks are priced.
  const customTypes={
    bloodline:{title:'血脉',chapter:'bloodline',field:'bloodlinePurity',base:'common',effects:['hp','dp'],hint:'替换血脉根基，保留族群与觉醒选择。'},
    family:{title:'家世',chapter:'family',field:'familyId',base:'ordinary',effects:['gold','herbs'],hint:'家中资助随启程发放，不预设人脉。'},
    origin:{title:'出身',chapter:'origin',field:'identity',base:'wanderer',effects:['gold','pa','pd'],hint:'以散修的 5 金币与基础修炼法起步，再加以下收益。'},
    foundation:{title:'根骨',chapter:'foundation',effects:['hp','dp','pa','pd'],hint:'在手动分配的六维上加成，套用六维预设会清除此项。'},
    talent:{title:'天赋',chapter:'talent',field:'talents',effects:['pa','pd','dp'],hint:'替换已选禀赋，保留斗气属性、体质与特质。'},
    body:{title:'体质',chapter:'talent',field:'bodyId',base:'ordinary',effects:['hp','pd'],hint:'替换特殊体质，不额外授予战技。'},
    fate:{title:'命格',chapter:'fate',field:'fateId',base:'ordinary',effects:['hp','gold','dp'],hint:'只获得选定的数值，不保证胜负或突破。'},
    opportunity:{title:'机缘',chapter:'opportunity',field:'opportunityId',base:'none',effects:['herbs','core'],hint:'将选定的材料放入行囊。来历由你填写，不授予配方或技能。'},
    kit:{title:'行囊',chapter:'enter',field:'starterKit',base:'traveller',effects:['food','herbs'],hint:'替换预设行囊，含水囊 ×1 和下方所选物资。'}
  };
  const customEffects={
    hp:{label:'生命上限',unit:10,rate:3},dp:{label:'斗气上限',unit:10,rate:3},
    pa:{label:'物攻与战斗攻击',unit:2,rate:3},pd:{label:'物防与战斗防御',unit:2,rate:3},
    gold:{label:'初始金币',unit:10,rate:2},
    herbs:{label:'低阶药材',unit:3,rate:3,item:'药'},
    food:{label:'干粮',unit:3,rate:2,item:'粮'},
    core:{label:'二阶木系魔核',unit:1,rate:8,item:'核'}
  };
  const grades=['寻常','少见','珍稀','罕见','奇遇'];
  function customValue(key,entry){
    const type=customTypes[key];
    if(!Object.hasOwn(customTypes,key)||!entry||!type.effects.includes(entry.effect)||
       !Number.isInteger(entry.rank)||entry.rank<1||entry.rank>grades.length)return null;
    const effect=customEffects[entry.effect],value=effect.unit*entry.rank;
    return {cost:effect.rate*entry.rank,value,grade:grades[entry.rank-1],
      benefit:effect.label+(effect.item?' ×':' +')+value};
  }
  function customIssue(key,entry){
    if(!customValue(key,entry)||Object.keys(entry).some(k=>!['name','desc','effect','rank'].includes(k)))return '请选择有效的效果与强度';
    const valid=(value,limit)=>typeof value==='string'&&!!value.trim()&&value.length<=limit&&!/[\u0000-\u001f\u007f]/.test(value);
    if(!valid(entry.name,20))return '请填写 1—20 字的单行名称';
    if(!valid(entry.desc,120))return '请填写 1—120 字的单行描述';
    return '';
  }
  function customEntries(player){
    const rows=[];
    for(const [key,entry] of Object.entries(player.customChoices||{})){
      if(customIssue(key,entry))continue;
      const type=customTypes[key];
      rows.push({key,title:type.title,chapter:type.chapter,...entry,...customValue(key,entry)});
    }
    return rows;
  }
  function customBonuses(player){
    const result={hp:0,dp:0,pa:0,pd:0,gold:0};
    for(const row of customEntries(player))if(Object.hasOwn(result,row.effect))result[row.effect]+=row.value;
    return result;
  }
  function customText(row){
    return row.title+' · '+row.name+'（'+row.benefit+'，'+row.cost+' 点）'+row.desc;
  }
  function customItem(row){
    const effect=customEffects[row.effect];
    return keepsake('custom-'+row.key,effect.label,effect.item,row.name+' · '+row.desc,row.value,'物资');
  }
  function opportunityFor(player){
    const row=customEntries(player).find(r=>r.key==='opportunity');
    if(!row)return option(opportunityOptions,player.opportunityId,'none');
    return {...row,id:'custom',item:customItem(row),direction:'已入囊，配方与技法仍需另学。',action:'清点'+row.name+'带来的物资'};
  }
  function toolOptions(player){
    const base=option(kits,player.starterKit,'traveller');
    return tools.filter(key=>key===base.tool||!base.items.some(i=>i.id==='starter-'+key)).map(key=>({key,...provision(key)}));
  }
  function supplyRows(player){
    if(player.customChoices?.kit)return [];
    return supplies.flatMap(key=>{
      const count=player.supplies?.[key]??0,unit=customEffects[key];
      return Number.isSafeInteger(count)&&count>0?[{key,count,cost:count*unit.rate,item:provision(key,count*unit.unit)}]:[];
    });
  }
  function kitFor(player){
    const row=customEntries(player).find(r=>r.key==='kit');
    if(row)return {id:'custom',name:row.name,items:[provision('water'),customItem(row)],action:'清点自带的'+customEffects[row.effect].label};
    const base=option(kits,player.starterKit,'traveller');
    const tool=player.kitTool&&toolOptions(player).some(x=>x.key===player.kitTool)?player.kitTool:base.tool;
    return {...base,tool,items:base.items.map(x=>x.id==='starter-'+base.tool?provision(tool):{...x})};
  }
  function packingFor(player){
    const kit=kitFor(player),opportunity=opportunityFor(player);
    const rows=kit.items.map(item=>({source:kit.name,item}));
    for(const {item} of supplyRows(player))rows.push({source:'加购',item});
    const family=customEntries(player).find(r=>r.key==='family'&&r.effect==='herbs');
    if(family)rows.push({source:'家世',item:customItem(family)});
    if(opportunity.item)rows.push({source:'机缘',item:{...opportunity.item}});
    const inventory=[];
    for(const {item} of rows){
      const stored=inventory.find(x=>x.id===item.id&&x.status===item.status);
      if(stored)stored.qty+=item.qty;else inventory.push({...item});
    }
    return {rows,inventory};
  }
  function option(list,id,fallback){return list.find(x=>x.id===id)||list.find(x=>x.id===fallback)||list[0];}
  function creationOption(list,id){return Array.isArray(list)?list.find(x=>x.id===id):undefined;}
  function traitList(player){return Array.isArray(player?.traitIds)?player.traitIds:[];}
  function traitOptionsFor(player){return traitOptions.filter(x=>!x.freeOnly||isFree(player));}
  function canUseBody(player,id){const body=creationOption(bodyOptions,id);return !!body&&(!body.freeOnly||isFree(player))&&(!body.requires||player.douqiAttributes?.includes(body.requires));}
  function relationshipRequirement(player,id){
    const relation=creationOption(relationshipOptions,id);
    if(!relation)return {eligible:false,missing:[],text:'关系选项不存在'};
    const missing=Object.entries(relation.requires||{}).filter(([key,value])=>player?.[key]!==value).map(([key,value])=>({key,expected:value,actual:player?.[key]}));
    return {eligible:missing.length===0,missing,text:missing.length?'需要完成前置选择':'来源条件已满足'};
  }
  function canUseRelationship(player,id){return relationshipRequirement(player,id).eligible;}
  function selectedTraitNames(player){return traitList(player).map(id=>creationOption(traitOptions,id)?.name||id);}
  function ageText(value){
    if(typeof value==='number')return Number.isFinite(value)&&Number.isInteger(value)&&value>=0?BigInt(value).toString():null;
    if(typeof value==='string'&&/^\d+$/.test(value))return value;
    return null;
  }
  const avatars=[{id:'xiaoyan',name:'萧炎'},{id:'xuner',name:'萧熏儿'},
    {id:'xiaoyixian',name:'小医仙'},{id:'medusa',name:'彩鳞'}];
  function genderText(p){
    return p.gender==='custom'?String(p.genderLabel||'').trim():({male:'男',female:'女',futa:'扶她'}[p.gender]||'');
  }
  function isMinor(p){
    const digits=ageText(p.age)?.replace(/^0+(?=\d)/,'');
    return digits!=null && (digits.length<2 || (digits.length===2 && digits<'18'));
  }
  function clearIntimateFields(p){
    for(const key of ['bodySecrets','sensitiveZones','sexOrgan','sexMindset','desireLust','desirePleasure','isInHeat'])delete p[key];
    return p;
  }
  function personalSelectionIssues(player){
    const explicit=player?.creationExplicit||{};
    const issues=[];
    if(!String(player?.name||'').trim()||!explicit.name)issues.push({step:0,chapterId:'destiny',control:'#input-name',message:'请填写姓名'});
    if(ageText(player?.age)===null||!explicit.age)issues.push({step:0,chapterId:'destiny',control:'#input-age',message:'请填写有效年龄'});
    if(player.gender==='custom'&&!genderText(player))issues.push({step:0,chapterId:'destiny',control:'#input-gender',message:'请填写自定义称谓'});
    else if(!explicit.gender)issues.push({step:0,chapterId:'destiny',control:'#gender-group button',message:'请选择性别或称谓'});
    if(!explicit.difficulty)issues.push({step:0,chapterId:'destiny',control:'.creation-difficulty button',message:'请选择旅程难度'});
    return issues;
  }
  function creationEffects(player){
    const names=selectedTraitNames(player),body=creationOption(bodyOptions,player.bodyId),fate=option(fateOptions,player.fateId,'ordinary');
    return {body:player.customChoices?.body?.name||body?.name||'常人体魄',traits:names,fate:player.customChoices?.fate?.name||fate.name,hasMemory:traitList(player).includes('quick_memory'),hasBattleInstinct:traitList(player).includes('battle_instinct'),hasBloodDebt:traitList(player).includes('blood_debt'),hasMeridianDamage:player.bodyId==='damaged_meridians'};
  }
  function relationshipFor(player){
    const selected=creationOption(relationshipOptions,player.relationshipId);
    return selected&&canUseRelationship(player,selected.id)&&selected.relationship?{...selected.relationship}:null;
  }
  const contactKinds=['同乡','发小','亲眷','同行','旧同窗','竞争者','债主','恩人','师门引路人','商队雇主','监护人','长辈旧交'];
  const contactStates=['已相识','线索待确认','单方听闻','失联','敌对'];
  let directory;
  function lorePeople(){
    if(directory)return directory;
    const book=typeof LoreCatalog!=='undefined'?LoreCatalog:typeof require==='function'?require('./lore-catalog.js'):null;
    if(!book)return [];
    directory=book.entries().filter(x=>x.category==='人物'&&x.enabled&&x.visibility==='公开参考').flatMap(entry=>{
      const group=/与|群像|人物|三巨头|同辈/.test(entry.comment);
      const names=group?entry.keys.slice(1).filter(k=>k!=='若琳导师'):[entry.comment];
      return names.map(name=>({id:entry.catalogKey+'-'+name,name,aliases:group?[name]:entry.keys,context:entry.content}));
    });
    return directory;
  }
  function contactIssue(player,r){
    const valid=(v,n)=>typeof v==='string'&&!!v.trim()&&v.length<=n&&!/[\u0000-\u001f\u007f]/.test(v);
    if(!r||typeof r.id!=='string'||!/^rel-user-[a-z0-9-]{1,64}$/i.test(r.id)||!valid(r.name,20)||!valid(r.role,40)||
      !valid(r.relation,30)||!valid(r.attitude,30)||!contactStates.includes(r.status))return '请补全姓名、身份、关系、态度与相识状态';
    if(!places().some(x=>x.id===r.locationId))return '请选择人物所在地';
    if([r.history,r.unfinished].some(v=>v&&!valid(v,120)))return '经历和未了之事请各写 120 字以内的单行文字';
    if(/亲|师|徒|监护|父|母|子女|长辈/.test(r.relation)&&!r.history)return '请结合你的年龄，写明亲缘、照料或师承的来历';
    if(Number(player.age)<6&&/我的徒弟|收徒|学生|旧同窗|子女|养子|养女/.test(r.relation))return '当前年龄与这段经历不符，可选择监护人或长辈旧交';
    if(r.loreId){
      const who=lorePeople().find(x=>x.id===r.loreId);
      if(!who||who.name!==r.name||!['canon','free'].includes(r.mode)||!['early','unknown'].includes(r.period))return '请重新选择世界书人物与前史方式';
      if(r.mode==='canon'){
        if(!r.history)return '请写明消息来源或相遇时机';
        if(!['单方听闻','线索待确认'].includes(r.status)){
          const early={萧炎:'wutan',薰儿:'wutan',萧战:'wutan',萧宁:'wutan',萧媚:'wutan',雅妃:'wutan',小医仙:'qingshan'};
          const local=placeFor(r.locationId);
          if(!early[r.name]||![local.id,local.scene].includes(early[r.name])||r.period!=='early'||Number(player.age)<1)
            return '原著早期的时间与地点尚无法核实，请保留为听闻或待确认，或选自由演绎';
        }
      }
    }
    return '';
  }
  function contactKey(r){
    return r.loreId||JSON.stringify([r.name,r.locationId,r.role]);
  }
  function contactRecord(r){
    const location=places().find(x=>x.id===r.locationId)?.name||'待核实';
    const {id,name,role,relation,status,attitude,locationId,history,unfinished}=r;
    const source=r.loreId?r.mode==='free'?'世界书 · 自由演绎（本档设定）':
      '世界书 · 原著框架（'+(r.period==='early'?'原著早期':'时期待核')+'）':'自定前史';
    return {id,name,role,relation,status,attitude,locationId,location,history,unfinished,source,
      ...(r.loreId?{loreId:r.loreId,mode:r.mode,period:r.period}:{})};
  }
  function relationshipsFor(player){
    if(player.realm&&!player.creationChapterId&&Array.isArray(player.relationships))return player.relationships;
    const selected=relationshipFor(player);
    const contacts=Array.isArray(player.startContacts)?player.startContacts.filter(Boolean).map(contactRecord):[];
    return selected?[selected,...contacts]:contacts;
  }
  function contactLocal(r,id){
    const here=places().find(x=>x.id===id),there=places().find(x=>x.id===r.locationId);
    return id===r.locationId||!!here&&!!there&&(here.scene===there.id||there.scene===here.id||
      (!!here.scene&&here.scene!=='world'&&here.scene===there.scene));
  }
  function contactText(r,id){
    const lead=['单方听闻','线索待确认'].includes(r.status);
    return [r.name,r.role,r.relation,r.status,r.attitude,r.location&&(contactLocal(r,id)?'当地':'异地')+' · '+r.location,
      r.history&&(lead?'消息来历':'共同经历')+' · '+r.history,r.unfinished&&'未了之事 · '+r.unfinished,r.source].filter(Boolean).join('，');
  }
  function contactAction(r,id){
    const local=contactLocal(r,id);
    if(r.status==='失联')return '向来往商旅打听'+r.name+'在'+r.location+'的最后行踪';
    if(r.status==='单方听闻'||r.status==='线索待确认')
      return local?'试着向'+r.name+'核实线索':'打听远在'+r.location+'的'+r.name+'的消息';
    if(r.status==='敌对')return '先打探'+r.location+'的'+r.name+'最近有何动静';
    return local?'去找'+r.name+(r.unfinished?'问清未了之事':'叙旧'):'托回'+r.location+'的商队给'+r.name+'捎话';
  }
  function bloodlineSummary(player,catalog=defaultCatalog()){
    const race=races[player?.race]||catalog.races.find(r=>r.id===player?.race)||{name:'未选族群'};
    const purity=option(bloodlinePurityOptions,player?.bloodlinePurity,'common');
    const awakening=option(bloodlineAwakeningOptions,player?.bloodlineAwakening,'dormant');
    const state=awakening.id==='awakened'?'运气时能察觉同源血脉的短暂共鸣':awakening.id==='trace'?'可追查征兆':'尚未显现';
    return {race:race.name,source:race.source||'自由改编',purity:player.customChoices?.bloodline?.name||purity.name,awakening:awakening.name,state,potential:purity.id==='pure'?'族群特征更明显，潜力线索更集中':purity.id==='mixed'?'保留一缕可考证的旁支潜力':'从修炼和经历中展开',limit:awakening.id==='awakened'?'须接触同源线索并运转斗气，不能据此判定亲缘或获得战技':'需找到族谱或同源见证再验证，不直接获得高阶能力'};
  }
  function chapterIndex(id){if(id==='past')id='opportunity';const index=chapters.findIndex(x=>x.id===id);return index<0?0:index;}
  function chapterId(index){return chapters[Math.max(0,Math.min(chapters.length-1,Number(index)||0))].id;}
  function legacyStepForChapter(id){
    const index=legacyChapterIds.indexOf(id);
    if(index>=0)return index;
    const position=chapterIndex(id);
    if(position<=1)return position;
    if(position<=3)return 2;
    if(position<chapterIndex('enter'))return 4;
    return 5;
  }
  function normalizeDraft(player){
    if(!player||typeof player!=='object'||(player.realm&&!player.creationDraft&&!player.creationChapterId))return player;
    if(!player.creationExplicit||typeof player.creationExplicit!=='object')player.creationExplicit={name:false,age:false,gender:false,difficulty:false};
    const oldVersion=Number(player.creationDraft?.version||player.creationDraftVersion||0);
    const migrated=oldVersion<2;
    const legacyStep=Math.max(0,Math.min(5,Number(player.creationStep)||0));
    if(player.creationChapterId==='past'||(!player.creationChapterId&&player.creationDraft?.chapterId==='past'))player.creationChapterId='opportunity';
    delete player.pastId;
    player.initialRealm??=defaultRealm;
    player.customChoices??={};
    const existingId=typeof player.creationChapterId==='string'&&chapters.some(x=>x.id===player.creationChapterId)
      ?player.creationChapterId:null;
    const draft=player.creationDraft&&typeof player.creationDraft==='object'?player.creationDraft:{};
    const legacyMismatch=existingId&&Number.isInteger(Number(player.creationStep))&&legacyStepForChapter(existingId)!==legacyStep&&draft.chapterId===existingId;
    const id=legacyMismatch?legacyChapterIds[legacyStep]:(existingId||((!migrated&&typeof draft.chapterId==='string'&&chapters.some(x=>x.id===draft.chapterId))?draft.chapterId:legacyChapterIds[legacyStep]));
    const next={version:3,chapterId:id,
      familyId:player.familyId||draft.familyId||'ordinary',
      fateId:player.fateId||draft.fateId||'ordinary',
      opportunityId:player.opportunityId||draft.opportunityId||'none'};
    if(migrated||legacyMismatch)next.legacyStep=legacyStep;
    player.creationDraftVersion=3;player.creationDraft=next;player.creationChapterId=id;
    player.familyId=option(familyOptions,next.familyId,'ordinary').id;
    player.fateId=option(fateOptions,next.fateId,'ordinary').id;
    player.opportunityId=option(opportunityOptions,next.opportunityId,'none').id;
    if(!creationOption(creationMethods,player.creationMethod))player.creationMethod='custom';
    if(!creationOption(quickBuilds,player.quickBuildId))player.quickBuildId='';
    player.randomSeed=Number.isInteger(Number(player.randomSeed))?Number(player.randomSeed):0;
    player.randomLocks=Array.isArray(player.randomLocks)?player.randomLocks.filter(x=>lockKeys.includes(x)):[];
    if(!creationOption(bloodlinePurityOptions,player.bloodlinePurity))player.bloodlinePurity='common';
    if(!creationOption(bloodlineAwakeningOptions,player.bloodlineAwakening))player.bloodlineAwakening='dormant';
    if(!creationOption(bodyOptions,player.bodyId))player.bodyId='ordinary';
    player.traitIds=traitList(player).filter(id=>creationOption(traitOptions,id));
    if(!creationOption(relationshipOptions,player.relationshipId))player.relationshipId='solo';
    player.creationStep=legacyStepForChapter(id);
    return player;
  }
  function syncDraft(player,chapterIdValue){
    normalizeDraft(player);
    const id=chapterIdValue&&chapters.some(x=>x.id===chapterIdValue)?chapterIdValue:player.creationChapterId;
    player.creationChapterId=id;player.creationStep=legacyStepForChapter(id);
    player.creationDraft={version:3,chapterId:id,familyId:player.familyId,fateId:player.fateId,opportunityId:player.opportunityId};
    return player.creationDraft;
  }
  const isFree=p=>p.worldMode==='free';
  function allowedRace(p,id){return isFree(p)||!!races[id];}
  function allowedIdentity(p,id){return isFree(p)||!!identities[id];}
  function allowedAttr(p,id){return isFree(p)||['wind','water','fire','earth','wood','ice','thunder','poison'].includes(id);}
  function isAlchemy(p){return !!identities[p.identity]?.alchemy||p.identity==='medicineClanRemnant';}
  function hasAlchemy(p){return p.douqiAttributes?.includes('fire')&&p.woodAffinity===true;}
  const canonTalents=['c1','c2','c3','c4','c5','c6','c7','c8','c9','c10','n1','n2','n3','n4','n5','n6','n7','n8','n9','r1','r2','r3','r4','r8','r10','poison-body','serpent-eyes','bloodline-trace'];
  function allowedTalent(p,id){return isFree(p)||canonTalents.includes(id);}
  function ledger(p,catalog){
    const lines=[];
    const add=(chapterId,label,cost)=>lines.push({chapterId,label,cost:cost||0});
    const race=creationOption(catalog.races,p.race),job=creationOption(catalog.identities,p.identity);
    add('bloodline',race?.name||'种族',race?.cost);
    for(const selected of [creationOption(bloodlinePurityOptions,p.bloodlinePurity),creationOption(bloodlineAwakeningOptions,p.bloodlineAwakening)])
      if(selected&&!(p.customChoices?.bloodline&&selected.id==='common'))add('bloodline',selected.name,selected.cost);
    if(!p.customChoices?.origin)add('origin',job?.name||'出身',job?.cost);
    add('foundation','六维根基',Object.values(p.baseStats||{}).reduce((sum,v)=>sum+(Number(v)||0),0));
    const realm=realmChoice(p);
    if(realm)add('foundation',realm.label,realm.cost);
    for(const row of supplyRows(p))add('enter','加购 · '+row.item.name+' ×'+row.item.qty,row.cost);
    const fate=fateFor(p);
    if(!p.customChoices?.fate)add('fate',fate.grade+' · '+fate.name+' · '+fate.benefit,fate.cost);
    const opportunity=opportunityFor(p);
    if(!p.customChoices?.opportunity)add('opportunity',opportunity.name+' · '+opportunity.grade+' · '+rewardText(opportunity),opportunity.cost);
    for(const row of customEntries(p))add(row.chapter,row.title+' · '+row.name+' · '+row.benefit,row.cost);
    for(const id of new Set(p.talents||[])){
      for(const tier of catalog.tiers){
        const t=creationOption(catalog.talents[tier.key],id);
        if(t){add('talent',t.name,p.freeTalents?.includes(id)?0:tier.cost);break;}
      }
    }
    if(p.douqiAttributes?.length>1)add('talent','第二属性',10);
    const body=creationOption(bodyOptions,p.bodyId);
    if(!p.customChoices?.body&&body&&canUseBody(p,p.bodyId))add('talent',body.name,body.cost);
    for(const id of new Set(traitList(p))){
      const trait=creationOption(traitOptions,id);
      if(trait)add('talent',trait.name,trait.cost);
    }
    return lines;
  }
  function spent(p,catalog){return ledger(p,catalog).reduce((sum,row)=>sum+row.cost,0);}
  function exclusion(p){
    if(p.talents?.includes('poison-body')&&p.talents.includes('c8'))return '厄难毒体与强健抗病不能同时选择';
    if(traitList(p).includes('frail_body')&&p.talents?.includes('c1'))return '体弱多病不能与身强体健同时选择';
    return '';
  }
  function performance(p,catalogRaces){
    const bs=p.baseStats,c=catalogRaces.find(r=>r.id===p.race)?.coeff||Object.fromEntries(['hp','dp','pa','da','pd','dd','ph','dh','cr'].map(k=>[k,1]));
    const result={hp:Math.round(bs.endurance*20*c.hp),dp:Math.round(bs.douqi*20*c.dp),pa:Math.round(bs.strength*8*c.pa),da:Math.round(bs.douqi*8*c.da),pd:Math.round((bs.endurance+bs.strength)*4*c.pd),dd:Math.round((bs.douqi+bs.soul)*4*c.dd),ph:Math.round(bs.agility*5*c.ph),dh:Math.round(bs.soul*5*c.dh),cr:Math.round(bs.agility*c.cr*10)/10};
    // Legacy sheets predate realm selection. New characters also gain one base unit
    // of growth per multiplier above the default, even with zero allocated points.
    if(p.initialRealm){
      const scale=battle.realmInfo(p.realm||p.initialRealm).scale;
      for(const [key,unit] of Object.entries({hp:20,dp:20,pa:8,da:8,pd:4,dd:4}))
        result[key]=Math.round(result[key]*scale+unit*Math.max(0,scale-1));
    }
    if(p.talents.includes('c1'))result.hp=Math.round(result.hp*1.1);
    if(p.talents.includes('c4'))result.dp=Math.round(result.dp*1.1);
    if(p.bodyId==='fire_spirit'&&canUseBody(p,p.bodyId))result.da=Math.round(result.da*1.1);
    if(p.bodyId==='tide_pool')result.dp+=30;
    if(p.bodyId==='damaged_meridians'||(p.realm&&p.pastId==='meridian_loss')){result.hp=Math.round(result.hp*.9);result.dp=Math.round(result.dp*.9);}
    if(p.bodyId==='stone_bones')result.pd+=6;
    if(p.bodyId==='snow_step')result.pd=Math.max(0,result.pd-2);
    if(traitList(p).includes('steady_guard'))result.pd+=3;
    if(traitList(p).includes('frail_body'))result.hp=Math.round(result.hp*.9);
    if(traitList(p).includes('battle_instinct'))result.pa+=3;
    if(traitList(p).includes('quick_memory'))result.dh+=3;
    result.hp=Math.max(1,result.hp);
    const extra=bonuses(p);
    for(const key of ['hp','dp','pa','pd'])result[key]+=extra[key];
    return result;
  }
  function validate(p,catalog,step){
    const errors=[];const requested=typeof step==='string'?chapterIndex(step):typeof step==='number'?chapterIndex(legacyChapterIds[Math.max(0,Math.min(legacyChapterIds.length-1,Math.trunc(step)))]) : undefined;
    const fail=(at,control,message)=>{const index=chapterIndex(at);if(requested===undefined||requested===index){if(!errors.some(e=>e.control===control&&e.message===message))errors.push({step:index,chapterId:at,control,message});}};
    if(!p.name?.trim()||p.name.trim().length>20||/[\u0000-\u001f]/.test(p.name))fail('destiny','#input-name','请填写1—20字的单行姓名');
    if(p.creationMethod==='quick')for(const issue of personalSelectionIssues(p))fail('destiny',issue.control,issue.message);
    if(p.creationMethod==='random'&&!p.randomPreview)fail('destiny','#creation-random-seed','请先生成一签随机人生');
    if(p.gender==='custom'&&(!genderText(p)||genderText(p).length>40||/[\u0000-\u001f]/.test(p.genderLabel)))fail('destiny','#input-gender','请填写自定义称谓');
    if(p.mapAvatarId&&!creationOption(avatars,p.mapAvatarId))fail('destiny','#creation-avatar','请选择地图形象');
    if(!creationOption(creationMethods,p.creationMethod||'custom'))fail('destiny','#creation-methods button','请选择创建方式');
    if(!['male','female','custom'].includes(p.gender))fail('destiny','#gender-group button','请选择性别');
    if(ageText(p.age)===null)fail('destiny','#input-age','请填写有效年龄');
    const difficulty=catalog.difficulties.find(d=>d.id===p.difficulty);
    if(!difficulty||p.points!==difficulty.points)fail('destiny','.creation-difficulty button','请选择有效的难度');
    if(!catalog.races.some(r=>r.id===p.race)||!allowedRace(p,p.race))fail('bloodline','.creation-grid button','请选择有效的种族');
    if(!creationOption(bloodlinePurityOptions,p.bloodlinePurity))fail('bloodline','#creation-bloodline-purity button','请选择血脉纯度');
    if(!creationOption(bloodlineAwakeningOptions,p.bloodlineAwakening))fail('bloodline','#creation-bloodline-awakening button','请选择觉醒程度');
    if(p.bloodlineAwakening==='awakened'&&p.bloodlinePurity==='common'&&!p.customChoices?.bloodline)fail('bloodline','#creation-bloodline-awakening button','初步觉醒需要至少保留一层可追查的血脉');
    if(!familyOptions.some(x=>x.id===p.familyId))fail('family','#creation-family button','请选择家世');
    if(!catalog.identities.some(i=>i.id===p.identity)||!allowedIdentity(p,p.identity))fail('origin','.creation-grid button','请选择有效的身份');
    if(!realmChoice(p))fail('foundation','#creation-realm-major','请选择有效的初始境界');
    if(p.customChoices&&(typeof p.customChoices!=='object'||Array.isArray(p.customChoices)))fail('foundation','#creation-realm-major','自定义选择无效');
    for(const [key,entry] of Object.entries(p.customChoices||{})){
      const type=Object.hasOwn(customTypes,key)&&customTypes[key];
      if(!type){fail('foundation','#creation-realm-major','未知的自定义项目');continue;}
      const conflict=key==='talent'?p.talents?.length:type.field&&p[type.field]!==type.base;
      const issue=customIssue(key,entry)||(conflict?'不能同时选择同类预设':'');
      if(issue)fail(type.chapter,'#custom-'+key+' summary','自定义'+type.title+' · '+issue);
    }
    if(Object.keys(p.baseStats||{}).length!==6||Object.values(p.baseStats||{}).some(v=>!Number.isInteger(v)||v<0||v>20))fail('foundation','.creation-stat input','基础属性必须是0—20的整数');
    if(!Array.isArray(p.talents)||new Set(p.talents).size!==p.talents.length||p.talents.some(id=>!allowedTalent(p,id)||!catalog.tiers.some(t=>catalog.talents[t.key].some(x=>x.id===id))))fail('talent','.creation-tabs button','天赋选择无效');
    if(exclusion(p))fail('talent',traitList(p).includes('frail_body')?'#creation-negative-traits button':'.creation-selected-bar button',exclusion(p));
    if(!Array.isArray(p.douqiAttributes)||p.douqiAttributes.length<1||p.douqiAttributes.length>(isFree(p)?2:1)||new Set(p.douqiAttributes).size!==p.douqiAttributes.length||p.douqiAttributes.some(id=>!allowedAttr(p,id)||!catalog.attrs.some(a=>a.id===id)))fail('talent','.creation-attr-grid','请在第 06 章「天赋」选择斗气主属性');
    if(p.woodAffinity&&!p.douqiAttributes?.includes('fire'))fail('talent','.creation-alchemy-button','附木气需要火属性');
    if(isAlchemy(p)&&!hasAlchemy(p))fail('talent','.creation-alchemy-button','炼药身份需要火属性中夹带木气，请选择「切换为火属性并附木气」');
    if(!canUseBody(p,p.bodyId||'ordinary'))fail('talent','#creation-body button','斗气属性不满足特殊体质条件');
    if(new Set(traitList(p)).size!==traitList(p).length||traitList(p).length>2||traitList(p).some(id=>!creationOption(traitOptionsFor(p),id)))fail('talent','#creation-negative-traits button','正负面特质选择无效');
    const kinds=traitList(p).map(id=>creationOption(traitOptions,id)?.kind).filter(Boolean);
    if(new Set(kinds).size!==kinds.length)fail('talent','#creation-negative-traits button','正面和负面特质各最多选择一项');
    if(!fateOptions.some(x=>x.id===p.fateId))fail('fate','#creation-fate button','请选择命格');
    if(!opportunityOptions.some(x=>x.id===p.opportunityId))fail('opportunity','#creation-opportunity button','请选择开局机缘');
    if(!places().some(x=>x.id===p.startLocation))fail('enter','#creation-places button','请选择出发地点');
    if(p.pendingLocation)fail('enter','#creation-confirm-place','请先确认地图上选中的出生点');
    if(!kits.some(x=>x.id===p.starterKit))fail('enter','#creation-kits button','请选择初始行囊');
    const extras=p.supplies??{};
    if(typeof extras!=='object'||Array.isArray(extras)||Object.entries(extras).some(([key,n])=>
      !supplies.includes(key)||!Number.isSafeInteger(n)||n<0||n>999999||p.customChoices?.kit&&n>0))
      fail('enter','#creation-kits button','请选择有效的物资和加购数量');
    if(p.kitTool&&(p.customChoices?.kit||!toolOptions(p).some(x=>x.key===p.kitTool)))
      fail('enter','#creation-kits button','请重新选择普通工具');
    if(!creationOption(relationshipOptions,p.relationshipId||'solo')||!canUseRelationship(p,p.relationshipId||'solo'))fail('enter','#creation-relationships button','当前关系没有满足来源条件，请选择独自启程或完成前置选择');
    const contacts=p.startContacts??[],ids=new Set(),people=new Set();
    if(!Array.isArray(contacts))fail('enter','#creation-relationships button','请检查开局联系人');
    else for(const r of contacts){
      const issue=contactIssue(p,r);
      if(issue){fail('enter','#creation-relationships button',issue);continue;}
      const key=contactKey(r);
      if(ids.has(r.id)||people.has(key))fail('enter','#creation-relationships button','同一人物已有记录，请编辑已有关系');
      ids.add(r.id);people.add(key);
    }
    if(p.creationMethod==='quick'&&!creationOption(quickBuilds,p.quickBuildId))fail('destiny','#creation-quick-builds button','请选择快速创建方案');
    if(difficulty&&spent(p,catalog)>difficulty.points&&(requested===undefined||requested>=chapterIndex('bloodline')))errors.push({step:chapterIndex('foundation'),chapterId:'foundation',budget:true,control:'.creation-stat input',message:'点数不足，超出 '+(spent(p,catalog)-difficulty.points)+' 点，可回任意章减配'});
    return errors.sort((a,b)=>a.step-b.step);
  }
  function initialState(p){
    const place=placeFor(p.startLocation);
    const realm=realmChoice(p);
    if(!realm)throw Error('初始境界无效');
    const {inventory}=packingFor(p);
    return {realm:realm.label,extraGold:bonuses(p).gold,soulRealm:'凡境',inventory,relationships:relationshipsFor(p).map(r=>({...r})),world:{location:place.location,specificSpot:place.spot,weather:'晴 · 微风',environment:place.desc},time:{era:'开局纪年（游戏）',year:1,month:3,day:1,hour:8,minute:0,totalHours:0}};
  }
  function openingFor(player,inventory=initialState(player).inventory){
    const place=placeFor(player.startLocation);
    const family=option(familyOptions,player.familyId,'ordinary');
    const {opportunity,held}=storyLead(player,inventory);
    const fate=fateFor(player);
    const effects=creationEffects(player);
    const has=id=>inventory.some(item=>item.id===id&&item.qty>0);
    const token=held&&opportunity.id==='guard_token',formula=held&&opportunity.id==='formula_fragment';
    const guard=place.id==='qingshan'&&family.id==='mercenary_orphan'&&token;
    const shop=place.id==='qingshan'&&family.id==='alchemy_house'&&formula;
    const additions=[],actions=[];
    let options=place.options.slice();
    if(guard){
      additions.push('采药队的老护卫认出你随身旧护卫信物上的队徽。那支队伍已经散去多年，或许还有人记得他们最后一趟护送的去向。');
      options=['询问信物来源','打听旧队去向','先随队试做护卫'];
    }else if(shop){
      additions.push('药铺掌柜认出残缺药方上的家传批注，缺失的那味药名却被火痕抹去了。');
      options=['请教家传批注',has('starter-notes')?'核对采药札记':'向掌柜询问缺失的药名','向山中药农打听'];
    }else{
      if(family.clue)additions.push(family.clue);
      if(held&&opportunity.action){
        if(token)additions.push('行囊里的旧护卫信物还留着模糊的队徽。');
        else if(formula)additions.push(family.id==='alchemy_house'?'残缺药方上的家传批注依稀可辨，药名还需查证。':'残缺药方的批注来历不明，缺失的药名还需查证。');
        else additions.push((opportunity.id==='custom'?opportunity.name+'。':'')+opportunity.desc);
        options[0]=opportunity.action;
      }
    }
    for(const row of customEntries(player)){
      if(row.key!=='opportunity')additions.push(row.name+'。'+row.desc);
    }
    if(fate.action)additions.push(fate.name+'。'+fate.desc);
    if(effects.hasMeridianDamage){
      additions.push('经脉旧损让斗气运行不稳，修炼前得先试探经脉的承受力。');
      actions.push('打听经脉修复的医者或药材');
    }
    if(traitList(player).includes('frail_body'))additions.push('体弱多病，长途奔走前还得留些力气。');
    if(effects.hasBloodDebt){
      additions.push('身负血仇，旧事的来龙去脉仍待查证。贸然暴露行踪可能引来麻烦。');
      actions.push('隐去行踪，暗中查访血仇的来历');
    }
    const contacts=relationshipsFor(player);
    for(const r of contacts){
      const local=contactLocal(r,place.id),lead=['单方听闻','线索待确认'].includes(r.status);
      const background=[r.role,r.relation,r.status,r.attitude,local?r.location:'异地 · '+r.location,r.source].filter(Boolean);
      const remembered=r.history?(lead?'消息来历':'共同经历')+'是「'+r.history+'」。':'';
      additions.push(r.name+'（'+background.join(' · ')+'）。'+remembered+(r.unfinished?'还有一件事悬着。'+r.unfinished+'。':''));
    }
    const friend=contacts.find(r=>r.status==='已相识'&&contactLocal(r,place.id)&&/药铺/.test(r.role)&&/护送/.test(r.unfinished));
    const escort=friend&&place.id==='qingshan'&&formula&&player.starterKit==='apprentice'&&!player.customChoices?.kit;
    if(escort){
      additions.push('药铺刚卸下门板，'+friend.name+'便把一张皱巴巴的护送单压在了你的残方上。「上回说好下趟你走前头，今天还算数吗？」');
      options[0]='请'+friend.name+'辨认药方上烧剩的两行批注';
    }
    if(contacts.length)actions.unshift(escort?
      '翻看护送单，问'+friend.name+'这趟走哪条山路':contactAction(contacts[0],place.id));
    if(fate.action&&actions.length<3)actions.push(fateLead(player,place.id));
    if(!actions.length&&!guard&&!shop&&player.starterKit&&player.starterKit!=='traveller')actions.push(kitFor(player).action);
    // Keep a route-specific action whenever there is room for it.
    options.splice(Math.max(0,3-actions.length),actions.length,...actions);
    return {opening:place.opening+(additions.length?'\n\n'+additions.join(' '):''),options};
  }
  function localOpening(player,identity,inventory=initialState(player).inventory){
    const scene=openingFor(player,inventory);
    return {...scene,opening:scene.opening+'\n\n你是'+player.name.trim()+'，身份是'+identity+'，如今修为已至'+(player.realm||player.initialRealm||defaultRealm)+'。行囊中装着'+inventory.map(i=>i.name+'×'+i.qty).join('、')+'。眼前的选择不止一条，先从你愿意迈出的那一步开始。'};
  }
  function draftSummary(player){
    const custom=player.customChoices||{};
    return {avatar:option(avatars,player.mapAvatarId,player.gender==='female'?'xuner':'xiaoyan').name,
      family:custom.family?.name||option(familyOptions,player.familyId,'ordinary').name,
      opportunity:opportunityText(opportunityFor(player)),
      fate:custom.fate?.name||option(fateOptions,player.fateId,'ordinary').name,
      body:custom.body?.name||option(bodyOptions,player.bodyId,'ordinary').name,
      traits:selectedTraitNames(player),relationship:relationshipsFor(player).map(r=>r.name+'（'+r.status+'）').join('、')||'独自启程',
      bloodlinePurity:custom.bloodline?.name||option(bloodlinePurityOptions,player.bloodlinePurity,'common').name,
      bloodlineAwakening:option(bloodlineAwakeningOptions,player.bloodlineAwakening,'dormant').name};
  }
  function applyPatch(player,patch){
    for(const [key,value] of Object.entries(patch||{}))player[key]=Array.isArray(value)?value.slice():value&&typeof value==='object'?{...value}:value;
    return player;
  }
  function defaultCatalog(){
    const d=typeof DoupoContent!=='undefined'?DoupoContent:require('./doupo-content.js');
    return {races:d.RACES,identities:d.IDENTITIES,tiers:d.TALENT_TIERS,talents:d.TALENTS,attrs:d.DOUQI_ATTRS,difficulties:d.DIFFICULTY};
  }
  function quickPlan(player,id,catalog=defaultCatalog()){
    const build=creationOption(quickBuilds,id);
    if(!build)return null;
    const next=applyPatch({...player},build.patch);
    Object.assign(next,{worldMode:'free',pendingLocation:'',customChoices:{},kitTool:'',supplies:{},startContacts:[],initialRealm:defaultRealm,creationMethod:'quick',quickBuildId:id,randomLocks:[],randomPreview:null,randomSeed:0,buildModified:false});
    next.pointsSpent=spent(next,catalog);
    const issues=validate(next,catalog);
    return {next,issues,cost:next.pointsSpent,shortfall:Math.max(0,next.pointsSpent-player.points)};
  }
  function applyQuickBuild(player,id,{catalog}={}){
    const plan=quickPlan(player,id,catalog);
    if(!plan||plan.issues.length)return false;
    Object.assign(player,plan.next);
    return true;
  }
  const lockKeys=['name','race','identity','familyId','fateId','initialRealm','opportunityId','startLocation','starterKit'];
  // Mix the whole word before selecting from small lists. Low LCG bits used
  // to force four-option categories to move together.
  function randomPlan(player,seed,locks=[],catalog=defaultCatalog()){
    if(!Number.isSafeInteger(seed))return {error:'请填写整数种子'};
    let state=seed>>>0;
    const random=()=>{
      state=(state+0x6D2B79F5)>>>0;
      let t=Math.imul(state^(state>>>15),state|1);
      t^=t+Math.imul(t^(t>>>7),t|61);
      return ((t^(t>>>14))>>>0)/4294967296;
    };
    const sample=list=>list[Math.floor(random()*list.length)];
    const locked=new Set(locks.filter(key=>lockKeys.includes(key)));
    const customChoices=Object.fromEntries(customEntries(player)
      .filter(row=>locked.has(customTypes[row.key].field))
      .map(row=>[row.key,{...player.customChoices[row.key]}]));
    const next={...player,worldMode:'free',customChoices,startContacts:[],
      kitTool:locked.has('starterKit')?player.kitTool:'',
      supplies:locked.has('starterKit')?{...player.supplies}:{},
      fateId:locked.has('fateId')?player.fateId:'ordinary',
      initialRealm:locked.has('initialRealm')?player.initialRealm:defaultRealm,
      opportunityId:locked.has('opportunityId')?player.opportunityId:'none',pendingLocation:'',creationMethod:'random',quickBuildId:'',buildModified:false,
      randomSeed:seed,randomLocks:[...locked],creationExplicit:{...player.creationExplicit},
      bloodlinePurity:'common',bloodlineAwakening:'dormant',bodyId:'ordinary',relationshipId:'solo',
      talents:[],freeTalents:[],traitIds:[],douqiAttributes:[],woodAffinity:false,baseStats:{}};
    if(!locked.has('name')){
      next.name=sample(['林舟','叶澜','沈砚','苏问','白岑','楚行']);
      next.creationExplicit.name=false;
    }else if(!next.name?.trim())return {error:'锁定姓名前请先填写姓名'};
    const generatedAge=String(18+Math.floor(random()*30));
    if(!player.ageEdited&&!next.creationExplicit.age&&(next.age===''||player.randomPreview))next.age=generatedAge;
    if(!next.creationExplicit.gender)next.gender=sample(['male','female']);
    const listFor=(key,list)=>locked.has(key)?list.filter(x=>x.id===player[key]):list;
    for(const [key,list] of Object.entries({familyId:familyOptions,startLocation:places(),starterKit:kits})){
      const chosen=sample(listFor(key,list));
      if(!chosen)return {error:'锁定的选项无效，请检查后再换签'};
      next[key]=chosen.id;
    }
    const jobs=listFor('identity',catalog.identities.filter(x=>allowedIdentity(next,x.id)));
    const reserved=spent({...next,race:'human',identity:'wanderer'},catalog);
    const available=next.points+10-reserved;
    const racesAllowed=listFor('race',catalog.races.filter(x=>allowedRace(next,x.id)));
    const race=sample(racesAllowed.filter(r=>jobs.some(j=>j.cost+r.cost<=available)));
    if(!race)return {error:'锁定的种族或出身不符合当前预算或资格要求，请调整后再换签'};
    const job=sample(jobs.filter(j=>race.cost+j.cost<=available));
    next.race=race.id;next.identity=job.id;
    const left=()=>next.points-spent(next,catalog);
    const negative=traitOptions.filter(x=>x.kind==='negative');
    if(left()<0||random()<.35)next.traitIds.push(sample(negative).id);
    if(left()<0)next.bodyId='damaged_meridians';
    if(left()<0)return {error:'锁定项合计超出当前预算，请调整后再换签'};
    const affordable=list=>{const budget=left();return list.filter(x=>x.cost<=budget);};
    if(!locked.has('fateId'))next.fateId=sample(affordable(fateOptions)).id;
    if(!locked.has('opportunityId'))next.opportunityId=sample(affordable(opportunityOptions)).id;
    if(!locked.has('initialRealm'))next.initialRealm=sample(affordable(realmOptions)).label;
    const stats=['strength','agility','endurance','douqi','soul','speed'];
    for(const key of stats)next.baseStats[key]=0;
    const count=Math.min(left(),30);
    for(let i=0;i<count;i++)next.baseStats[sample(stats.filter(k=>next.baseStats[k]<20))]++;
    const attrs=catalog.attrs.filter(x=>allowedAttr(next,x.id));
    next.douqiAttributes=[isAlchemy(next)?'fire':sample(attrs).id];
    next.woodAffinity=isAlchemy(next)||(next.douqiAttributes[0]==='fire'&&random()<.5);
    if(isFree(next)&&left()>=10&&random()<.25)next.douqiAttributes.push(sample(attrs.filter(x=>!next.douqiAttributes.includes(x.id))).id);
    next.bloodlinePurity=sample(affordable(bloodlinePurityOptions)).id;
    next.bloodlineAwakening=sample(affordable(bloodlineAwakeningOptions).filter(x=>x.id!=='awakened'||next.bloodlinePurity!=='common')).id;
    if(next.bodyId==='ordinary')next.bodyId=sample(affordable(bodyOptions).filter(x=>canUseBody(next,x.id))).id;
    const positive=affordable(traitOptions.filter(t=>t.kind==='positive'));
    if(positive.length&&random()<.5)next.traitIds.push(sample(positive).id);
    const pool=catalog.tiers.flatMap(t=>catalog.talents[t.key].map(x=>({id:x.id,cost:t.cost}))).filter(t=>allowedTalent(next,t.id));
    const draws=1+Math.floor(random()*3);
    for(let i=0;i<draws;i++){
      const t=sample(affordable(pool).filter(x=>!next.talents.includes(x.id)&&!exclusion({...next,talents:next.talents.concat(x.id)})));
      if(t)next.talents.push(t.id);
    }
    next.relationshipId=sample(relationshipOptions.filter(x=>canUseRelationship(next,x.id))).id;
    next.randomPreview=Object.fromEntries(lockKeys.map(key=>[key,next[key]]));
    next.pointsSpent=spent(next,catalog);
    const error=validate(next,catalog)[0];
    return error?{error:error.message,issue:error}:{next};
  }
  function randomize(player,seed,locks=[],catalog){
    const plan=randomPlan(player,seed,locks,catalog);
    if(plan.error)return false;
    return Object.assign(player,plan.next);
  }
  return {races,identities,get places(){return places();},worldData,kits,kitFor,toolOptions,supplies,supplyRows,packingFor,chapters,legacyChapterIds,
    realmGroups,realmOptions,realmChoice,defaultRealm,customTypes,customEffects,customValue,customIssue,customEntries,customBonuses,customText,
    familyOptions,fateOptions,fateFor,fateLead,bonuses,opportunityFor,opportunityText,rewardText,opportunityOptions,creationMethods,quickBuilds,bloodlinePurityOptions,bloodlineAwakeningOptions,bodyOptions,traitOptions,relationshipOptions,isFree,allowedRace,allowedIdentity,allowedAttr,allowedTalent,isAlchemy,hasAlchemy,canUseBody,canUseRelationship,relationshipRequirement,avatars,genderText,isMinor,clearIntimateFields,quickPlan,ageText,personalSelectionIssues,randomPlan,exclusion,ledger,spent,performance,validate,initialState,storyLead,openingFor,localOpening,draftSummary,creationEffects,relationshipFor,relationshipsFor,
    contactKinds,contactStates,contactIssue,contactKey,lorePeople,contactText,contactAction,bloodlineSummary,applyQuickBuild,randomize,chapterIndex,chapterId,legacyStepForChapter,normalizeDraft,syncDraft};
});
