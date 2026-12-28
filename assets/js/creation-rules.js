(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.CreationRules=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const races={
    human:{name:'人族',mark:'人',tag:'诸国百家',desc:'家族、学院与宗门构成修行之路。擅长学习与协作，起点平衡。',detail:'从斗之气开始积累。炼药需要属性与灵魂条件，家族出身不等于拥有斗帝血脉。',source:'原著族群',refs:'第1、6章'},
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
    {id:'past',title:'前尘',hint:'经历与转折'},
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
  const pastOptions=[
    {id:'ordinary',name:'无特殊转折',art:'places/wutan-gate-v1',tag:'家门',desc:'离家那天，门前的石阶刚扫过。没有嘱托，也没有非去不可的地方。',impact:'从当地见闻开始，不另添往事。'},
    {id:'hard_practice',name:'日日苦练',art:'places/qingshan-spring-v2',tag:'晨练',desc:'同伴散去后，你总在溪边多站一个时辰。石上那双浅浅的脚印，正合你的步幅。',clue:'你在重复的练习中养成了对呼吸和步伐的记忆。',action:'找一处安静地方复盘练习',impact:'开场可复盘步法，遇到旧队护卫时另有用处。'},
    {id:'fire_anomaly',name:'陌生火焰',art:'backgrounds/magma-ruins',tag:'初醒',desc:'第一缕斗气掠过指间时，灯芯上多了一点青火。你屏住呼吸，它却先熄了。',clue:'你记得指间一闪而逝的陌生火光，至今不知来历。',action:'询问是否有人见过异常火光',impact:'可向人查问火色，尚未获得异火。'},
    {id:'market_ink',name:'药市辨伪',art:'places/wutan-herbs-v1',tag:'赶集',desc:'一场急雨打湿了药包。红印褪去，底下竟露出另一家商号的青印。当天夜里，药摊就撤了。',clue:'药市那枚被雨水洗出的青印缺了一角，你还记得缺口的形状。',action:'向药商打听缺角青印的来历',impact:'记下暗印，可沿货物流向追查。'},
    {id:'echo_cave',name:'山腹回音',art:'places/qingshan-camp-v2',tag:'避雨',desc:'雷声停歇后，石壁深处仍传来三短一长的敲击。你试着叩了两下，对面也回了两声。',clue:'山腹里三短一长的回声，听来很像某种暗号。',action:'找采石人辨认叩石的节奏',impact:'可请采石人辨音，石壁背后的情形仍不明。'},
    {id:'lost_dunes',name:'沙海失路',art:'places/shimo-watch-v2',tag:'夜行',desc:'沙暴抹去了驼队的足迹。你靠一颗低悬的红星走回营地，向导却说那晚满天都是云。',clue:'沙暴夜里的红星究竟是天光还是路标，你一直想弄明白。',action:'请商队向导回忆沙暴夜的方位',impact:'可向商队求证红星的位置。'},
    {id:'meridian_loss',name:'经脉受损',art:'backgrounds/herb-valley',tag:'旧伤',desc:'有一次收功，斗气在腕间突然断了。医者让你缓缓吐纳，指尖却至今偶尔发麻。',clue:'旧伤提醒你，任何修炼都要先确认经脉能否承受。',action:'打听经脉修复的医者或药材',impact:'生命、斗气与规则修炼进展降低 10%，开场可求医。'}
  ];
  function keepsake(id,name,icon,desc){
    return {id:'boon-'+id,name,qty:1,icon,desc,category:'线索',status:'持有物品',learned:false};
  }
  const opportunityOptions=[
    {id:'none',name:'平凡行囊',mark:'空',desc:'把行囊的夹层留空，只收好出门的必需品。',direction:'按所选行囊出发，先看看当地有什么差事。'},
    {id:'guard_token',name:'旧护卫信物',mark:'信',desc:'旧货摊上收来一枚磨损的铜牌。背面有半个队徽，边缘留着一道刀痕。',direction:'向采药队的老护卫打听队徽。',action:'打听旧护卫信物的来源',item:keepsake('guard-token','旧护卫信物','信','来自旧护卫队的线索物。可用于询问来源，尚未建立关系。')},
    {id:'formula_fragment',name:'残缺药方',mark:'方',desc:'旧医书的封皮里夹着一页药方。药引那一行被烧穿，只剩两行细小的批注。',direction:'请药铺掌柜辨认字迹，核实缺失的药名。',action:'向懂药的人请教残方批注',item:keepsake('formula-fragment','残缺药方','方','缺少一味药名的药方线索。尚未学会配方。')},
    {id:'double_seal',name:'双印货签',mark:'印',desc:'你在废弃的药箱底找到一张货签。两行墨字各押了一枚印，交货日期却相差一年。',direction:'找商行核对两次交货的账册。',action:'请商行查对双印货签上的日期',item:keepsake('double-seal','双印货签','印','旧药箱里的货签，两枚商印的先后待查。'),
      link:{pastId:'market_ink',clue:'透过灯光，货签上的青印缺口与当年药市所见严丝合缝。',action:'循缺角青印查找改换药包的商号'}},
    {id:'stone_rubbing',name:'半幅石拓',mark:'拓',desc:'山道旁的断碑只容你拓下半面。纸上长短不一的凿痕，恰好每四道分成一组。',direction:'请石匠分辨凿痕的读法。',action:'请石匠辨认半幅石拓的刻痕',item:keepsake('stone-rubbing','半幅石拓','拓','从山道断碑拓下的刻痕，含义未解。'),
      link:{pastId:'echo_cave',clue:'你按石拓上的凿痕轻叩桌面，正是山腹传来的三短一长。',action:'照着石拓敲出暗号，向矿工求证'}},
    {id:'star_dial',name:'走针星盘',mark:'星',desc:'一位归乡的驼夫把裂了边的星盘抵作路费。盘针每到入夜都会偏离北方。',direction:'借向导的星图校准盘针。',action:'向商队借星图校验走针星盘',item:keepsake('star-dial','走针星盘','星','驼夫留下的铜盘，夜间偏转的原因待查。'),
      link:{pastId:'lost_dunes',clue:'星盘偏转的那一格恰好刻着一颗朱砂点出的红星。',action:'将盘针的偏角与沙暴夜的路线对照'}},
    {id:'night_ferry',name:'无灯夜渡',mark:'渡',desc:'茶棚里有船夫说，月末有人在旧渡口放一艘空船，天亮时船上会多一袋药材。',direction:'打听渡口的位置，找夜班船夫求证。',action:'打听无灯夜渡的船夫与药材传闻'}
  ];
  function storyLead(player,inventory){
    const past=option(pastOptions,player.pastId,'ordinary');
    const opportunity=option(opportunityOptions,player.opportunityId,'none');
    const held=!opportunity.item||inventory.some(i=>i.id===opportunity.item.id&&i.qty>0);
    const link=held&&opportunity.link?.pastId===past.id?opportunity.link:null;
    return {past,opportunity,held,link};
  }
  const creationMethods=[
    {id:'custom',name:'自定义创建',mark:'笔',tag:'逐章构筑',desc:'按十章逐项选择，随时回到任意章节修改。'},
    {id:'quick',name:'快速创建',mark:'捷',tag:'几步入世',desc:'从稳健行旅、近战历练或采药问道开始，仍可在入场前编辑。'},
    {id:'random',name:'随机人生',mark:'签',tag:'可锁定重掷',desc:'用固定种子生成身世、天赋和机缘，锁定喜欢的部分后重掷其余内容。'}
  ];
  const quickBuilds=[
    {id:'steady',name:'稳健行旅',mark:'稳',desc:'人族散修，从乌坦城开始认识坊市、委托与修炼。',patch:{bloodlinePurity:'common',bloodlineAwakening:'dormant',freeTalents:[],race:'human',identity:'wanderer',familyId:'ordinary',fateId:'ordinary',pastId:'ordinary',opportunityId:'none',startLocation:'wutan',starterKit:'traveller',baseStats:{strength:5,agility:5,endurance:5,douqi:5,soul:5,speed:5},talents:[],douqiAttributes:['wind'],woodAffinity:false,bodyId:'ordinary',traitIds:[],relationshipId:'solo'}},
    {id:'martial',name:'近战历练',mark:'锋',desc:'佣兵出身，带着旧队徽在青山镇寻找第一份护卫差事。',patch:{bloodlinePurity:'common',bloodlineAwakening:'dormant',freeTalents:[],race:'human',identity:'mercenary',familyId:'mercenary_orphan',fateId:'ordinary',pastId:'hard_practice',opportunityId:'guard_token',startLocation:'qingshan',starterKit:'traveller',baseStats:{strength:9,agility:6,endurance:6,douqi:3,soul:3,speed:3},talents:['c3'],douqiAttributes:['earth'],woodAffinity:false,bodyId:'ordinary',traitIds:['battle_instinct'],relationshipId:'old_guard_contact'}},
    {id:'herbalist',name:'采药问道',mark:'药',desc:'炼药学徒从青山镇起步，带着残缺药方核对家传批注。',patch:{bloodlinePurity:'common',bloodlineAwakening:'dormant',freeTalents:[],race:'human',identity:'alchemist',familyId:'alchemy_house',fateId:'omens',pastId:'fire_anomaly',opportunityId:'formula_fragment',startLocation:'qingshan',starterKit:'herbalist',baseStats:{strength:3,agility:3,endurance:4,douqi:8,soul:9,speed:3},talents:['n2'],douqiAttributes:['fire'],woodAffinity:true,bodyId:'ordinary',traitIds:[],relationshipId:'apothecary_contact'}}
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
    {id:'damaged_meridians',name:'经脉旧损',mark:'伤',cost:-5,desc:'生命、斗气与规则修炼进展降低 10%。与前尘的经脉受损只结算一次。'}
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
  const fateOptions=[
    {id:'ordinary',name:'平常命途',mark:'平',tag:'不预设奇迹',desc:'没有被宣告的天命。机会与危险都需要你亲自走到面前。'},
    {id:'omens',name:'天生异象',mark:'象',tag:'只留征兆',desc:'童年曾出现无法解释的征兆。它提供调查线索，不保证好运，也不替你完成突破。'},
    {id:'late_bloom',name:'大器晚成',mark:'晚',tag:'成长线索',desc:'早期表现平平，长期修习和关键选择可能开启额外成长路径。'},
    {id:'troubled',name:'命途多舛',mark:'舛',tag:'风险线索',desc:'更容易遇到需要取舍的事件，危险会先以征兆出现，不代表必然失败。'}
  ];
  const relationshipOptions=[
    {id:'solo',name:'独自启程',mark:'独',tag:'不预设关系',desc:'开局没有建立关系，之后从真实相遇开始。'},
    {id:'old_guard_contact',name:'旧队护卫',mark:'卫',tag:'来源明确',requires:{familyId:'mercenary_orphan',opportunityId:'guard_token'},desc:'旧护卫信物给出一条可追查的联系。对方只是谨慎的线索联系人，不是高好感盟友。',relationship:{id:'rel-old-guard',name:'顾叔',role:'旧队护卫',attitude:'谨慎',status:'线索待确认',locationId:'qingshan',source:'佣兵遗孤与旧护卫信物',location:'青山镇采药队'}},
    {id:'apothecary_contact',name:'药铺旧识',mark:'药',tag:'来源明确',requires:{familyId:'alchemy_house',opportunityId:'formula_fragment'},desc:'家传批注让药铺掌柜愿意核对线索。对方提供询问机会，不默认传授丹方。',relationship:{id:'rel-apothecary',name:'周掌柜',role:'药铺掌柜',attitude:'观望',status:'线索待确认',locationId:'qingshan',source:'炼药世家与残缺药方',location:'青山镇药铺'}}
  ];
  // Keep only the three start nodes here so creation need not load the exploration runtime.
  // Percent positions are checked against world-data.js in the creation tests.
  const places=[
    {id:'wutan',x:24,y:43,name:'乌坦城',tag:'坊市与人情',spot:'乌坦城坊市',location:'加玛帝国 · 乌坦城',desc:'拍卖场、家族坊市与佣兵消息交汇，从一座城开始认识斗气大陆。',opening:'晨光落在坊市的青石路上，商贩正在支起药材摊。你在客栈整理好行囊，沿街的叫卖声与拍卖场的消息一起传来。',options:['去坊市辨认药材','向佣兵打听附近委托','了解拍卖场的交易规矩']},
    {id:'qingshan',x:17,y:59,name:'青山镇',tag:'山林与采药',spot:'青山镇药铺外',location:'加玛帝国 · 魔兽山脉外围',desc:'补给、护送与采药构成日常。山脉深处的危险需要情报与同伴。',opening:'山雾还停留在林梢，青山镇的药铺已经开门。采药队在街口清点绳索和干粮，招募护卫的告示被风轻轻吹动。',options:['询问采药队的出发计划','补充入山所需的物资','在镇上寻找落脚处']},
    {id:'shimo',x:30,y:76,name:'石漠城',tag:'沙海与商路',spot:'石漠城城门附近',location:'加玛帝国周边 · 塔戈尔沙漠区域',desc:'佣兵团、商队与沙漠补给相互依赖；异火和部落的消息仍只是线索。',opening:'风沙沿城墙掠过，石漠城门口的商队正在卸下水囊。远方的沙丘被阳光照亮，你知道下一段旅程需要先从补给和情报开始。',options:['购买水囊与行路补给','询问佣兵团的护送委托','听听商队带来的沙漠消息']}
  ];
  const kits=[
    {id:'traveller',name:'行旅行囊',mark:'行',desc:'干粮×3、水囊×1、回气丹×1（剧情或交易用）',items:[{id:'starter-food',name:'干粮',qty:3,icon:'包',desc:'旅行补给'},{id:'starter-water',name:'水囊',qty:1,icon:'水',desc:'旅途储水'},{id:'starter-pill',name:'回气丹',qty:1,icon:'丹',desc:'剧情或交易用丹药，暂无直接恢复操作'}]},
    {id:'herbalist',name:'采药行囊',mark:'药',desc:'低阶药材×5、采药札记×1、水囊×1',items:[{id:'starter-herbs',name:'低阶药材',qty:5,icon:'药',desc:'基础药材，需辨识用途'},{id:'starter-notes',name:'采药札记',qty:1,icon:'册',desc:'采药与辨识的入门记录'},{id:'starter-water',name:'水囊',qty:1,icon:'水',desc:'旅途储水'}]},
    {id:'training',name:'修习行囊',mark:'习',desc:'训练护腕×1、回气丹×1（剧情或交易用）、干粮×2',items:[{id:'starter-wraps',name:'训练护腕',qty:1,icon:'腕',desc:'普通训练用品，不是高阶法宝'},{id:'starter-pill',name:'回气丹',qty:1,icon:'丹',desc:'剧情或交易用丹药，暂无直接恢复操作'},{id:'starter-food',name:'干粮',qty:2,icon:'包',desc:'旅行补给'}]}
  ];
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
  const avatars=[{id:'xiaoyan',name:'黑衣 · 玄重尺'},{id:'xuner',name:'青玉 · 长发'},
    {id:'xiaoyixian',name:'银发 · 紫花'},{id:'medusa',name:'彩鳞 · 蛇人女王'}];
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
    return {body:body?.name||'常人体魄',traits:names,fate:fate.name,hasMemory:traitList(player).includes('quick_memory'),hasBattleInstinct:traitList(player).includes('battle_instinct'),hasBloodDebt:traitList(player).includes('blood_debt'),hasMeridianDamage:player.bodyId==='damaged_meridians'||player.pastId==='meridian_loss'};
  }
  function relationshipFor(player){
    const selected=creationOption(relationshipOptions,player.relationshipId);
    return selected&&canUseRelationship(player,selected.id)&&selected.relationship?{...selected.relationship}:null;
  }
  function bloodlineSummary(player,catalog=defaultCatalog()){
    const race=races[player?.race]||catalog.races.find(r=>r.id===player?.race)||{name:'未选族群'};
    const purity=option(bloodlinePurityOptions,player?.bloodlinePurity,'common');
    const awakening=option(bloodlineAwakeningOptions,player?.bloodlineAwakening,'dormant');
    const state=awakening.id==='awakened'?'运气时能察觉同源血脉的短暂共鸣':awakening.id==='trace'?'可追查征兆':'尚未显现';
    return {race:race.name,source:race.source||'自由改编',purity:purity.name,awakening:awakening.name,state,potential:purity.id==='pure'?'族群特征更明显，潜力线索更集中':purity.id==='mixed'?'保留一缕可考证的旁支潜力':'从修炼和经历中展开',limit:awakening.id==='awakened'?'须接触同源线索并运转斗气，不能据此判定亲缘或获得战技':'需找到族谱或同源见证再验证，不直接获得高阶能力'};
  }
  function chapterIndex(id){const index=chapters.findIndex(x=>x.id===id);return index<0?0:index;}
  function chapterId(index){return chapters[Math.max(0,Math.min(chapters.length-1,Number(index)||0))].id;}
  function legacyStepForChapter(id){
    const index=legacyChapterIds.indexOf(id);
    if(index>=0)return index;
    const position=chapterIndex(id);
    if(position<=1)return position;
    if(position<=3)return 2;
    if(position<9)return 4;
    return 5;
  }
  function normalizeDraft(player){
    if(!player||typeof player!=='object')return player;
    if(!player.creationExplicit||typeof player.creationExplicit!=='object')player.creationExplicit={name:false,age:false,gender:false,difficulty:false};
    const oldVersion=Number(player.creationDraft?.version||player.creationDraftVersion||0);
    const migrated=oldVersion<2;
    const legacyStep=Math.max(0,Math.min(5,Number(player.creationStep)||0));
    const existingId=typeof player.creationChapterId==='string'&&chapters.some(x=>x.id===player.creationChapterId)
      ?player.creationChapterId:null;
    const draft=player.creationDraft&&typeof player.creationDraft==='object'?player.creationDraft:{};
    const legacyMismatch=existingId&&Number.isInteger(Number(player.creationStep))&&legacyStepForChapter(existingId)!==legacyStep&&draft.chapterId===existingId;
    const id=legacyMismatch?legacyChapterIds[legacyStep]:(existingId||((!migrated&&typeof draft.chapterId==='string'&&chapters.some(x=>x.id===draft.chapterId))?draft.chapterId:legacyChapterIds[legacyStep]));
    const next={version:2,chapterId:id,
      familyId:player.familyId||draft.familyId||'ordinary',
      fateId:player.fateId||draft.fateId||'ordinary',
      pastId:player.pastId||draft.pastId||'ordinary',
      opportunityId:player.opportunityId||draft.opportunityId||'none'};
    if(migrated||legacyMismatch)next.legacyStep=legacyStep;
    player.creationDraftVersion=2;player.creationDraft=next;player.creationChapterId=id;
    player.familyId=option(familyOptions,next.familyId,'ordinary').id;
    player.fateId=option(fateOptions,next.fateId,'ordinary').id;
    player.pastId=option(pastOptions,next.pastId,'ordinary').id;
    player.opportunityId=option(opportunityOptions,next.opportunityId,'none').id;
    if(!creationOption(creationMethods,player.creationMethod))player.creationMethod='custom';
    if(!creationOption(quickBuilds,player.quickBuildId))player.quickBuildId='';
    player.randomSeed=Number.isInteger(Number(player.randomSeed))?Number(player.randomSeed):0;
    player.randomLocks=Array.isArray(player.randomLocks)?player.randomLocks.filter(x=>['name','race','identity','familyId','fateId','pastId','opportunityId','startLocation','starterKit'].includes(x)):[];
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
    player.creationDraft={version:2,chapterId:id,familyId:player.familyId,fateId:player.fateId,pastId:player.pastId,opportunityId:player.opportunityId};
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
      if(selected)add('bloodline',selected.name,selected.cost);
    add('origin',job?.name||'出身',job?.cost);
    add('foundation','六维根基',Object.values(p.baseStats||{}).reduce((sum,v)=>sum+(Number(v)||0),0));
    for(const id of new Set(p.talents||[])){
      for(const tier of catalog.tiers){
        const t=creationOption(catalog.talents[tier.key],id);
        if(t){add('talent',t.name,p.freeTalents?.includes(id)?0:tier.cost);break;}
      }
    }
    if(p.douqiAttributes?.length>1)add('talent','第二属性',10);
    const body=creationOption(bodyOptions,p.bodyId);
    if(body&&canUseBody(p,p.bodyId))add('talent',body.name,body.cost);
    if(p.pastId==='meridian_loss')add('past',p.bodyId==='damaged_meridians'?'经脉受损（已计入体质）':'经脉受损',p.bodyId==='damaged_meridians'?0:-5);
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
    if(p.talents.includes('c1'))result.hp=Math.round(result.hp*1.1);
    if(p.talents.includes('c4'))result.dp=Math.round(result.dp*1.1);
    if(p.bodyId==='fire_spirit'&&canUseBody(p,p.bodyId))result.da=Math.round(result.da*1.1);
    if(p.bodyId==='tide_pool')result.dp+=30;
    if(p.bodyId==='damaged_meridians'||p.pastId==='meridian_loss'){result.hp=Math.round(result.hp*.9);result.dp=Math.round(result.dp*.9);}
    if(p.bodyId==='stone_bones')result.pd+=6;
    if(p.bodyId==='snow_step')result.pd=Math.max(0,result.pd-2);
    if(traitList(p).includes('steady_guard'))result.pd+=3;
    if(traitList(p).includes('frail_body'))result.hp=Math.round(result.hp*.9);
    if(traitList(p).includes('battle_instinct'))result.pa+=3;
    if(traitList(p).includes('quick_memory'))result.dh+=3;
    result.hp=Math.max(1,result.hp);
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
    if(p.bloodlineAwakening==='awakened'&&p.bloodlinePurity==='common')fail('bloodline','#creation-bloodline-awakening button','初步觉醒需要至少保留一层可追查的血脉');
    if(!familyOptions.some(x=>x.id===p.familyId))fail('family','#creation-family button','请选择家世');
    if(!catalog.identities.some(i=>i.id===p.identity)||!allowedIdentity(p,p.identity))fail('origin','.creation-grid button','请选择有效的身份');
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
    if(!pastOptions.some(x=>x.id===p.pastId))fail('past','#creation-past button','请选择前尘经历');
    if(!opportunityOptions.some(x=>x.id===p.opportunityId))fail('opportunity','#creation-opportunity button','请选择开局机缘');
    if(!places.some(x=>x.id===p.startLocation))fail('enter','#creation-places button','请选择出发地点');
    if(p.pendingLocation)fail('enter','#creation-confirm-place','请先确认地图上选中的出生点');
    if(!kits.some(x=>x.id===p.starterKit))fail('enter','#creation-kits button','请选择初始行囊');
    if(!creationOption(relationshipOptions,p.relationshipId||'solo')||!canUseRelationship(p,p.relationshipId||'solo'))fail('enter','#creation-relationships button','当前关系没有满足来源条件，请选择独自启程或完成前置选择');
    if(p.creationMethod==='quick'&&!creationOption(quickBuilds,p.quickBuildId))fail('destiny','#creation-quick-builds button','请选择快速创建方案');
    if(difficulty&&spent(p,catalog)>difficulty.points&&(requested===undefined||requested>=chapterIndex('bloodline')))errors.push({step:chapterIndex('foundation'),chapterId:'foundation',budget:true,control:'.creation-stat input',message:'点数不足，超出 '+(spent(p,catalog)-difficulty.points)+' 点，可回任意章减配'});
    return errors.sort((a,b)=>a.step-b.step);
  }
  function initialState(p){
    const place=places.find(x=>x.id===p.startLocation)||places[0],kit=kits.find(x=>x.id===p.starterKit)||kits[0];
    const opportunity=option(opportunityOptions,p.opportunityId,'none');
    const inventory=kit.items.map(x=>({...x}));
    if(opportunity.item)inventory.push({...opportunity.item});
    const relationship=relationshipFor(p);
    return {realm:'斗之气·三段',soulRealm:'凡境',inventory,relationships:relationship?[relationship]:[],world:{location:place.location,specificSpot:place.spot,weather:'晴 · 微风',environment:place.desc},time:{era:'开局纪年（游戏）',year:1,month:3,day:1,hour:8,minute:0,totalHours:0}};
  }
  function openingFor(player,inventory=initialState(player).inventory){
    const place=option(places,player.startLocation,'wutan');
    const family=option(familyOptions,player.familyId,'ordinary');
    const {past,opportunity,held,link}=storyLead(player,inventory);
    const fate=option(fateOptions,player.fateId,'ordinary');
    const effects=creationEffects(player);
    const has=id=>inventory.some(item=>item.id===id&&item.qty>0);
    const token=held&&opportunity.id==='guard_token',formula=held&&opportunity.id==='formula_fragment';
    const guard=place.id==='qingshan'&&family.id==='mercenary_orphan'&&past.id==='hard_practice'&&token;
    const shop=place.id==='qingshan'&&family.id==='alchemy_house'&&past.id==='fire_anomaly'&&formula;
    const additions=[],actions=[];
    let options=place.options.slice();
    if(guard){
      additions.push('采药队的老护卫认出你随身旧护卫信物上的队徽。那支队伍已经散去多年，你日日苦练的步法或许能在护送中派上用场。');
      options=['询问信物来源','打听旧队去向','先随队试做护卫'];
    }else if(shop){
      additions.push('药铺掌柜认出残缺药方上的家传批注，缺失的那味药名却被火痕抹去了。你记起指间曾闪过的陌生火光。');
      options=['请教家传批注',has('starter-notes')?'核对采药札记':'向掌柜询问缺失的药名','向山中药农打听'];
    }else{
      if(family.clue)additions.push(family.clue);
      if(past.clue&&past.id!=='meridian_loss')additions.push(past.clue);
      if(held&&opportunity.action){
        if(token)additions.push('行囊里的旧护卫信物还留着模糊的队徽。');
        else if(formula)additions.push(family.id==='alchemy_house'?'残缺药方上的家传批注依稀可辨，药名还需查证。':'残缺药方的批注来历不明，缺失的药名还需查证。');
        else additions.push(opportunity.desc);
        if(link)additions.push(link.clue);
        options[0]=link?.action||opportunity.action;
      }
      if(past.action&&past.id!=='meridian_loss'&&!link)options[past.id==='hard_practice'?2:1]=past.action;
    }
    if(fate.id!=='ordinary')additions.push(fate.name+'。'+fate.desc);
    if(effects.hasMeridianDamage){
      additions.push('经脉旧损让斗气运行不稳，修炼前得先试探经脉的承受力。');
      actions.push(creationOption(pastOptions,'meridian_loss').action);
    }
    if(traitList(player).includes('frail_body'))additions.push('体弱多病，长途奔走前还得留些力气。');
    if(effects.hasBloodDebt){
      additions.push('身负血仇，旧事的来龙去脉仍待查证。贸然暴露行踪可能引来麻烦。');
      actions.push('隐去行踪，暗中查访血仇的来历');
    }
    const relation=relationshipFor(player);
    if(relation){
      const local=relation.locationId===place.id;
      additions.push('据'+relation.source+'留下的线索，'+relation.name+'可能在'+relation.location+'。对方态度'+relation.attitude+'，关系尚待确认。');
      actions.unshift(local?'试着向'+relation.name+'核实线索':'打听远在'+relation.location+'的'+relation.name+'的消息');
    }
    // Keep a route-specific action whenever there is room for it.
    options.splice(Math.max(0,3-actions.length),actions.length,...actions);
    return {opening:place.opening+(additions.length?'\n\n'+additions.join(' '):''),options};
  }
  function localOpening(player,identity,inventory=initialState(player).inventory){
    const scene=openingFor(player,inventory);
    return {...scene,opening:scene.opening+'\n\n你是'+player.name.trim()+'，一名刚开始修习的'+identity+'。行囊中装着'+inventory.map(i=>i.name+'×'+i.qty).join('、')+'。眼前的选择不止一条，先从你愿意迈出的那一步开始。'};
  }
  function draftSummary(player){
    const family=option(familyOptions,player.familyId,'ordinary'),past=option(pastOptions,player.pastId,'ordinary'),opportunity=option(opportunityOptions,player.opportunityId,'none'),fate=option(fateOptions,player.fateId,'ordinary');
    const body=option(bodyOptions,player.bodyId,'ordinary'),relationship=option(relationshipOptions,player.relationshipId,'solo');
    return {family:family.name,past:past.name,opportunity:opportunity.name,fate:fate.name,body:body.name,traits:selectedTraitNames(player),relationship:relationship.name,bloodlinePurity:option(bloodlinePurityOptions,player.bloodlinePurity,'common').name,bloodlineAwakening:option(bloodlineAwakeningOptions,player.bloodlineAwakening,'dormant').name};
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
    Object.assign(next,{worldMode:'free',pendingLocation:'',creationMethod:'quick',quickBuildId:id,randomLocks:[],randomPreview:null,randomSeed:0,buildModified:false});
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
  const lockKeys=['name','race','identity','familyId','fateId','pastId','opportunityId','startLocation','starterKit'];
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
    const next={...player,worldMode:'free',pendingLocation:'',creationMethod:'random',quickBuildId:'',buildModified:false,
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
    for(const [key,list] of Object.entries({familyId:familyOptions,fateId:fateOptions,pastId:pastOptions,
        opportunityId:opportunityOptions,startLocation:places,starterKit:kits})){
      const chosen=sample(listFor(key,list));
      if(!chosen)return {error:'锁定的选项无效，请检查后再换签'};
      next[key]=chosen.id;
    }
    const jobs=listFor('identity',catalog.identities.filter(x=>allowedIdentity(next,x.id)));
    const available=next.points+10;
    const racesAllowed=listFor('race',catalog.races.filter(x=>allowedRace(next,x.id)));
    const race=sample(racesAllowed.filter(r=>jobs.some(j=>j.cost+r.cost<=available)));
    if(!race)return {error:'锁定的种族或出身不符合当前预算或资格要求，请调整后再换签'};
    const job=sample(jobs.filter(j=>race.cost+j.cost<=available));
    next.race=race.id;next.identity=job.id;
    const left=()=>next.points-spent(next,catalog);
    const negative=traitOptions.filter(x=>x.kind==='negative');
    if(left()<0||random()<.35)next.traitIds.push(sample(negative).id);
    if(left()<0&&next.pastId!=='meridian_loss')next.bodyId='damaged_meridians';
    if(left()<0)return {error:'锁定项合计超出当前预算，请调整后再换签'};
    const stats=['strength','agility','endurance','douqi','soul','speed'];
    for(const key of stats)next.baseStats[key]=0;
    const count=Math.min(left(),30);
    for(let i=0;i<count;i++)next.baseStats[sample(stats.filter(k=>next.baseStats[k]<20))]++;
    const attrs=catalog.attrs.filter(x=>allowedAttr(next,x.id));
    next.douqiAttributes=[isAlchemy(next)?'fire':sample(attrs).id];
    next.woodAffinity=isAlchemy(next)||(next.douqiAttributes[0]==='fire'&&random()<.5);
    if(isFree(next)&&left()>=10&&random()<.25)next.douqiAttributes.push(sample(attrs.filter(x=>!next.douqiAttributes.includes(x.id))).id);
    const affordable=list=>{const budget=left();return list.filter(x=>x.cost<=budget);};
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
  return {races,identities,places,kits,chapters,legacyChapterIds,familyOptions,fateOptions,pastOptions,opportunityOptions,creationMethods,quickBuilds,bloodlinePurityOptions,bloodlineAwakeningOptions,bodyOptions,traitOptions,relationshipOptions,isFree,allowedRace,allowedIdentity,allowedAttr,allowedTalent,isAlchemy,hasAlchemy,canUseBody,canUseRelationship,relationshipRequirement,avatars,genderText,isMinor,clearIntimateFields,quickPlan,ageText,personalSelectionIssues,randomPlan,exclusion,ledger,spent,performance,validate,initialState,storyLead,openingFor,localOpening,draftSummary,creationEffects,relationshipFor,bloodlineSummary,applyQuickBuild,randomize,chapterIndex,chapterId,legacyStepForChapter,normalizeDraft,syncDraft};
});
