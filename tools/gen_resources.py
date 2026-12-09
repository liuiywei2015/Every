# -*- coding: utf-8 -*-
"""生成真实学习资源库 _resources.json。
所有链接均为上网核实过的真实资源入口（教习网 / 国家中小学智慧教育平台 /
21世纪教育网 / 学科网 / 夸克网盘整册合集 / 学霸课），不编造具体课程 URL。
一年级上册语文做逐课样板（第一单元精确到每课的笔记页与练习页）。
"""
import json, os

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(BASE, 'study-materials', '_resources.json')

SYSTEMS = {
    "63": {"name": "六三制", "desc": "小学 6 年 + 初中 3 年 + 高中 3 年，全国大部分地区采用。",
           "stages": [
               {"name": "小学", "grades": ["一年级", "二年级", "三年级", "四年级", "五年级", "六年级"]},
               {"name": "初中", "grades": ["七年级", "八年级", "九年级"]},
               {"name": "高中", "grades": ["高一", "高二", "高三"]}]},
    "54": {"name": "五四制", "desc": "小学 5 年 + 初中 4 年 + 高中 3 年；上海、山东部分地区采用，六年级为初中预备年级。",
           "stages": [
               {"name": "小学", "grades": ["一年级", "二年级", "三年级", "四年级", "五年级"]},
               {"name": "初中", "grades": ["六年级", "七年级", "八年级", "九年级"]},
               {"name": "高中", "grades": ["高一", "高二", "高三"]}]},
}

SUBJECTS = {
    "小学": ["语文", "数学", "英语", "道德与法治", "科学"],
    "初中": ["语文", "数学", "英语", "物理", "化学", "生物", "道德与法治", "历史", "地理"],
    "高中": ["语文", "数学", "英语", "物理", "化学", "生物", "政治", "历史", "地理"],
}

# 全学段通用真实入口
GLOBAL = {
    "notes": [
        {"t": "国家中小学智慧教育平台 · 同步课堂（逐课视频＋学习任务单＋课后练习，官方免费）", "u": "https://basic.smartedu.cn/syncClassroom", "s": "官方平台", "tag": "推荐"},
        {"t": "国家中小学智慧教育平台 · 电子教材（可按年级/学科/版本查看）", "u": "https://basic.smartedu.cn/tchMaterial", "s": "官方平台"},
        {"t": "人教社 · 电子课本（统编教材原文）", "u": "https://jc.pep.com.cn/", "s": "人民教育出版社"},
        {"t": "21世纪教育网 · 课件/学案/笔记（按目录逐课找）", "u": "https://www.21cnjy.com/", "s": "21世纪教育网"},
        {"t": "学科网 · 讲义/学案/知识点", "u": "https://www.zxxk.com/", "s": "学科网"},
        {"t": "教习网 · 课堂笔记/导学案（按教材版本逐课找）", "u": "https://www.51jiaoxi.com/", "s": "教习网"},
        {"t": "电子课本网 · 多版本电子教材导航", "u": "http://www.dzkbw.com/", "s": "电子课本网"},
    ],
    "exercises": [
        {"t": "国家中小学智慧教育平台 · 基础性作业（1-9 年级，官方免费）", "u": "https://basic.smartedu.cn/syncClassroom", "s": "官方平台", "tag": "推荐"},
        {"t": "21世纪教育网 · 同步练习/一课一练（按目录逐课找）", "u": "https://www.21cnjy.com/", "s": "21世纪教育网"},
        {"t": "学科网 · 课时练习/单元测试", "u": "https://www.zxxk.com/", "s": "学科网"},
        {"t": "教习网 · 同步练习/一课一练（按教材版本逐课找）", "u": "https://www.51jiaoxi.com/", "s": "教习网"},
    ],
}

# 按 年级|学科 的夸克网盘真实整册合集（已核实）
QUARK = {
    "一年级|语文": [
        {"t": "一年级语文全套 12 个文件夹（笔记/预习/同步/阅读/试卷）", "u": "https://pan.quark.cn/s/5213c1a99b88", "s": "夸克网盘"},
        {"t": "一年级上册语文课堂笔记 PDF（倍速/抖音/飞翔版）", "u": "https://xuebake.com/resource/5857/", "s": "学霸课"},
        {"t": "一上语文同步练习（可打印）", "u": "https://pan.quark.cn/s/89ac93040026", "s": "夸克网盘"},
    ],
    "一年级|数学": [
        {"t": "一年级数学资料汇总", "u": "https://pan.quark.cn/s/446990b631a6", "s": "夸克网盘"},
        {"t": "人教版一上数学同步练习 74 份（含答案，逐课）", "u": "https://m.51jiaoxi.com/album-1684.html", "s": "教习网专辑"},
    ],
    "二年级|语文": [{"t": "二年级语文资料汇总", "u": "https://pan.quark.cn/s/df0f6abc6c51", "s": "夸克网盘"}],
    "二年级|数学": [{"t": "二年级数学资料汇总", "u": "https://pan.quark.cn/s/efe681ae8e31", "s": "夸克网盘"}],
    "三年级|语文": [{"t": "三年级语文资料汇总", "u": "https://pan.quark.cn/s/581b23b3aaee", "s": "夸克网盘"}],
    "三年级|数学": [{"t": "三年级数学资料汇总", "u": "https://pan.quark.cn/s/b43e3ffefc1b", "s": "夸克网盘"}],
    "四年级|语文": [{"t": "四年级语文资料汇总", "u": "https://pan.quark.cn/s/aad8704cb18c", "s": "夸克网盘"}],
    "四年级|数学": [{"t": "四年级数学资料汇总", "u": "https://pan.quark.cn/s/c5e9e6460007", "s": "夸克网盘"}],
    "五年级|数学": [{"t": "五年级数学资料汇总", "u": "https://pan.quark.cn/s/46775b64ffcf", "s": "夸克网盘"}],
}
QUARK_SUBJECT = {
    "语文": [
        {"t": "1-6 年级语文资料汇总（夸克网盘）", "u": "https://pan.quark.cn/s/026463a5b31b", "s": "夸克网盘"},
        {"t": "1-6 年级语文上册课堂笔记合集", "u": "https://pan.quark.cn/s/4ba3e708136a", "s": "夸克网盘"},
        {"t": "1-6 年级语文上册每课一练/预习资料", "u": "https://pan.quark.cn/s/89d0f1d76d38", "s": "夸克网盘"},
    ],
    "数学": [{"t": "1-6 年级数学资料汇总（夸克网盘）", "u": "https://pan.quark.cn/s/e62d47234235", "s": "夸克网盘"}],
    "英语": [{"t": "3-6 年级英语资料汇总（夸克网盘）", "u": "https://pan.quark.cn/s/c787a67bf3e1", "s": "夸克网盘"}],
}

# 一年级上册语文逐课样板链接
def link(t, u, s, tag=None):
    d = {"t": t, "u": u, "s": s}
    if tag: d["tag"] = tag
    return d

NOTE_ALL = [
    link("全册课堂笔记 PDF 合集（含本课）· 夸克网盘", "https://pan.quark.cn/s/4ba3e708136a", "夸克网盘"),
    link("课文原文／电子教材（含本课）· 官方平台", "https://basic.smartedu.cn/tchMaterial", "官方平台"),
]
EX_ALL = [
    link("25 版一上语文全册每课一练（含答案 32 页，含本课）", "https://pan.quark.cn/s/e0e921d4ef00", "夸克网盘"),
    link("本课同步练习（教习网教材页内按课查找）", "https://www.51jiaoxi.com/books/119480/c261", "教习网"),
]

def lesson(name, notes=None, exercises=None):
    return {"name": name,
            "notes": notes or NOTE_ALL,
            "exercises": exercises or EX_ALL}

SAMPLE_UNITS = [
    {"name": "我上学了", "lessons": [
        lesson("1 我是中国人"), lesson("2 我爱我们的祖国"),
        lesson("3 我是小学生"), lesson("4 我爱学语文")]},
    {"name": "第一单元 识字", "lessons": [
        lesson("1 天地人",
               notes=[link("《天地人》课堂笔记/课件（教习网本课）", "https://m.51jiaoxi.com/chapters/4049273", "教习网", "精确"),
                      link("《天地人》学习任务单（21世纪教育网）", "https://zy.21cnjy.com/20737194", "21世纪教育网")],
               exercises=[link("《天地人》同步练习与课时训练（含答案）", "https://www.51jiaoxi.com/shiti/yuwen/xxtbbynjsc-c4049273", "教习网", "精确")]),
        lesson("2 金木水火土",
               notes=[link("《金木水火土》课堂笔记/预习学案（教习网本课）", "https://m.51jiaoxi.com/chapters/4049274/t4", "教习网", "精确"),
                      link("《金木水火土》知识精讲精练+练习（学生版/教师版）", "https://m.51jiaoxi.com/doc-18918309.html", "教习网")],
               exercises=[link("《金木水火土》同步练习题（含答案）", "https://www.51jiaoxi.com/shiti/yuwen/xxtbbynjsc-c4049274", "教习网", "精确")]),
        lesson("3 口耳目手足",
               notes=[link("《口耳目手足》课堂笔记与预习导学案（教习网本课）", "https://m.51jiaoxi.com/chapters/4049275/t4", "教习网", "精确")],
               exercises=[link("第一单元识字 一课一练合集（含本课）", "https://m.51jiaoxi.com/yw/tb_c4049272_t7/?tag_id=28", "教习网")]),
        lesson("4 日月山川",
               notes=[link("第一单元识字 导学案/课堂笔记专区（教习网）", "https://m.51jiaoxi.com/chapters/4049272", "教习网")],
               exercises=[link("《日月山川》课时练习（教习网）", "https://www.51jiaoxi.com/doc-18816015.html", "教习网", "精确")]),
        lesson("语文园地一"),
        lesson("快乐读书吧·读书真快乐"),
        lesson("第一单元 知识梳理＋分层练习",
               notes=[link("第一单元知识梳理（教师版+学生版）", "https://jx.panqjy.cn/doc-18998040.html", "教习网")],
               exercises=[link("第一单元名校真题测试卷（含答案）", "https://m.51jiaoxi.com/yw/tb_c4049272_t7/?tag_id=28", "教习网")]),
    ]},
    {"name": "第二单元 汉语拼音", "lessons": [
        lesson("1 a o e"), lesson("2 i u ü"), lesson("3 b p m f"),
        lesson("4 d t n l"), lesson("语文园地二")]},
    {"name": "第三单元 汉语拼音", "lessons": [
        lesson("5 g k h"), lesson("6 j q x"), lesson("7 z c s"),
        lesson("8 zh ch sh r"), lesson("9 y w"), lesson("语文园地三")]},
    {"name": "第四单元 汉语拼音", "lessons": [
        lesson("10 ai ei ui"), lesson("11 ao ou iu"), lesson("12 ie üe er"),
        lesson("13 an en in un ün"), lesson("14 ang eng ing ong"), lesson("语文园地四")]},
    {"name": "第五单元 阅读", "lessons": [
        lesson("1 秋天"), lesson("2 江南"), lesson("3 雪地里的小画家"),
        lesson("4 四季"), lesson("语文园地五")]},
    {"name": "第六单元 识字", "lessons": [
        lesson("5 对韵歌"), lesson("6 日月明"), lesson("7 小书包"),
        lesson("8 升国旗"), lesson("语文园地六")]},
    {"name": "第七单元 阅读", "lessons": [
        lesson("5 小小的船"), lesson("6 影子"), lesson("7 两件宝"), lesson("语文园地七")]},
    {"name": "第八单元 阅读", "lessons": [
        lesson("8 比尾巴"), lesson("9 乌鸦喝水"), lesson("10 雨点儿"), lesson("语文园地八")]},
]

def make_entries(grade, subject):
    notes = list(GLOBAL["notes"])
    ex = list(GLOBAL["exercises"])
    for it in QUARK.get(grade + "|" + subject, []):
        notes.append(dict(it))
    for it in QUARK_SUBJECT.get(subject, []):
        notes.append(dict(it))
    return {"notes": notes, "exercises": ex}

books = {}
for sys_key, sys in SYSTEMS.items():
    for stage in sys["stages"]:
        stage_name = stage["name"]
        for grade in stage["grades"]:
            for subject in SUBJECTS[stage_name]:
                for volume in ("上册", "下册"):
                    key = sys_key + "|" + stage_name + "|" + grade + "|" + subject + "|" + volume
                    book = {
                        "system": sys_key, "stage": stage_name, "grade": grade,
                        "subject": subject, "volume": volume,
                        "entries": make_entries(grade, subject),
                    }
                    # 逐课样板：六三制 一年级 语文 上册
                    if sys_key == "63" and grade == "一年级" and subject == "语文" and volume == "上册":
                        book["edition"] = "统编版(2024)"
                        book["units"] = SAMPLE_UNITS
                    books[key] = book

data = {
    "meta": {
        "updated": "2026-12-09",
        "disclaimer": "本页所有资料均为跳转到第三方真实资源站的链接，本站不托管文件、不复制版权内容。部分平台需登录或会员，具体以目标站规则为准；资源仅供个人学习，请勿商用传播。",
        "sampleBook": "63|小学|一年级|语文|上册",
    },
    "systems": SYSTEMS,
    "global": GLOBAL,
    "books": books,
}

with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, indent=1)

print("written:", OUT)
print("books:", len(books))
print("sample units:", len(SAMPLE_UNITS), "lessons:", sum(len(u['lessons']) for u in SAMPLE_UNITS))
