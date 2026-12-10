/* Static Doupo setting data. Values are copied from the original entry catalogue. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./user-flames.js'));else root.DoupoContent=factory(root.DoupoUserFlames);})(typeof globalThis!=='undefined'?globalThis:this,function(DoupoUserFlames){
'use strict';

const DIFFICULTY = [
  { id:'unlimited', name:'无限火力', points:99999, desc:'随心所欲，无所不能', color:'#ff6b35' },
  { id:'powerFantasy', name:'爽文男主', points:200, desc:'天命所归，气运加身', color:'#ffaa00' },
  { id:'easy', name:'简单', points:150, desc:'轻松修炼，自在逍遥', color:'#88cc88' },
  { id:'normal', name:'普通', points:100, desc:'中规中矩的修炼之路', color:'#ccc' },
  { id:'hard', name:'困难', points:50, desc:'资源匮乏，步步维艰', color:'#ff9944' },
  { id:'extreme', name:'极限模式', points:60, desc:'极限压制，以战养战', color:'#ff4444' },
  { id:'mortal', name:'凡人修炼', points:30, desc:'以凡人之躯，逆天改命', color:'#cc4444' }
];

const RACES = [
  { id:'human', name:'人族', cost:0, desc:'万灵之长，均衡全面，适应力极强', color:'#d4a84b',
    coeff:{ hp:1.0, dp:1.0, pa:1.0, da:1.0, pd:1.0, dd:1.0, ph:1.0, dh:1.0, cr:1.0 }},
  { id:'yao', name:'妖族', cost:10, desc:'体魄强韧，肉身成圣，生命力旺盛', color:'#cc8844',
    coeff:{ hp:1.3, dp:0.9, pa:1.2, da:0.8, pd:1.2, dd:0.8, ph:1.0, dh:0.9, cr:1.1 }},
  { id:'taixu', name:'太虚古龙族', cost:30, desc:'龙威盖世，肉身无双，空间之力', color:'#c084fc',
    coeff:{ hp:1.5, dp:1.2, pa:1.4, da:1.1, pd:1.3, dd:1.1, ph:1.2, dh:1.0, cr:1.3 }},
  { id:'huangphoenix', name:'天妖凰族', cost:28, desc:'涅槃重生，凤凰之炎焚尽万物', color:'#ff6b35',
    coeff:{ hp:1.2, dp:1.4, pa:1.1, da:1.5, pd:1.0, dd:1.4, ph:1.0, dh:1.3, cr:1.2 }},
  { id:'jiuyou', name:'九幽地冥蟒族', cost:22, desc:'幽冥剧毒，暗影潜行，一击致命', color:'#44aa44',
    coeff:{ hp:1.4, dp:1.1, pa:1.0, da:1.2, pd:1.1, dd:1.0, ph:1.3, dh:0.9, cr:1.4 }},
  { id:'snake', name:'蛇人族', cost:15, desc:'沙漠主宰，耐力惊人，毒术精湛', color:'#aaaa44',
    coeff:{ hp:1.2, dp:1.0, pa:1.1, da:1.1, pd:1.1, dd:1.0, ph:1.1, dh:1.0, cr:1.1 }},
  { id:'ancientPhoenix', name:'远古天凰', cost:32, desc:'远古神威，天凰之炎焚天煮海', color:'#ff8844',
    coeff:{ hp:1.3, dp:1.5, pa:1.2, da:1.6, pd:1.1, dd:1.5, ph:1.1, dh:1.4, cr:1.3 }},
  { id:'ancientSnake', name:'远古天蛇', cost:26, desc:'时空感知，远古血脉威压众生', color:'#44cccc',
    coeff:{ hp:1.3, dp:1.3, pa:1.1, da:1.3, pd:1.2, dd:1.2, ph:1.4, dh:1.1, cr:1.2 }},
  { id:'jiucai', name:'九彩吞天蟒', cost:35, desc:'吞噬苍穹，九彩神光湮灭万物', color:'#ff88cc',
    coeff:{ hp:1.6, dp:1.4, pa:1.5, da:1.3, pd:1.4, dd:1.3, ph:1.3, dh:1.2, cr:1.4 }},
  { id:'longhuang', name:'龙凰', cost:40, desc:'龙凤合一，古今无双，万兽至尊', color:'#dd8844',
    coeff:{ hp:1.7, dp:1.6, pa:1.6, da:1.7, pd:1.5, dd:1.5, ph:1.5, dh:1.5, cr:1.6 }},
  { id:'tunling', name:'吞灵族', cost:38, desc:'噬魂夺魄，灵力吞噬，万灵克星', color:'#884488',
    coeff:{ hp:1.4, dp:1.7, pa:1.3, da:1.8, pd:1.2, dd:1.6, ph:1.2, dh:1.6, cr:1.5 }}
];

const IDENTITIES = [
  { id:'wanderer', name:'散修', cost:0, desc:'无门无派，自由自在。初始资源贫乏，但不受约束' },
  { id:'mercenary', name:'佣兵', cost:5, desc:'刀口舔血，实战经验丰富。战斗本能加成' },
  { id:'wanderingSwordsman', name:'流浪剑客', cost:5, desc:'仗剑天涯，无牵无挂。剑法凌厉，实战经验丰富' },
  { id:'caravanGuard', name:'商队护卫', cost:6, desc:'护送商队穿越魔兽山脉。见多识广，生存能力极强' },
  { id:'blackCornerFugitive', name:'黑角域亡命徒', cost:6, desc:'混乱之地幸存者，心狠手辣，战斗本能与煞气惊人' },
  { id:'sectDisciple', name:'宗门弟子', cost:8, desc:'名门正派弟子，修炼资源稳定，受宗门庇护' },
  { id:'academyStudent', name:'迦南学员', cost:8, desc:'迦南学院在读，天赋出众，可获取学院功法阁资源' },
  { id:'noble', name:'世家子弟', cost:10, desc:'出身名门，资源充沛。初始丹药与功法丰厚' },
  { id:'auctioneer', name:'拍卖行鉴定师', cost:10, desc:'眼力毒辣，擅长鉴宝识物，交易价格更优惠' },
  { id:'beastTamer', name:'驯兽师', cost:10, desc:'精通驯化魔兽之术，可收服魔兽为战斗伙伴' },
  { id:'mercenaryLeader', name:'佣兵团长', cost:12, desc:'统领佣兵团征战四方，实战经验极为丰富，威望卓著' },
  { id:'poisonMaster', name:'毒师', cost:12, desc:'出云帝国毒术传承者，毒功狠辣诡异，令人防不胜防' },
  { id:'swordsmith', name:'铸剑师', cost:12, desc:'以血铸剑，人剑合一，剑法修为远超同阶修士' },
  { id:'exiledPrince', name:'亡国皇子', cost:14, desc:'帝国覆灭后隐姓埋名，身负血海深仇，心志坚韧不拔' },
  { id:'alchemist', name:'炼药师', cost:15, desc:'炼丹奇才，灵魂力出众。初始拥有炼药传承' },
  { id:'artifactRefiner', name:'炼器师', cost:15, desc:'精通兵器甲胄锻造之术，可炼制高阶武器与防具' },
  { id:'formationMaster', name:'阵法师', cost:15, desc:'精通阵法一道，可构建困敌、聚灵、防御等阵法' },
  { id:'spiritHunter', name:'灵魂猎手', cost:16, desc:'专门狩猎灵魂体，灵魂感知力远超同阶，魂技诡异' },
  { id:'soulHallOuter', name:'魂殿外围成员', cost:18, desc:'效力于魂殿，可接触灵魂秘术，但需时刻提防反噬' },
  { id:'pillTowerDisciple', name:'丹塔记名弟子', cost:18, desc:'丹塔收录的天才，炼药资源丰富，可接触高品丹方' },
  { id:'medicineClanRemnant', name:'药族遗脉', cost:20, desc:'远古药族稀薄血脉，炼药天赋卓越，灵魂力异于常人' },
  { id:'ancientClanHeir', name:'古族后裔', cost:22, desc:'远古八族血脉传承者，天资卓绝，底蕴深不可测' },
  { id:'hiddenSectHeir', name:'隐世宗门传人', cost:25, desc:'隐世宗门唯一传人，身怀绝世功法，一鸣惊人' },
  { id:'ancientDragonKin', name:'龙裔混血', cost:28, desc:'体内流淌太虚古龙稀薄血脉，肉身与斗气双修，潜力无穷' }
];

const STAT_CONFIG = [
  { key:'strength', label:'力量', desc:'影响物理攻击与防御' },
  { key:'agility', label:'身法', desc:'影响命中、暴击与闪避' },
  { key:'endurance', label:'耐力', desc:'影响生命上限与防御' },
  { key:'douqi', label:'斗气', desc:'影响斗气上限与斗气攻击' },
  { key:'soul', label:'灵魂力', desc:'影响炼药、感知与灵魂攻防' },
  { key:'speed', label:'速度', desc:'影响行动顺序与闪避' }
];

const PERF_STAT_LABELS = {
  hp: '生命上限', dp: '斗气上限', pa: '物理攻击', da: '斗气攻击',
  pd: '物理防御', dd: '斗气防御', ph: '物理命中', dh: '斗气命中', cr: '暴击率'
};

const TALENTS = {
  common: [
    { id:'c1', name:'身强体健', desc:'体质略微增强' },
    { id:'c2', name:'过目不忘', desc:'记忆力超群' },
    { id:'c3', name:'五感敏锐', desc:'感知能力提升' },
    { id:'c4', name:'精力充沛', desc:'不易疲劳' },
    { id:'c5', name:'寒暑不侵', desc:'极端温度影响减小' },
    { id:'c6', name:'夜能视物', desc:'黑暗中视物如昼' },
    { id:'c7', name:'身手敏捷', desc:'反应速度提升' },
    { id:'c8', name:'百病不侵', desc:'疾病免疫' },
    { id:'c9', name:'水性极佳', desc:'水下活动自如' },
    { id:'c10', name:'食量惊人', desc:'可从食物中吸收更多能量' }
  ],
  normal: [
    { id:'n1', name:'斗气感知', desc:'能感知方圆百丈的斗气波动' },
    { id:'n2', name:'草药辨识', desc:'辨识基础灵药的能力' },
    { id:'n3', name:'基础格斗', desc:'天生具备战斗本能' },
    { id:'n4', name:'快速恢复', desc:'伤势恢复速度提升' },
    { id:'n5', name:'危机直觉', desc:'危险来临时心生警兆' },
    { id:'n6', name:'能言善辩', desc:'交涉能力大幅提升' },
    { id:'n7', name:'经商有道', desc:'交易价格更优惠' },
    { id:'n8', name:'驯兽亲和', desc:'魔兽对你天然亲近' },
    { id:'n9', name:'锻造入门', desc:'基础武器锻造能力' },
    { id:'n10', name:'阵法初窥', desc:'理解基础阵法构造' }
  ],
  rare: [
    { id:'r1', name:'炼药天才', desc:'炼药成功率+15%' },
    { id:'r2', name:'灵魂感知', desc:'可感知他人灵魂强弱' },
    { id:'r3', name:'斗气化翼', desc:'斗王之前即可短暂飞行' },
    { id:'r4', name:'元素亲和', desc:'与天地能量沟通效率提升' },
    { id:'r5', name:'远古记忆', desc:'偶尔浮现远古知识片段' },
    { id:'r6', name:'剑心通明', desc:'剑法修炼速度翻倍' },
    { id:'r7', name:'阵法精通', desc:'可布置中型阵法' },
    { id:'r8', name:'丹道奇才', desc:'丹方改良能力' },
    { id:'r9', name:'万兽通语', desc:'可与魔兽进行精神沟通' },
    { id:'r10', name:'暗影潜行', desc:'隐匿气息，难以被察觉' }
  ],
  epic: [
    { id:'e1', name:'天火灵体', desc:'天生与火焰极度亲和' },
    { id:'e2', name:'先天道体', desc:'修炼速度+30%' },
    { id:'e3', name:'九窍玲珑心', desc:'可同时运转多种功法' },
    { id:'e4', name:'古凤精血', desc:'体内流淌古凤血脉' },
    { id:'e5', name:'真龙之魂', desc:'灵魂中寄宿真龙之力' },
    { id:'e6', name:'空间亲和', desc:'天生亲近空间法则' },
    { id:'e7', name:'时间残影', desc:'可模糊感知时间流逝' },
    { id:'e8', name:'万毒不侵', desc:'免疫绝大多数毒素' },
    { id:'e9', name:'魂印不灭', desc:'灵魂难以被彻底摧毁' },
    { id:'e10', name:'天机推演', desc:'模糊推演未来片段' }
  ],
  legendary: [
    { id:'l1', name:'位面穿越者', desc:'来自异世界的灵魂，不受此界法则束缚' },
    { id:'l2', name:'焚决传承', desc:'身怀焚决，可吞噬异火进化' },
    { id:'l3', name:'帝炎亲和', desc:'天生亲近帝炎，万火来朝' },
    { id:'l4', name:'轮回之眼', desc:'可洞察灵魂前世今生' },
    { id:'l5', name:'九星苍穹体', desc:'容纳九星之力，肉身成圣' },
    { id:'l6', name:'万火归宗', desc:'可掌控多种异火而不冲突' },
    { id:'l7', name:'混沌圣体', desc:'混沌属性，万法不侵' },
    { id:'l8', name:'命运虚无者', desc:'命运长河中不存在的变数' },
    { id:'l9', name:'虚空行走', desc:'可短暂遁入虚空' },
    { id:'l10', name:'不死涅槃', desc:'濒死时可涅槃重生一次' }
  ]
};

const TALENT_TIERS = [
  { key:'common', label:'平庸', cost:0, color:'#888' },
  { key:'normal', label:'普通', cost:5, color:'#88cc88' },
  { key:'rare', label:'稀有', cost:15, color:'#4488ff' },
  { key:'epic', label:'史诗', cost:30, color:'#c084fc' },
  { key:'legendary', label:'传说', cost:50, color:'#ff6b35' }
];

const DOUQI_ATTRS = [
  { id:'wind', name:'风', color:'#88cc88' },
  { id:'water', name:'水', color:'#8888cc' },
  { id:'fire', name:'火', color:'#cc6666' },
  { id:'earth', name:'土', color:'#aaaa66' },
  { id:'wood', name:'木', color:'#66aa66' },
  { id:'ice', name:'冰', color:'#88cccc' },
  { id:'thunder', name:'雷', color:'#cccc44' },
  { id:'light', name:'光', color:'#ccaa44' },
  { id:'dark', name:'暗', color:'#886688' },
  { id:'metal', name:'金', color:'#ccaa44' },
  { id:'poison', name:'毒', color:'#88aa44' },
  { id:'space', name:'空间', color:'#ccaadd' }
];

var REGION_DATA = {
  zhongzhou: { name:'中州', danger:'极高', energy:'浓郁', factions:'丹塔、焚炎谷、冰河谷、风雷阁、星陨阁、万剑阁、黄泉阁', desc:'大陆中心，强者如云，一塔一殿二宗三谷四方阁。推荐境界：斗宗以上。斗尊遍地，斗圣辈出。' },
  jiama: { name:'加玛帝国', danger:'低', energy:'中等', factions:'萧家、云岚宗、炼药师公会、米特尔家族', desc:'西北大陆上的帝国，当前所在地。乌坦城萧家为三大家族之一。' },
  chuyun: { name:'出云帝国', danger:'中', energy:'中等', factions:'毒宗、万蝎门', desc:'以毒术闻名的帝国，毒师横行，拥有独特的毒功传承。' },
  heijiao: { name:'黑角域', danger:'高', energy:'浓郁', factions:'黑皇宗、魔炎谷、血宗', desc:'混乱之地，无法无天。迦南学院坐落于黑角域中心地带。' },
  northwest: { name:'西北大陆', danger:'中', energy:'稀薄', factions:'加玛帝国、出云帝国、落雁帝国、慕兰帝国等', desc:'大陆西北边陲，修炼资源匮乏，强者稀少。' },
  dian: { name:'魂殿', danger:'致命', energy:'诡异', factions:'魂殿·魂族', desc:'大陆最神秘的势力，专门收集强大灵魂。护法遍布大陆各地。' }
};

const ROOM_DATA = {
  meditation: { name:'闭关室', icon:'🧘', user:'萧炎', device:'聚灵阵·一阶', effect:'修炼速度+10%', desc:'基础修炼场所，以灵石驱动聚灵阵，汇聚天地斗气。当前由萧炎使用中。', level:1, maxLevel:5, upgradeCost:{spirit:200,wood:100} },
  alchemy: { name:'炼药房', icon:'⚗️', user:'药老', device:'药鼎·凡品', effect:'炼药成功率+5%', desc:'炼制丹药之所，配备基础药鼎与药材柜。药老在此传授炼药术。', level:1, maxLevel:5, upgradeCost:{spirit:300,wood:150} },
  martial: { name:'武技阁', icon:'📜', user:'萧炎', device:'功法·黄阶低級', effect:'武技修炼速度+10%', desc:'存放功法武技的阁楼，目前仅收錄黄阶功法。可通过冒险获取更高阶功法。', level:1, maxLevel:5, upgradeCost:{spirit:250,wood:120} }
};

const HEAVENLY_FLAMES = [
  {"id":"flame_1","rank":1,"name":"帝炎","color":"#ffdd00","desc":"异火榜首，万火汇聚的至尊之炎，关联陀舍古帝与异火吞噬进化的终极秘密。"},
  {"id":"flame_2","rank":2,"name":"虚无吞炎","color":"#332244","desc":"生于虚无，擅长吞噬，具有灵智。本体、子火与借用力量需加区分。"},
  {"id":"flame_3","rank":3,"name":"净莲妖火","color":"#ff88cc","desc":"乳白妖异，具净化与幻境之能；妖火空间、妖圣遗留与火婴关联不同阶段。"},
  {"id":"flame_4","rank":4,"name":"金帝焚天炎","color":"#ffaa00","desc":"古族传承异火，薰儿持有。金色火焰威能强大，传承与掌控皆有门槛。"},
  {"id":"flame_5","rank":5,"name":"生灵之焱","color":"#44dd44","desc":"翠绿之火，神农老人持有。擅长催生药材，施展需要种子并消耗力量。"},
  {"id":"flame_6","rank":6,"name":"八荒破灭焱","color":"#cc4400","desc":"黑色火焰，蕴含强大破坏力量，炎族火炫曾以此火迎战妖火空间中的强敌。"},
  {"id":"flame_7","rank":7,"name":"九幽金祖火","color":"#ccaa44","desc":"炎族传承相关的强大异火，炎烬曾将其与火山石焰融合，威能更进一步。"},
  {"id":"flame_8","rank":8,"name":"红莲业火","color":"#ee3333","desc":"火焰呈妖艳红莲之象，炎族火稚曾使用，是炎族掌握的强大异火之一。"},
  {"id":"flame_9","rank":9,"name":"三千焱炎火","color":"#ff8844","desc":"成形于星空，吸纳星辰之力，关联丹塔星域与强大恢复力。"},
  {"id":"flame_10","rank":10,"name":"九幽风炎","color":"#44cc88","desc":"药族人物曾使用的异火，关联药星极与万火长老等不同情节。"},
  {"id":"flame_11","rank":11,"name":"骨灵冷火","color":"#88ccff","desc":"森白火焰，极寒与炽热并存。药老的标志异火，后有师徒传承。"},
  {"id":"flame_12","rank":12,"name":"九龙雷罡火","color":"#cc88ff","desc":"焚炎谷传承异火，关联唐震与血魂印记；掌控需面对传承条件。"},
  {"id":"flame_13","rank":13,"name":"龟灵地火","color":"#886644","desc":"异火榜第十三，药族药天曾使用，曾出现在争夺净莲妖火的风波之中。"},
  {"id":"flame_14","rank":14,"name":"陨落心炎","color":"#ff4466","desc":"心火锻气，关联天焚炼气塔。成熟火与幼生火种是两条不同线索。"},
  {"id":"flame_15","rank":15,"name":"海心焰","color":"#4488ff","desc":"海蓝异火，曾由韩枫持有，后经魂殿体系流转；所有权随剧情变化。"},
  {"id":"flame_fire_cloud_water","rank":16,"name":"火云水炎","color":"#7089bb","desc":"异火榜第十六，炎族火耀长老曾使用；原文对其生态与能力着墨较少。"},
  {"id":"flame_16","rank":17,"name":"火山石焰","color":"#884422","desc":"异火榜第十七，炎烬曾将它与九幽金祖火融合使用。"},
  Object.assign({"id":"flame_17"}, DoupoUserFlames.flames.find(function(f){return f.rank===18;})),
  {"id":"flame_18","rank":19,"name":"青莲地心火","color":"#44ccaa","desc":"地底岩浆中青莲孕育的异火，伴莲台而生，是萧炎收服的第一种异火。"},
  Object.assign({"id":"flame_nether_poison"}, DoupoUserFlames.flames.find(function(f){return f.rank===20;})),
  Object.assign({"id":"flame_23"}, DoupoUserFlames.flames.find(function(f){return f.rank===21;})),
  {"id":"flame_21","rank":22,"name":"万兽灵火","color":"#cc6644","desc":"古帝洞府异火广场及终战中出现；具体野外分布与生态资料有限。"},
  {"id":"flame_22","rank":23,"name":"玄黄炎","color":"#aaaa66","desc":"深黄色异火，古帝洞府异火广场中的火种已流失力量。"}
];

const MARKET_ITEMS = [
  { id:'herb_low', name:'低阶药材', category:'药材', baseGold:2, baseSpirit:0 },
  { id:'herb_mid', name:'中阶药材', category:'药材', baseGold:10, baseSpirit:0 },
  { id:'herb_high', name:'高阶药材', category:'药材', baseGold:50, baseSpirit:0 },
  { id:'pill_1', name:'聚气散', category:'丹药', baseGold:5, baseSpirit:0 },
  { id:'pill_2', name:'回气丹', category:'丹药', baseGold:15, baseSpirit:0 },
  { id:'pill_3', name:'筑基丹', category:'丹药', baseGold:80, baseSpirit:1 },
  { id:'weapon_yellow', name:'黄阶武器', category:'装备', baseGold:30, baseSpirit:0 },
  { id:'weapon_xuan', name:'玄阶武器', category:'装备', baseGold:200, baseSpirit:3 },
  { id:'armor_yellow', name:'黄阶防具', category:'装备', baseGold:25, baseSpirit:0 },
  { id:'skill_book_yellow', name:'黄阶功法', category:'功法', baseGold:40, baseSpirit:1 },
  { id:'mat_iron', name:'精铁', category:'材料', baseGold:1, baseSpirit:0 },
  { id:'mat_jade', name:'灵玉', category:'材料', baseGold:8, baseSpirit:0 },
  { id:'mat_silk', name:'冰蚕丝', category:'材料', baseGold:12, baseSpirit:0 }
];

const MARKET_LOCATIONS = {
  jiama: { name:'加玛帝国', multiplier:1.0, desc:'基础市场，物资均衡' },
  heijiao: { name:'黑角域黑市', multiplier:0.7, desc:'黑市低价，但风险极高' },
  zhongzhou: { name:'中州', multiplier:1.5, desc:'高阶物品丰富，物价高昂' },
  chuyun: { name:'出云帝国', multiplier:1.2, desc:'毒物药材专精市场' },
  northwest: { name:'西北大陆', multiplier:0.8, desc:'资源匮乏，物品稀少' }
};

var DOUQI_REALMS = [
  { name:'斗者',   level:1 },
  { name:'斗师',   level:2 },
  { name:'大斗师', level:3 },
  { name:'斗灵',   level:4 },
  { name:'斗王',   level:5 },
  { name:'斗皇',   level:6 },
  { name:'斗宗',   level:7 },
  { name:'斗尊',   level:8 },
  { name:'斗圣',   level:9 },
  { name:'斗帝',   level:10 }
];

var NPC_DYNAMIC_RULES = [
  'NPC拥有独立的生活轨迹与目标，不围绕主角运转',
  'NPC修为不随主角等级浮动，体现世界真实性',
  '境界体系严格遵循斗破苍穹：斗之气九段、斗者、斗师、大斗师、斗灵、斗王、斗皇、斗宗、斗尊、半圣、斗圣、斗帝；禁止混入筑基、金丹、元婴、练气等其他体系',
  '高阶NPC稀少，强弱分布符合所在地区、势力与身份；普通守卫不得无背景地高出玩家多个大境界',
  '未有可靠设定依据时，不为NPC武断指定境界或星级；高阶护卫须有可信的职位或势力背景',
  'NPC之间有独立的关系网络与恩怨情仇',
  '不是所有NPC都愿意帮助主角——多数持冷漠或利益立场',
  '机缘对所有人平等开放——NPC也会争夺机缘',
  '高境界NPC对低境界者天然带有俯视态度',
  '主角需要主动建立人脉与声望——NPC不会无偿提供帮助'
];

var DEFAULT_STYLE_GUIDE =
  '史诗感: 叙事宏大，世界广阔无垠。境界突破伴随天地异象，充满史诗般的厚重。\n' +
  '现实感: 世界不为主角提供优待。"主角光环"不存在，危险对所有人平等。\n' +
  '世界观边界: 可补写符合地点与势力层级的普通场景细节和探索机会；斗气、灵魂境界分开，斗气境界只用斗之气至斗帝的本世界体系，不混入筑基/金丹等其他体系。\n' +
  '人物强弱: NPC实力由身份、职责、地区和已知设定决定；普通守卫不得无缘由高出玩家多个大境界，未知境界不强行报数。\n' +
  '动态世界: NPC拥有自己的目标与关系网，不会为玩家停下脚步。\n' +
  '强弱逻辑: 斗气大陆以实力与势力影响处境，但地位、规矩、利益和人情同样会改变交涉结果。\n' +
  '境界压制: 高境界对低境界存在天然威压。越级挑战极为困难，需付出惨重代价。\n' +
  '严谨称谓: 严格按境界使用道友/前辈/晚辈称呼，错误称谓可能招致杀身之祸。';

return {DIFFICULTY,RACES,IDENTITIES,STAT_CONFIG,PERF_STAT_LABELS,TALENTS,TALENT_TIERS,DOUQI_ATTRS,REGION_DATA,ROOM_DATA,HEAVENLY_FLAMES,MARKET_ITEMS,MARKET_LOCATIONS,DOUQI_REALMS,NPC_DYNAMIC_RULES,DEFAULT_STYLE_GUIDE};
});
