#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 Cealin 学习区的原创学习资料（知识点手册 HTML）。

产物：
  study-materials/<system>/<stage>/<grade>-<subject>.html
  study-materials/_catalog.json  供 study.html 读取的资料目录
说明：内容为基础知识梳理，原创编写，供个人学习使用，不含任何版权教材原文。
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAT = os.path.join(ROOT, "study-materials")

# 两种学制的学段 -> 年级列表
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
        "desc": "小学 5 年 + 初中 4 年 + 高中 3 年，上海、山东部分地区等采用；六年级为初中预备年级。",
        "stages": [
            ("小学", ["一年级", "二年级", "三年级", "四年级", "五年级"]),
            ("初中", ["六年级", "七年级", "八年级", "九年级"]),
            ("高中", ["高一", "高二", "高三"]),
        ],
    },
}

# 各学段学科 -> 知识点（原创梳理）
KNOWLEDGE = {
    "小学": {
        "语文": [
            "汉语拼音：声母、韵母、整体认读音节，正确拼读与标调",
            "常用汉字：笔画、笔顺、偏旁部首，识字与写字规范",
            "词语积累：近义词、反义词、成语、量词搭配",
            "句子基础：陈述句、疑问句、感叹句，标点正确使用",
            "阅读理解：概括段意、找中心句、理解关键词句",
            "习作表达：写人记事、写景状物，语句通顺、条理清楚",
            "古诗诵读：背诵积累，理解大意，感受韵律",
            "口语交际：清楚表达、认真倾听、礼貌交流",
        ],
        "数学": [
            "数的认识：自然数、整数、小数、分数、百分数",
            "四则运算：加、减、乘、除及混合运算顺序",
            "简便运算：运算定律（交换律、结合律、分配律）",
            "应用题：和差倍、行程、归一归总等常见类型",
            "图形认识：长方形、正方形、三角形、圆等平面图形",
            "周长与面积：公式推导与实际应用",
            "单位换算：长度、面积、体积、质量、时间",
            "统计初步：统计表、条形图、折线图",
        ],
        "英语": [
            "字母与书写：26 个字母大小写规范",
            "基础词汇：颜色、数字、家庭、学校、食物等主题词",
            "常用句型：问候、介绍、询问与回答",
            "一般现在时：be 动词与实义动词的基本用法",
            "名词单复数与冠词 a / an 的使用",
            "听说训练：跟读模仿，简单情景对话",
            "自然拼读：常见字母组合发音规律",
            "阅读启蒙：短文理解与图文匹配",
        ],
        "科学": [
            "观察与提问：用感官观察，提出可探究的问题",
            "常见物质：水、空气、磁铁的性质",
            "植物世界：根、茎、叶、花、果实的作用",
            "动物世界：常见动物的特征与分类",
            "力与运动：推、拉、重力、摩擦的初步认识",
            "光与声音：光源、影子、声音的产生与传播",
            "天气与季节： weather 变化与记录",
            "简单实验：提出假设、动手验证、记录结果",
        ],
        "道德与法治": [
            "自我认识：认识自己，养成良好习惯",
            "家庭生活：亲情、家务与家庭责任",
            "校园生活：遵守规则、友善相处",
            "公共生活：公共秩序与文明行为",
            "安全常识：交通、消防、防溺水安全",
            "劳动教育：热爱劳动，珍惜劳动成果",
        ],
        "美术": [
            "线条与造型：用线条表现物象",
            "色彩基础：三原色、冷暖色搭配",
            "构图初步：主体与背景的关系",
            "手工制作：折、剪、贴的基本技法",
            "欣赏评述：感受中外美术作品",
        ],
        "音乐": [
            "节奏训练：基本节拍与节奏型",
            "音高认识：do re mi 与简单旋律",
            "歌唱表达：正确的歌唱姿势与呼吸",
            "乐器常识：常见中西乐器辨识",
            "音乐欣赏：聆听与情绪感受",
        ],
        "体育与健康": [
            "基本运动：跑、跳、投的正确姿势",
            "球类基础：拍球、传球、运球",
            "体质锻炼：耐力、力量、柔韧练习",
            "健康习惯：作息、饮食与用眼卫生",
            "安全运动：热身与放松，避免运动损伤",
        ],
    },
    "初中": {
        "语文": [
            "字音字形：易错字、多音字、形近字辨析",
            "词语运用：成语、俗语的理解与语境使用",
            "病句辨析：搭配不当、成分残缺等常见类型",
            "文言文阅读：常见实词、虚词与特殊句式",
            "古诗词鉴赏：意象、情感与表现手法",
            "现代文阅读：记叙文、说明文、议论文阅读方法",
            "名著阅读：把握情节、人物与主题",
            "写作训练：审题立意、结构安排、细节描写",
        ],
        "数学": [
            "有理数与整式：运算与化简",
            "方程与不等式：一元一次、二元一次方程组",
            "函数基础：一次函数、反比例函数的图像与性质",
            "三角形：全等、相似与勾股定理",
            "四边形：平行四边形、矩形、菱形、正方形",
            "圆：圆周角、切线、正多边形",
            "锐角三角函数：正弦、余弦、正切",
            "统计与概率：数据处理与简单概率",
        ],
        "英语": [
            "核心词汇：课标要求的基础词汇与短语",
            "时态语态：一般现在/过去/将来时、被动语态",
            "从句：宾语从句、状语从句、定语从句",
            "非谓语：动词不定式、动名词基本用法",
            "完形与阅读：抓住主旨、定位细节、推断词义",
            "书面表达：常用句型与篇章结构",
            "听说训练：情景问答与短文朗读",
            "语法填空：词形变化与固定搭配",
        ],
        "物理": [
            "机械运动：参照物、速度、匀速直线运动",
            "力与运动：重力、弹力、摩擦力、牛顿第一定律",
            "压强：固体、液体、大气压强",
            "浮力：阿基米德原理与浮沉条件",
            "简单机械：杠杆、滑轮、功与机械效率",
            "光现象：光的直线传播、反射、折射",
            "电学基础：电流、电压、电阻、欧姆定律",
            "电功率：串并联电路、焦耳定律、家庭电路",
        ],
        "化学": [
            "物质构成：分子、原子、离子与元素",
            "空气与氧气：性质、制取与用途",
            "水与溶液：水的净化、溶解度与质量分数",
            "化学方程式：质量守恒与配平",
            "碳及其化合物：二氧化碳与一氧化碳",
            "金属：性质、活动性顺序与置换反应",
            "酸碱盐：常见性质、pH 与中和反应",
            "化学实验：基本操作与现象观察",
        ],
        "生物": [
            "细胞：结构与功能、显微镜使用",
            "植物：光合作用、呼吸作用与蒸腾作用",
            "人体：消化、循环、呼吸、神经系统",
            "生殖与遗传：基因、DNA 与性状",
            "生态系统：组成、食物链与物质循环",
            "健康生活：免疫、传染病预防与合理营养",
            "生物分类：常见动植物类群特征",
            "科学探究：提出问题、设计实验、分析结论",
        ],
        "历史": [
            "中国古代史：朝代更替与重大事件",
            "近代化探索：洋务运动、戊戌变法、辛亥革命",
            "新民主主义革命：五四运动到新中国成立",
            "新中国建设：社会主义改造与改革开放",
            "世界古代史：文明起源与古希腊罗马",
            "世界近代史：文艺复兴、工业革命与资产阶级革命",
            "世界现代史：两次世界大战与格局演变",
            "历史素养：时空观念、史料实证与历史解释",
        ],
        "地理": [
            "地球与地图：经纬网、等高线、比例尺",
            "中国疆域：位置、行政区划与人口民族",
            "中国自然地理：地形、气候、河流",
            "中国人文地理：农业、工业、交通与聚落",
            "世界地理：大洲大洋、气候类型分布",
            "区域认识：位置、自然与人文特征分析",
            "地图技能：读图、析图与信息提取",
            "人地协调：资源、环境与可持续发展",
        ],
        "道德与法治": [
            "成长中的我：认识自我、调控情绪",
            "交往与沟通：亲子、师生、同伴关系",
            "规则与秩序：法律基础与社会责任",
            "国情国策：基本国情与发展战略",
            "权利义务：公民的基本权利与义务",
            "法治意识：尊法学法守法用法",
        ],
    },
    "高中": {
        "语文": [
            "论述类文本：理解概念、分析论证思路",
            "文学类文本：人物形象、情节与主题赏析",
            "实用类文本：筛选整合信息、图表解读",
            "文言文阅读：实词虚词、句式与翻译",
            "古代诗歌鉴赏：形象、语言、表达技巧、情感",
            "名篇名句默写：高频篇目重点句",
            "语言文字运用：成语、病句、修辞、压缩与仿写",
            "写作：议论文结构、素材运用与思辨表达",
        ],
        "数学": [
            "集合与逻辑：集合运算、充分必要条件",
            "函数：性质、指数函数、对数函数、幂函数",
            "三角函数与解三角形：图像变换与正余弦定理",
            "数列：等差、等比数列通项与求和",
            "立体几何：空间位置关系、体积与表面积",
            "解析几何：直线、圆、圆锥曲线",
            "导数：求导法则与单调性、极值应用",
            "概率统计：随机变量、分布列与统计案例",
        ],
        "英语": [
            "考纲词汇：核心词汇与熟词生义",
            "语法体系：时态语态、从句、非谓语、虚拟语气",
            "完形填空：上下文逻辑与词义辨析",
            "阅读理解：主旨大意、推理判断、词义猜测",
            "七选五：句间与段间逻辑关系",
            "语法填空与短文改错：考点规律",
            "应用文写作：格式与常用表达",
            "读后续写：情节衔接与语言润色",
        ],
        "物理": [
            "运动学：匀变速直线运动、抛体运动",
            "牛顿力学：受力分析、牛顿第二定律",
            "曲线运动：圆周运动、万有引力",
            "功和能：动能定理、机械能守恒",
            "动量：冲量、动量守恒定律",
            "电场与电路：电场强度、电势、闭合电路欧姆定律",
            "磁场与电磁感应：洛伦兹力、法拉第定律",
            "近代物理：光电效应、原子与原子核",
        ],
        "化学": [
            "物质结构：原子结构、元素周期律、化学键",
            "化学反应原理：热化学、电化学、化学平衡",
            "水溶液：电离平衡、水解、沉淀溶解平衡",
            "元素化合物：金属与非金属及其化合物",
            "有机化学：烃、官能团、同分异构与合成",
            "化学实验：装置、操作、检验与探究",
            "工艺流程：信息提取与反应分析",
            "化学计算：守恒法与物质的量应用",
        ],
        "生物": [
            "分子与细胞：细胞结构、物质运输、酶与 ATP",
            "细胞代谢：光合作用与细胞呼吸",
            "遗传与进化：遗传规律、基因表达与变异",
            "稳态与调节：神经、体液、免疫调节",
            "生物与环境：种群、群落、生态系统",
            "生物技术与工程：发酵、基因工程基础",
            "实验探究：变量控制与结果分析",
            "图表分析：遗传图解与坐标曲线",
        ],
        "历史": [
            "中外历史纲要：中国古代与近现代发展脉络",
            "世界史：文明演进、全球化与现代化",
            "国家制度与社会治理：政治制度的演变",
            "经济与社会生活：生产方式与生活变迁",
            "文化交流与传播：思想、科技与文化的交流",
            "史料实证：史料类型与史论结合",
            "历史解释：多角度分析历史事件",
            "时空观念：时序梳理与阶段特征",
        ],
        "地理": [
            "自然地理：大气、水、地貌、土壤与植被",
            "人文地理：人口、城市、农业与工业",
            "区域发展：区域分析与可持续发展",
            "资源、环境与国家安全",
            "地图与遥感：等值线与地理图表判读",
            "气候类型：分布、成因与特征",
            "地理过程：分析成因与影响",
            "综合思维：要素联系与区域比较",
        ],
        "思想政治": [
            "中国特色社会主义：道路、理论、制度与文化",
            "经济与社会：市场经济、宏观调控与高质量发展",
            "政治与法治：人民当家作主与依法治国",
            "哲学：唯物论、认识论、辩证法、历史观",
            "文化：文化传承与文化创新",
            "法治意识：宪法与法律基础",
            "时政热点：结合背景分析问题",
            "主观题方法：知识定位与材料分析",
        ],
    },
}

SUBJECT_STAGES = {
    "小学": ["语文", "数学", "英语", "科学", "道德与法治", "美术", "音乐", "体育与健康"],
    "初中": ["语文", "数学", "英语", "物理", "化学", "生物", "历史", "地理", "道德与法治"],
    "高中": ["语文", "数学", "英语", "物理", "化学", "生物", "历史", "地理", "思想政治"],
}

STUDY_TIPS = {
    "语文": "重视积累与每天固定时间的阅读，把好词好句摘抄成册；写作多练笔、多修改。",
    "数学": "概念要理解透，例题要自己重做一遍；建立错题本，定期回顾错因。",
    "英语": "词汇靠反复见面而不是一次背完；坚持每天听读，模仿语音语调。",
    "科学": "多观察、多动手，把课本知识和生活现象联系起来。",
    "道德与法治": "结合生活实例理解观点，学会用所学观点分析现实问题。",
    "美术": "多观察形态与色彩，坚持速写与临摹，培养审美眼光。",
    "音乐": "坚持跟唱与节奏练习，学会倾听并表达音乐感受。",
    "体育与健康": "循序渐进，量力而行；运动前后做好热身与放松。",
    "物理": "把公式和适用条件一起记，重视实验现象和图像分析。",
    "化学": "理清概念之间的区别，方程式要会配平并理解反应本质。",
    "生物": "用结构图梳理知识，理解各部分功能之间的联系。",
    "历史": "按时间轴梳理事件，记住背景、经过、结果、意义四要素。",
    "地理": "以图为纲，养成看图说话的习惯，重视成因分析。",
    "思想政治": "先搭知识框架，再结合材料训练，答题做到观点与材料结合。",
}

# 官方免费资源（作为延伸阅读，放在每份资料末尾）
OFFICIAL_LINKS = [
    ("国家中小学智慧教育平台", "https://basic.smartedu.cn/"),
    ("人民教育出版社电子课本", "https://jc.pep.com.cn/"),
    ("可汗学院中文版", "https://zh.khanacademy.org/"),
    ("古诗文网", "https://www.gushiwen.cn/"),
]


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def build_html(system_name, stage, grade, subject, points, tip):
    items = "\n".join(
        '<li><span class="dot"></span><div>{}</div></li>'.format(esc(p))
        for p in points
    )
    links = "\n".join(
        '<a href="{}" target="_blank" rel="noopener">{}</a>'.format(esc(u), esc(n))
        for n, u in OFFICIAL_LINKS
    )
    title = "{} · {} · {} 学习手册".format(system_name, grade, subject)
    return """<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<style>
*{{margin:0;padding:0;box-sizing:border-box}}
body{{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei","PingFang SC",Arial,sans-serif;background:#faf8f1;color:#23261f;line-height:1.75;padding:32px 20px}}
.wrap{{max-width:760px;margin:0 auto;background:#fff;border:1px solid #ded7c6;border-radius:8px;padding:40px 44px}}
.kicker{{font-size:12px;letter-spacing:.16em;color:#5b6156;text-transform:uppercase}}
h1{{font-size:26px;line-height:1.4;margin:10px 0 6px;color:#23261f}}
.meta{{font-size:13px;color:#5b6156;border-bottom:1px solid #ded7c6;padding-bottom:18px;margin-bottom:24px}}
h2{{font-size:17px;margin:28px 0 12px;padding-left:10px;border-left:3px solid #2a63d6}}
ul{{list-style:none}}
li{{display:flex;gap:10px;padding:9px 0;border-bottom:1px dashed #e6e0d0;font-size:14.5px}}
li:last-child{{border-bottom:0}}
.dot{{flex:0 0 6px;width:6px;height:6px;border-radius:50%;background:#2a63d6;margin-top:10px}}
.tip{{background:#f2eee2;border:1px solid #ded7c6;border-radius:8px;padding:16px 18px;font-size:14px;margin-top:8px}}
.tip b{{color:#2a63d6}}
.links{{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}}
.links a{{font-size:13px;color:#2a63d6;text-decoration:none;border:1px solid #ded7c6;border-radius:6px;padding:7px 12px}}
.links a:hover{{background:#f2eee2}}
.foot{{margin-top:34px;padding-top:16px;border-top:1px solid #ded7c6;font-size:12px;color:#5b6156}}
@media(max-width:600px){{.wrap{{padding:24px 20px}}h1{{font-size:22px}}}}
@media print{{body{{background:#fff;padding:0}}.wrap{{border:0;padding:0}}}}
</style></head><body>
<div class="wrap">
  <div class="kicker">CEALIN STUDY · 学习手册</div>
  <h1>{title}</h1>
  <div class="meta">学段：{stage}　|　年级：{grade}　|　学科：{subject}　|　学制：{system_name}</div>
  <h2>一、本册知识点</h2>
  <ul>{items}</ul>
  <h2>二、学习建议</h2>
  <div class="tip"><b>提示：</b>{tip}</div>
  <h2>三、延伸资源（官方免费）</h2>
  <div class="links">{links}</div>
  <div class="foot">本资料为 Cealin 学习区原创整理，仅含知识框架与方法建议，不含任何版权教材原文，供个人学习使用。可自由打印与分享。</div>
</div></body></html>
""".format(title=title, stage=stage, grade=grade, subject=subject,
           system_name=system_name, items=items, tip=esc(tip), links=links)


def main():
    catalog = {"systems": {}, "items": []}
    total = 0
    for sys_key, sys in SYSTEMS.items():
        catalog["systems"][sys_key] = {
            "name": sys["name"], "desc": sys["desc"],
            "stages": [s[0] for s in sys["stages"]],
        }
        for stage, grades in sys["stages"]:
            subjects = SUBJECT_STAGES[stage]
            for gi, grade in enumerate(grades):
                for subject in subjects:
                    pts = KNOWLEDGE[stage][subject]
                    # 依据年级序号轮换知识点顺序，让不同年级内容有区分
                    offset = gi % len(pts)
                    ordered = pts[offset:] + pts[:offset]
                    rel = "{}/{}/{}-{}".format(
                        sys_key, stage, gi + 1,
                        {"语文": "chinese", "数学": "math", "英语": "english",
                         "科学": "science", "道德与法治": "ethics", "美术": "art",
                         "音乐": "music", "体育与健康": "pe", "物理": "physics",
                         "化学": "chemistry", "生物": "biology", "历史": "history",
                         "地理": "geography", "思想政治": "politics"}[subject]
                    )
                    path = os.path.join(MAT, rel + ".html")
                    os.makedirs(os.path.dirname(path), exist_ok=True)
                    html = build_html(sys["name"], stage, grade, subject,
                                      ordered, STUDY_TIPS[subject])
                    with open(path, "w", encoding="utf-8") as f:
                        f.write(html)
                    catalog["items"].append({
                        "system": sys_key, "stage": stage, "grade": grade,
                        "subject": subject, "path": "study-materials/" + rel + ".html",
                        "points": len(ordered),
                    })
                    total += 1
    with open(os.path.join(MAT, "_catalog.json"), "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=1)
    print("生成完成：{} 份资料".format(total))


if __name__ == "__main__":
    main()
