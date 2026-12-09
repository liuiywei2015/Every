#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 Cealin 学习区的课堂笔记 / 同步教辅手册（HTML）。

资料定位：课堂笔记风格的知识点梳理 + 重难点 + 易错点 + 官方免费教材入口。
内容原创编写，仅含知识框架与方法建议，不含任何版权教材原文。

产物：
  study-materials/<system>/<stage>/<grade>-<subject>.html
  study-materials/_catalog.json
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAT = os.path.join(ROOT, "study-materials")

SYSTEMS = {
    "63": {
        "name": "六三制",
        "desc": "小学 6 年 + 初中 3 年 + 高中 3 年，全国大部分地区采用。",
        "stages": [
            ("小学", ["一年级", "二年级", "三年级", "四年级", "五年级", "六年级"]),
            ("初中", ["七年级", "八年级", "九年级"]),
            ("高中", ["高一", "高二", "高三"]),
        ],
    },
    "54": {
        "name": "五四制",
        "desc": "小学 5 年 + 初中 4 年 + 高中 3 年；上海、山东部分地区采用，六年级为初中预备年级。",
        "stages": [
            ("小学", ["一年级", "二年级", "三年级", "四年级", "五年级"]),
            ("初中", ["六年级", "七年级", "八年级", "九年级"]),
            ("高中", ["高一", "高二", "高三"]),
        ],
    },
}

NOTES = {
    "小学": {
        "语文": {
            "points": [
                "拼音：声母 23 个、韵母 24 个、整体认读音节 16 个，掌握四声标调规则",
                "汉字：笔画名称、笔顺规则（先横后竖、先撇后捺、从上到下、从左到右）",
                "偏旁部首：常见偏旁表意规律，如「氵」与水、「扌」与手",
                "词语：近义词、反义词、量词搭配、AABB / ABB 式词语积累",
                "句子：把字句与被字句互换、陈述句改反问句、扩句与缩句",
                "修辞：比喻、拟人、排比、夸张的识别与仿写",
                "阅读：给自然段标序号、概括段意、抓住关键词句体会情感",
                "习作：写清时间地点人物事件，做到语句通顺、标点正确",
                "古诗：背诵默写，借助注释理解大意，想象画面",
            ],
            "hard": "把字句/被字句互换；比喻与拟人的区分；概括段意时用「谁+做什么+结果」的句式。",
            "easy": "「的、地、得」混用；标点占格不规范；多音字按习惯读错。",
        },
        "数学": {
            "points": [
                "数的认识：自然数、整数、小数、分数、百分数的意义",
                "数位与计数单位：个位、十位、百位……及小数数位",
                "四则运算：加减乘除竖式、混合运算顺序、有括号先算括号内",
                "运算定律：加法交换/结合律、乘法交换/结合/分配律及简便运算",
                "应用题：和差倍问题、归一归总、行程问题（速度×时间=路程）",
                "图形：长方形/正方形周长与面积、三角形/平行四边形面积",
                "单位换算：长度、面积、体积、质量、时间、人民币",
                "简易方程：用字母表示数、等式性质、解方程",
                "统计：统计表、条形统计图、折线统计图的读图与绘制",
            ],
            "hard": "乘法分配律的灵活逆用；面积与周长概念区分；行程问题中速度、时间、路程的对应关系。",
            "easy": "进位/退位漏算；单位换算进率记错；应用题不写单位名称。",
        },
        "英语": {
            "points": [
                "字母：26 个字母大小写书写笔顺与读音",
                "词汇：颜色、数字、家庭成员、学校用品、食物、动物等主题词",
                "句型：Hello / How are you / What's your name / How old are you",
                "be 动词：I am, you are, he/she/it is 的基本搭配",
                "名词单复数：可数名词加 -s/-es，不可数名词不加",
                "冠词：a / an 的用法区别（元音音素前用 an）",
                "现在进行时：be + 动词-ing 表示正在做的事",
                "听说：跟读模仿语音语调，能进行简单情景对话",
            ],
            "hard": "be 动词随主语变化；名词单复数变化规则；a/an 的判断依据是发音而非字母。",
            "easy": "首字母不大写；句末漏句号；he/she 代词混用。",
        },
        "科学": {
            "points": [
                "观察方法：用眼看、耳听、鼻闻（扇闻）、手摸，提出可探究问题",
                "水：三态变化（固/液/气）、溶解、浮力初步",
                "空气：占据空间、有质量、支持燃烧与呼吸",
                "磁铁：能吸铁、有南北极、同极相斥异极相吸",
                "植物：根、茎、叶、花、果实、种子的功能",
                "动物：常见动物的外形特征、生活习性与分类",
                "力与运动：推、拉、重力、摩擦力对物体的影响",
                "光与声音：光源、影子、声音由振动产生",
            ],
            "hard": "设计对比实验时只改变一个条件；区分现象与结论。",
            "easy": "把「观察到的现象」直接当成「结论」；忽略实验中的变量控制。",
        },
        "道德与法治": {
            "points": [
                "认识自我：发现自己的优点与不足，学会自我评价",
                "家庭生活：体会亲情，主动承担力所能及的家务",
                "学校生活：遵守校规班规，与同学友好相处",
                "公共生活：公共秩序、文明礼仪、爱护公共财物",
                "安全常识：交通、消防、防溺水、防欺凌",
                "劳动教育：尊重劳动者，珍惜劳动成果",
            ],
            "hard": "把课本观点与生活实际联系起来说明理由。",
            "easy": "答题只写结论、不结合具体情境。",
        },
        "美术": {
            "points": ["线条造型：用线表现物象轮廓与纹理", "色彩：三原色、三间色、冷暖对比", "构图：主体突出、前后遮挡关系", "手工：折、剪、贴、捏的基本技法", "欣赏：从造型、色彩、内容三方面评述作品"],
            "hard": "画面主体的突出与虚实处理。", "easy": "涂色出界、构图过满或过空。",
        },
        "音乐": {
            "points": ["节奏：二分、四分、八分音符与休止符", "音高：do re mi fa sol la si 音阶", "歌唱：正确姿势、呼吸与咬字", "乐器：常见中西乐器音色辨识", "欣赏：听辨情绪、速度与力度"],
            "hard": "节拍与节奏的区分。", "easy": "节奏抢拍、拖拍。",
        },
        "体育与健康": {
            "points": ["跑跳投：正确动作要领", "球类：拍球、传球、运球基础", "体质：耐力、力量、柔韧、灵敏练习", "健康：合理作息、均衡饮食、用眼卫生", "安全：热身、放松、防护"],
            "hard": "动作定型与协调用力。", "easy": "忽视热身导致运动损伤。",
        },
    },
    "初中": {
        "语文": {
            "points": [
                "字音字形：易读错字、多音字、形近字辨析",
                "词语：成语含义、感情色彩、语境选用",
                "病句：搭配不当、成分残缺、语序不当、重复啰嗦",
                "文言文：常见实词一词多义、虚词之/其/而/以/于、判断句与倒装句",
                "古诗词：意象、修辞、表达技巧、思想情感",
                "现代文：记叙文六要素、说明方法、议论文三要素",
                "名著：情节、人物性格、主题思想",
                "写作：审题立意、选材剪裁、细节描写、结构安排",
            ],
            "hard": "文言实词迁移（用课内解释课外）；赏析句子时「手法+内容+情感」三步作答。",
            "easy": "默写错别字；阅读题只答内容不答手法；作文缺少细节。",
        },
        "数学": {
            "points": [
                "有理数：数轴、相反数、绝对值、混合运算",
                "整式：单项式、多项式、合并同类项、乘法公式",
                "因式分解：提公因式、平方差、完全平方公式",
                "方程：一元一次、二元一次方程组、一元二次方程（判别式与求根）",
                "不等式：一元一次不等式（组）解法与数轴表示",
                "函数：一次函数图像性质、反比例函数、二次函数图像与最值",
                "三角形：全等判定（SSS/SAS/ASA/AAS/HL）、相似、勾股定理",
                "四边形：平行四边形、矩形、菱形、正方形的性质与判定",
                "圆：垂径定理、圆周角、切线判定与性质",
                "统计概率：平均数/中位数/众数/方差、简单概率计算",
            ],
            "hard": "二次函数与几何综合；函数图像与方程根的关系；全等/相似的证明书写。",
            "easy": "去括号符号错误；公式记混；证明缺少条件就直接下结论。",
        },
        "英语": {
            "points": [
                "词汇：课标核心词及短语搭配",
                "时态：一般现在、过去、将来、现在进行、现在完成",
                "语态：被动语态 be + 过去分词及各时态形式",
                "从句：宾语从句三要素（语序/时态/连接词）、状语与定语从句",
                "非谓语：动词不定式 to do、动名词 doing 的常见用法",
                "情态动词：can/may/must/should 表推测与义务",
                "比较等级：形容词副词比较级、最高级变化与句型",
                "阅读：找主旨句、定位细节、根据上下文猜词",
                "写作：书信/记叙文格式，连接词使行文连贯",
            ],
            "hard": "时态呼应与宾语从句语序；现在完成时与一般过去时的区别。",
            "easy": "主谓不一致；不规则动词过去分词记错；中文式英语。",
        },
        "物理": {
            "points": [
                "机械运动：参照物、速度公式 v=s/t、匀速直线运动",
                "力：重力 G=mg、弹力、摩擦力、力的示意图",
                "牛顿第一定律：惯性、平衡力与相互作用力区别",
                "压强：p=F/S、液体压强、大气压",
                "浮力：阿基米德原理、浮沉条件",
                "简单机械：杠杆平衡条件、滑轮、功 W=Fs、机械效率",
                "光：直线传播、反射定律、折射、平面镜成像、凸透镜成像",
                "电学：电流电压电阻、欧姆定律 I=U/R、串并联特点",
                "电功率：P=UI、焦耳定律、家庭电路与安全用电",
            ],
            "hard": "浮力与压强的综合计算；动态电路分析；凸透镜成像规律应用。",
            "easy": "公式套用不看适用条件；单位不统一；受力分析漏力。",
        },
        "化学": {
            "points": [
                "物质构成：分子、原子、离子、元素与元素符号",
                "化学式：化合价、相对分子质量计算",
                "化学方程式：质量守恒定律、配平、根据方程式计算",
                "空气与氧气：成分、性质、实验室制法",
                "水：组成、净化、硬水软水、溶解度与质量分数",
                "碳：CO2 与 CO 的性质、制取与检验",
                "金属：物理性质、活动性顺序、置换反应",
                "酸碱盐：常见物质性质、pH、中和反应、复分解条件",
                "实验：基本操作、气体制取装置、现象与结论",
            ],
            "hard": "根据化学方程式计算；酸碱盐反应的发生条件判断；实验装置选择。",
            "easy": "方程式忘配平、漏条件或气体沉淀符号；化学式写错。",
        },
        "生物": {
            "points": [
                "细胞：结构功能、显微镜使用（放大倍数=目镜×物镜）",
                "植物：光合作用、呼吸作用、蒸腾作用及实验验证",
                "人体：消化、循环、呼吸、泌尿、神经、内分泌系统",
                "遗传：DNA、基因、染色体、性状、显隐性",
                "生态：生态系统组成、食物链食物网、物质循环",
                "健康：免疫三道防线、传染病预防、合理营养",
                "探究：提出问题、作出假设、设置对照、分析结论",
            ],
            "hard": "光合作用与呼吸作用的区别联系；对照实验中变量的控制。",
            "easy": "生态系统组成漏掉分解者；显微镜成像倒像判断错误。",
        },
        "历史": {
            "points": [
                "中国古代史：朝代顺序、重要制度（分封/郡县/科举）",
                "近代列强侵华：鸦片战争、第二次鸦片战争、甲午战争、八国联军",
                "近代化探索：洋务运动、戊戌变法、辛亥革命、新文化运动",
                "新民主主义革命：五四运动、中共成立、长征、抗战、解放战争",
                "新中国：开国大典、社会主义改造、改革开放",
                "世界史：文艺复兴、新航路开辟、两次工业革命、世界大战",
                "历史方法：时空定位、史料实证、背景-经过-结果-意义分析",
            ],
            "hard": "历史事件的原因（根本/直接）与影响区分；纵横联系比较。",
            "easy": "年代与事件对应错位；意义套话、不结合具体史实。",
        },
        "地理": {
            "points": [
                "地球地图：经纬网定位、比例尺、方向、等高线地形判读",
                "中国疆域：四至点、邻国、省级行政区",
                "中国地形：三级阶梯、主要山脉与地形区",
                "中国气候：季风区非季风区、温度带、降水分布",
                "河流：长江黄河水文特征、内流河外流河",
                "资源经济：土地资源、农业部门分布、工业基地、交通线",
                "世界地理：大洲大洋、板块构造、气候类型分布",
                "区域分析：位置-自然-人文的答题框架",
            ],
            "hard": "气候类型判读；等高线地形图综合判读；区域特征成因分析。",
            "easy": "地图方向判断错误；把「特征」当「成因」回答。",
        },
        "道德与法治": {
            "points": [
                "成长：认识自我、调控情绪、生命价值",
                "交往：亲子沟通、师生关系、同伴交往",
                "规则法律：社会规则、违法行为、犯罪与刑罚",
                "权利义务：公民基本权利与义务、宪法地位",
                "国情：基本国情、主要矛盾、发展战略",
                "答题方法：观点+材料分析+做法",
            ],
            "hard": "用教材观点分析现实材料；权利与义务关系辨析。",
            "easy": "只罗列知识点、不结合材料；混淆权利与义务。",
        },
    },
    "高中": {
        "语文": {
            "points": [
                "论述类文本：筛选信息、分析论点论据论证、推理判断",
                "文学类文本：人物形象、情节结构、环境描写、主题",
                "实用类文本：筛选整合、图表转换、材料关系",
                "文言文：实词虚词、特殊句式、直译五字法（留删换调补）",
                "古诗词鉴赏：形象、语言、表达技巧、思想情感",
                "名篇名句：高频篇目易错字默写",
                "语用：成语病句、修辞、压缩、仿写、得体、图文转换",
                "写作：材料作文审题立意、议论文结构、素材与思辨",
            ],
            "hard": "古诗鉴赏的「手法+分析+情感」规范作答；材料作文立意准确深刻。",
            "easy": "默写错别字；翻译不补出省略成分；作文论点不鲜明。",
        },
        "数学": {
            "points": [
                "集合逻辑：集合运算、充分必要条件、量词否定",
                "函数：定义域值域、单调性奇偶性、指对幂函数",
                "三角：同角关系、诱导公式、正余弦定理、图像变换",
                "数列：等差等比通项与求和、递推求通项",
                "立体几何：空间线面关系证明、空间向量、角与距离",
                "解析几何：直线与圆、椭圆双曲线抛物线、离心率",
                "导数：求导法则、单调性极值最值、恒成立问题",
                "概率统计：计数原理、随机变量分布列、回归与独立性检验",
            ],
            "hard": "导数与不等式综合；解析几何定值定点问题；空间向量求角。",
            "easy": "定义域忽略；公式记混；证明步骤跳步失分。",
        },
        "英语": {
            "points": [
                "词汇：考纲词与熟词生义、词块搭配",
                "语法：三大从句、非谓语、虚拟语气、倒装强调",
                "完形：上下文语境、逻辑连接、词义辨析",
                "阅读：主旨大意、细节定位、推理判断、词义猜测",
                "七选五：段首段中段尾空、代词与逻辑词衔接",
                "语法填空：有提示词看词形变化，无提示词看虚词",
                "短文改错：十处错误常见类型",
                "写作：应用文格式与要点、读后续写情节与语言",
            ],
            "hard": "长难句分析；读后续写的情节合理性与语言一致性。",
            "easy": "时态与主谓一致；非谓语形式误用；要点遗漏。",
        },
        "物理": {
            "points": [
                "运动学：匀变速直线运动公式、自由落体、抛体",
                "力学：受力分析、牛顿第二定律、连接体",
                "曲线圆周：平抛、圆周运动、万有引力与航天",
                "功能：功和功率、动能定理、机械能守恒",
                "动量：冲量、动量定理、动量守恒",
                "电场：电场强度、电势差、电容器、带电粒子运动",
                "电路：闭合电路欧姆定律、电学实验",
                "磁场电磁感应：安培力、洛伦兹力、法拉第定律",
                "近代物理：光电效应、原子能级、核反应",
            ],
            "hard": "多过程综合题的建模；动量与能量方法选择；电磁感应中的能量转化。",
            "easy": "矢量方向忽略；过程分段不清；实验读数与有效数字。",
        },
        "化学": {
            "points": [
                "物质结构：原子结构、元素周期律、化学键",
                "反应原理：热化学方程式、原电池电解池、速率与平衡",
                "水溶液：电离平衡、水解、沉淀溶解平衡、离子浓度",
                "元素化合物：金属与非金属典型物质性质",
                "有机：官能团、同分异构、反应类型与合成路线",
                "实验：仪器操作、气密性、除杂检验、定量实验",
                "计算：物质的量、守恒法、滴定计算",
            ],
            "hard": "化学平衡移动与图像；电化学电极反应书写；有机合成推断。",
            "easy": "离子方程式拆写错误；平衡移动方向判断错；方程式漏条件。",
        },
        "生物": {
            "points": [
                "细胞：亚显微结构、物质跨膜运输、酶与 ATP",
                "代谢：光合作用与细胞呼吸的过程及影响因素",
                "遗传：分离与自由组合定律、伴性遗传、基因表达",
                "变异进化：基因突变、染色体变异、自然选择",
                "调节：神经、体液、免疫调节机制",
                "生态：种群数量、群落演替、生态系统能量流动",
                "实验：变量控制、对照设置、结果预测",
            ],
            "hard": "遗传概率计算；光合作用与呼吸作用综合曲线分析。",
            "easy": "遗传图解书写不规范；概念混淆（如基因型与表现型）。",
        },
        "历史": {
            "points": [
                "中国古代：政治制度演进、经济重心南移、思想文化",
                "中国近现代：列强侵略与中国人民抗争探索、中共历程、改革开放",
                "世界史：文明交流、资本主义发展、两次世界大战、冷战多极化",
                "选必一：国家制度与社会治理",
                "选必二：经济与社会生活",
                "选必三：文化交流与传播",
                "方法：时序梳理、史料实证、历史解释、时空观念",
            ],
            "hard": "多角度评析历史事件；材料信息提炼与所学结合。",
            "easy": "史实记忆混淆；答题缺少「史论结合」。",
        },
        "地理": {
            "points": [
                "自然地理：大气环流、水循环、地貌、整体性",
                "人文地理：人口、城市、农业地域类型、工业区位",
                "区域发展：区域差异、资源开发、生态问题",
                "资源环境国家安全",
                "图表：等值线、统计图、区域图判读",
                "方法：成因分析、影响评价、措施建议答题模板",
            ],
            "hard": "自然地理过程分析；区位因素的综合评价。",
            "easy": "因果倒置；模板套用不结合区域实际。",
        },
        "思想政治": {
            "points": [
                "中国特色社会主义：道路理论制度文化、新时代",
                "经济与社会：基本经济制度、市场经济、高质量发展",
                "政治与法治：党的领导、人民当家作主、依法治国",
                "哲学唯物论：物质意识、规律客观性",
                "哲学认识论：实践与认识、真理与价值",
                "辩证法：联系、发展、矛盾、创新",
                "历史唯物主义：社会存在意识、人民群众、价值观",
                "文化：文化传承与创新、文化自信",
            ],
            "hard": "原理与方法论对应；主观题知识范围定位与材料对应。",
            "easy": "原理张冠李戴；只写原理不析材料。",
        },
    },
}

SUBJECT_STAGES = {
    "小学": ["语文", "数学", "英语", "科学", "道德与法治", "美术", "音乐", "体育与健康"],
    "初中": ["语文", "数学", "英语", "物理", "化学", "生物", "历史", "地理", "道德与法治"],
    "高中": ["语文", "数学", "英语", "物理", "化学", "生物", "历史", "地理", "思想政治"],
}

OFFICIAL_LINKS = [
    ("国家中小学智慧教育平台 · 电子教材", "https://basic.smartedu.cn/tchMaterial"),
    ("国家中小学智慧教育平台 · 课程教学", "https://basic.smartedu.cn/"),
    ("人民教育出版社 · 电子课本", "https://jc.pep.com.cn/"),
    ("电子课本网 · 多版本导航", "http://www.dzkbw.com/"),
]
FIVE_FOUR_LINKS = [
    ("鲁教版电子课本（五四制）", "http://dzkbw.com/books/ljb"),
    ("五四制教材电子版（教育部汇总）", "http://edu.enorth.com.cn/system/2020/02/17/038004078_02.shtml"),
]
SUBJECT_SLUG = {
    "语文": "chinese", "数学": "math", "英语": "english", "科学": "science",
    "道德与法治": "ethics", "美术": "art", "音乐": "music", "体育与健康": "pe",
    "物理": "physics", "化学": "chemistry", "生物": "biology", "历史": "history",
    "地理": "geography", "思想政治": "politics",
}


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def build_html(system_name, stage, grade, subject, note, sys_key):
    items = "\n".join(
        '<li><span class="num">{:02d}</span><div>{}</div></li>'.format(i + 1, esc(p))
        for i, p in enumerate(note["points"])
    )
    links = OFFICIAL_LINKS + (FIVE_FOUR_LINKS if sys_key == "54" else [])
    link_html = "\n".join(
        '<a href="{}" target="_blank" rel="noopener">{}</a>'.format(esc(u), esc(n))
        for n, u in links
    )
    title = "{} · {} · {} 同步课堂笔记".format(system_name, grade, subject)
    return """<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<style>
*{{margin:0;padding:0;box-sizing:border-box}}
body{{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei","PingFang SC",Arial,sans-serif;background:#faf8f1;color:#23261f;line-height:1.8;padding:32px 20px}}
.wrap{{max-width:780px;margin:0 auto;background:#fff;border:1px solid #ded7c6;border-radius:8px;padding:40px 44px}}
.kicker{{font-size:12px;letter-spacing:.16em;color:#5b6156;text-transform:uppercase}}
h1{{font-size:25px;line-height:1.4;margin:10px 0 6px}}
.meta{{font-size:13px;color:#5b6156;border-bottom:1px solid #ded7c6;padding-bottom:18px;margin-bottom:22px}}
h2{{font-size:17px;margin:28px 0 12px;padding-left:10px;border-left:3px solid #2a63d6}}
ul{{list-style:none}}
li{{display:flex;gap:12px;padding:9px 0;border-bottom:1px dashed #e6e0d0;font-size:14.5px;align-items:flex-start}}
li:last-child{{border-bottom:0}}
.num{{flex:0 0 26px;height:26px;border-radius:6px;background:#eef2fb;color:#2a63d6;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;margin-top:2px}}
.box{{border:1px solid #ded7c6;border-radius:8px;padding:14px 18px;font-size:14px;margin-top:8px;background:#fbfaf4}}
.box.hard{{border-left:3px solid #2a63d6}}
.box.easy{{border-left:3px solid #b8382f;margin-top:10px}}
.box b{{color:#2a63d6}}
.box.easy b{{color:#b8382f}}
.links{{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}}
.links a{{font-size:13px;color:#2a63d6;text-decoration:none;border:1px solid #ded7c6;border-radius:6px;padding:7px 12px}}
.links a:hover{{background:#f2eee2}}
.foot{{margin-top:34px;padding-top:16px;border-top:1px solid #ded7c6;font-size:12px;color:#5b6156}}
@media(max-width:600px){{.wrap{{padding:24px 20px}}h1{{font-size:21px}}}}
@media print{{body{{background:#fff;padding:0}}.wrap{{border:0;padding:0}}}}
</style></head><body>
<div class="wrap">
  <div class="kicker">CEALIN STUDY · 同步课堂笔记</div>
  <h1>{title}</h1>
  <div class="meta">学段：{stage}　|　年级：{grade}　|　学科：{subject}　|　学制：{system_name}</div>
  <h2>一、课堂笔记（核心知识点）</h2>
  <ul>{items}</ul>
  <h2>二、重难点提示</h2>
  <div class="box hard"><b>重点突破：</b>{hard}</div>
  <h2>三、易错点提醒</h2>
  <div class="box easy"><b>容易出错：</b>{easy}</div>
  <h2>四、找教材 / 看课程（官方免费）</h2>
  <div class="links">{link_html}</div>
  <div class="foot">本资料为 Cealin 学习区原创整理的课堂笔记框架，仅含知识要点与学习方法，不含版权教材原文，供个人学习使用。点击上方链接可前往官方平台查看配套教材与课程。</div>
</div></body></html>
""".format(title=title, stage=stage, grade=grade, subject=subject,
           system_name=system_name, items=items, hard=esc(note["hard"]),
           easy=esc(note["easy"]), link_html=link_html)


def main():
    catalog = {"systems": {}, "items": [], "resources": {
        "official": OFFICIAL_LINKS, "fiveFour": FIVE_FOUR_LINKS,
    }}
    total = 0
    for sys_key, sys in SYSTEMS.items():
        catalog["systems"][sys_key] = {
            "name": sys["name"], "desc": sys["desc"],
            "stages": [{"name": s, "grades": g} for s, g in sys["stages"]],
        }
        for stage, grades in sys["stages"]:
            subjects = SUBJECT_STAGES[stage]
            for gi, grade in enumerate(grades):
                for subject in subjects:
                    note = NOTES[stage][subject]
                    pts = note["points"]
                    offset = gi % len(pts)
                    ordered = dict(note)
                    ordered["points"] = pts[offset:] + pts[:offset]
                    rel = "{}/{}/{}-{}".format(sys_key, stage, gi + 1, SUBJECT_SLUG[subject])
                    path = os.path.join(MAT, rel + ".html")
                    os.makedirs(os.path.dirname(path), exist_ok=True)
                    with open(path, "w", encoding="utf-8") as f:
                        f.write(build_html(sys["name"], stage, grade, subject, ordered, sys_key))
                    catalog["items"].append({
                        "system": sys_key, "stage": stage,
                        "gradeIndex": gi + 1, "grade": grade,
                        "subject": subject, "path": "study-materials/" + rel + ".html",
                        "points": len(ordered["points"]),
                    })
                    total += 1
    with open(os.path.join(MAT, "_catalog.json"), "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=1)
    print("生成完成：{} 份课堂笔记".format(total))


if __name__ == "__main__":
    main()
